import { ApiError } from "../../lib/api/client";

export type InvestigationField = "title" | "description" | "status" | "priority";

export interface FormErrorState {
  form: string | null;
  fields: Partial<Record<InvestigationField, string>>;
}

const FIELD_NAMES: InvestigationField[] = ["title", "description", "status", "priority"];

function isField(value: unknown): value is InvestigationField {
  return typeof value === "string" && (FIELD_NAMES as string[]).includes(value);
}

/** Translate an API failure into a form-level message plus per-field messages. */
export function toFormError(error: unknown): FormErrorState {
  if (!(error instanceof ApiError)) {
    return { form: "The request could not be completed.", fields: {} };
  }

  const fields: Partial<Record<InvestigationField, string>> = {};

  if (Array.isArray(error.details)) {
    for (const entry of error.details) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as { location?: unknown; message?: unknown };
      if (!Array.isArray(record.location)) continue;
      const field = record.location[1];
      if (isField(field) && !fields[field]) {
        fields[field] = typeof record.message === "string" ? record.message : "Invalid value.";
      }
    }
  }

  const hasFieldErrors = Object.keys(fields).length > 0;

  return {
    form: hasFieldErrors ? null : error.message,
    fields,
  };
}
