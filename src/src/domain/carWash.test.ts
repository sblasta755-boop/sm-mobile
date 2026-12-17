import { dayLabel, since } from "./carWash";

describe("car wash wording", () => {
  const now = new Date(2026, 11, 14, 12, 0);

  it("names the day a visit sits under", () => {
    expect(dayLabel(new Date(2026, 11, 14, 8, 0).toISOString(), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 13, 23, 0).toISOString(), now)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 11, 7, 9, 0).toISOString(), now)).toBe("Mon 7 Dec");
  });

  it("says how long ago in the largest sensible unit", () => {
    expect(since(new Date(2026, 11, 14, 11, 48).toISOString(), now)).toBe("12 min");
    expect(since(new Date(2026, 11, 14, 9, 30).toISOString(), now)).toBe("2 h");
    expect(since(new Date(2026, 11, 12, 11, 0).toISOString(), now)).toBe("2 days");
  });
});
