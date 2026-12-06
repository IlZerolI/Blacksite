/** Conversions between UTC API timestamps and local form controls. */

const pad = (value: number): string => String(value).padStart(2, "0");

/** Format an ISO timestamp for `<input type="datetime-local">` in local time. */
export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Convert a local datetime-local value to an ISO UTC string, or null if invalid. */
export function fromDateTimeLocalValue(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** ISO bound for a `<input type="date">` value, local midnight or end of day. */
export function dateBoundaryIso(value: string, boundary: "start" | "end"): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (boundary === "end") date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

/** Default event timestamp: now, rounded to the current minute. */
export function defaultEventTimestamp(): string {
  return toDateTimeLocalValue(new Date().toISOString());
}
