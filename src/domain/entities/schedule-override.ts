export interface ScheduleOverride {
  id: number;
  resourceId: number;
  date: string;
  available: boolean;
  availableHours: string | null;
  createdAt: string;
}

export interface CreateScheduleOverrideInput {
  resourceId: number;
  date: string;
  available: boolean;
  availableHours?: string | null;
}
