import { buildTimeline, closedByText, type TableHistoryEntry } from "./tableHistory";

const entry = (over: Partial<TableHistoryEntry>) =>
  ({
    sessionId: "s",
    status: "ended",
    startedAt: "2026-12-06T10:00:00Z",
    endedAt: "2026-12-06T11:00:00Z",
    endReason: "other",
    endNote: null,
    requests: [],
    orders: [],
    ...over,
  }) as TableHistoryEntry;

describe("closed by management", () => {
  it("names who closed it, or says nothing when the waiter did", () => {
    expect(closedByText({ endedByManagement: true, endedByName: "Nathi" })).toBe("Closed by management (Nathi)");
    expect(closedByText({ endedByManagement: true })).toBe("Closed by management");
    expect(closedByText({ endedByManagement: false, endedByName: "Nathi" })).toBeNull();
  });
  it("puts it on the closing line of the timeline", () => {
    const closing = buildTimeline(entry({ endedByManagement: true, endedByName: "Nathi", endNote: "Left" })).pop()!;
    expect(closing.detail).toBe("Closed by management (Nathi). Left");
    expect(buildTimeline(entry({})).pop()!.detail).toBeUndefined();
  });
});
