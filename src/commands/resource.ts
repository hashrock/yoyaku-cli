import { Command } from "commander";
import { initializeDb, schema } from "../db/index.js";
import { eq } from "drizzle-orm";

export function createResourceCommand(): Command {
  const cmd = new Command("resource").description("リソース管理（従業員・席など）");

  cmd
    .command("add")
    .description("リソースを追加")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<name>", "リソース名")
    .requiredOption("-t, --type <type>", "種類 (staff/seat/room)")
    .option(
      "--hours <hours>",
      '営業時間 (例: "09:00-18:00" 複数: "09:00-12:00,13:00-18:00")',
    )
    .option(
      "--days <days>",
      "営業日 (0=日,1=月,...,6=土 カンマ区切り 例: 1,2,3,4,5)",
    )
    .option("-g, --group <id>", "リソースグループID")
    .option("--capacity <num>", "同時予約受付数（デフォルト: 1）", "1")
    .action(
      (
        name: string,
        opts: {
          project: string;
          type: string;
          hours?: string;
          days?: string;
          group?: string;
          capacity: string;
        },
      ) => {
        const db = initializeDb();

        let availableHours: string | null = null;
        if (opts.hours) {
          const segments = opts.hours.split(",");
          if (segments.length === 1) {
            const [start, end] = segments[0].split("-");
            availableHours = JSON.stringify({ start, end });
          } else {
            const ranges = segments.map((seg) => {
              const [start, end] = seg.split("-");
              return { start, end };
            });
            availableHours = JSON.stringify(ranges);
          }
        }

        let availableDays: string | null = null;
        if (opts.days) {
          availableDays = JSON.stringify(
            opts.days.split(",").map(Number),
          );
        }

        const result = db
          .insert(schema.resources)
          .values({
            projectId: Number(opts.project),
            groupId: opts.group ? Number(opts.group) : null,
            name,
            type: opts.type,
            availableHours,
            availableDays,
            capacity: Number(opts.capacity),
          })
          .returning()
          .get();
        const capacityInfo = result.capacity > 1 ? `, 定員=${result.capacity}` : "";
        console.log(
          `リソースを追加しました: ID=${result.id}, 名前=${result.name}, 種類=${result.type}${capacityInfo}`,
        );
      },
    );

  cmd
    .command("list")
    .description("リソース一覧を表示")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .action((opts: { project: string }) => {
      const db = initializeDb();
      const resources = db
        .select()
        .from(schema.resources)
        .where(eq(schema.resources.projectId, Number(opts.project)))
        .all();
      if (resources.length === 0) {
        console.log("リソースはありません");
        return;
      }
      console.log("ID\t名前\t\t種類\t定員\t営業時間\t\t営業日");
      console.log("--\t----\t\t----\t----\t--------\t\t------");
      for (const r of resources) {
        const hours = r.availableHours
          ? JSON.parse(r.availableHours)
          : null;
        const days = r.availableDays
          ? JSON.parse(r.availableDays)
          : null;
        let hoursStr: string;
        if (!hours) {
          hoursStr = "デフォルト";
        } else if (Array.isArray(hours)) {
          hoursStr = hours
            .map((h: { start: string; end: string }) => `${h.start}-${h.end}`)
            .join(",");
        } else {
          hoursStr = `${hours.start}-${hours.end}`;
        }
        const dayNames = ["日", "月", "火", "水", "木", "金", "土"];
        const daysStr = days
          ? (days as number[]).map((d: number) => dayNames[d]).join(",")
          : "全日";
        console.log(
          `${r.id}\t${r.name}\t\t${r.type}\t${r.capacity}\t${hoursStr}\t\t${daysStr}`,
        );
      }
    });

  return cmd;
}

export function createResourceGroupCommand(): Command {
  const cmd = new Command("group").description("リソースグループ管理");

  cmd
    .command("create")
    .description("リソースグループを作成")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<name>", "グループ名")
    .option("-d, --description <desc>", "説明")
    .action(
      (name: string, opts: { project: string; description?: string }) => {
        const db = initializeDb();
        const result = db
          .insert(schema.resourceGroups)
          .values({
            projectId: Number(opts.project),
            name,
            description: opts.description ?? null,
          })
          .returning()
          .get();
        console.log(
          `グループを作成しました: ID=${result.id}, 名前=${result.name}`,
        );
      },
    );

  cmd
    .command("list")
    .description("リソースグループ一覧を表示")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .action((opts: { project: string }) => {
      const db = initializeDb();
      const groups = db
        .select()
        .from(schema.resourceGroups)
        .where(eq(schema.resourceGroups.projectId, Number(opts.project)))
        .all();
      if (groups.length === 0) {
        console.log("グループはありません");
        return;
      }
      console.log("ID\t名前\t\t説明");
      console.log("--\t----\t\t----");
      for (const g of groups) {
        console.log(`${g.id}\t${g.name}\t\t${g.description ?? "-"}`);
      }
    });

  return cmd;
}
