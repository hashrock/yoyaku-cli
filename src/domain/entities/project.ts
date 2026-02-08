export interface Project {
  id: number;
  name: string;
  description: string | null;
  businessHours: string | null;
  createdAt: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string | null;
  businessHours?: string | null;
}
