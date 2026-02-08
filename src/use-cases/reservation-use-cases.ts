import type { IProjectRepository } from "../domain/repositories/project-repository.js";
import type { IResourceRepository, IResourceGroupRepository } from "../domain/repositories/resource-repository.js";
import type { IReservationRepository } from "../domain/repositories/reservation-repository.js";
import type { IRestrictionRepository } from "../domain/repositories/restriction-repository.js";
import type { IScheduleOverrideRepository } from "../domain/repositories/schedule-override-repository.js";
import type { Reservation } from "../domain/entities/reservation.js";
import {
  calculateAvailableSlots,
  type AvailableSlot,
} from "../domain/services/availability-service.js";

export class CreateReservationUseCase {
  constructor(
    private projectRepo: IProjectRepository,
    private resourceRepo: IResourceRepository,
    private reservationRepo: IReservationRepository,
  ) {}

  execute(input: {
    projectId: number;
    email: string;
    startTime: string;
    endTime: string;
    date: string;
    resourceId?: number | null;
    pending?: boolean;
  }): Reservation {
    const project = this.projectRepo.findById(input.projectId);
    if (!project) {
      throw new Error(`プロジェクトが見つかりません: ID=${input.projectId}`);
    }

    const timeRegex = /^\d{1,2}:\d{2}$/;
    if (!timeRegex.test(input.startTime) || !timeRegex.test(input.endTime)) {
      throw new Error("時刻はHH:MM形式で指定してください");
    }

    const existingReservations = this.reservationRepo.findConfirmedByDate(
      input.projectId,
      input.date,
    );

    const startMinutes =
      Number(input.startTime.split(":")[0]) * 60 +
      Number(input.startTime.split(":")[1]);
    const endMinutes =
      Number(input.endTime.split(":")[0]) * 60 +
      Number(input.endTime.split(":")[1]);

    const resourceId = input.resourceId ?? null;

    let capacity = 1;
    if (resourceId !== null) {
      const resource = this.resourceRepo.findById(resourceId);
      if (resource) {
        capacity = resource.capacity;
      }
    }

    const overlappingCount = existingReservations.filter((r) => {
      if (resourceId !== null && r.resourceId !== resourceId) return false;
      const rStart =
        Number(r.startTime.split(":")[0]) * 60 +
        Number(r.startTime.split(":")[1]);
      const rEnd =
        Number(r.endTime.split(":")[0]) * 60 +
        Number(r.endTime.split(":")[1]);
      return startMinutes < rEnd && endMinutes > rStart;
    }).length;

    if (overlappingCount >= capacity) {
      throw new Error("指定された時間帯は予約が埋まっています");
    }

    const status = input.pending ? "pending" : "confirmed";

    return this.reservationRepo.create({
      projectId: input.projectId,
      resourceId,
      email: input.email,
      startTime: input.startTime,
      endTime: input.endTime,
      date: input.date,
      status,
    });
  }
}

export class ListReservationsUseCase {
  constructor(private reservationRepo: IReservationRepository) {}

  execute(projectId: number, date?: string): Reservation[] {
    const reservations = this.reservationRepo.findByProjectId(projectId);
    if (date) {
      return reservations.filter((r) => r.date === date);
    }
    return reservations;
  }
}

export class GetAvailableSlotsUseCase {
  constructor(
    private projectRepo: IProjectRepository,
    private resourceRepo: IResourceRepository,
    private resourceGroupRepo: IResourceGroupRepository,
    private reservationRepo: IReservationRepository,
    private restrictionRepo: IRestrictionRepository,
    private scheduleOverrideRepo: IScheduleOverrideRepository,
  ) {}

  execute(
    projectId: number,
    date: string,
    durationMinutes: number = 60,
    slotIntervalMinutes: number = 30,
  ): AvailableSlot[] {
    const project = this.projectRepo.findById(projectId);
    const resources = this.resourceRepo.findByProjectId(projectId);
    const reservations = this.reservationRepo.findConfirmedByDate(
      projectId,
      date,
    );
    const restrictions = this.restrictionRepo.findByProjectId(projectId);
    const overrides = this.scheduleOverrideRepo.findByDate(date);
    const groups = this.resourceGroupRepo.findByProjectId(projectId);

    return calculateAvailableSlots(
      project,
      resources,
      reservations,
      restrictions,
      overrides,
      groups,
      date,
      durationMinutes,
      slotIntervalMinutes,
    );
  }
}

export class ApproveReservationUseCase {
  constructor(
    private reservationRepo: IReservationRepository,
    private resourceRepo: IResourceRepository,
  ) {}

  execute(id: number): Reservation {
    const reservation = this.reservationRepo.findById(id);
    if (!reservation) {
      throw new Error(`予約が見つかりません: ID=${id}`);
    }

    if (reservation.status !== "pending") {
      throw new Error(
        `この予約は仮予約ではありません（現在のステータス: ${reservation.status}）`,
      );
    }

    const existingReservations = this.reservationRepo.findConfirmedByDate(
      reservation.projectId,
      reservation.date,
    );

    const startMinutes =
      Number(reservation.startTime.split(":")[0]) * 60 +
      Number(reservation.startTime.split(":")[1]);
    const endMinutes =
      Number(reservation.endTime.split(":")[0]) * 60 +
      Number(reservation.endTime.split(":")[1]);

    let capacity = 1;
    if (reservation.resourceId !== null) {
      const resource = this.resourceRepo.findById(reservation.resourceId);
      if (resource) {
        capacity = resource.capacity;
      }
    }

    const overlappingCount = existingReservations.filter((r) => {
      if (
        reservation.resourceId !== null &&
        r.resourceId !== reservation.resourceId
      )
        return false;
      const rStart =
        Number(r.startTime.split(":")[0]) * 60 +
        Number(r.startTime.split(":")[1]);
      const rEnd =
        Number(r.endTime.split(":")[0]) * 60 +
        Number(r.endTime.split(":")[1]);
      return startMinutes < rEnd && endMinutes > rStart;
    }).length;

    if (overlappingCount >= capacity) {
      throw new Error(
        "この時間帯は既に予約が埋まっているため承認できません",
      );
    }

    this.reservationRepo.updateStatus(id, "confirmed");
    return reservation;
  }
}

export class RejectReservationUseCase {
  constructor(private reservationRepo: IReservationRepository) {}

  execute(id: number): Reservation {
    const reservation = this.reservationRepo.findById(id);
    if (!reservation) {
      throw new Error(`予約が見つかりません: ID=${id}`);
    }

    if (reservation.status !== "pending") {
      throw new Error(
        `この予約は仮予約ではありません（現在のステータス: ${reservation.status}）`,
      );
    }

    this.reservationRepo.updateStatus(id, "rejected");
    return reservation;
  }
}
