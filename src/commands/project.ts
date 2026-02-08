import { Command } from "commander";
import { initializeDb, schema } from "../db/index.js";
import { eq } from "drizzle-orm";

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

  return cmd;
}
