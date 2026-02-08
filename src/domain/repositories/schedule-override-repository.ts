import type {
  ScheduleOverride,
  CreateScheduleOverrideInput,
} from "../entities/schedule-override.js";

export interface IScheduleOverrideRepository {
  create(input: CreateScheduleOverrideInput): ScheduleOverride;
  findByResourceId(resourceId: number): ScheduleOverride[];
  findByDate(date: string): ScheduleOverride[];
  delete(id: number): void;
}
