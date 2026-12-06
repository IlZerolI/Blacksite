import type { BadgeTone } from "../../components/ui/Badge";
import type {
  EventCategory,
  EventConfidence,
  EventSeverity,
  EventSortField,
  EventSourceType,
} from "../../lib/api/events";
import type { SortOrder } from "../../lib/api/investigations";

export const CATEGORY_ORDER: EventCategory[] = [
  "general",
  "digital",
  "network",
  "system",
  "communication",
  "financial",
  "location",
  "document",
  "other",
];

export const CATEGORY_META: Record<EventCategory, { label: string; tone: BadgeTone }> = {
  general: { label: "General", tone: "neutral" },
  digital: { label: "Digital", tone: "info" },
  network: { label: "Network", tone: "accent" },
  system: { label: "System", tone: "neutral" },
  communication: { label: "Communication", tone: "info" },
  financial: { label: "Financial", tone: "warn" },
  location: { label: "Location", tone: "ok" },
  document: { label: "Document", tone: "neutral" },
  other: { label: "Other", tone: "neutral" },
};

export const SEVERITY_ORDER: EventSeverity[] = [
  "informational",
  "low",
  "medium",
  "high",
  "critical",
];

export const SEVERITY_META: Record<EventSeverity, { label: string; short: string; tone: BadgeTone }> =
  {
    informational: { label: "Informational", short: "INFO", tone: "neutral" },
    low: { label: "Low", short: "LOW", tone: "info" },
    medium: { label: "Medium", short: "MED", tone: "warn" },
    high: { label: "High", short: "HIGH", tone: "danger" },
    critical: { label: "Critical", short: "CRIT", tone: "accent" },
  };

export const CONFIDENCE_ORDER: EventConfidence[] = [
  "unverified",
  "low",
  "medium",
  "high",
  "confirmed",
];

export const CONFIDENCE_META: Record<
  EventConfidence,
  { label: string; tone: BadgeTone; description: string }
> = {
  unverified: {
    label: "Unverified",
    tone: "neutral",
    description: "Recorded but not yet corroborated.",
  },
  low: { label: "Low", tone: "info", description: "Single weak indicator." },
  medium: { label: "Medium", tone: "info", description: "Partially supported." },
  high: { label: "High", tone: "ok", description: "Supported by reliable records." },
  confirmed: {
    label: "Confirmed",
    tone: "accent",
    description: "Corroborated by independent sources.",
  },
};

export const SOURCE_ORDER: EventSourceType[] = ["manual", "imported", "other"];

export const SOURCE_META: Record<EventSourceType, { label: string; description: string }> = {
  manual: { label: "Manual", description: "Recorded by an analyst." },
  imported: {
    label: "Imported",
    description: "Imported from a documented external record; stored as metadata only.",
  },
  other: { label: "Other", description: "Another documented source." },
};

export const EVENT_TYPE_SUGGESTIONS = [
  "general",
  "authentication",
  "process execution",
  "file activity",
  "network connection",
  "email",
  "message",
  "transaction",
  "physical presence",
  "document transfer",
  "system change",
];

export type EventSortKey =
  | "occurred_desc"
  | "occurred_asc"
  | "updated_desc"
  | "created_desc"
  | "severity_desc";

export const SORT_OPTIONS: { value: EventSortKey; label: string }[] = [
  { value: "occurred_desc", label: "Event time — newest" },
  { value: "occurred_asc", label: "Event time — oldest" },
  { value: "severity_desc", label: "Severity" },
  { value: "updated_desc", label: "Last updated" },
  { value: "created_desc", label: "Newest recorded" },
];

export function resolveSort(key: EventSortKey): { sort: EventSortField; order: SortOrder } {
  switch (key) {
    case "occurred_asc":
      return { sort: "occurred_at", order: "asc" };
    case "severity_desc":
      return { sort: "severity", order: "desc" };
    case "updated_desc":
      return { sort: "updated_at", order: "desc" };
    case "created_desc":
      return { sort: "created_at", order: "desc" };
    default:
      return { sort: "occurred_at", order: "desc" };
  }
}

export const PAGE_SIZE = 25;
