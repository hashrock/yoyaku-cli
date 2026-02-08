import type {
  IResourceRepository,
  IResourceGroupRepository,
} from "../domain/repositories/resource-repository.js";
import type {
  Resource,
  ResourceGroup,
} from "../domain/entities/resource.js";

export class AddResourceUseCase {
  constructor(private resourceRepo: IResourceRepository) {}

  execute(input: {
    projectId: number;
    groupId?: number | null;
    name: string;
    type: string;
    availableHours?: string | null;
    availableDays?: string | null;
    capacity?: number;
  }): Resource {
    return this.resourceRepo.create({
      projectId: input.projectId,
      groupId: input.groupId ?? null,
      name: input.name,
      type: input.type,
      availableHours: input.availableHours ?? null,
      availableDays: input.availableDays ?? null,
      capacity: input.capacity ?? 1,
    });
  }
}

export class ListResourcesUseCase {
  constructor(private resourceRepo: IResourceRepository) {}

  execute(projectId: number): Resource[] {
    return this.resourceRepo.findByProjectId(projectId);
  }
}

export class CreateGroupUseCase {
  constructor(private groupRepo: IResourceGroupRepository) {}

  execute(input: {
    projectId: number;
    name: string;
    description?: string;
  }): ResourceGroup {
    return this.groupRepo.create({
      projectId: input.projectId,
      name: input.name,
      description: input.description ?? null,
    });
  }
}

export class ListGroupsUseCase {
  constructor(private groupRepo: IResourceGroupRepository) {}

  execute(projectId: number): ResourceGroup[] {
    return this.groupRepo.findByProjectId(projectId);
  }
}
