import type {
  EventCategory,
  EventConfidence,
  EventCreateInput,
  EventRecord,
  EventSeverity,
  EventSourceType,
} from "../../lib/api/events";
import {
  defaultEventTimestamp,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from "../../lib/datetime";
import type { EventFormErrorState } from "./errors";

export interface EventFormValues {
  investigation_id: string;
  title: string;
  description: string;
  category: EventCategory;
  event_type: string;
  /** Local datetime-local value, converted to UTC on submit. */
  occurred_at: string;
  severity: EventSeverity;
  confidence: EventConfidence;
  source_type: EventSourceType;
  source_name: string;
  source_reference: string;
  location: string;
  /** Comma or newline separated. */
  tags: string;
  /** JSON object as text. */
  metadata: string;
}

export function emptyEventValues(investigationId = ""): EventFormValues {
  return {
    investigation_id: investigationId,
    title: "",
    description: "",
    category: "general",
    event_type: "general",
    occurred_at: defaultEventTimestamp(),
    severity: "informational",
    confidence: "unverified",
    source_type: "manual",
    source_name: "",
    source_reference: "",
    location: "",
    tags: "",
    metadata: "{}",
  };
}

export function eventValuesFrom(event: EventRecord): EventFormValues {
  return {
    investigation_id: event.investigation_id,
    title: event.title,
    description: event.description,
    category: event.category,
    event_type: event.event_type,
    occurred_at: toDateTimeLocalValue(event.occurred_at),
    severity: event.severity,
    confidence: event.confidence,
    source_type: event.source_type,
    source_name: event.source_name,
    source_reference: event.source_reference,
    location: event.location,
    tags: event.tags.join(", "),
    metadata: JSON.stringify(event.metadata ?? {}, null, 2),
  };
}

const TAG_PATTERN = /^[a-z0-9][a-z0-9 _./:-]*$/;
const MAX_TAGS = 20;
const TAG_MAX = 32;
const METADATA_MAX_BYTES = 8192;
const METADATA_MAX_KEYS = 25;

export function parseTags(input: string): { tags: string[]; error: string | null } {
  const raw = input
    .split(/[,\n]/)
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);

  const tags: string[] = [];
  for (const tag of raw) {
    if (tag.length > TAG_MAX) {
      return { tags: [], error: `Tags cannot exceed ${TAG_MAX} characters.` };
    }
    if (!TAG_PATTERN.test(tag)) {
      return {
        tags: [],
        error: "Tags may use letters, numbers, spaces and . _ / : - only.",
      };
    }
    if (!tags.includes(tag)) tags.push(tag);
  }

  if (tags.length > MAX_TAGS) {
    return { tags: [], error: `Use at most ${MAX_TAGS} tags.` };
  }

  return { tags, error: null };
}

function metadataDepth(value: unknown, depth = 1): number {
  if (Array.isArray(value)) {
    return value.length === 0
      ? depth
      : Math.max(...value.map((item) => metadataDepth(item, depth + 1)));
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.values(value as Record<string, unknown>);
    return entries.length === 0
      ? depth
      : Math.max(...entries.map((item) => metadataDepth(item, depth + 1)));
  }
  return depth;
}

export function parseMetadata(input: string): {
  metadata: Record<string, unknown> | null;
  error: string | null;
} {
  if (!input.trim()) return { metadata: {}, error: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    return { metadata: null, error: "Metadata must be valid JSON." };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { metadata: null, error: "Metadata must be a JSON object." };
  }

  const record = parsed as Record<string, unknown>;
  if (Object.keys(record).length > METADATA_MAX_KEYS) {
    return {
      metadata: null,
      error: `Metadata cannot hold more than ${METADATA_MAX_KEYS} keys.`,
    };
  }
  if (metadataDepth(record) > 4) {
    return { metadata: null, error: "Metadata can be nested at most four levels deep." };
  }
  if (new TextEncoder().encode(JSON.stringify(record)).length > METADATA_MAX_BYTES) {
    return {
      metadata: null,
      error: `Metadata cannot exceed ${METADATA_MAX_BYTES} bytes.`,
    };
  }

  return { metadata: record, error: null };
}

export function validateEventForm(values: EventFormValues): EventFormErrorState {
  const fields: EventFormErrorState["fields"] = {};
  const title = values.title.trim();

  if (!values.investigation_id) {
    fields.investigation_id = "Select the investigation this event belongs to.";
  }
  if (!title) fields.title = "A title is required.";
  else if (title.length > 200) fields.title = "Keep the title to 200 characters or fewer.";

  if (values.description.length > 5000) {
    fields.description = "Keep the description to 5000 characters or fewer.";
  }

  const eventType = values.event_type.trim();
  if (!eventType) fields.event_type = "An event type is required.";
  else if (eventType.length > 80) {
    fields.event_type = "Keep the event type to 80 characters or fewer.";
  }

  const occurredIso = fromDateTimeLocalValue(values.occurred_at);
  if (!occurredIso) {
    fields.occurred_at = "Enter a valid date and time.";
  } else {
    const year = new Date(occurredIso).getUTCFullYear();
    if (year < 1970 || year > 2100) {
      fields.occurred_at = "The event time must fall between 1970 and 2100.";
    }
  }

  if (values.source_name.length > 200) {
    fields.source_name = "Keep the source name to 200 characters or fewer.";
  }
  if (values.source_reference.length > 500) {
    fields.source_reference = "Keep the source reference to 500 characters or fewer.";
  }
  if (values.location.length > 300) {
    fields.location = "Keep the location to 300 characters or fewer.";
  }

  const tags = parseTags(values.tags);
  if (tags.error) fields.tags = tags.error;

  const metadata = parseMetadata(values.metadata);
  if (metadata.error) fields.metadata = metadata.error;

  return { form: null, fields };
}

export function hasEventFormErrors(errors: EventFormErrorState): boolean {
  return Object.keys(errors.fields).length > 0;
}

/** Build the API payload from already-validated values. */
export function buildEventPayload(values: EventFormValues): EventCreateInput {
  const occurredAt = fromDateTimeLocalValue(values.occurred_at);
  if (!occurredAt) throw new Error("Invalid event timestamp");

  const tags = parseTags(values.tags);
  const metadata = parseMetadata(values.metadata);

  return {
    title: values.title.trim(),
    description: values.description.trim(),
    category: values.category,
    event_type: values.event_type.trim(),
    occurred_at: occurredAt,
    severity: values.severity,
    confidence: values.confidence,
    source_type: values.source_type,
    source_name: values.source_name.trim(),
    source_reference: values.source_reference.trim(),
    location: values.location.trim(),
    tags: tags.tags,
    metadata: metadata.metadata ?? {},
  };
}
