import { actionErrorMessage, attempt, isNotClockedInError } from "./tableActions";

describe("table actions", () => {
  it("recognises the not-clocked-in refusal", () => {
    expect(isNotClockedInError(new Error("Clock in before working with tables"))).toBe(true);
    expect(isNotClockedInError(new Error("This request has already been acknowledged"))).toBe(false);
    expect(isNotClockedInError("nope")).toBe(false);
  });
  it("turns a refusal into a message instead of throwing", async () => {
    const bad = await attempt(async () => {
      throw new Error("Clock in before working with tables");
    });
    expect(bad).toEqual({ ok: false, message: "Clock in before working with tables", notClockedIn: true });
    const good = await attempt(async () => 7);
    expect(good).toEqual({ ok: true, value: 7 });
    expect(actionErrorMessage(undefined)).toBe("Something went wrong. Try again.");
  });
});
