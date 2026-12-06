/** Pure timeline helpers: ordering, grouping, ranges and bucket geometry. */

import type { EventRecord } from "../../lib/api/events";
import type { SortOrder } from "../../lib/api/investigations";
import type { TimelineBucket, TimelineBucketWidth } from "../../lib/api/timeline";

export type PresentationZone = "utc" | "local";
export type TimelineGranularity = "auto" | TimelineBucketWidth;
export type TimelinePreset = "24h" | "7d" | "30d" | "all" | "custom";

const pad2 = (value: number): string => String(value).padStart(2, "0");

export function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function zonedParts(date: Date, zone: PresentationZone): ZonedParts {
  if (zone === "utc") {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
    };
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}

/** `YYYY-MM-DD HH:MM` in the selected presentation zone. */
export function formatTimelineTimestamp(
  iso: string,
  zone: PresentationZone,
): string {
  const date = parseIso(iso);
  if (!date) return "—";
  const parts = zonedParts(date, zone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)} ${pad2(
    parts.hour,
  )}:${pad2(parts.minute)}`;
}

/** Calendar day key in the selected presentation zone. */
export function timelineDateKey(iso: string, zone: PresentationZone): string {
  const date = parseIso(iso);
  if (!date) return "undated";
  const parts = zonedParts(date, zone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/** Stable chronological order; identical timestamps fall back to id. */
export function sortTimelineEvents(
  events: EventRecord[],
  order: SortOrder,
): EventRecord[] {
  return [...events].sort((left, right) => {
    const result =
      left.occurred_at.localeCompare(right.occurred_at) ||
      left.id.localeCompare(right.id);
    return order === "asc" ? result : -result;
  });
}

export interface TimelineGroup {
  key: string;
  label: string;
  events: EventRecord[];
}

export function formatDateHeading(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  if (!year || !month || !day) return key;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
}

/** Group sorted events by calendar day, preserving the incoming order. */
export function groupTimelineEvents(
  events: EventRecord[],
  zone: PresentationZone,
  order: SortOrder = "asc",
): TimelineGroup[] {
  const groups: TimelineGroup[] = [];
  const index = new Map<string, TimelineGroup>();

  for (const event of sortTimelineEvents(events, order)) {
    const key = timelineDateKey(event.occurred_at, zone);
    let group = index.get(key);
    if (!group) {
      group = { key, label: formatDateHeading(key), events: [] };
      index.set(key, group);
      groups.push(group);
    }
    group.events.push(event);
  }

  return groups;
}

const PRESET_SPANS: Record<Exclude<TimelinePreset, "all" | "custom">, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

/**
 * Window for a relative preset. Positive `shift` selects an older window of
 * the same width; 0 is the window ending now.
 */
export function presetWindow(
  preset: Exclude<TimelinePreset, "all" | "custom">,
  shift: number,
  now: Date = new Date(),
): { from: string; to: string } {
  const span = PRESET_SPANS[preset];
  const end = new Date(now.getTime() - Math.max(0, shift) * span);
  const start = new Date(end.getTime() - span);
  return { from: start.toISOString(), to: end.toISOString() };
}

/** Start/end of one density bucket, used for click-to-zoom. */
export function bucketRange(
  key: string,
  width: TimelineBucketWidth,
): { from: string; to: string } | null {
  if (width === "hour") {
    const start = parseIso(key);
    if (!start) return null;
    return {
      from: start.toISOString(),
      to: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
    };
  }

  if (width === "day") {
    const start = parseIso(`${key}T00:00:00Z`);
    if (!start) return null;
    return {
      from: start.toISOString(),
      to: new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    };
  }

  if (width === "month") {
    const [year, month] = key.split("-").map(Number);
    if (!year || !month) return null;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    return { from: start.toISOString(), to: end.toISOString() };
  }

  const match = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const januaryFirst = Date.UTC(year, 0, 1);
  const weekday = new Date(januaryFirst).getUTCDay();
  const mondayOffset = (weekday + 6) % 7;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const start = januaryFirst - mondayOffset * DAY_MS + week * 7 * DAY_MS;
  return {
    from: new Date(start).toISOString(),
    to: new Date(start + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function bucketLabel(key: string, width: TimelineBucketWidth): string {
  if (width === "hour") return key.slice(11, 16);
  if (width === "month") return key;
  if (width === "week") return key.replace("-W", " W");
  return key.slice(5);
}

/**
 * Reduce a long bucket series to at most `max` bars by summing neighbours,
 * keeping the chart readable without hiding the total.
 */
export function condenseBuckets(
  buckets: TimelineBucket[],
  max = 72,
): TimelineBucket[] {
  if (buckets.length <= max || max <= 0) return buckets;
  const size = Math.ceil(buckets.length / max);
  const condensed: TimelineBucket[] = [];

  for (let index = 0; index < buckets.length; index += size) {
    const slice = buckets.slice(index, index + size);
    condensed.push({
      key: slice[0]!.key,
      count: slice.reduce((total, entry) => total + entry.count, 0),
    });
  }
  return condensed;
}

export function maxBucketCount(buckets: TimelineBucket[]): number {
  return buckets.reduce((maximum, entry) => Math.max(maximum, entry.count), 0);
}

export function formatRangeLabel(
  from: string | null,
  to: string | null,
  zone: PresentationZone,
): string {
  if (!from && !to) return "All recorded events";
  const start = from ? formatTimelineTimestamp(from, zone) : "earliest";
  const end = to ? formatTimelineTimestamp(to, zone) : "latest";
  return `${start} — ${end}`;
}
