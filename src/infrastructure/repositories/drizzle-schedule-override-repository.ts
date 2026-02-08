import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../database/schema.js";
import type { IScheduleOverrideRepository } from "../../domain/repositories/schedule-override-repository.js";
import type {
  ScheduleOverride,
  CreateScheduleOverrideInput,
} from "../../domain/entities/schedule-override.js";

export class DrizzleScheduleOverrideRepository
  implements IScheduleOverrideRepository
{
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateScheduleOverrideInput): ScheduleOverride {
    return this.db
      .insert(schema.scheduleOverrides)
      .values({
        resourceId: input.resourceId,
        date: input.date,
        available: input.available,
        availableHours: input.availableHours ?? null,
      })
      .returning()
      .get();
  }

  findByResourceId(resourceId: number): ScheduleOverride[] {
    return this.db
      .select()
      .from(schema.scheduleOverrides)
      .where(eq(schema.scheduleOverrides.resourceId, resourceId))
      .all();
  }

  findByDate(date: string): ScheduleOverride[] {
    return this.db
      .select()
      .from(schema.scheduleOverrides)
      .where(eq(schema.scheduleOverrides.date, date))
      .all();
  }

  delete(id: number): void {
    this.db
      .delete(schema.scheduleOverrides)
      .where(eq(schema.scheduleOverrides.id, id))
      .run();
  }
}
