import { getApiBaseUrl, request } from "./client";

export interface NetworkRecord {
  id: string;
  dataset_id: string;
  investigation_id: string;
  timestamp: string | null;
  src_ip: string;
  dst_ip: string;
  src_port: number | null;
  dst_port: number | null;
  protocol: string;
  length: number;
  info: string;
  dns_query: string;
  http_method: string;
  http_host: string;
  http_path: string;
  tls_sni: string;
  extra: Record<string, unknown>;
  created_at: string;
}

export interface NetworkDataset {
  id: string;
  investigation_id: string;
  filename: string;
  file_size: number;
  sha256: string;
  link_type: number;
  packet_count: number;
  started_at: string | null;
  ended_at: string | null;
  warnings: string[];
  status: string;
  created_at: string;
}

export interface NetworkListResponse {
  items: NetworkRecord[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface NetworkStats {
  total: number;
  by_protocol: Record<string, number>;
  top_sources: { value: string; count: number }[];
  top_destinations: { value: string; count: number }[];
  top_ports: { value: string; count: number }[];
  volume: { date: string; count: number }[];
  datasets: number;
}

export interface NetworkListParams {
  dataset_id?: string;
  investigation_id?: string;
  protocol?: string;
  src_ip?: string;
  dst_ip?: string;
  port?: number;
  search?: string;
  occurred_from?: string;
  occurred_to?: string;
  page?: number;
  page_size?: number;
}

export function toNetworkQuery(params: NetworkListParams): string {
  const query = new URLSearchParams();
  if (params.dataset_id) query.set("dataset_id", params.dataset_id);
  if (params.investigation_id) query.set("investigation_id", params.investigation_id);
  if (params.protocol) query.set("protocol", params.protocol);
  if (params.src_ip) query.set("src_ip", params.src_ip);
  if (params.dst_ip) query.set("dst_ip", params.dst_ip);
  if (params.port) query.set("port", String(params.port));
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.occurred_from) query.set("occurred_from", params.occurred_from);
  if (params.occurred_to) query.set("occurred_to", params.occurred_to);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));
  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

export const networkApi = {
  list: (params: NetworkListParams = {}) =>
    request<NetworkListResponse>(`/api/network${toNetworkQuery(params)}`),
  stats: (datasetId?: string, investigationId?: string) => {
    const query = new URLSearchParams();
    if (datasetId) query.set("dataset_id", datasetId);
    if (investigationId) query.set("investigation_id", investigationId);
    const serialised = query.toString();
    return request<NetworkStats>(`/api/network/stats${serialised ? `?${serialised}` : ""}`);
  },
  datasets: (investigationId?: string) => {
    const query = investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : "";
    return request<NetworkDataset[]>(`/api/network/datasets${query}`);
  },
  get: (id: string) => request<NetworkRecord>(`/api/network/${encodeURIComponent(id)}`),
  import: async (investigationId: string, file: File) => {
    const form = new FormData();
    form.append("investigation_id", investigationId);
    form.append("file", file, file.name);
    return request<NetworkDataset>("/api/network/import", {
      method: "POST",
      formData: form,
      timeoutMs: 180_000,
    });
  },
  convert: (id: string) =>
    request<unknown>(`/api/network/${encodeURIComponent(id)}/convert-to-event`, {
      method: "POST",
    }),
};

export function networkContentUrl(): string {
  return `${getApiBaseUrl()}/api/network`;
}
