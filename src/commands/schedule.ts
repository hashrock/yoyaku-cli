import { Command } from "commander";
import { initializeDb, schema } from "../db/index.js";
import { eq, and } from "drizzle-orm";

export function createScheduleCommand(): Command {
  const cmd = new Command("schedule").description(
    "スケジュールオーバーライド管理（日付指定の出勤/休み）",
  );

  cmd
    .command("add")
    .description("日付指定の出勤/休みを追加")
    .requiredOption("-r, --resource <id>", "リソースID")
    .argument("<date>", "対象日 (YYYY-MM-DD)")
    .option(
      "--hours <hours>",
      '出勤時間 (例: "13:00-20:00" 複数: "09:00-12:00,13:00-18:00")',
    )
    .option("--off", "休み指定")
    .action(
      (
        date: string,
        opts: {
          resource: string;
          hours?: string;
          off?: boolean;
        },
      ) => {
        const db = initializeDb();
        const resourceId = Number(opts.resource);

        const available = !opts.off;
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

        const result = db
          .insert(schema.scheduleOverrides)
          .values({
            resourceId,
            date,
            available,
            availableHours,
          })
          .returning()
          .get();

        const label = available ? "出勤" : "休み";
        const hoursInfo = availableHours ? ` (${opts.hours})` : "";
        console.log(
          `スケジュールを追加しました: ID=${result.id}, リソースID=${resourceId}, ${date} ${label}${hoursInfo}`,
        );
      },
    );

  cmd
    .command("list")
    .description("スケジュールオーバーライド一覧を表示")
    .requiredOption("-r, --resource <id>", "リソースID")
    .action((opts: { resource: string }) => {
      const db = initializeDb();
      const overrides = db
        .select()
        .from(schema.scheduleOverrides)
        .where(
          eq(schema.scheduleOverrides.resourceId, Number(opts.resource)),
        )
        .all();
      if (overrides.length === 0) {
        console.log("スケジュールオーバーライドはありません");
        return;
      }
      console.log("ID\t日付\t\t状態\t時間");
      console.log("--\t----\t\t----\t----");
      for (const o of overrides) {
        const status = o.available ? "出勤" : "休み";
        let hoursStr = "-";
        if (o.availableHours) {
          const hours = JSON.parse(o.availableHours);
          if (Array.isArray(hours)) {
            hoursStr = hours
              .map((h: { start: string; end: string }) => `${h.start}-${h.end}`)
              .join(",");
          } else {
            hoursStr = `${hours.start}-${hours.end}`;
          }
        }
        console.log(`${o.id}\t${o.date}\t${status}\t${hoursStr}`);
      }
    });

  cmd
    .command("remove")
    .description("スケジュールオーバーライドを削除")
    .argument("<id>", "オーバーライドID")
    .action((id: string) => {
      const db = initializeDb();
      db.delete(schema.scheduleOverrides)
        .where(eq(schema.scheduleOverrides.id, Number(id)))
        .run();
      console.log(`スケジュールオーバーライドを削除しました: ID=${id}`);
    });

  return cmd;
}
