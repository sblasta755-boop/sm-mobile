// Helpers for a table that has been split into parts. The web app has the same wording
// (smart-property-operations/src/src/components/smartclean/tables/SplitTableActions.tsx).

export interface SplitPart {
  label: string;
  servedByName?: string | null;
  mine: boolean;
}

/** What to tell a waiter who scanned a split table where they have no single part to open. */
export function splitBlockedMessage(parts: SplitPart[]): string {
  const lines = parts.map((p) => `Part ${p.label}: ${p.mine ? "yours" : (p.servedByName ?? "another waiter")}`);
  return `This table is split. ${lines.join(". ")}. Ask the waiter to hand a part over to you.`;
}

export const PART_COUNTS = [2, 3, 4] as const;
