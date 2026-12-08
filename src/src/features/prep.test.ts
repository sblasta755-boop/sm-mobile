import { ticketText, waitingFor } from "./prep";
import type { PrepTicket } from "@/types/smartclean";

describe("prep orders", () => {
  it("says how long a ticket has waited", () => {
    const now = new Date("2026-12-07T12:00:00Z").getTime();
    expect(waitingFor("2026-12-07T12:00:00Z", now)).toBe("just now");
    expect(waitingFor("2026-12-07T11:54:00Z", now)).toBe("6 min");
    expect(waitingFor("2026-12-07T10:55:00Z", now)).toBe("1 h 5 min");
  });

  it("is searched by table, order, station and item", () => {
    const ticket = {
      tableName: "Table 4", orderNumber: 7, stationName: "Bar", waiterName: "Sam", lines: [{ name: "Cola" }],
    } as unknown as PrepTicket;
    expect(ticketText(ticket)).toEqual(["Table 4", "Order 7", "Bar", "Sam", "Cola"]);
  });
});
