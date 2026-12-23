// Table service analytics: response types and the wording helpers. Mirrors
// smart-property-operations/src/src/lib/smartclean/tableAnalytics.ts - keep the two in step.

export interface TableAnalyticsMoney {
  currency: string;
  revenue: number;
  tips: number;
  bills: number;
  avgSpend: number;
}

export interface TableAnalyticsKpis {
  sessions: number;
  ended: number;
  paid: number;
  walkedOut: number;
  walkoutRate: number | null;
  avgTurnMinutes: number | null;
  medianTurnMinutes: number | null;
  avgPayWaitMinutes: number | null;
  requests: number;
  avgResponseSeconds: number | null;
  avgRating: number | null;
  ratingCount: number;
  money: TableAnalyticsMoney[];
}

export interface TableAnalyticsAmount {
  currency: string;
  amount: number;
}

export interface TableAnalytics {
  period: { start: string; end: string };
  kpis: TableAnalyticsKpis;
  previous: TableAnalyticsKpis;
  trend: { date: string; sessions: number; walkedOut: number; revenue: number }[];
  busyTimes: { weekday: number; hour: number; count: number }[];
  requestsByKind: {
    kind: string;
    count: number;
    avgResponseSeconds: number | null;
    promptPct: number | null;
    unanswered: number;
  }[];
  turnBuckets: { label: string; count: number }[];
  endReasons: { key: string; count: number }[];
  waiters: {
    waiterId: string;
    name: string | null;
    sessions: number;
    walkedOut: number;
    avgTurnMinutes: number | null;
    avgResponseSeconds: number | null;
    avgRating: number | null;
    ratingCount: number;
    tips: TableAnalyticsAmount[];
  }[];
  tables: {
    locationId: string;
    name: string | null;
    sessions: number;
    walkedOut: number;
    avgTurnMinutes: number | null;
    revenue: TableAnalyticsAmount[];
  }[];
  ratingDistribution: { stars: number; count: number }[];
  menu: {
    orders: number;
    avgDecisionSeconds: number | null;
    declinedOrders: number;
    declineReasons: { reason: string; count: number }[];
    topItems: { name: string; qty: number; revenue: number; declined: number }[];
    paymentMethods: { key: string; count: number }[];
  } | null;
  /** Delivery ordering page sales, apart from the dine-in figures; null when a waiter filter is on. */
  delivery?: {
    placed: number;
    accepted: number;
    declined: number;
    expired: number;
    delivered: number;
    sold: number;
    items: number;
    itemsCents: number;
    feesCents: number;
    totalCents: number;
    trend: { date: string; orders: number; totalCents: number }[];
  } | null;
  moneyVisible: boolean;
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const KIND_LABEL: Record<string, string> = {
  menu: "Menu",
  bill: "Bill",
  complaint: "Complaint",
  compliment: "Compliment",
  assistance: "Assistance",
};

export const END_REASON_LABEL: Record<string, string> = {
  paid: "Paid",
  walked_out: "Walked out",
  moved_table: "Moved table",
  duplicate_or_error: "Duplicate or error",
  other: "Other",
  unknown: "Unknown",
};

export interface Delta {
  pct: number | null;
  direction: "up" | "down" | "flat" | "none";
}

/** Change from `before` to `now` as a percentage; "none" when there is nothing to compare against. */
export function deltaOf(now: number | null | undefined, before: number | null | undefined): Delta {
  if (now == null || before == null || before === 0) return { pct: null, direction: "none" };
  const pct = Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
  return { pct, direction: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
}

export function deltaText(delta: Delta): string | undefined {
  if (delta.direction === "none") return undefined;
  if (delta.direction === "flat") return "Same as the previous period";
  return `${delta.pct! > 0 ? "+" : ""}${delta.pct}% vs previous period`;
}

export function minutesText(minutes: number | null | undefined): string {
  if (minutes == null) return "-";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function responseText(seconds: number | null | undefined): string {
  if (seconds == null) return "-";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s ? `${m} min ${s} s` : `${m} min`;
}

export function moneyText(minor: number, currency: string): string {
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export function amountsText(amounts: TableAnalyticsAmount[]): string {
  return amounts.length ? amounts.map((a) => moneyText(a.amount, a.currency)).join(" + ") : "-";
}

/** Heatmap cell strength 0..1 relative to the busiest cell. */
export function heatLevel(count: number, max: number): number {
  return max > 0 ? count / max : 0;
}
