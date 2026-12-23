import {
  DEFAULT_POOL_SETTINGS,
  EMPTY_APPLICATION,
  NOT_AVAILABLE,
  applicationProblem,
  cuisines,
  declineProblem,
  directoryFilter,
  payoutTotals,
  pool,
  poolSettingsProblem,
  poolTripPrice,
  previewOffers,
  previewPayouts,
  previewVendors,
  priceText,
  withinBudget,
} from "./pool";

describe("pool prices and settings", () => {
  it("prices a trip from the sample bands and refuses what is too far", () => {
    expect(poolTripPrice(1500)).toBe(3500);
    expect(poolTripPrice(2000)).toBe(3500);
    expect(poolTripPrice(2001)).toBe(5500);
    expect(poolTripPrice(10001)).toBeNull();
    expect(poolTripPrice(null)).toBeNull();
    expect(priceText(null)).toBe("Too far for the pool");
    expect(priceText(5500)).toBe("R55.00");
    expect(withinBudget(5500, 5000)).toBe(false);
    expect(withinBudget(null, 5000)).toBe(false);
  });
  it("checks the vendor's pool settings", () => {
    expect(poolSettingsProblem(DEFAULT_POOL_SETTINGS)).toBeNull();
    expect(poolSettingsProblem({ ...DEFAULT_POOL_SETTINGS, maxPerTripCents: 500 })).toContain(
      "R10 to R500",
    );
    expect(poolSettingsProblem({ ...DEFAULT_POOL_SETTINGS, autoAskAfterMinutes: 0 })).toContain(
      "1 to 60",
    );
  });
});

describe("joining the pool", () => {
  it("stops each step until it is done and collects nothing sensitive", () => {
    const d = { ...EMPTY_APPLICATION };
    expect(applicationProblem("about", d)).toContain("name");
    expect(applicationProblem("about", { ...d, displayName: "Sipho", phone: "082 123" })).toContain(
      "phone",
    );
    expect(
      applicationProblem("about", { ...d, displayName: "Sipho", phone: "0821234567" }),
    ).toBeNull();
    expect(applicationProblem("vehicle", d)).toContain("how you ride");
    expect(applicationProblem("vehicle", { ...d, vehicle: "motorbike" })).toContain("plate");
    expect(applicationProblem("vehicle", { ...d, vehicle: "bicycle" })).toBeNull();
    expect(applicationProblem("areas", d)).toContain("area");
    expect(applicationProblem("documents", d)).toBeNull();
    expect(applicationProblem("payouts", d)).toBeNull();
    expect(applicationProblem("terms", d)).toContain("agree");
    expect(applicationProblem("terms", { ...d, agreed: true })).toBeNull();
    expect(Object.keys(EMPTY_APPLICATION).join(" ")).not.toMatch(/bank|account|idnumber|passport/i);
  });
  it("totals a rider's statement", () => {
    expect(payoutTotals(previewPayouts(0))).toEqual({
      paidCents: 112100,
      waitingCents: 44700,
      trips: 31,
    });
    expect(previewOffers().every((o) => !/\d/.test(o.place.split(",")[0].split(" ")[0]))).toBe(
      true,
    );
  });
});

describe("the directory and the stub", () => {
  it("filters by words, open now, delivers to me and cuisine", () => {
    const v = previewVendors();
    const none = { q: "", openNow: false, deliversToMe: false, cuisine: "" };
    expect(directoryFilter(v, none)).toHaveLength(3);
    expect(directoryFilter(v, { ...none, q: "rosebank" })).toHaveLength(1);
    expect(directoryFilter(v, { ...none, openNow: true })).toHaveLength(2);
    expect(directoryFilter(v, { ...none, openNow: true, deliversToMe: true })).toHaveLength(1);
    expect(directoryFilter(v, { ...none, cuisine: "Salads" })[0].name).toBe("Green Bowl");
    expect(cuisines(v)).toContain("Braai");
  });
  it("never sends, matches or pays anything", async () => {
    expect((await pool.requestRider({ deliveryId: "d" })).message).toBe(NOT_AVAILABLE);
    expect((await pool.apply(EMPTY_APPLICATION)).status).toBe("unavailable");
    expect((await pool.answerOffer({ offerId: "o", accept: true })).message).toContain(
      "Nothing was sent",
    );
    expect(declineProblem("no")).toContain("why");
    expect(declineProblem("Documents unclear")).toBeNull();
  });
});
