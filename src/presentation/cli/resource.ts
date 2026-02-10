import { Command } from "commander";
import type { Container } from "./container.js";
import type {
  Availability,
  SimpleAvailability,
  DetailedAvailability,
  TimeRange,
  DayKey,
} from "../../domain/entities/availability.js";
import { DAY_KEYS } from "../../domain/entities/availability.js";

function parseTimeRanges(input: string): TimeRange[] {
  return input.split(",").map((seg) => {
    const [start, end] = seg.split("-");
    return { start, end };
  });
}

/**
 * --schedule オプションをパースして DetailedAvailability を構築する。
 * 書式: "mon=09:00-12:00,13:00-18:00;tue=09:00-17:00;..."
 */
const DAY_ABBR: Record<string, DayKey> = {
  sun: "sunday",
  mon: "monday",
  tue: "tuesday",
  wed: "wednesday",
  thu: "thursday",
  fri: "friday",
  sat: "saturday",
};

function parseScheduleOption(input: string): DetailedAvailability {
  const schedule: Partial<Record<DayKey, TimeRange[]>> = {};
  const entries = input.split(";");
  for (const entry of entries) {
    const [dayPart, hoursPart] = entry.split("=");
    const dayKey = DAY_ABBR[dayPart.toLowerCase()];
    if (!dayKey) {
      throw new Error(
        `不正な曜日略称: ${dayPart} (使用可能: sun,mon,tue,wed,thu,fri,sat)`,
      );
    }
    schedule[dayKey] = parseTimeRanges(hoursPart);
  }
  return { strategy: "detailed", schedule };
}

function formatAvailability(json: string): {
  hoursStr: string;
  daysStr: string;
} {
  const avail: Availability = JSON.parse(json);
  const dayNames = ["日", "月", "火", "水", "木", "金", "土"];

  if (avail.strategy === "simple") {
    const hours = Array.isArray(avail.hours) ? avail.hours : [avail.hours];
    const hoursStr = hours.map((h) => `${h.start}-${h.end}`).join(",");
    const daysStr = avail.days
      ? avail.days.map((d) => dayNames[d]).join(",")
      : "全日";
    return { hoursStr, daysStr };
  }

  // detailed
  const parts: string[] = [];
  for (let i = 0; i < 7; i++) {
    const key = DAY_KEYS[i];
    const ranges = avail.schedule[key];
    if (ranges && ranges.length > 0) {
      const rangeStr = ranges.map((r) => `${r.start}-${r.end}`).join(",");
      parts.push(`${dayNames[i]}:${rangeStr}`);
    }
  }
  return {
    hoursStr: parts.length > 0 ? parts.join(" ") : "-",
    daysStr: "曜日別",
  };
}

export function createResourceCommand(container: Container): Command {
  const cmd = new Command("resource").description(
    "リソース管理（従業員・席など）",
  );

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
    .option(
      "--schedule <schedule>",
      '曜日別スケジュール (例: "mon=09:00-18:00;tue=09:00-12:00,13:00-17:00")',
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
          schedule?: string;
          group?: string;
          capacity: string;
        },
      ) => {
        let availability: string | null = null;

        if (opts.schedule) {
          // detailed strategy
          availability = JSON.stringify(parseScheduleOption(opts.schedule));
        } else if (opts.hours) {
          // simple strategy
          const ranges = parseTimeRanges(opts.hours);
          const simple: SimpleAvailability = {
            strategy: "simple",
            hours: ranges.length === 1 ? ranges[0] : ranges,
          };
          if (opts.days) {
            simple.days = opts.days.split(",").map(Number);
          }
          availability = JSON.stringify(simple);
        } else if (opts.days) {
          // days のみ指定 → simple strategy (hours 省略でデフォルト利用)
          const simple: SimpleAvailability = {
            strategy: "simple",
            hours: { start: "09:00", end: "18:00" },
            days: opts.days.split(",").map(Number),
          };
          availability = JSON.stringify(simple);
        }

        const result = container.addResource.execute({
          projectId: Number(opts.project),
          groupId: opts.group ? Number(opts.group) : null,
          name,
          type: opts.type,
          availability,
          capacity: Number(opts.capacity),
        });
        const capacityInfo =
          result.capacity > 1 ? `, 定員=${result.capacity}` : "";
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
      const resources = container.listResources.execute(Number(opts.project));
      if (resources.length === 0) {
        console.log("リソースはありません");
        return;
      }
      console.log("ID\t名前\t\t種類\t定員\t営業時間\t\t営業日");
      console.log("--\t----\t\t----\t----\t--------\t\t------");
      for (const r of resources) {
        if (!r.availability) {
          console.log(
            `${r.id}\t${r.name}\t\t${r.type}\t${r.capacity}\tデフォルト\t\t全日`,
          );
          continue;
        }
        const { hoursStr, daysStr } = formatAvailability(r.availability);
        console.log(
          `${r.id}\t${r.name}\t\t${r.type}\t${r.capacity}\t${hoursStr}\t\t${daysStr}`,
        );
      }
    });

  return cmd;
}

export function createResourceGroupCommand(container: Container): Command {
  const cmd = new Command("group").description("リソースグループ管理");

  cmd
    .command("create")
    .description("リソースグループを作成")
    .requiredOption("-p, --project <id>", "プロジェクトID")
    .argument("<name>", "グループ名")
    .option("-d, --description <desc>", "説明")
    .action(
      (name: string, opts: { project: string; description?: string }) => {
        const result = container.createGroup.execute({
          projectId: Number(opts.project),
          name,
          description: opts.description,
        });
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
      const groups = container.listGroups.execute(Number(opts.project));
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
