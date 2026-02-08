import type { IScheduleOverrideRepository } from "../domain/repositories/schedule-override-repository.js";
import type { ScheduleOverride } from "../domain/entities/schedule-override.js";

export class AddScheduleOverrideUseCase {
  constructor(private scheduleOverrideRepo: IScheduleOverrideRepository) {}

  execute(input: {
    resourceId: number;
    date: string;
    available: boolean;
    availableHours?: string | null;
  }): ScheduleOverride {
    return this.scheduleOverrideRepo.create({
      resourceId: input.resourceId,
      date: input.date,
      available: input.available,
      availableHours: input.availableHours ?? null,
    });
  }
}

export class ListScheduleOverridesUseCase {
  constructor(private scheduleOverrideRepo: IScheduleOverrideRepository) {}

  execute(resourceId: number): ScheduleOverride[] {
    return this.scheduleOverrideRepo.findByResourceId(resourceId);
  }
}

export class RemoveScheduleOverrideUseCase {
  constructor(private scheduleOverrideRepo: IScheduleOverrideRepository) {}

  execute(id: number): void {
    this.scheduleOverrideRepo.delete(id);
  }
}
