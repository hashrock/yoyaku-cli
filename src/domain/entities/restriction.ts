export interface Restriction {
  id: number;
  projectId: number;
  name: string;
  expression: string;
  type: string;
  combineMode: string;
  priority: number;
  validFrom: string | null;
  validUntil: string | null;
  recurrence: string | null;
  createdAt: string;
}

export interface CreateRestrictionInput {
  projectId: number;
  name: string;
  expression: string;
  type?: string;
  combineMode?: string;
  priority?: number;
  validFrom?: string | null;
  validUntil?: string | null;
  recurrence?: string | null;
}
