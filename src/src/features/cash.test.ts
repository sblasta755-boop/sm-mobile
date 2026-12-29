import { differenceText, reportCsvText, reportHtml, type DayReport } from "./cash";

const report: DayReport = {
  title: "Z report 2",
  siteName: "Main Hall",
  currency: "ZAR",
  from: "2026-12-23T06:00:00+00:00",
  to: "2026-12-23T22:00:00+00:00",
  summary: [{ label: "Refunds", qty: 1, amountMinor: -700, note: null }],
  sections: [{ title: "Refunds", rows: [{ label: "=cmd", qty: null, amountMinor: 700, note: "<b>" }] }],
};

describe("day reports", () => {
  it("keeps formulas and markup out of the files", () => {
    const csv = reportCsvText(report);
    expect(csv).toContain('"\'=cmd"');
    expect(csv).toContain('"-7"');
    expect(reportHtml(report, "Org", "#000000")).toContain("&lt;b&gt;");
  });

  it("says whether a drawer was short or over", () => {
    expect(differenceText(-500, "ZAR")).toBe("R5.00 short");
  });
});
