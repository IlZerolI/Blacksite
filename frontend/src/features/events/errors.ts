import { ApiError } from "../../lib/api/client";

export type EventField =
  | "investigation_id"
  | "title"
  | "description"
  | "category"
  | "event_type"
  | "occurred_at"
  | "severity"
  | "confidence"
  | "source_type"
  | "source_name"
  | "source_reference"
  | "location"
  | "tags"
  | "metadata";

export interface EventFormErrorState {
  form: string | null;
  fields: Partial<Record<EventField, string>>;
}

const FIELD_NAMES: EventField[] = [
  "investigation_id",
  "title",
  "description",
  "category",
  "event_type",
  "occurred_at",
  "severity",
  "confidence",
  "source_type",
  "source_name",
  "source_reference",
  "location",
  "tags",
  "metadata",
];

function isField(value: unknown): value is EventField {
  return typeof value === "string" && (FIELD_NAMES as string[]).includes(value);
}

/** Translate an API failure into a form-level message plus per-field messages. */
export function toEventFormError(error: unknown): EventFormErrorState {
  if (!(error instanceof ApiError)) {
    return { form: "The request could not be completed.", fields: {} };
  }

  const fields: Partial<Record<EventField, string>> = {};

  if (Array.isArray(error.details)) {
    for (const entry of error.details) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as { location?: unknown; message?: unknown };
      if (!Array.isArray(record.location)) continue;
      const field = record.location[1];
      if (isField(field) && !fields[field]) {
        fields[field] =
          typeof record.message === "string" ? record.message : "Invalid value.";
      }
    }
  }

  const hasFieldErrors = Object.keys(fields).length > 0;

  if (!hasFieldErrors && error.code === "investigation_archived") {
    return { form: error.message, fields: {} };
  }

  return {
    form: hasFieldErrors ? null : error.message,
    fields,
  };
}
