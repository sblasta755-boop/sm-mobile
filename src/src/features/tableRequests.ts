// Guest requests folded for the waiter: the same ask repeated while nobody has answered is one card with a count
// ("Needs help x17"). Mirrors smart-property-operations/src/src/lib/smartclean/tableRequests.ts - keep the two in step.

export interface FoldableRequest {
  id: string;
  kind: string;
  createdAt: string;
  note?: string | null;
}

export interface RequestGroup {
  kind: string;
  count: number;
  ids: string[];
  /** When the first of them was asked, so "waiting" is how long the longest-waiting guest has waited. */
  oldestAt: string;
  /** What guests wrote, each once, earliest first, up to three. */
  notes: string[];
  /** Further distinct notes not shown. */
  moreNotes: number;
}

const MAX_NOTES = 3;

/** One group per kind, complaints first, then the longest-waiting. */
export function groupRequests(requests: FoldableRequest[]): RequestGroup[] {
  const byKind = new Map<string, FoldableRequest[]>();
  for (const r of [...requests].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())) {
    byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), r]);
  }
  const groups = [...byKind.entries()].map(([kind, rows]) => {
    const notes = [...new Set(rows.map((r) => r.note?.trim()).filter((n): n is string => !!n))];
    return {
      kind,
      count: rows.length,
      ids: rows.map((r) => r.id),
      oldestAt: rows[0].createdAt,
      notes: notes.slice(0, MAX_NOTES),
      moreNotes: Math.max(0, notes.length - MAX_NOTES),
    };
  });
  return groups.sort(
    (a, b) =>
      Number(b.kind === "complaint") - Number(a.kind === "complaint") ||
      new Date(a.oldestAt).getTime() - new Date(b.oldestAt).getTime(),
  );
}

/** "x17", or nothing for a single request. */
export const countBadge = (count: number): string | null => (count > 1 ? `x${count}` : null);

/** The label on the one button that answers the card. */
export const acknowledgeLabel = (count: number): string => (count > 1 ? `Acknowledge all (${count})` : "Acknowledge");
