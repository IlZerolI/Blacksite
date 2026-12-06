import { getApiBaseUrl, request, type ApiError } from "./client";
import type { SortOrder } from "./investigations";

export type EvidenceType =
  | "document"
  | "image"
  | "text"
  | "log"
  | "network"
  | "archive"
  | "other";

export type EvidenceStatus = "collected" | "reviewed" | "disputed" | "excluded";
export type IntegrityStatus = "unverified" | "verified" | "modified" | "missing";
export type EvidenceSortField = "imported_at" | "created_at" | "title" | "file_size";

export interface EvidenceInvestigation {
  id: string;
  title: string;
}

export interface EvidenceRecord {
  id: string;
  investigation_id: string;
  investigation: EvidenceInvestigation;
  title: string;
  description: string;
  evidence_type: EvidenceType;
  status: EvidenceStatus;
  original_filename: string;
  file_size: number;
  mime_type: string;
  detected_type: string;
  sha256: string;
  source: string;
  notes: string;
  tags: string[];
  metadata: Record<string, unknown>;
  imported_at: string;
  created_at: string;
  updated_at: string;
  integrity_status: IntegrityStatus;
  last_verified_at: string | null;
  duplicate_of_id: string | null;
  preview_kind: "text" | "image" | null;
}

export interface EvidenceListResponse {
  items: EvidenceRecord[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface EvidenceTagCount {
  tag: string;
  count: number;
}

export interface EvidenceStats {
  total: number;
  total_bytes: number;
  recent_7_days: number;
  duplicates: number;
  by_type: Partial<Record<EvidenceType, number>>;
  by_integrity: Partial<Record<IntegrityStatus, number>>;
  top_tags: EvidenceTagCount[];
}

export interface EvidenceVerification {
  id: string;
  integrity_status: IntegrityStatus;
  expected_sha256: string;
  actual_sha256: string | null;
  expected_size: number;
  actual_size: number | null;
  size_matches: boolean;
  hash_matches: boolean;
  verified_at: string;
  limitation: string;
}

export interface EvidenceListParams {
  investigation_id?: string;
  search?: string;
  evidence_type?: EvidenceType | "";
  status?: EvidenceStatus | "";
  integrity?: IntegrityStatus | "";
  tags?: string[];
  imported_from?: string;
  imported_to?: string;
  sort?: EvidenceSortField;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

export interface EvidenceUploadInput {
  file: File;
  title?: string;
  description?: string;
  evidence_type?: EvidenceType | "";
  source?: string;
  notes?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

interface CallOptions {
  signal?: AbortSignal;
}

export function toEvidenceQuery(params: EvidenceListParams): string {
  const query = new URLSearchParams();

  if (params.investigation_id) query.set("investigation_id", params.investigation_id);
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.evidence_type) query.set("evidence_type", params.evidence_type);
  if (params.status) query.set("status", params.status);
  if (params.integrity) query.set("integrity", params.integrity);
  for (const tag of params.tags ?? []) {
    if (tag.trim()) query.append("tag", tag.trim());
  }
  if (params.imported_from) query.set("imported_from", params.imported_from);
  if (params.imported_to) query.set("imported_to", params.imported_to);
  if (params.sort) query.set("sort", params.sort);
  if (params.order) query.set("order", params.order);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));

  const serialised = query.toString();
  return serialised ? `?${serialised}` : "";
}

function evidencePath(id: string, suffix = ""): string {
  return `/api/evidence/${encodeURIComponent(id)}${suffix}`;
}

export const evidenceApi = {
  list: (params: EvidenceListParams = {}, options: CallOptions = {}) =>
    request<EvidenceListResponse>(`/api/evidence${toEvidenceQuery(params)}`, {
      signal: options.signal,
    }),

  stats: (investigationId?: string, options: CallOptions = {}) => {
    const query = investigationId
      ? `?investigation_id=${encodeURIComponent(investigationId)}`
      : "";
    return request<EvidenceStats>(`/api/evidence/stats${query}`, {
      signal: options.signal,
    });
  },

  get: (id: string, options: CallOptions = {}) =>
    request<EvidenceRecord>(evidencePath(id), { signal: options.signal }),

  upload: async (investigationId: string, input: EvidenceUploadInput) => {
    const form = new FormData();
    form.append("file", input.file, input.file.name);
    if (input.title?.trim()) form.append("title", input.title.trim());
    if (input.description?.trim()) form.append("description", input.description.trim());
    if (input.evidence_type) form.append("evidence_type", input.evidence_type);
    if (input.source?.trim()) form.append("source", input.source.trim());
    if (input.notes?.trim()) form.append("notes", input.notes.trim());
    if (input.tags && input.tags.length > 0) {
      form.append("tags", input.tags.join(","));
    }
    if (input.metadata && Object.keys(input.metadata).length > 0) {
      form.append("metadata", JSON.stringify(input.metadata));
    }

    return request<EvidenceRecord>(
      `/api/investigations/${encodeURIComponent(investigationId)}/evidence`,
      { method: "POST", formData: form, timeoutMs: 120_000 },
    );
  },

  verify: (id: string) =>
    request<EvidenceVerification>(evidencePath(id, "/verify"), { method: "POST" }),

  remove: (id: string) => request<null>(evidencePath(id), { method: "DELETE" }),
};

/** Safe inline preview URL. Never rendered as HTML. */
export function evidenceContentUrl(id: string): string {
  return `${getApiBaseUrl()}${evidencePath(id, "/content")}`;
}

/** Download URL for the stored original file. */
export function evidenceDownloadUrl(id: string): string {
  return `${getApiBaseUrl()}${evidencePath(id, "/download")}`;
}

export type { ApiError };
