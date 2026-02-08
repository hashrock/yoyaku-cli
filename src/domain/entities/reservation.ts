export interface Reservation {
  id: number;
  projectId: number;
  resourceId: number | null;
  email: string;
  startTime: string;
  endTime: string;
  date: string;
  status: string;
  createdAt: string;
}

export interface CreateReservationInput {
  projectId: number;
  resourceId?: number | null;
  email: string;
  startTime: string;
  endTime: string;
  date: string;
  status?: string;
}
