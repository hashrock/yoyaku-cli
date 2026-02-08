import { Command } from "commander";
import { readFileSync } from "fs";
import { resolve } from "path";
import { initializeDb, schema } from "../db/index.js";
import { eq } from "drizzle-orm";
import type { ProjectConfig } from "../types/project-config.js";

export function createProjectCommand(): Command {
  const cmd = new Command("project").description("プロジェクト管理");

  cmd
    .command("create")
    .description("新しいプロジェクトを作成")
    .argument("<name>", "プロジェクト名")
    .option("-d, --description <desc>", "説明")
    .option(
      "--hours <hours>",
      '営業時間 (例: "09:00-20:00")',
    )
    .action(
      (name: string, opts: { description?: string; hours?: string }) => {
        const db = initializeDb();

        let businessHours: string | null = null;
        if (opts.hours) {
          const [start, end] = opts.hours.split("-");
          businessHours = JSON.stringify({ start, end });
        }

        const result = db
          .insert(schema.projects)
          .values({
            name,
            description: opts.description ?? null,
            businessHours,
          })
          .returning()
          .get();
        console.log(
          `プロジェクトを作成しました: ID=${result.id}, 名前=${result.name}`,
        );
      },
    );

  cmd
    .command("list")
    .description("プロジェクト一覧を表示")
    .action(() => {
      const db = initializeDb();
      const projects = db.select().from(schema.projects).all();
      if (projects.length === 0) {
        console.log("プロジェクトはありません");
        return;
      }
      console.log("ID\t名前\t\t説明\t\t作成日");
      console.log("--\t----\t\t----\t\t------");
      for (const p of projects) {
        console.log(
          `${p.id}\t${p.name}\t\t${p.description ?? "-"}\t\t${p.createdAt}`,
        );
      }
    });

  cmd
    .command("show")
    .description("プロジェクト詳細を表示")
    .argument("<id>", "プロジェクトID")
    .action((id: string) => {
      const db = initializeDb();
      const project = db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, Number(id)))
        .get();
      if (!project) {
        console.error(`プロジェクトが見つかりません: ID=${id}`);
        process.exit(1);
      }
      console.log(`ID: ${project.id}`);
      console.log(`名前: ${project.name}`);
      console.log(`説明: ${project.description ?? "-"}`);
      console.log(`作成日: ${project.createdAt}`);
    });

  cmd
    .command("import")
    .description("JSONファイルからプロジェクト設定をインポート")
    .argument("<file>", "JSONファイルのパス")
    .action((file: string) => {
      const filePath = resolve(file);
      let raw: string;
      try {
        raw = readFileSync(filePath, "utf-8");
      } catch {
        console.error(`ファイルを読み込めません: ${filePath}`);
        process.exit(1);
      }

      let config: ProjectConfig;
      try {
        config = JSON.parse(raw) as ProjectConfig;
      } catch {
        console.error("JSONのパースに失敗しました。正しいJSON形式か確認してください。");
        process.exit(1);
      }

      if (!config.name) {
        console.error("プロジェクト名 (name) は必須です。");
        process.exit(1);
      }

      const db = initializeDb();

      // プロジェクト作成
      const project = db
        .insert(schema.projects)
        .values({
          name: config.name,
          description: config.description ?? null,
          businessHours: config.businessHours
            ? JSON.stringify(config.businessHours)
            : null,
        })
        .returning()
        .get();
      console.log(`プロジェクトを作成しました: ID=${project.id}, 名前=${project.name}`);

      // グループ名 → DB上のID のマッピング
      const groupIdMap = new Map<string, number>();

      // リソースグループ & グループ内リソース
      if (config.resourceGroups) {
        for (const groupConfig of config.resourceGroups) {
          const group = db
            .insert(schema.resourceGroups)
            .values({
              projectId: project.id,
              name: groupConfig.name,
              description: groupConfig.description ?? null,
            })
            .returning()
            .get();
          groupIdMap.set(groupConfig.name, group.id);
          console.log(`  グループを作成: ID=${group.id}, 名前=${group.name}`);

          if (groupConfig.resources) {
            for (const resConfig of groupConfig.resources) {
              const resource = db
                .insert(schema.resources)
                .values({
                  projectId: project.id,
                  groupId: group.id,
                  name: resConfig.name,
                  type: resConfig.type,
                  availableHours: resConfig.availableHours
                    ? JSON.stringify(resConfig.availableHours)
                    : null,
                  availableDays: resConfig.availableDays
                    ? JSON.stringify(resConfig.availableDays)
                    : null,
                  capacity: resConfig.capacity ?? 1,
                })
                .returning()
                .get();
              console.log(
                `    リソースを追加: ID=${resource.id}, 名前=${resource.name}, 種類=${resource.type}`,
              );
            }
          }
        }
      }

      // グループに属さないリソース
      if (config.resources) {
        for (const resConfig of config.resources) {
          const resource = db
            .insert(schema.resources)
            .values({
              projectId: project.id,
              groupId: null,
              name: resConfig.name,
              type: resConfig.type,
              availableHours: resConfig.availableHours
                ? JSON.stringify(resConfig.availableHours)
                : null,
              availableDays: resConfig.availableDays
                ? JSON.stringify(resConfig.availableDays)
                : null,
              capacity: resConfig.capacity ?? 1,
            })
            .returning()
            .get();
          console.log(
            `  リソースを追加: ID=${resource.id}, 名前=${resource.name}, 種類=${resource.type}`,
          );
        }
      }

      // 制約
      if (config.restrictions) {
        for (const restConfig of config.restrictions) {
          const restriction = db
            .insert(schema.restrictions)
            .values({
              projectId: project.id,
              name: restConfig.name,
              expression: restConfig.expression,
              type: restConfig.type ?? "deny",
              combineMode: restConfig.combineMode ?? "and",
              priority: restConfig.priority ?? 0,
              validFrom: restConfig.validFrom ?? null,
              validUntil: restConfig.validUntil ?? null,
              recurrence: restConfig.recurrence
                ? JSON.stringify(restConfig.recurrence)
                : null,
            })
            .returning()
            .get();
          console.log(
            `  制約を追加: ID=${restriction.id}, 名前=${restriction.name}, CEL="${restriction.expression}"`,
          );
        }
      }

      console.log(`\nインポート完了！プロジェクト「${project.name}」(ID=${project.id}) を作成しました。`);
    });

  return cmd;
}
