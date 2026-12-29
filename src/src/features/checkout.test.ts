import { evenShare, toMinor } from "./checkout";
import { receiptHtml } from "./receiptHtml";

test("reads rands and cents and splits without leaving a cent", () => {
  expect(toMinor("12,5")).toBe(1250);
  expect(toMinor("1.234")).toBeNull();
  expect(evenShare(1000, 3)).toBe(334);
});

test("a printed receipt never runs typed text as page code", () => {
  const html = receiptHtml(
    {
      document: {
        number: "R-1",
        kind: "receipt",
        issuer: { siteName: "<script>" },
        lines: [],
        totals: { subtotal: 0, service: 0, vat: 0, tip: 0, total: 0 },
        currency: "ZAR",
        paidAt: "2026-12-24T10:00:00Z",
      },
    } as never,
    true,
  );
  expect(html).not.toContain("<script>");
  expect(html).toContain("COPY");
});
