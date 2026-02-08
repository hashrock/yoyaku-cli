import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../database/schema.js";
import type { IProjectRepository } from "../../domain/repositories/project-repository.js";
import type { Project, CreateProjectInput } from "../../domain/entities/project.js";

export class DrizzleProjectRepository implements IProjectRepository {
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateProjectInput): Project {
    return this.db
      .insert(schema.projects)
      .values({
        name: input.name,
        description: input.description ?? null,
        businessHours: input.businessHours ?? null,
      })
      .returning()
      .get();
  }

  findAll(): Project[] {
    return this.db.select().from(schema.projects).all();
  }

  findById(id: number): Project | undefined {
    return this.db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id))
      .get();
  }
}
