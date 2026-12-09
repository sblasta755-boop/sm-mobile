// How a waiter's request to share a table reads on screen. Mirrors
// smart-property-operations/src/src/lib/smartclean/splitRequests.ts - keep the two in step.

import type { TableSplitRequestRecord } from "@/types/smartclean";

export const SPLIT_POLL_MS = 4000;

export type SplitAskPhase = "idle" | "waiting" | "accepted" | "declined" | "expired" | "cancelled";

export function phaseOf(request: Pick<TableSplitRequestRecord, "status"> | null): SplitAskPhase {
  if (!request) return "idle";
  return request.status === "pending" ? "waiting" : request.status;
}

/** The line shown while waiting and after the answer. */
export function splitAskMessage(phase: SplitAskPhase, servedBy?: string | null, section?: string | null): string {
  const who = servedBy ?? "The waiter";
  // Asking for one part of a split table. Once accepted the part is the asker's, so nobody else is named.
  if (section && phase === "accepted") return `Part ${section} is yours.`;
  if (section && phase === "declined") return `You can't take part ${section}. Choose a different part.`;
  switch (phase) {
    case "waiting":
      return `Waiting for ${who} to answer. They have been notified.`;
    case "accepted":
      return `${who} accepted. The table is split and you have a part.`;
    case "declined":
      return `${who} declined. They are not splitting this table right now.`;
    case "expired":
      return `${who} did not answer in time. You can ask again.`;
    case "cancelled":
      return "Request cancelled.";
    default:
      return "";
  }
}

/** The label on the button that asks. */
export const splitAskLabel = (servedBy?: string | null) => (servedBy ? `Ask ${servedBy} to split this table` : "Ask to split this table");

/** One part of a split table, as the scan answer lists it. */
export interface SplitPart {
  label: string;
  servedByName?: string | null;
  mine: boolean;
  sessionId: string;
  /** Nobody is using this part yet, so it can be asked for. */
  requestable?: boolean;
}

/** "Part A - Sblasta855", "Part B - yours". */
export const partRowLabel = (part: SplitPart) =>
  `Part ${part.label} - ${part.mine ? "yours" : (part.servedByName ?? "another waiter")}`;

/** Shown when every part somebody else serves is already in use. */
export const NONE_FREE_MESSAGE = "Every part is in use. Ask a waiter to add a part, then scan again.";

export const noPartFree = (parts: SplitPart[]) => parts.some((p) => !p.mine) && !parts.some((p) => !p.mine && p.requestable);

/** The button that asks one part's waiter for it. */
export const askPartLabel = (part: Pick<SplitPart, "label"> & Partial<SplitPart>) =>
  part.servedByName ? `Ask ${part.servedByName} for part ${part.label}` : `Ask for part ${part.label}`;
