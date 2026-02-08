import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../database/schema.js";
import type {
  IResourceRepository,
  IResourceGroupRepository,
} from "../../domain/repositories/resource-repository.js";
import type {
  Resource,
  CreateResourceInput,
  ResourceGroup,
  CreateResourceGroupInput,
} from "../../domain/entities/resource.js";

export class DrizzleResourceRepository implements IResourceRepository {
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateResourceInput): Resource {
    return this.db
      .insert(schema.resources)
      .values({
        projectId: input.projectId,
        groupId: input.groupId ?? null,
        name: input.name,
        type: input.type,
        availableHours: input.availableHours ?? null,
        availableDays: input.availableDays ?? null,
        capacity: input.capacity ?? 1,
      })
      .returning()
      .get();
  }

  findByProjectId(projectId: number): Resource[] {
    return this.db
      .select()
      .from(schema.resources)
      .where(eq(schema.resources.projectId, projectId))
      .all();
  }

  findById(id: number): Resource | undefined {
    return this.db
      .select()
      .from(schema.resources)
      .where(eq(schema.resources.id, id))
      .get();
  }
}

export class DrizzleResourceGroupRepository
  implements IResourceGroupRepository
{
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateResourceGroupInput): ResourceGroup {
    return this.db
      .insert(schema.resourceGroups)
      .values({
        projectId: input.projectId,
        name: input.name,
        description: input.description ?? null,
      })
      .returning()
      .get();
  }

  findByProjectId(projectId: number): ResourceGroup[] {
    return this.db
      .select()
      .from(schema.resourceGroups)
      .where(eq(schema.resourceGroups.projectId, projectId))
      .all();
  }

  findById(id: number): ResourceGroup | undefined {
    return this.db
      .select()
      .from(schema.resourceGroups)
      .where(eq(schema.resourceGroups.id, id))
      .get();
  }
}
