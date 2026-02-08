import { Command } from "commander";
import { readFileSync } from "fs";
import { resolve } from "path";
import type { Container } from "./container.js";
import type { ProjectConfig } from "../../types/project-config.js";

export function createProjectCommand(container: Container): Command {
  const cmd = new Command("project").description("プロジェクト管理");

  cmd
    .command("create")
    .description("新しいプロジェクトを作成")
    .argument("<name>", "プロジェクト名")
    .option("-d, --description <desc>", "説明")
    .option("--hours <hours>", '営業時間 (例: "09:00-20:00")')
    .action(
      (name: string, opts: { description?: string; hours?: string }) => {
        let businessHours: string | null = null;
        if (opts.hours) {
          const [start, end] = opts.hours.split("-");
          businessHours = JSON.stringify({ start, end });
        }

        const result = container.createProject.execute({
          name,
          description: opts.description,
          businessHours,
        });
        console.log(
          `プロジェクトを作成しました: ID=${result.id}, 名前=${result.name}`,
        );
      },
    );

  cmd
    .command("list")
    .description("プロジェクト一覧を表示")
    .action(() => {
      const projects = container.listProjects.execute();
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
      const project = container.showProject.execute(Number(id));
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
        console.error(
          "JSONのパースに失敗しました。正しいJSON形式か確認してください。",
        );
        process.exit(1);
      }

      if (!config.name) {
        console.error("プロジェクト名 (name) は必須です。");
        process.exit(1);
      }

      const { logs } = container.importProject.execute(config);
      for (const log of logs) {
        console.log(log);
      }
    });

  return cmd;
}
