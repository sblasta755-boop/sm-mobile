import { amountsText, deltaOf, deltaText, heatLevel, minutesText, responseText } from "./tableAnalytics";

describe("tableAnalytics helpers", () => {
  it("computes a change and refuses to divide by nothing", () => {
    expect(deltaOf(120, 100)).toEqual({ pct: 20, direction: "up" });
    expect(deltaOf(50, 100)).toEqual({ pct: -50, direction: "down" });
    expect(deltaOf(5, 0).direction).toBe("none");
    expect(deltaText(deltaOf(120, 100))).toBe("+20% vs previous period");
    expect(deltaText(deltaOf(null, 3))).toBeUndefined();
  });
  it("words durations and money", () => {
    expect(minutesText(null)).toBe("-");
    expect(minutesText(80)).toBe("1 h 20 min");
    expect(responseText(150)).toBe("2 min 30 s");
    expect(amountsText([{ currency: "ZAR", amount: 12345 }])).toBe("ZAR 123.45");
    expect(amountsText([])).toBe("-");
  });
  it("scales heat against the busiest cell", () => {
    expect(heatLevel(5, 10)).toBe(0.5);
    expect(heatLevel(5, 0)).toBe(0);
  });
});
