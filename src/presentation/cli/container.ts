import { initializeDb } from "../../infrastructure/database/connection.js";
import { DrizzleProjectRepository } from "../../infrastructure/repositories/drizzle-project-repository.js";
import {
  DrizzleResourceRepository,
  DrizzleResourceGroupRepository,
} from "../../infrastructure/repositories/drizzle-resource-repository.js";
import { DrizzleReservationRepository } from "../../infrastructure/repositories/drizzle-reservation-repository.js";
import { DrizzleRestrictionRepository } from "../../infrastructure/repositories/drizzle-restriction-repository.js";
import { DrizzleScheduleOverrideRepository } from "../../infrastructure/repositories/drizzle-schedule-override-repository.js";

import {
  CreateProjectUseCase,
  ListProjectsUseCase,
  ShowProjectUseCase,
  ImportProjectUseCase,
} from "../../use-cases/project-use-cases.js";
import {
  AddResourceUseCase,
  ListResourcesUseCase,
  CreateGroupUseCase,
  ListGroupsUseCase,
} from "../../use-cases/resource-use-cases.js";
import {
  CreateReservationUseCase,
  ListReservationsUseCase,
  GetAvailableSlotsUseCase,
  ApproveReservationUseCase,
  RejectReservationUseCase,
} from "../../use-cases/reservation-use-cases.js";
import {
  AddRestrictionUseCase,
  ListRestrictionsUseCase,
  RemoveRestrictionUseCase,
} from "../../use-cases/restriction-use-cases.js";
import {
  AddScheduleOverrideUseCase,
  ListScheduleOverridesUseCase,
  RemoveScheduleOverrideUseCase,
} from "../../use-cases/schedule-use-cases.js";

export interface Container {
  createProject: CreateProjectUseCase;
  listProjects: ListProjectsUseCase;
  showProject: ShowProjectUseCase;
  importProject: ImportProjectUseCase;
  addResource: AddResourceUseCase;
  listResources: ListResourcesUseCase;
  createGroup: CreateGroupUseCase;
  listGroups: ListGroupsUseCase;
  createReservation: CreateReservationUseCase;
  listReservations: ListReservationsUseCase;
  getAvailableSlots: GetAvailableSlotsUseCase;
  approveReservation: ApproveReservationUseCase;
  rejectReservation: RejectReservationUseCase;
  addRestriction: AddRestrictionUseCase;
  listRestrictions: ListRestrictionsUseCase;
  removeRestriction: RemoveRestrictionUseCase;
  addScheduleOverride: AddScheduleOverrideUseCase;
  listScheduleOverrides: ListScheduleOverridesUseCase;
  removeScheduleOverride: RemoveScheduleOverrideUseCase;
}

export function createContainer(): Container {
  const db = initializeDb();

  // Repositories
  const projectRepo = new DrizzleProjectRepository(db);
  const resourceRepo = new DrizzleResourceRepository(db);
  const resourceGroupRepo = new DrizzleResourceGroupRepository(db);
  const reservationRepo = new DrizzleReservationRepository(db);
  const restrictionRepo = new DrizzleRestrictionRepository(db);
  const scheduleOverrideRepo = new DrizzleScheduleOverrideRepository(db);

  // Use Cases
  return {
    createProject: new CreateProjectUseCase(projectRepo),
    listProjects: new ListProjectsUseCase(projectRepo),
    showProject: new ShowProjectUseCase(projectRepo),
    importProject: new ImportProjectUseCase(
      projectRepo,
      resourceGroupRepo,
      resourceRepo,
      restrictionRepo,
    ),
    addResource: new AddResourceUseCase(resourceRepo),
    listResources: new ListResourcesUseCase(resourceRepo),
    createGroup: new CreateGroupUseCase(resourceGroupRepo),
    listGroups: new ListGroupsUseCase(resourceGroupRepo),
    createReservation: new CreateReservationUseCase(
      projectRepo,
      resourceRepo,
      reservationRepo,
    ),
    listReservations: new ListReservationsUseCase(reservationRepo),
    getAvailableSlots: new GetAvailableSlotsUseCase(
      projectRepo,
      resourceRepo,
      resourceGroupRepo,
      reservationRepo,
      restrictionRepo,
      scheduleOverrideRepo,
    ),
    approveReservation: new ApproveReservationUseCase(
      reservationRepo,
      resourceRepo,
    ),
    rejectReservation: new RejectReservationUseCase(reservationRepo),
    addRestriction: new AddRestrictionUseCase(restrictionRepo),
    listRestrictions: new ListRestrictionsUseCase(restrictionRepo),
    removeRestriction: new RemoveRestrictionUseCase(restrictionRepo),
    addScheduleOverride: new AddScheduleOverrideUseCase(scheduleOverrideRepo),
    listScheduleOverrides: new ListScheduleOverridesUseCase(
      scheduleOverrideRepo,
    ),
    removeScheduleOverride: new RemoveScheduleOverrideUseCase(
      scheduleOverrideRepo,
    ),
  };
}
