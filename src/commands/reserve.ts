import { Command } from "commander";
import { initializeDb, schema } from "../db/index.js";
import { eq, and } from "drizzle-orm";
import { getAvailableSlots } from "../lib/availability.js";

export function createReserveCommand(): Command {
  const cmd = new Command("reserve").description("予約を入れる");

  cmd
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<email>", "予約者メールアドレス")
    .argument("<start>", "開始時刻 (HH:MM)")
    .argument("<end>", "終了時刻 (HH:MM)")
    .option("-d, --date <date>", "予約日 (YYYY-MM-DD)")
    .option("-r, --resource <id>", "リソースID")
    .action(
      (
        email: string,
        start: string,
        end: string,
        opts: {
          project: string;
          date?: string;
          resource?: string;
        },
      ) => {
        const db = initializeDb();
        const projectId = Number(opts.project);
        const date = opts.date ?? new Date().toISOString().split("T")[0];

        // プロジェクト存在チェック
        const project = db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, projectId))
          .get();

        if (!project) {
          console.error(`プロジェクトが見つかりません: ID=${opts.project}`);
          process.exit(1);
        }

        // 時刻フォーマットチェック
        const timeRegex = /^\d{1,2}:\d{2}$/;
        if (!timeRegex.test(start) || !timeRegex.test(end)) {
          console.error("時刻はHH:MM形式で指定してください");
          process.exit(1);
        }

        // 既存予約との重複チェック
        const existingReservations = db
          .select()
          .from(schema.reservations)
          .where(
            and(
              eq(schema.reservations.projectId, projectId),
              eq(schema.reservations.date, date),
              eq(schema.reservations.status, "confirmed"),
            ),
          )
          .all();

        const startMinutes =
          Number(start.split(":")[0]) * 60 + Number(start.split(":")[1]);
        const endMinutes =
          Number(end.split(":")[0]) * 60 + Number(end.split(":")[1]);

        const resourceId = opts.resource ? Number(opts.resource) : null;

        const hasConflict = existingReservations.some((r) => {
          if (resourceId !== null && r.resourceId !== resourceId) return false;
          const rStart =
            Number(r.startTime.split(":")[0]) * 60 +
            Number(r.startTime.split(":")[1]);
          const rEnd =
            Number(r.endTime.split(":")[0]) * 60 +
            Number(r.endTime.split(":")[1]);
          return startMinutes < rEnd && endMinutes > rStart;
        });

        if (hasConflict) {
          console.error("指定された時間帯は既に予約が入っています");
          process.exit(1);
        }

        const result = db
          .insert(schema.reservations)
          .values({
            projectId,
            resourceId,
            email,
            startTime: start,
            endTime: end,
            date,
            status: "confirmed",
          })
          .returning()
          .get();

        console.log(
          `予約を登録しました: ID=${result.id}, ${date} ${start}-${end}, ${email}`,
        );
      },
    );

  return cmd;
}

export function createReservationListCommand(): Command {
  const cmd = new Command("reservations").description("予約一覧を表示");

  cmd
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .option("-d, --date <date>", "日付でフィルタ (YYYY-MM-DD)")
    .action((opts: { project: string; date?: string }) => {
      const db = initializeDb();

      let query = db
        .select()
        .from(schema.reservations)
        .where(eq(schema.reservations.projectId, Number(opts.project)));

      const reservations = query.all().filter((r) => {
        if (opts.date) return r.date === opts.date;
        return true;
      });

      if (reservations.length === 0) {
        console.log("予約はありません");
        return;
      }
      console.log("ID\t日付\t\t時間\t\tメール\t\t\tステータス");
      console.log("--\t----\t\t----\t\t------\t\t\t---------");
      for (const r of reservations) {
        console.log(
          `${r.id}\t${r.date}\t${r.startTime}-${r.endTime}\t${r.email}\t\t${r.status}`,
        );
      }
    });

  return cmd;
}

export function createAvailableCommand(): Command {
  const cmd = new Command("available").description("予約可能時間帯を表示");

  cmd
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .option(
      "-d, --date <date>",
      "日付 (YYYY-MM-DD)",
      new Date().toISOString().split("T")[0],
    )
    .option("--duration <minutes>", "予約の長さ（分）", "60")
    .option("--interval <minutes>", "時間帯の間隔（分）", "30")
    .action(
      (opts: {
        project: string;
        date: string;
        duration: string;
        interval: string;
      }) => {
        const db = initializeDb();
        const slots = getAvailableSlots(
          db,
          Number(opts.project),
          opts.date,
          Number(opts.duration),
          Number(opts.interval),
        );

        if (slots.length === 0) {
          console.log(`${opts.date} に予約可能な時間帯はありません`);
          return;
        }

        console.log(`${opts.date} の予約可能時間帯:`);
        console.log("");
        for (const slot of slots) {
          const resourceInfo = slot.resourceName
            ? ` [${slot.resourceName}]`
            : "";
          console.log(`  ${slot.start} - ${slot.end}${resourceInfo}`);
        }
      },
    );

  return cmd;
}
