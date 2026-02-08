import type { IProjectRepository } from "../domain/repositories/project-repository.js";
import type {
  IResourceRepository,
  IResourceGroupRepository,
} from "../domain/repositories/resource-repository.js";
import type { IRestrictionRepository } from "../domain/repositories/restriction-repository.js";
import type { Project } from "../domain/entities/project.js";
import type { ProjectConfig } from "../types/project-config.js";

export class CreateProjectUseCase {
  constructor(private projectRepo: IProjectRepository) {}

  execute(input: {
    name: string;
    description?: string;
    businessHours?: string | null;
  }): Project {
    return this.projectRepo.create({
      name: input.name,
      description: input.description ?? null,
      businessHours: input.businessHours ?? null,
    });
  }
}

export class ListProjectsUseCase {
  constructor(private projectRepo: IProjectRepository) {}

  execute(): Project[] {
    return this.projectRepo.findAll();
  }
}

export class ShowProjectUseCase {
  constructor(private projectRepo: IProjectRepository) {}

  execute(id: number): Project | undefined {
    return this.projectRepo.findById(id);
  }
}

export class ImportProjectUseCase {
  constructor(
    private projectRepo: IProjectRepository,
    private resourceGroupRepo: IResourceGroupRepository,
    private resourceRepo: IResourceRepository,
    private restrictionRepo: IRestrictionRepository,
  ) {}

  execute(config: ProjectConfig): {
    project: Project;
    logs: string[];
  } {
    const logs: string[] = [];

    const project = this.projectRepo.create({
      name: config.name,
      description: config.description ?? null,
      businessHours: config.businessHours
        ? JSON.stringify(config.businessHours)
        : null,
    });
    logs.push(
      `プロジェクトを作成しました: ID=${project.id}, 名前=${project.name}`,
    );

    if (config.resourceGroups) {
      for (const groupConfig of config.resourceGroups) {
        const group = this.resourceGroupRepo.create({
          projectId: project.id,
          name: groupConfig.name,
          description: groupConfig.description ?? null,
        });
        logs.push(`  グループを作成: ID=${group.id}, 名前=${group.name}`);

        if (groupConfig.resources) {
          for (const resConfig of groupConfig.resources) {
            const resource = this.resourceRepo.create({
              projectId: project.id,
              groupId: group.id,
              name: resConfig.name,
              type: resConfig.type,
              availableHours: resConfig.availableHours
                ? JSON.stringify(resConfig.availableHours)
                : null,
              availableDays: resConfig.availableDays
                ? JSON.stringify(resConfig.availableDays)
                : null,
              capacity: resConfig.capacity ?? 1,
            });
            logs.push(
              `    リソースを追加: ID=${resource.id}, 名前=${resource.name}, 種類=${resource.type}`,
            );
          }
        }
      }
    }

    if (config.resources) {
      for (const resConfig of config.resources) {
        const resource = this.resourceRepo.create({
          projectId: project.id,
          groupId: null,
          name: resConfig.name,
          type: resConfig.type,
          availableHours: resConfig.availableHours
            ? JSON.stringify(resConfig.availableHours)
            : null,
          availableDays: resConfig.availableDays
            ? JSON.stringify(resConfig.availableDays)
            : null,
          capacity: resConfig.capacity ?? 1,
        });
        logs.push(
          `  リソースを追加: ID=${resource.id}, 名前=${resource.name}, 種類=${resource.type}`,
        );
      }
    }

    if (config.restrictions) {
      for (const restConfig of config.restrictions) {
        const restriction = this.restrictionRepo.create({
          projectId: project.id,
          name: restConfig.name,
          expression: restConfig.expression,
          type: restConfig.type ?? "deny",
          combineMode: restConfig.combineMode ?? "and",
          priority: restConfig.priority ?? 0,
          validFrom: restConfig.validFrom ?? null,
          validUntil: restConfig.validUntil ?? null,
          recurrence: restConfig.recurrence
            ? JSON.stringify(restConfig.recurrence)
            : null,
        });
        logs.push(
          `  制約を追加: ID=${restriction.id}, 名前=${restriction.name}, CEL="${restriction.expression}"`,
        );
      }
    }

    logs.push(
      `\nインポート完了！プロジェクト「${project.name}」(ID=${project.id}) を作成しました。`,
    );

    return { project, logs };
  }
}
