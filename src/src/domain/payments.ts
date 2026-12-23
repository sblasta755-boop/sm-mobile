// Delivery payments (Phase 3). UI ONLY for now: every screen talks to the `PaymentGateway` below, which is a stub.
// No backend route exists, nothing is charged and nothing is stored. The real gateway replaces `gateway` and the
// screens stay as they are. A card number is never typed into our screens: the provider's hosted page takes it.

export type PaymentState =
  "due_at_door" | "awaiting_payment" | "paid" | "refund_pending" | "refunded" | "failed";

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  due_at_door: "Pay at the door",
  awaiting_payment: "Waiting for payment",
  paid: "Paid",
  refund_pending: "Refund on its way",
  refunded: "Refunded",
  failed: "Payment failed",
};

export const PAYMENT_STATE_TEXT: Record<PaymentState, string> = {
  due_at_door: "You pay the rider when it arrives.",
  awaiting_payment:
    "Finish paying on the payment partner's secure page. Your order is not sent to the kitchen until then.",
  paid: "Thank you. Your payment went through.",
  refund_pending:
    "The business has cancelled this, and your money is being returned. It can take a few days to show.",
  refunded: "Your money has been returned.",
  failed: "The payment did not go through, and nothing was charged. You can try again.",
};

/** What today's two ways to pay mean for the status card. Only these are real. */
export function paymentStateForMode(mode: "cash_on_delivery" | "card_at_door"): PaymentState {
  void mode;
  return "due_at_door";
}

// ---- tips ----

export const TIP_PRESETS = [0, 5, 10, 15] as const;
export const MAX_TIP_CENTS = 200_000; // R2 000, a guard against a slipped finger rather than a rule

/** A percentage of the items, rounded to the nearest 50 cents so a tip reads as a tip. */
export function tipFromPercent(itemsCents: number, percent: number): number {
  if (percent <= 0 || itemsCents <= 0) return 0;
  return Math.round((itemsCents * percent) / 100 / 50) * 50;
}

export function tipProblem(tipCents: number, itemsCents: number): string | null {
  if (!Number.isInteger(tipCents) || tipCents < 0) return "Enter a tip of zero or more";
  if (tipCents > MAX_TIP_CENTS) return "That tip is too large";
  if (itemsCents > 0 && tipCents > itemsCents * 2) return "A tip can be at most twice the items";
  return null;
}

export function totalWithTip(totalCents: number, tipCents: number): number {
  return totalCents + Math.max(0, tipCents);
}

export function tipLine(tipCents: number): string {
  return tipCents > 0
    ? "The tip goes to the rider."
    : "No tip. You can add one any time before paying.";
}

// ---- payments the vendor sees ----

export interface PaymentRow {
  id: string;
  /** "Order 12" or the delivery's reference. Never the customer's name. */
  reference: string;
  amountCents: number;
  tipCents: number;
  refundedCents: number;
  state: PaymentState;
  at: string;
  reason?: string;
}

export interface PaymentSummary {
  collectedCents: number;
  tipsCents: number;
  refundedCents: number;
  /** Paid and not yet refunded, so what is due to the business. */
  netCents: number;
  waiting: number;
}

export function paymentSummary(rows: PaymentRow[]): PaymentSummary {
  let collected = 0;
  let tips = 0;
  let refunded = 0;
  let waiting = 0;
  for (const r of rows) {
    if (r.state === "awaiting_payment") waiting += 1;
    if (r.state === "paid" || r.state === "refund_pending" || r.state === "refunded") {
      collected += r.amountCents;
      tips += r.tipCents;
      refunded += r.refundedCents;
    }
  }
  return {
    collectedCents: collected,
    tipsCents: tips,
    refundedCents: refunded,
    netCents: collected + tips - refunded,
    waiting,
  };
}

export function canRefund(r: PaymentRow): boolean {
  return r.state === "paid" && r.refundedCents === 0;
}

export function refundProblem(r: PaymentRow, reason: string): string | null {
  if (!canRefund(r)) return "This payment cannot be refunded";
  if (reason.trim().length < 3) return "Say why you are refunding it";
  return null;
}

export interface ReconcileLine {
  label: string;
  expectedCents: number;
  actualCents: number;
  differenceCents: number;
  ok: boolean;
}

/** The day's cash and card against what the system expects. A difference is shown, never fixed automatically. */
export function reconcile(opts: {
  cashExpectedCents: number;
  cashHandedInCents: number;
  cardExpectedCents: number;
  cardSettledCents: number;
}): ReconcileLine[] {
  const line = (label: string, expectedCents: number, actualCents: number): ReconcileLine => ({
    label,
    expectedCents,
    actualCents,
    differenceCents: actualCents - expectedCents,
    ok: actualCents === expectedCents,
  });
  return [
    line("Cash handed in", opts.cashExpectedCents, opts.cashHandedInCents),
    line("Card paid out", opts.cardExpectedCents, opts.cardSettledCents),
  ];
}

export function differenceLabel(cents: number): string {
  if (cents === 0) return "Matches";
  const rands = (Math.abs(cents) / 100).toFixed(2);
  return cents < 0 ? `Short by R${rands}` : `Over by R${rands}`;
}

// ---- preview data and the gateway seam ----

/** Sample rows shown on the vendor's Payments tab while the preview is on. Clearly labelled sample data. */
export function previewPayments(now = Date.now()): PaymentRow[] {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  return [
    {
      id: "p1",
      reference: "Order 14",
      amountCents: 18500,
      tipCents: 1850,
      refundedCents: 0,
      state: "paid",
      at: at(12),
    },
    {
      id: "p2",
      reference: "Order 13",
      amountCents: 9200,
      tipCents: 0,
      refundedCents: 0,
      state: "awaiting_payment",
      at: at(25),
    },
    {
      id: "p3",
      reference: "Order 12",
      amountCents: 24000,
      tipCents: 2400,
      refundedCents: 24000,
      state: "refunded",
      at: at(95),
      reason: "Out of stock",
    },
    {
      id: "p4",
      reference: "Order 11",
      amountCents: 13500,
      tipCents: 0,
      refundedCents: 0,
      state: "refund_pending",
      at: at(140),
      reason: "Cancelled before pick-up",
    },
    {
      id: "p5",
      reference: "Order 10",
      amountCents: 7800,
      tipCents: 500,
      refundedCents: 0,
      state: "paid",
      at: at(190),
    },
    {
      id: "p6",
      reference: "Order 9",
      amountCents: 11000,
      tipCents: 0,
      refundedCents: 0,
      state: "failed",
      at: at(230),
    },
  ];
}

export interface GatewayResult {
  status: "unavailable" | "ok";
  message: string;
}

/** The one place the real payment provider plugs in. Today every call says it is not connected. */
export interface PaymentGateway {
  startCheckout(input: { totalCents: number; tipCents: number }): Promise<GatewayResult>;
  refund(input: { paymentId: string; reason: string }): Promise<GatewayResult>;
}

const NOT_CONNECTED = "Online payment is not connected yet. Nothing was charged.";

export const gateway: PaymentGateway = {
  async startCheckout() {
    return { status: "unavailable", message: NOT_CONNECTED };
  },
  async refund() {
    return {
      status: "unavailable",
      message: "Refunds are not connected yet. Nothing was changed.",
    };
  },
};
