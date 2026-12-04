import {
  configFromDraft,
  draftFromConfig,
  emptyEntryDraft,
  entryDraftProblem,
  entryInput,
  entryProblem,
  feeLabel,
  fromMinor,
  needsEntryForm,
  neededFields,
  toMinor,
} from "./payment";

const none = { firstName: null, lastName: null, phone: null };

describe("amounts", () => {
  it("reads rands into cents and back", () => {
    expect(toMinor("50")).toBe(5000);
    expect(toMinor("R 1 250,50")).toBe(125050);
    expect(toMinor("0")).toBe(0);
    expect(toMinor("")).toBeNull();
    expect(toMinor("abc")).toBeNull();
    expect(fromMinor(5000)).toBe("50");
    expect(fromMinor(5050)).toBe("50.50");
  });
});

describe("the host's draft", () => {
  it("a free game sends no payment and no registration", () => {
    expect(configFromDraft(emptyEntryDraft())).toEqual({ payment: null, registration: null });
  });

  it("builds a fee with the chosen ways, the recommended one and the pay link", () => {
    const d = {
      ...emptyEntryDraft(),
      charge: true,
      fee: "50",
      recommended: "card" as const,
      instructions: " Pay at the bar ",
      link: "https://pay.example/x",
      fullName: true,
      phone: "required" as const,
    };
    expect(entryDraftProblem(d)).toBeNull();
    expect(configFromDraft(d)).toEqual({
      payment: {
        feeMinor: 5000,
        currency: "ZAR",
        methods: ["card", "cash"],
        recommended: "card",
        instructions: "Pay at the bar",
        link: "https://pay.example/x",
        requirePaidToStart: true,
      },
      registration: { fullName: true, phone: "required" },
    });
  });

  it("drops a recommended way that is not allowed and explains what is missing", () => {
    const d = {
      ...emptyEntryDraft(),
      charge: true,
      fee: "20",
      methods: ["cash" as const],
      recommended: "card" as const,
    };
    expect(configFromDraft(d).payment).not.toHaveProperty("recommended");
    expect(entryDraftProblem({ ...d, fee: "" })).toBe("Enter the entry fee");
    expect(entryDraftProblem({ ...d, methods: [] })).toBe("Choose at least one way to pay");
    expect(entryDraftProblem({ ...d, link: "http://insecure" })).toBe(
      "The pay link must start with https://",
    );
  });

  it("round-trips a stored config", () => {
    const cfg = configFromDraft({
      ...emptyEntryDraft(),
      charge: true,
      fee: "75.5",
      phone: "optional",
    });
    expect(
      draftFromConfig({ payment: cfg.payment!, registration: cfg.registration! }),
    ).toMatchObject({
      charge: true,
      fee: "75.50",
      phone: "optional",
    });
    expect(feeLabel(cfg.payment!)).toContain("75");
    expect(feeLabel(undefined)).toBeNull();
  });
});

describe("what a player is asked", () => {
  const reg = { fullName: true, phone: "required" as const };
  const fee = {
    feeMinor: 5000,
    currency: "ZAR",
    methods: ["card" as const, "cash" as const],
    requirePaidToStart: true,
  };

  it("asks only for what they have not given", () => {
    expect(neededFields(reg, none)).toEqual({ fullName: true, phone: "required" });
    expect(neededFields(reg, { firstName: "A", lastName: "B", phone: null })).toEqual({
      fullName: false,
      phone: "required",
    });
    expect(neededFields(reg, { firstName: "A", lastName: "B", phone: "082" })).toEqual({
      fullName: false,
      phone: null,
    });
    expect(neededFields({ fullName: false, phone: "optional" }, none).phone).toBe("optional");
    expect(neededFields(undefined, none)).toEqual({ fullName: false, phone: null });
  });

  it("checks the answers and builds the request", () => {
    const blank = { firstName: "", lastName: "", phone: "", paymentMethod: null };
    expect(entryProblem({ registration: reg, payment: fee }, none, blank)).toBe(
      "Enter your name and surname",
    );
    expect(
      entryProblem({ registration: reg, payment: fee }, none, {
        ...blank,
        firstName: "A",
        lastName: "B",
      }),
    ).toBe("Enter your cellphone number");
    expect(entryProblem({ payment: fee }, none, blank)).toBe("Choose how you will pay");
    const ok = {
      firstName: "Ann",
      lastName: "Lee",
      phone: "0821112222",
      paymentMethod: "cash" as const,
    };
    expect(entryProblem({ registration: reg, payment: fee }, none, ok)).toBeNull();
    expect(entryInput({ payment: fee }, ok)).toEqual({
      paymentMethod: "cash",
      firstName: "Ann",
      lastName: "Lee",
      phone: "0821112222",
    });
    expect(entryInput({}, ok)).not.toHaveProperty("paymentMethod");
  });

  it("knows when a tap is enough", () => {
    expect(needsEntryForm({}, none)).toBe(false);
    expect(needsEntryForm({ payment: fee }, none)).toBe(true);
    expect(
      needsEntryForm({ registration: reg }, { firstName: "A", lastName: "B", phone: "1" }),
    ).toBe(false);
  });
});
