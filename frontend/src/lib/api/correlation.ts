import { request } from "./client";

export interface CorrelationNode {
  kind: string;
  id: string;
  label: string;
  occurred_at: string | null;
  severity: string | null;
}

export interface CorrelationLink {
  source_kind: string;
  source_id: string;
  target_kind: string;
  target_id: string;
  reason: string;
  score: number;
}

export interface CorrelationCluster {
  id: string;
  nodes: CorrelationNode[];
  links: CorrelationLink[];
  summary: string;
}

export interface CorrelationResponse {
  investigation_id: string | null;
  clusters: CorrelationCluster[];
  links: CorrelationLink[];
  total_nodes: number;
  total_links: number;
}

export const correlationApi = {
  run: (investigationId?: string) => {
    const query = investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : "";
    return request<CorrelationResponse>(`/api/correlation${query}`);
  },
};
