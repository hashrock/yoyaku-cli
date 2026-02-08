import type { Project, CreateProjectInput } from "../entities/project.js";

export interface IProjectRepository {
  create(input: CreateProjectInput): Project;
  findAll(): Project[];
  findById(id: number): Project | undefined;
}
