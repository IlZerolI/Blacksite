import { describe, expect, it } from "vitest";

import { makeEventRecord } from "../../test/eventBackend";
import {
  bucketRange,
  condenseBuckets,
  formatTimelineTimestamp,
  groupTimelineEvents,
  presetWindow,
  sortTimelineEvents,
  timelineDateKey,
} from "./model";

const investigation = { id: "case-1", title: "Case one" };

function event(title: string, occurredAt: string, id?: string) {
  return makeEventRecord(investigation, {
    title,
    occurred_at: occurredAt,
    ...(id ? { id } : {}),
  });
}

describe("timeline ordering", () => {
  it("sorts out-of-order records chronologically in both directions", () => {
    const events = [
      event("Third", "2026-12-03T10:00:00Z", "c"),
      event("First", "2026-12-01T10:00:00Z", "a"),
      event("Second", "2026-12-02T10:00:00Z", "b"),
    ];

    expect(sortTimelineEvents(events, "asc").map((item) => item.title)).toEqual([
      "First",
      "Second",
      "Third",
    ]);
    expect(sortTimelineEvents(events, "desc").map((item) => item.title)).toEqual([
      "Third",
      "Second",
      "First",
    ]);
  });

  it("keeps identical timestamps in a stable order", () => {
    const events = [
      event("Beta", "2026-12-01T00:00:00Z", "b"),
      event("Alpha", "2026-12-01T00:00:00Z", "a"),
      event("Gamma", "2026-12-01T00:00:00Z", "c"),
    ];

    expect(sortTimelineEvents(events, "asc").map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("does not mutate the source array", () => {
    const events = [
      event("Late", "2026-12-02T00:00:00Z"),
      event("Early", "2026-12-01T00:00:00Z"),
    ];
    const before = events.map((item) => item.title);

    sortTimelineEvents(events, "asc");
    expect(events.map((item) => item.title)).toEqual(before);
  });
});

describe("timeline grouping", () => {
  it("groups same-day events and preserves chronological group order", () => {
    const events = [
      event("Night", "2026-12-01T23:30:00Z"),
      event("Morning", "2026-12-01T08:00:00Z"),
      event("Next day", "2026-12-02T00:15:00Z"),
    ];

    const groups = groupTimelineEvents(events, "utc", "asc");
    expect(groups.map((group) => group.key)).toEqual(["2026-12-01", "2026-12-02"]);
    expect(groups[0]?.events.map((item) => item.title)).toEqual(["Morning", "Night"]);
    expect(groups[1]?.events).toHaveLength(1);
  });

  it("groups descending events by day in descending order", () => {
    const events = [
      event("Older", "2026-12-01T10:00:00Z"),
      event("Newer", "2026-12-03T10:00:00Z"),
    ];

    const groups = groupTimelineEvents(events, "utc", "desc");
    expect(groups.map((group) => group.key)).toEqual(["2026-12-03", "2026-12-01"]);
  });

  it("returns no groups for an empty timeline", () => {
    expect(groupTimelineEvents([], "utc")).toEqual([]);
  });
});

describe("timeline presentation", () => {
  it("formats timestamps in UTC with minute precision", () => {
    expect(formatTimelineTimestamp("2026-12-04T21:15:42Z", "utc")).toBe(
      "2026-12-04 21:15",
    );
    expect(timelineDateKey("2026-12-04T23:59:00Z", "utc")).toBe("2026-12-04");
  });

  it("returns a placeholder for invalid timestamps", () => {
    expect(formatTimelineTimestamp("not-a-date", "utc")).toBe("—");
    expect(timelineDateKey("not-a-date", "utc")).toBe("undated");
  });
});

describe("timeline ranges", () => {
  it("builds windows of the requested width ending at the anchor", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const current = presetWindow("24h", 0, now);
    expect(current.from).toBe("2026-12-09T12:00:00.000Z");
    expect(current.to).toBe("2026-12-10T12:00:00.000Z");

    const previous = presetWindow("24h", 1, now);
    expect(previous.from).toBe("2026-12-08T12:00:00.000Z");
    expect(previous.to).toBe("2026-12-09T12:00:00.000Z");
  });

  it("maps day and month buckets to exact ranges", () => {
    const day = bucketRange("2026-12-04", "day");
    expect(day?.from).toBe("2026-12-04T00:00:00.000Z");
    expect(day?.to).toBe("2026-12-05T00:00:00.000Z");

    const month = bucketRange("2026-12", "month");
    expect(month?.from).toBe("2026-12-01T00:00:00.000Z");
    expect(month?.to).toBe("2027-01-01T00:00:00.000Z");

    const hour = bucketRange("2026-12-04T21:00:00Z", "hour");
    expect(hour?.from).toBe("2026-12-04T21:00:00.000Z");
    expect(hour?.to).toBe("2026-12-04T22:00:00.000Z");

    // SQLite week 49 of 2026 begins on Monday 7 December.
    expect(bucketRange("2026-W49", "week")?.from).toBe(
      "2026-12-07T00:00:00.000Z",
    );
  });

  it("rejects unparseable bucket keys", () => {
    expect(bucketRange("garbage", "week")).toBeNull();
    expect(bucketRange("not-a-date", "hour")).toBeNull();
  });
});

describe("density buckets", () => {
  it("condenses many buckets without losing counts", () => {
    const buckets = Array.from({ length: 10 }, (_, index) => ({
      key: `2026-12-${String(index + 1).padStart(2, "0")}`,
      count: index + 1,
    }));

    const condensed = condenseBuckets(buckets, 5);
    expect(condensed).toHaveLength(5);
    expect(condensed.reduce((total, bucket) => total + bucket.count, 0)).toBe(55);
  });

  it("leaves short series unchanged", () => {
    const buckets = [{ key: "2026-12-01", count: 3 }];
    expect(condenseBuckets(buckets, 10)).toEqual(buckets);
  });
});
