import type {
  Resource,
  CreateResourceInput,
  ResourceGroup,
  CreateResourceGroupInput,
} from "../entities/resource.js";

export interface IResourceRepository {
  create(input: CreateResourceInput): Resource;
  findByProjectId(projectId: number): Resource[];
  findById(id: number): Resource | undefined;
}

export interface IResourceGroupRepository {
  create(input: CreateResourceGroupInput): ResourceGroup;
  findByProjectId(projectId: number): ResourceGroup[];
  findById(id: number): ResourceGroup | undefined;
}
