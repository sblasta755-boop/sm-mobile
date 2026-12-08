import type { PrepTicket } from "@/types/smartclean";

// Mirrors smart-property-operations/src/src/lib/smartclean/prep.ts.

/** "just now", "6 min", "1 h 5 min": how long a ticket has been waiting. */
export function waitingFor(sentAt: string, now: number = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(sentAt).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** What a ticket is found by in the search box. */
export function ticketText(ticket: PrepTicket): (string | null | undefined)[] {
  return [
    ticket.tableName,
    `Order ${ticket.orderNumber}`,
    ticket.stationName,
    ticket.waiterName,
    ...ticket.lines.map((line) => line.name),
  ];
}
