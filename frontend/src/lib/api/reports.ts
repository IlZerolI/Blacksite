import { request } from "./client";

export interface ReportResponse {
  title: string;
  investigation_id: string | null;
  markdown: string;
  counts: Record<string, number>;
}

export const reportsApi = {
  generate: (investigationId?: string) => {
    const query = investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : "";
    return request<ReportResponse>(`/api/reports${query}`);
  },
};
