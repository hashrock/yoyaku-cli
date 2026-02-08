import { Command } from "commander";
import type { Container } from "./container.js";

export function createReserveCommand(container: Container): Command {
  const cmd = new Command("reserve").description("予約を入れる");

  cmd
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<email>", "予約者メールアドレス")
    .argument("<start>", "開始時刻 (HH:MM)")
    .argument("<end>", "終了時刻 (HH:MM)")
    .option("-d, --date <date>", "予約日 (YYYY-MM-DD)")
    .option("-r, --resource <id>", "リソースID")
    .option("--pending", "仮予約として登録（承認が必要）")
    .action(
      (
        email: string,
        start: string,
        end: string,
        opts: {
          project: string;
          date?: string;
          resource?: string;
          pending?: boolean;
        },
      ) => {
        const date = opts.date ?? new Date().toISOString().split("T")[0];

        try {
          const result = container.createReservation.execute({
            projectId: Number(opts.project),
            email,
            startTime: start,
            endTime: end,
            date,
            resourceId: opts.resource ? Number(opts.resource) : null,
            pending: opts.pending,
          });

          const statusLabel = result.status === "pending" ? "（仮予約）" : "";
          console.log(
            `予約を登録しました${statusLabel}: ID=${result.id}, ${date} ${start}-${end}, ${email}`,
          );
        } catch (e) {
          console.error((e as Error).message);
          process.exit(1);
        }
      },
    );

  return cmd;
}

export function createReservationListCommand(container: Container): Command {
  const cmd = new Command("reservations").description("予約一覧を表示");

  cmd
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .option("-d, --date <date>", "日付でフィルタ (YYYY-MM-DD)")
    .action((opts: { project: string; date?: string }) => {
      const reservations = container.listReservations.execute(
        Number(opts.project),
        opts.date,
      );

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

export function createAvailableCommand(container: Container): Command {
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
        const slots = container.getAvailableSlots.execute(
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

export function createApproveCommand(container: Container): Command {
  const cmd = new Command("approve").description("仮予約を承認する");

  cmd.argument("<id>", "予約ID").action((id: string) => {
    try {
      const reservation = container.approveReservation.execute(Number(id));
      console.log(
        `予約を承認しました: ID=${Number(id)}, ${reservation.date} ${reservation.startTime}-${reservation.endTime}`,
      );
    } catch (e) {
      console.error((e as Error).message);
      process.exit(1);
    }
  });

  return cmd;
}

export function createRejectCommand(container: Container): Command {
  const cmd = new Command("reject").description("仮予約を拒否する");

  cmd.argument("<id>", "予約ID").action((id: string) => {
    try {
      const reservation = container.rejectReservation.execute(Number(id));
      console.log(
        `予約を拒否しました: ID=${Number(id)}, ${reservation.date} ${reservation.startTime}-${reservation.endTime}`,
      );
    } catch (e) {
      console.error((e as Error).message);
      process.exit(1);
    }
  });

  return cmd;
}
