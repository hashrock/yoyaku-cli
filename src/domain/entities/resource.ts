export interface Resource {
  id: number;
  projectId: number;
  groupId: number | null;
  name: string;
  type: string;
  availableHours: string | null;
  availableDays: string | null;
  capacity: number;
  createdAt: string;
}

export interface CreateResourceInput {
  projectId: number;
  groupId?: number | null;
  name: string;
  type: string;
  availableHours?: string | null;
  availableDays?: string | null;
  capacity?: number;
}

export interface ResourceGroup {
  id: number;
  projectId: number;
  name: string;
  description: string | null;
}

export interface CreateResourceGroupInput {
  projectId: number;
  name: string;
  description?: string | null;
}
