import { addDays, quickDates, clampCopies, describeUseBy, mmToPoints, printDocument, uniqueNames } from "./labels";

describe("labels", () => {
  it("makes one page per copy at the label's size", () => {
    const html = printDocument("data:image/png;base64,AA==", 62, 40, 3);
    expect(html.match(/<img /g)).toHaveLength(3);
    expect(html).toContain("size: 62mm 40mm");
    expect(html).not.toContain("<script");
  });

  it("keeps copies within limits and converts sizes", () => {
    expect(clampCopies(0)).toBe(1);
    expect(clampCopies(99)).toBe(20);
    expect(mmToPoints(62)).toBe(176);
  });

  it("says how long a product keeps and tells same names apart", () => {
    expect(describeUseBy({ name: "a", siteId: null, useByDays: 2, useByFrom: "prep" })).toBe("Use by 2 days after preparing");
    expect(uniqueNames(["Soup", "Soup"])).toEqual(["Soup", "Soup (2)"]);
  });

  it("offers dates that count from the prep date", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(quickDates("use_by", "2026-12-08", "2026-12-06")[1]).toEqual({ label: "+3d", value: "2026-12-09" });
  });
});
