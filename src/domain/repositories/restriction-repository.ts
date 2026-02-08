import type {
  Restriction,
  CreateRestrictionInput,
} from "../entities/restriction.js";

export interface IRestrictionRepository {
  create(input: CreateRestrictionInput): Restriction;
  findByProjectId(projectId: number): Restriction[];
  delete(id: number): void;
}
