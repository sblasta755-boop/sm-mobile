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
export function splitAskMessage(phase: SplitAskPhase, servedBy?: string | null): string {
  const who = servedBy ?? "The waiter";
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
}

/** "Part A - Sblasta855", "Part B - yours". */
export const partRowLabel = (part: SplitPart) =>
  `Part ${part.label} - ${part.mine ? "yours" : (part.servedByName ?? "another waiter")}`;

/** Shown instead of the ask buttons when the table already has as many parts as it can. */
export const FULL_MESSAGE =
  "This table already has the most parts it can be split into. Ask a waiter to hand you a part.";

/** The button that asks one part's waiter to share the table. */
export const askPartLabel = (part: SplitPart) =>
  part.servedByName ? `Ask ${part.servedByName} to share part ${part.label}` : `Ask to share part ${part.label}`;
