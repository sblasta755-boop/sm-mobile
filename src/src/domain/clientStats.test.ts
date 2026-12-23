import { percent, summaryLines } from "./clientStats";

const stats = {
  currency: "ZAR",
  growth: { total: 12, newThisWeek: 2, returning: 5, active: 7, lapsed: 3, lapsedAfterDays: 90 },
  engagement: { visits: 30, averageVisits: 2.5, gamesEntered: 4 },
  marketing: { optedIn: 6, optInRate: 0.5 },
  spend: { totalMinor: 0, averagePerVisitMinor: 0 },
};

describe("client stats summary", () => {
  it("shows a rate as a whole percent and never NaN", () => {
    expect(percent(0.4231)).toBe("42%");
    expect(percent(Number.NaN)).toBe("0%");
  });

  it("lists the figures in reading order", () => {
    const lines = summaryLines(stats);
    expect(lines.map((l) => l.label).slice(0, 3)).toEqual(["Clients", "New this week", "Returning (2+ visits)"]);
    expect(lines.find((l) => l.label === "Agreed to marketing")?.value).toBe("6 (50%)");
    expect(lines.find((l) => l.label.startsWith("Lapsed"))?.label).toBe("Lapsed (90+ days)");
  });
});
