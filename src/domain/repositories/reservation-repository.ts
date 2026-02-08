import type {
  Reservation,
  CreateReservationInput,
} from "../entities/reservation.js";

export interface IReservationRepository {
  create(input: CreateReservationInput): Reservation;
  findByProjectId(projectId: number): Reservation[];
  findById(id: number): Reservation | undefined;
  findConfirmedByDate(projectId: number, date: string): Reservation[];
  updateStatus(id: number, status: string): void;
}
