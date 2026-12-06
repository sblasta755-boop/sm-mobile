import { splitBlockedMessage } from "./tableSplit";

describe("splitBlockedMessage", () => {
  it("says who has each part and what to do", () => {
    expect(
      splitBlockedMessage([
        { label: "A", servedByName: "Roco", mine: false },
        { label: "B", servedByName: null, mine: true },
        { label: "C", mine: false },
      ]),
    ).toBe("This table is split. Part A: Roco. Part B: yours. Part C: another waiter. Ask the waiter to hand a part over to you.");
  });
});
