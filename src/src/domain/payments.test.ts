import {
  canRefund,
  differenceLabel,
  paymentStateForMode,
  paymentSummary,
  previewPayments,
  reconcile,
  refundProblem,
  tipFromPercent,
  tipLine,
  tipProblem,
  totalWithTip,
  gateway,
} from "./payments";

describe("tips", () => {
  it("rounds a percentage of the items to 50 cents and ignores zero", () => {
    expect(tipFromPercent(18500, 10)).toBe(1850);
    expect(tipFromPercent(9990, 10)).toBe(1000);
    expect(tipFromPercent(18500, 0)).toBe(0);
    expect(tipFromPercent(0, 10)).toBe(0);
  });
  it("refuses a negative, fractional or silly tip", () => {
    expect(tipProblem(0, 5000)).toBeNull();
    expect(tipProblem(-1, 5000)).toContain("zero or more");
    expect(tipProblem(10.5, 5000)).toContain("zero or more");
    expect(tipProblem(10001, 5000)).toContain("twice");
    expect(tipProblem(300_000, 999_999)).toContain("too large");
    expect(totalWithTip(10000, 1000)).toBe(11000);
    expect(totalWithTip(10000, -5)).toBe(10000);
    expect(tipLine(0)).toContain("No tip");
    expect(tipLine(500)).toContain("rider");
  });
});

describe("payments the vendor sees", () => {
  it("adds up what was collected, tips, refunds and what is due", () => {
    const s = paymentSummary(previewPayments(Date.UTC(2026, 0, 1)));
    expect(s.collectedCents).toBe(18500 + 24000 + 13500 + 7800);
    expect(s.tipsCents).toBe(1850 + 2400 + 0 + 500);
    expect(s.refundedCents).toBe(24000);
    expect(s.netCents).toBe(s.collectedCents + s.tipsCents - s.refundedCents);
    expect(s.waiting).toBe(1);
  });
  it("allows one refund, with a reason, only on a paid payment", () => {
    const rows = previewPayments();
    const paid = rows.find((r) => r.state === "paid")!;
    expect(canRefund(paid)).toBe(true);
    expect(refundProblem(paid, "x")).toContain("why");
    expect(refundProblem(paid, "Wrong order")).toBeNull();
    expect(canRefund(rows.find((r) => r.state === "refunded")!)).toBe(false);
    expect(
      refundProblem(
        rows.find((r) => r.state === "failed")!,
        "Wrong order",
      ),
    ).toContain("cannot");
  });
  it("shows a difference and never hides one", () => {
    const [cash, card] = reconcile({
      cashExpectedCents: 10000,
      cashHandedInCents: 9500,
      cardExpectedCents: 5000,
      cardSettledCents: 5000,
    });
    expect(cash.ok).toBe(false);
    expect(cash.differenceCents).toBe(-500);
    expect(card.ok).toBe(true);
    expect(differenceLabel(-500)).toBe("Short by R5.00");
    expect(differenceLabel(250)).toBe("Over by R2.50");
    expect(differenceLabel(0)).toBe("Matches");
  });
});

describe("the stub gateway and today's payment ways", () => {
  it("never charges and says so", async () => {
    const r = await gateway.startCheckout({ totalCents: 100, tipCents: 0 });
    expect(r.status).toBe("unavailable");
    expect(r.message).toContain("Nothing was charged");
    expect((await gateway.refund({ paymentId: "p1", reason: "x" })).message).toContain(
      "Nothing was changed",
    );
    expect(paymentStateForMode("cash_on_delivery")).toBe("due_at_door");
  });
});
