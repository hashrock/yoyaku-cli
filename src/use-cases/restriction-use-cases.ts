import type { IRestrictionRepository } from "../domain/repositories/restriction-repository.js";
import type { Restriction } from "../domain/entities/restriction.js";

export class AddRestrictionUseCase {
  constructor(private restrictionRepo: IRestrictionRepository) {}

  execute(input: {
    projectId: number;
    name: string;
    expression: string;
    type?: string;
    combineMode?: string;
    priority?: number;
    validFrom?: string | null;
    validUntil?: string | null;
    recurrence?: string | null;
  }): Restriction {
    return this.restrictionRepo.create({
      projectId: input.projectId,
      name: input.name,
      expression: input.expression,
      type: input.type ?? "deny",
      combineMode: input.combineMode ?? "and",
      priority: input.priority ?? 0,
      validFrom: input.validFrom ?? null,
      validUntil: input.validUntil ?? null,
      recurrence: input.recurrence ?? null,
    });
  }
}

export class ListRestrictionsUseCase {
  constructor(private restrictionRepo: IRestrictionRepository) {}

  execute(projectId: number): Restriction[] {
    return this.restrictionRepo.findByProjectId(projectId);
  }
}

export class RemoveRestrictionUseCase {
  constructor(private restrictionRepo: IRestrictionRepository) {}

  execute(id: number): void {
    this.restrictionRepo.delete(id);
  }
}
