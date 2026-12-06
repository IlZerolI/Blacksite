import type { BadgeTone } from "../../components/ui/Badge";
import type {
  InvestigationPriority,
  InvestigationStatus,
  SortOrder,
  InvestigationSortField,
} from "../../lib/api/investigations";

interface StatusMeta {
  label: string;
  tone: BadgeTone;
  description: string;
}

export const STATUS_META: Record<InvestigationStatus, StatusMeta> = {
  open: {
    label: "Open",
    tone: "info",
    description: "Case registered, work has not started.",
  },
  active: {
    label: "Active",
    tone: "ok",
    description: "Investigation in progress.",
  },
  paused: {
    label: "Paused",
    tone: "warn",
    description: "Work suspended pending information.",
  },
  closed: {
    label: "Closed",
    tone: "neutral",
    description: "Investigation concluded. Reopen to `open` to resume.",
  },
};

export const PRIORITY_META: Record<InvestigationPriority, { label: string; tone: BadgeTone }> = {
  low: { label: "Low", tone: "neutral" },
  medium: { label: "Medium", tone: "info" },
  high: { label: "High", tone: "warn" },
  critical: { label: "Critical", tone: "danger" },
};

export const STATUS_ORDER: InvestigationStatus[] = ["open", "active", "paused", "closed"];
export const PRIORITY_ORDER: InvestigationPriority[] = [
  "low",
  "medium",
  "high",
  "critical",
];

/** Mirrors the backend transition rules so the form can guide valid edits. */
export const ALLOWED_STATUS_TRANSITIONS: Record<
  InvestigationStatus,
  InvestigationStatus[]
> = {
  open: ["open", "active", "paused", "closed"],
  active: ["open", "active", "paused", "closed"],
  paused: ["open", "active", "paused", "closed"],
  closed: ["closed", "open"],
};

export function allowedStatusesFor(status: InvestigationStatus): InvestigationStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[status];
}

export type SortKey = "updated_desc" | "created_desc" | "priority_desc" | "title_asc";

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "updated_desc", label: "Last updated" },
  { value: "created_desc", label: "Newest created" },
  { value: "priority_desc", label: "Priority" },
  { value: "title_asc", label: "Title A–Z" },
];

export function resolveSort(key: SortKey): {
  sort: InvestigationSortField;
  order: SortOrder;
} {
  switch (key) {
    case "created_desc":
      return { sort: "created_at", order: "desc" };
    case "priority_desc":
      return { sort: "priority", order: "desc" };
    case "title_asc":
      return { sort: "title", order: "asc" };
    default:
      return { sort: "updated_at", order: "desc" };
  }
}

export const PAGE_SIZE = 20;
