// The manager's view of the floor (GET /table-sessions/overview). Mirrors TableOverview in
// smart-property-operations/src/src/lib/smartclean/api.ts - keep the two in step.

export type TableRiskLevel = "at_risk" | "watch" | "ok";

export interface TableOverviewSession {
  id: string;
  siteId: string;
  locationId: string;
  locationName?: string | null;
  waiterId: string;
  waiterName?: string | null;
  status: string;
  startedAt: string;
  billRequestedAt?: string | null;
  lastAttendedAt?: string | null;
  riskLevel: TableRiskLevel;
  riskReasons: string[];
}

export interface TableOverview {
  sessions: TableOverviewSession[];
  waiters: { waiterId: string; waiterName?: string | null; openTables: number; overloaded: boolean }[];
  maxTablesPerWaiter: number;
}

export const RISK_RANK: Record<TableRiskLevel, number> = { at_risk: 0, watch: 1, ok: 2 };
export const RISK_LABEL: Record<TableRiskLevel, string> = {
  at_risk: "May be leaving",
  watch: "Check on it",
  ok: "On track",
};

/** Worst first, then longest open. */
export function sortFloor(rows: TableOverviewSession[]): TableOverviewSession[] {
  return [...rows].sort(
    (a, b) => RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel] || a.startedAt.localeCompare(b.startedAt),
  );
}

/** Rows whose table or waiter name contains `query` (case-insensitive); everything for a blank query. */
export function filterFloor(rows: TableOverviewSession[], query: string): TableOverviewSession[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (r) => (r.locationName ?? "").toLowerCase().includes(q) || (r.waiterName ?? "").toLowerCase().includes(q),
  );
}
