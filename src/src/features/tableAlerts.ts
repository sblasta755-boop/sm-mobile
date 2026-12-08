// The pure half of the table alert buttons (see notificationActions.ts): which buttons each alert has, and how to
// read what the server sent. No native imports, so it is tested directly.

export type TableAction = "on_my_way" | "done" | "attended" | "going";

export const TABLE_ACTION_SETS: Record<string, { identifier: TableAction; buttonTitle: string }[]> = {
  table_request: [
    { identifier: "on_my_way", buttonTitle: "On my way" },
    { identifier: "done", buttonTitle: "Done" },
  ],
  table_risk: [{ identifier: "attended", buttonTitle: "Attended" }],
  table_unclaimed: [{ identifier: "going", buttonTitle: "I'm going" }],
};

export type TableAlertData = {
  actionSet: string;
  actionTicket: string;
  alertTitle?: string;
  alertBody?: string;
  category?: string;
  relatedId?: string;
  notificationId?: string;
  sessionId?: string;
  locationId?: string;
  requestKind?: string;
};

export function isTableAction(value: string): value is TableAction {
  return Object.values(TABLE_ACTION_SETS).some((actions) => actions.some((a) => a.identifier === value));
}

function parse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** The table alert inside whatever shape it arrived in: a notification's data, or the background task's payload
 * (where Android hands the message data over as a JSON string). Null for any other notification. */
export function readTableAlert(payload: unknown): TableAlertData | null {
  const source = payload as Record<string, unknown> | null | undefined;
  if (!source || typeof source !== "object") return null;
  if (typeof source.actionSet === "string" && typeof source.actionTicket === "string") {
    return source.actionSet in TABLE_ACTION_SETS ? (source as unknown as TableAlertData) : null;
  }
  for (const key of ["data", "dataString", "body"]) {
    const found = readTableAlert(parse(source[key]));
    if (found) return found;
  }
  return null;
}

/** One alert per table and subject: a repeat replaces the earlier one instead of stacking. */
export function alertIdentifier(data: TableAlertData): string {
  return `table:${data.sessionId ?? data.locationId ?? data.relatedId ?? "?"}:${data.requestKind ?? data.actionSet}`;
}
