import type { BadgeTone } from "../../components/ui/Badge";
import type {
  EvidenceStatus,
  EvidenceType,
  IntegrityStatus,
} from "../../lib/api/evidence";

export const EVIDENCE_TYPE_ORDER: EvidenceType[] = [
  "document",
  "image",
  "text",
  "log",
  "network",
  "archive",
  "other",
];

export const EVIDENCE_TYPE_META: Record<
  EvidenceType,
  { label: string; tone: BadgeTone; description: string }
> = {
  document: {
    label: "Document",
    tone: "info",
    description: "PDF, office document or other paginated material.",
  },
  image: { label: "Image", tone: "accent", description: "PNG, JPEG, GIF or WebP image." },
  text: { label: "Text", tone: "neutral", description: "Plain text or structured text file." },
  log: { label: "Log", tone: "ok", description: "Application or system log export." },
  network: { label: "Network", tone: "warn", description: "Passive packet capture dataset." },
  archive: { label: "Archive", tone: "neutral", description: "Archive container; never auto-extracted." },
  other: { label: "Other", tone: "neutral", description: "Binary or unclassified evidence." },
};

export const EVIDENCE_STATUS_ORDER: EvidenceStatus[] = [
  "collected",
  "reviewed",
  "disputed",
  "excluded",
];

export const EVIDENCE_STATUS_META: Record<
  EvidenceStatus,
  { label: string; tone: BadgeTone }
> = {
  collected: { label: "Collected", tone: "info" },
  reviewed: { label: "Reviewed", tone: "ok" },
  disputed: { label: "Disputed", tone: "warn" },
  excluded: { label: "Excluded", tone: "danger" },
};

export const INTEGRITY_ORDER: IntegrityStatus[] = [
  "unverified",
  "verified",
  "modified",
  "missing",
];

export const INTEGRITY_META: Record<
  IntegrityStatus,
  { label: string; tone: BadgeTone; description: string }
> = {
  unverified: {
    label: "Unverified",
    tone: "neutral",
    description: "Imported with a recorded hash; not rechecked since import.",
  },
  verified: {
    label: "Verified",
    tone: "ok",
    description: "Stored bytes still match the hash recorded at import.",
  },
  modified: {
    label: "Modified",
    tone: "danger",
    description: "Stored bytes no longer match the import hash.",
  },
  missing: {
    label: "Missing",
    tone: "danger",
    description: "The stored file is no longer present on disk.",
  },
};

export const PAGE_SIZE = 20;
