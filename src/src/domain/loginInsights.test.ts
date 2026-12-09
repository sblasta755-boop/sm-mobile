import {
  changeFraction,
  coverageNote,
  deviceLine,
  eventLabel,
  placeLabel,
  rateChangeLabel,
  reasonLabel,
} from "./loginInsights";

describe("loginInsights", () => {
  it("labels events and reasons, falling back to readable text", () => {
    expect(eventLabel("login_failed")).toBe("Failed sign-in");
    expect(eventLabel("brand_new_event")).toBe("brand new event");
    expect(reasonLabel("unknown_email")).toBe("No such account");
    expect(reasonLabel(null)).toBe("");
  });

  it("measures change against the previous period", () => {
    expect(changeFraction(120, 100)).toBeCloseTo(0.2);
    expect(changeFraction(5, 0)).toBeNull();
  });

  it("describes rate movement in points", () => {
    expect(rateChangeLabel(0.92, 0.88)).toBe("+4 pts");
    expect(rateChangeLabel(0.5, 0.5)).toBe("no change");
    expect(rateChangeLabel(null, 0.5)).toBe("-");
  });

  it("only explains coverage when the range is cut short", () => {
    expect(coverageNote(30, 30, 90)).toBe("");
    expect(coverageNote(365, 90, 90)).toContain("last 90 days");
  });

  it("builds device and place lines", () => {
    expect(deviceLine("Chrome", "Windows")).toBe("Chrome on Windows");
    expect(deviceLine("Other", "Other")).toBe("Unknown device");
    expect(placeLabel("ZA", "Cape Town")).toBe("Cape Town, ZA");
    expect(placeLabel(null, null)).toBe("-");
  });
});
