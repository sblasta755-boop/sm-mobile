// The history of tables a waiter served, with the full timeline of each. Mirrors the web app's
// smart-property-operations/src/src/lib/smartclean/tableHistory.ts - keep the two in step.

export interface TableHistoryEntry {
  sessionId: string;
  locationName?: string | null;
  waiterName?: string | null;
  status: string;
  tableNickname?: string | null;
  startedAt: string;
  customerJoinedAt?: string | null;
  billRequestedAt?: string | null;
  lastAttendedAt?: string | null;
  endedAt?: string | null;
  minutesOpen: number;
  endReason?: string | null;
  endNote?: string | null;
  endedByManagement?: boolean;
  endedByName?: string | null;
  cleaningRequired?: boolean | null;
  requests: {
    id: string;
    kind: string;
    note?: string | null;
    createdAt: string;
    acknowledgedAt?: string | null;
    acknowledgedByName?: string | null;
    answeredInSeconds?: number | null;
  }[];
  orders: {
    id: string;
    number: number;
    status: string;
    placedAt: string;
    decidedAt?: string | null;
    declineReason?: string | null;
    lines: { name: string; qty: number }[];
  }[];
  bill?: {
    number?: string | null;
    currency: string;
    paymentMethod?: string | null;
    paidAt: string;
    totals: { total?: number };
  } | null;
  rating?: { stars: number; note?: string | null; at: string } | null;
}

export interface TableHistory {
  total: number;
  shown: number;
  sessions: TableHistoryEntry[];
}

const LOCALE = "en-ZA";

/** "14 Sep 2026, 10:42:07": date and time to the second. */
export function stamp(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" })}, ${date.toLocaleTimeString(
    LOCALE,
    { hour: "2-digit", minute: "2-digit", second: "2-digit" },
  )}`;
}

export function money(minor: number | null | undefined, currency = "ZAR"): string {
  if (minor == null) return "";
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export function durationText(minutes: number): string {
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

export function secondsText(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 10) return rest ? `${minutes} min ${rest} sec` : `${minutes} min`;
  return durationText(Math.round(seconds / 60));
}

const END_REASONS: Record<string, string> = {
  paid: "Paid",
  walked_out: "Walked out",
  moved_table: "Moved to another table",
  duplicate_or_error: "Opened by mistake",
  other: "Other",
};

const REQUEST_KINDS: Record<string, string> = {
  menu: "Asked for the menu",
  bill: "Asked for the bill",
  complaint: "Complaint",
  compliment: "Compliment",
  assistance: "Asked for help",
};

/** "Closed by management" (naming who, when known), or null when the waiter closed it or it is still open. */
export function closedByText(entry: Pick<TableHistoryEntry, "endedByManagement" | "endedByName">): string | null {
  if (!entry.endedByManagement) return null;
  return entry.endedByName ? `Closed by management (${entry.endedByName})` : "Closed by management";
}

export function outcomeText(entry: TableHistoryEntry): string {
  if (entry.status !== "ended") return entry.status === "bill_requested" ? "Waiting to pay" : "Open now";
  return END_REASONS[entry.endReason ?? ""] ?? "Ended";
}

export interface TimelineEvent {
  at: string;
  title: string;
  detail?: string;
}

export function buildTimeline(entry: TableHistoryEntry): TimelineEvent[] {
  const events: TimelineEvent[] = [{ at: entry.startedAt, title: "You opened the table" }];
  if (entry.customerJoinedAt) {
    events.push({
      at: entry.customerJoinedAt,
      title: "Guests scanned the table's code",
      detail: entry.tableNickname ? `They called it "${entry.tableNickname}".` : undefined,
    });
  }
  for (const request of entry.requests) {
    events.push({ at: request.createdAt, title: REQUEST_KINDS[request.kind] ?? request.kind, detail: request.note ?? undefined });
    if (request.acknowledgedAt) {
      events.push({
        at: request.acknowledgedAt,
        title: `${request.acknowledgedByName ?? "Someone"} answered`,
        detail: request.answeredInSeconds != null ? `${secondsText(request.answeredInSeconds)} after the request.` : undefined,
      });
    }
  }
  for (const order of entry.orders) {
    const items = order.lines.reduce((sum, line) => sum + line.qty, 0);
    events.push({
      at: order.placedAt,
      title: `Order ${order.number} sent`,
      detail: `${items} ${items === 1 ? "item" : "items"}: ${order.lines.map((l) => `${l.qty} x ${l.name}`).join(", ")}`,
    });
    if (order.decidedAt) {
      const word =
        order.status === "declined" ? "declined" : order.status === "partially_accepted" ? "partly accepted" : order.status === "cancelled" ? "cancelled" : "accepted";
      events.push({ at: order.decidedAt, title: `Order ${order.number} ${word}`, detail: order.declineReason ?? undefined });
    }
  }
  if (entry.billRequestedAt) events.push({ at: entry.billRequestedAt, title: "Bill requested" });
  if (entry.bill) {
    events.push({
      at: entry.bill.paidAt,
      title: `Bill ${entry.bill.number ?? ""} paid`.replace("  ", " "),
      detail: [money(entry.bill.totals.total, entry.bill.currency), entry.bill.paymentMethod ? `by ${entry.bill.paymentMethod}` : ""]
        .filter(Boolean)
        .join(" "),
    });
  }
  if (entry.endedAt) {
    events.push({
      at: entry.endedAt,
      title: `Table closed: ${outcomeText(entry)}`,
      detail: [closedByText(entry), entry.endNote].filter(Boolean).join(". ") || undefined,
    });
  }
  if (entry.rating) {
    events.push({ at: entry.rating.at, title: `Guests rated the service ${entry.rating.stars} out of 5`, detail: entry.rating.note ?? undefined });
  }
  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
