import { filterFloor, sortFloor, type TableOverviewSession } from "./tableFloor";

const row = (id: string, riskLevel: TableOverviewSession["riskLevel"], startedAt: string, name: string, waiter: string) =>
  ({ id, siteId: "s", locationId: id, locationName: name, waiterId: "w", waiterName: waiter, status: "active", startedAt, riskLevel, riskReasons: [] }) as TableOverviewSession;

describe("tableFloor", () => {
  const rows = [
    row("a", "ok", "2026-12-06T10:00:00Z", "Table 1", "Roco"),
    row("b", "at_risk", "2026-12-06T11:00:00Z", "Table 2", "Mia"),
    row("c", "at_risk", "2026-12-06T09:00:00Z", "Table 3", "Roco"),
  ];
  it("puts the worst, longest-open table first", () => {
    expect(sortFloor(rows).map((r) => r.id)).toEqual(["c", "b", "a"]);
  });
  it("searches by table or waiter", () => {
    expect(filterFloor(rows, "roco").map((r) => r.id)).toEqual(["a", "c"]);
    expect(filterFloor(rows, "table 2").map((r) => r.id)).toEqual(["b"]);
    expect(filterFloor(rows, "  ")).toHaveLength(3);
  });
});
