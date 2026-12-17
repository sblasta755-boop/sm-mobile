import { formatPeriod, periodFor, periodPresets, rangeFromTaps, stepPeriod } from "./period";

const today = "2026-12-16"; // a Wednesday
const find = (key: string, ...args: Parameters<typeof periodPresets>) =>
  periodPresets(...args).find((p) => p.key === key);

describe("periodPresets", () => {
  it("stops a look back at today, and keeps whole weeks and months for rosters", () => {
    expect(find("this-week", "range", today)).toMatchObject({ start: "2026-12-14", end: today });
    expect(find("this-week", "range", today, { future: true })).toMatchObject({
      end: "2026-12-20",
    });
    expect(find("last-month", "range", today)).toMatchObject({
      start: "2026-11-01",
      end: "2026-11-30",
    });
    expect(find("next-month", "month", today, { future: true })).toMatchObject({
      start: "2027-01-01",
      end: "2027-01-31",
    });
  });

  it("leaves out shortcuts longer than the report accepts", () => {
    expect(find("this-year", "range", today, { maxDays: 62 })).toBeUndefined();
    expect(find("last-30", "range", today, { maxDays: 62 })).toBeDefined();
  });
});

describe("stepPeriod", () => {
  it("steps months by month, weeks by week and other runs by their length", () => {
    expect(stepPeriod("month", periodFor("month", today), -1)).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
    });
    expect(stepPeriod("range", { start: "2026-12-01", end: today }, -1)).toEqual({
      start: "2026-11-01",
      end: "2026-11-30",
    });
    expect(stepPeriod("range", { start: "2026-12-14", end: today }, -1)).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(stepPeriod("range", { start: "2026-12-10", end: today }, 1)).toEqual({
      start: "2026-12-17",
      end: "2026-12-23",
    });
    expect(stepPeriod("day", periodFor("day", today), -1).start).toBe("2026-12-15");
  });
});

describe("formatPeriod", () => {
  it("reads the way people say it", () => {
    expect(formatPeriod({ start: today, end: today })).toBe("Wed 16 Dec 2026");
    expect(formatPeriod({ start: "2026-12-14", end: "2026-12-20" })).toBe("14 - 20 Dec 2026");
    expect(formatPeriod({ start: "2026-12-01", end: "2026-12-31" })).toBe("December 2026");
    expect(formatPeriod({ start: "2026-11-01", end: today })).toBe("1 Nov - 16 Dec 2026");
    expect(formatPeriod({ start: "2025-12-29", end: "2026-01-04" })).toBe(
      "29 Dec 2025 - 4 Jan 2026",
    );
  });

  it("accepts the two taps in either order", () => {
    expect(rangeFromTaps("2026-12-10", "2026-12-02")).toEqual({
      start: "2026-12-02",
      end: "2026-12-10",
    });
  });
});
