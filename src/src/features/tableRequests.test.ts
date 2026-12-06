import { acknowledgeLabel, countBadge, groupRequests } from "./tableRequests";

const req = (id: string, kind: string, at: string, note?: string) => ({ id, kind, createdAt: `2026-12-06T${at}:00Z`, note });

describe("groupRequests", () => {
  it("folds the same ask into one card with a count, oldest time and every id", () => {
    const groups = groupRequests([
      req("a", "assistance", "10:03"),
      req("b", "assistance", "10:01"),
      req("c", "assistance", "10:05"),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ kind: "assistance", count: 3, oldestAt: "2026-12-06T10:01:00Z" });
    expect(groups[0].ids.sort()).toEqual(["a", "b", "c"]);
  });

  it("puts complaints first, then the longest-waiting", () => {
    const kinds = groupRequests([req("1", "menu", "10:00"), req("2", "bill", "09:00"), req("3", "complaint", "10:30")]).map((g) => g.kind);
    expect(kinds).toEqual(["complaint", "bill", "menu"]);
  });

  it("shows each distinct note once, three at most", () => {
    const [g] = groupRequests([
      req("1", "assistance", "10:00", "More water"),
      req("2", "assistance", "10:01", "more water "),
      req("3", "assistance", "10:02", "More water"),
      req("4", "assistance", "10:03", "A"),
      req("5", "assistance", "10:04", "B"),
      req("6", "assistance", "10:05", "C"),
    ]);
    expect(g.notes).toEqual(["More water", "more water", "A"]);
    expect(g.moreNotes).toBe(2);
  });

  it("labels", () => {
    expect(countBadge(1)).toBeNull();
    expect(countBadge(17)).toBe("x17");
    expect(acknowledgeLabel(1)).toBe("Acknowledge");
    expect(acknowledgeLabel(17)).toBe("Acknowledge all (17)");
  });
});
