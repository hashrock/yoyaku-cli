import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../database/schema.js";
import type { IRestrictionRepository } from "../../domain/repositories/restriction-repository.js";
import type {
  Restriction,
  CreateRestrictionInput,
} from "../../domain/entities/restriction.js";

export class DrizzleRestrictionRepository implements IRestrictionRepository {
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateRestrictionInput): Restriction {
    return this.db
      .insert(schema.restrictions)
      .values({
        projectId: input.projectId,
        name: input.name,
        expression: input.expression,
        type: input.type ?? "deny",
        combineMode: input.combineMode ?? "and",
        priority: input.priority ?? 0,
        validFrom: input.validFrom ?? null,
        validUntil: input.validUntil ?? null,
        recurrence: input.recurrence ?? null,
      })
      .returning()
      .get();
  }

  findByProjectId(projectId: number): Restriction[] {
    return this.db
      .select()
      .from(schema.restrictions)
      .where(eq(schema.restrictions.projectId, projectId))
      .all();
  }

  delete(id: number): void {
    this.db
      .delete(schema.restrictions)
      .where(eq(schema.restrictions.id, id))
      .run();
  }
}
