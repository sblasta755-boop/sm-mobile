import { NONE_FREE_MESSAGE, noPartFree, askPartLabel, partRowLabel, phaseOf, splitAskLabel, splitAskMessage } from "./splitRequests";

describe("split request wording", () => {
  it("maps a request's status to what the asker sees", () => {
    expect(phaseOf(null)).toBe("idle");
    expect(phaseOf({ status: "pending" })).toBe("waiting");
    expect(phaseOf({ status: "accepted" })).toBe("accepted");
    expect(phaseOf({ status: "declined" })).toBe("declined");
  });
  it("names the waiter in the messages and the button", () => {
    expect(splitAskLabel("Sblasta855")).toBe("Ask Sblasta855 to split this table");
    expect(splitAskLabel()).toBe("Ask to split this table");
    expect(splitAskMessage("waiting", "Sblasta855")).toContain("Sblasta855");
    expect(splitAskMessage("expired")).toContain("ask again");
    expect(splitAskMessage("idle")).toBe("");
  });
});

describe("split parts wording", () => {
  it("labels each part and its ask button", () => {
    expect(partRowLabel({ label: "A", servedByName: "Sblasta855", mine: false, sessionId: "s1" })).toBe("Part A - Sblasta855");
    expect(partRowLabel({ label: "B", mine: true, sessionId: "s2" })).toBe("Part B - yours");
    expect(partRowLabel({ label: "C", mine: false, sessionId: "s3" })).toBe("Part C - another waiter");
    expect(askPartLabel({ label: "A", servedByName: "Sblasta855", mine: false, sessionId: "s1" })).toBe("Ask Sblasta855 for part A");
    expect(askPartLabel({ label: "A", mine: false, sessionId: "s1" })).toBe("Ask for part A");
    expect(NONE_FREE_MESSAGE).toContain("add a part");
    expect(noPartFree([{ label: "A", mine: false, sessionId: "s1" }])).toBe(true);
    expect(noPartFree([{ label: "A", mine: false, sessionId: "s1", requestable: true }])).toBe(false);
    expect(noPartFree([{ label: "A", mine: true, sessionId: "s1" }])).toBe(false);
    expect(splitAskMessage("declined", "Mia", "A")).toBe("You can't take part A. Choose a different part.");
    expect(splitAskMessage("accepted", "Mia", "A")).toBe("Part A is yours.");
  });
});
