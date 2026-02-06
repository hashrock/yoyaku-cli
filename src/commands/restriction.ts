import { Command } from "commander";
import { initializeDb, schema } from "../db/index.js";
import { eq } from "drizzle-orm";

export function createRestrictionCommand(): Command {
  const cmd = new Command("restriction").description(
    "制約管理（CEL式による予約制約）",
  );

  cmd
    .command("add")
    .description("制約を追加")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<name>", "制約名")
    .requiredOption("-e, --expression <cel>", "CEL式")
    .option("-t, --type <type>", "制約種別 (allow/deny)", "deny")
    .option(
      "-c, --combine <mode>",
      "組み合わせ方法 (and/or/override)",
      "and",
    )
    .option("--priority <n>", "優先度", "0")
    .option("--from <date>", "適用開始日 (YYYY-MM-DD)")
    .option("--until <date>", "適用終了日 (YYYY-MM-DD)")
    .option("--recurrence <json>", "繰り返し定義 (JSON)")
    .action(
      (
        name: string,
        opts: {
          project: string;
          expression: string;
          type: string;
          combine: string;
          priority: string;
          from?: string;
          until?: string;
          recurrence?: string;
        },
      ) => {
        const db = initializeDb();
        const result = db
          .insert(schema.restrictions)
          .values({
            projectId: Number(opts.project),
            name,
            expression: opts.expression,
            type: opts.type,
            combineMode: opts.combine,
            priority: Number(opts.priority),
            validFrom: opts.from ?? null,
            validUntil: opts.until ?? null,
            recurrence: opts.recurrence ?? null,
          })
          .returning()
          .get();
        console.log(
          `制約を追加しました: ID=${result.id}, 名前=${result.name}, CEL="${result.expression}"`,
        );
      },
    );

  cmd
    .command("list")
    .description("制約一覧を表示")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .action((opts: { project: string }) => {
      const db = initializeDb();
      const restrictions = db
        .select()
        .from(schema.restrictions)
        .where(eq(schema.restrictions.projectId, Number(opts.project)))
        .all();
      if (restrictions.length === 0) {
        console.log("制約はありません");
        return;
      }
      console.log("ID\t名前\t\t種別\tCEL式\t\t\t組合せ\t優先度");
      console.log("--\t----\t\t----\t------\t\t\t------\t------");
      for (const r of restrictions) {
        console.log(
          `${r.id}\t${r.name}\t\t${r.type}\t${r.expression}\t\t${r.combineMode}\t${r.priority}`,
        );
      }
    });

  cmd
    .command("remove")
    .description("制約を削除")
    .argument("<id>", "制約ID")
    .action((id: string) => {
      const db = initializeDb();
      db.delete(schema.restrictions)
        .where(eq(schema.restrictions.id, Number(id)))
        .run();
      console.log(`制約を削除しました: ID=${id}`);
    });

  return cmd;
}
