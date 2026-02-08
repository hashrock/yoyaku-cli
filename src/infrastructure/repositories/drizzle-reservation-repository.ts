import { eq, and } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "../database/schema.js";
import type { IReservationRepository } from "../../domain/repositories/reservation-repository.js";
import type {
  Reservation,
  CreateReservationInput,
} from "../../domain/entities/reservation.js";

export class DrizzleReservationRepository implements IReservationRepository {
  constructor(private db: BetterSQLite3Database<typeof schema>) {}

  create(input: CreateReservationInput): Reservation {
    return this.db
      .insert(schema.reservations)
      .values({
        projectId: input.projectId,
        resourceId: input.resourceId ?? null,
        email: input.email,
        startTime: input.startTime,
        endTime: input.endTime,
        date: input.date,
        status: input.status ?? "confirmed",
      })
      .returning()
      .get();
  }

  findByProjectId(projectId: number): Reservation[] {
    return this.db
      .select()
      .from(schema.reservations)
      .where(eq(schema.reservations.projectId, projectId))
      .all();
  }

  findById(id: number): Reservation | undefined {
    return this.db
      .select()
      .from(schema.reservations)
      .where(eq(schema.reservations.id, id))
      .get();
  }

  findConfirmedByDate(projectId: number, date: string): Reservation[] {
    return this.db
      .select()
      .from(schema.reservations)
      .where(
        and(
          eq(schema.reservations.projectId, projectId),
          eq(schema.reservations.date, date),
          eq(schema.reservations.status, "confirmed"),
        ),
      )
      .all();
  }

  updateStatus(id: number, status: string): void {
    this.db
      .update(schema.reservations)
      .set({ status })
      .where(eq(schema.reservations.id, id))
      .run();
  }
}
