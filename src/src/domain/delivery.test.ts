import {
  routingLine,
  dayFromDraft,
  dayLabel,
  dayProblem,
  pickupWarnings,
  accessText,
  differenceText,
  handedInCents,
  backText,
  outBannerText,
  answerCountdown,
  parsePrepMinutes,
  driverLine,
  riderLabel,
  whoDeliversText,
  centsToInput,
  coordinatesText,
  describeRule,
  distanceText,
  mapsUrl,
  minutesText,
  pinSummary,
  emptyFeeDraft,
  feeDraftFromRule,
  feeDraftProblem,
  feeRuleFromDraft,
  hoursProblem,
  parseCoordinate,
  riderNext,
  since,
  toCents,
  LOCATION_CONSENT_LINES,
  averageText,
  retentionProblem,
  sharingBanner,
  shouldShare,
  canPickUpTrip,
  runSettingsProblem,
  stopText,
  dispatchSettingsProblem,
  offerCountdownText,
  offerSecondsLeft,
  riderRatingText,
} from "./delivery";

describe("delivery wording and steps", () => {
  it("offers a rider only the next step, never a skip", () => {
    expect(riderNext("assigned")).toEqual({ to: "picked_up", label: "Picked up" });
    expect(riderNext("picked_up")?.to).toBe("arrived");
    expect(riderNext("arrived")?.to).toBe("delivered");
    for (const done of ["new", "delivered", "failed", "cancelled"] as const) expect(riderNext(done)).toBeNull();
  });

  it("says how long ago in plain words", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(since(null, now)).toBe("");
    expect(since("2026-12-22T09:59:50Z", now)).toBe("just now");
    expect(since("2026-12-22T09:30:00Z", now)).toBe("30 min ago");
    expect(since("2026-12-22T07:15:00Z", now)).toBe("2 h 45 min ago");
  });

  it("turns typed rands into whole cents and ignores nonsense", () => {
    expect(toCents("12,50")).toBe(1250);
    expect(toCents("150")).toBe(15000);
    expect(toCents("")).toBe(0);
    expect(toCents("abc")).toBe(0);
    expect(toCents("-5")).toBe(0);
  });
});

describe("site fee rules", () => {
  it("turns a flat draft into a rule and back", () => {
    const draft = { ...emptyFeeDraft(), flat: "35", freeOver: "250" };
    expect(feeDraftProblem(draft, 5000)).toBeNull();
    const rule = feeRuleFromDraft(draft);
    expect(rule).toEqual({ kind: "flat", feeCents: 3500, freeOverCents: 25000 });
    expect(feeDraftFromRule(rule).flat).toBe("35.00");
    expect(describeRule(rule)).toBe("R35.00 flat; free over R250.00");
  });

  it("builds bands in metres and refuses bad ones", () => {
    const good = {
      kind: "bands" as const,
      flat: "",
      freeOver: "",
      bands: [
        { km: "2", fee: "25" },
        { km: "5", fee: "45" },
      ],
    };
    expect(feeRuleFromDraft(good).bands).toEqual([
      { upToM: 2000, feeCents: 2500 },
      { upToM: 5000, feeCents: 4500 },
    ]);
    expect(feeDraftProblem(good, 5000)).toBeNull();
    expect(feeDraftProblem(good, 3000)).toMatch(/radius/);
    expect(
      feeDraftProblem(
        {
          ...good,
          bands: [
            { km: "5", fee: "45" },
            { km: "2", fee: "25" },
          ],
        },
        null,
      ),
    ).toMatch(/longer/);
    expect(feeDraftProblem({ ...good, bands: [{ km: "", fee: "25" }] }, null)).toMatch(/distance/);
    expect(feeDraftProblem({ ...good, bands: [{ km: "2", fee: "" }] }, null)).toMatch(/fee/);
  });

  it("needs a flat fee", () => {
    expect(feeDraftProblem(emptyFeeDraft(), null)).toMatch(/fee/);
  });

  it("shows nothing for a zero amount in an input", () => {
    expect(centsToInput(0)).toBe("");
    expect(centsToInput(2550)).toBe("25.50");
  });

  it("checks coordinates and opening times", () => {
    expect(parseCoordinate("-26,2", 90)).toBe(-26.2);
    expect(parseCoordinate("95", 90)).toBeNull();
    expect(parseCoordinate("", 180)).toBeNull();
    expect(hoursProblem({ mon: [["09:00", "17:00"]] })).toBeNull();
    expect(hoursProblem({ mon: [["17:00", "09:00"]] })).toMatch(/after/);
    expect(hoursProblem({ mon: [["9am", "5pm"]] })).toMatch(/09:00/);
  });
});

describe("the drop-off pin wording", () => {
  it("says distance and time in plain words", () => {
    expect(distanceText(850)).toBe("850 m");
    expect(distanceText(3400)).toBe("3.4 km");
    expect(minutesText(1398)).toBe("about 23 min");
    expect(minutesText(10)).toBe("about 1 min");
  });

  it("says nothing until there is a distance, and warns when outside the area", () => {
    expect(pinSummary(null)).toBeNull();
    expect(pinSummary({ distanceM: null, seconds: null, outsideArea: false })).toBeNull();
    expect(pinSummary({ distanceM: 3400, seconds: 600, outsideArea: false })).toBe("3.4 km from the site, about 10 min.");
    expect(pinSummary({ distanceM: 9000, seconds: 1500, outsideArea: true })).toMatch(/^Outside the delivery area\./);
  });

  it("shows coordinates and builds a maps link", () => {
    expect(coordinatesText(-26.2, 28)).toBe("-26.20000, 28.00000");
    expect(mapsUrl(-26.2, 28)).toBe("https://www.google.com/maps/search/?api=1&query=-26.2,28");
  });
});

describe("who delivers", () => {
  it("names the driver the way the site chose", () => {
    expect(driverLine("owner", "Sipho")).toBe("Sipho is bringing your order.");
    expect(driverLine("rider", "Sipho")).toBe("Your rider is Sipho.");
    expect(driverLine("rider", "")).toBe("");
    expect(whoDeliversText("self", "Sipho", 1)).toBe("Sipho delivers every order; one delivery at a time");
    expect(whoDeliversText("self", "", 2)).toBe("Whoever is delivering takes each order; up to 2 at a time");
    expect(whoDeliversText("team", "", 1)).toContain("dispatcher");
    expect(riderLabel({ name: "Ann", openJobs: 2, alsoRides: true })).toBe("Ann (manager, 2 open)");
    expect(riderLabel({ name: "Bo", openJobs: 0, alsoRides: false })).toBe("Bo");
  });
});

describe("the vendor's orders", () => {
  it("words the countdown", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(answerCountdown("2026-12-22T10:07:00Z", now)).toBe("Answer in 7 min");
    expect(answerCountdown("2026-12-22T09:59:00Z", now)).toBe("Overdue");
    expect(answerCountdown(null, now)).toBe("");
  });
  it("checks the prep time", () => {
    expect(parsePrepMinutes("20")).toBe(20);
    expect(parsePrepMinutes(" 240 ")).toBe(240);
    expect(parsePrepMinutes("0")).toBeNull();
    expect(parsePrepMinutes("241")).toBeNull();
    expect(parsePrepMinutes("1.5")).toBeNull();
    expect(parsePrepMinutes("")).toBeNull();
  });
});

describe("out on a delivery", () => {
  it("words the wait", () => {
    expect(backText(1)).toBe("back in about a minute");
    expect(backText(12)).toBe("back in about 12 minutes");
    const banner = outBannerText({ backAt: "2026-12-22T10:00:00Z", minutes: 5, behaviour: "pause", covered: true }, "Stall");
    expect(banner).toContain("Stall: out on a delivery, back in about 5 minutes");
    expect(banner).toContain("Someone else is here");
  });
});

describe("temporary riders and settling up", () => {
  it("words access and the gap", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(accessText("permanent", null, now)).toBe("");
    expect(accessText("ended", "2026-12-22T09:00:00Z", now)).toBe("Access ended");
    expect(accessText("expiring", "2026-12-22T10:30:00Z", now)).toBe("Ends in 30 min");
    expect(differenceText(0)).toBe("Matches");
    expect(differenceText(-1000)).toBe("Short by R10.00");
    expect(differenceText(250)).toBe("Over by R2.50");
    expect(handedInCents("R 150,50")).toBe(15050);
    expect(handedInCents("abc")).toBeNull();
  });
});

describe("the table service link", () => {
  it("only warns when linked and something is wrong", () => {
    expect(pickupWarnings({ linked: false, foodReady: false, openTickets: 3 })).toEqual([]);
    expect(pickupWarnings({ linked: true, foodReady: true, openTickets: 0 })).toEqual([]);
    expect(pickupWarnings({ linked: true, foodReady: false, openTickets: 0 })).toEqual(["The kitchen has not marked this order ready."]);
    const both = pickupWarnings({ linked: true, foodReady: false, openTickets: 2 });
    expect(both).toHaveLength(2);
    expect(both[1]).toContain("2 orders to make");
  });
});

describe("special days", () => {
  it("words a day and checks the editor", () => {
    expect(dayLabel({ date: "2026-12-27", deliver: false })).toContain("not delivering");
    const spot = { name: "Market", address: "1 Market St", lat: -26.1, lng: 28.1 };
    expect(dayLabel({ date: "2026-12-27", deliver: true, hours: [["12:00", "15:00"]], pickup: spot })).toContain("delivering 12:00 to 15:00 at Market");
    const base = { date: "2026-12-27", deliver: true, from: "", to: "", spot: null, wantSpot: false };
    expect(dayProblem(base, [], "2026-12-22")).toBeNull();
    expect(dayProblem({ ...base, date: "2026-12-20" }, [], "2026-12-22")).toBe("Choose today or a day ahead");
    expect(dayProblem(base, ["2026-12-27"], "2026-12-22")).toBe("That date is already in the list");
    expect(dayProblem({ ...base, from: "15:00", to: "12:00" }, [], "2026-12-22")).toBe("The day must close after it opens");
    expect(dayProblem({ ...base, wantSpot: true }, [], "2026-12-22")).toBe("Choose where you will be on the map");
    expect(dayFromDraft({ ...base, deliver: false, from: "12:00", to: "15:00", spot, wantSpot: true, note: "" })).toEqual({ date: "2026-12-27", deliver: false });
  });
});

describe("road distances", () => {
  it("marks an estimate and words the routing status", () => {
    expect(pinSummary({ distanceM: 3400, seconds: 600, outsideArea: false, routeSource: "estimate" })).toContain("(estimated)");
    expect(pinSummary({ distanceM: 3400, seconds: 600, outsideArea: false, routeSource: "road" })).not.toContain("estimated");
    expect(routingLine({ source: "road", configured: true, lastFailureAt: null })).toBe("Using road distances");
    expect(routingLine({ source: "estimate", configured: false, lastFailureAt: null })).toContain("no routing server");
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(routingLine({ source: "estimate", configured: true, lastFailureAt: "2026-12-22T09:30:00Z" }, now)).toContain("did not answer");
    expect(routingLine({ source: "estimate", configured: true, lastFailureAt: "2026-12-21T09:30:00Z" }, now)).toBe("Distances are estimates");
  });
});

describe("ratings (slice 2b)", () => {
  it("always shows the count with an average", () => {
    expect(averageText(4.6, 23)).toBe("4.6 from 23 ratings");
    expect(averageText(5, 1)).toBe("5.0 from 1 rating");
    expect(averageText(null, 0)).toBe("No ratings yet");
  });
  it("hides a rider's average until they have enough ratings", () => {
    expect(riderRatingText({ average: null, count: 0, minimum: 5, days: 30 })).toBe("No ratings yet");
    expect(riderRatingText({ average: null, count: 3, minimum: 5, days: 30 })).toContain("3 of 5");
    expect(riderRatingText({ average: 4.6, count: 23, minimum: 5, days: 30 })).toBe("Your rating 4.6 from 23 ratings");
  });
});

describe("offers (slice 2c)", () => {
  it("counts the offer down from when it was fetched and never below zero", () => {
    expect(offerSecondsLeft(90, 1000, 1000)).toBe(90);
    expect(offerSecondsLeft(90, 1000, 31000)).toBe(60);
    expect(offerSecondsLeft(5, 1000, 60000)).toBe(0);
    expect(offerCountdownText(75)).toBe("1m 15s left");
    expect(offerCountdownText(0)).toBe("This offer has ended");
  });
  it("checks the dispatch settings only when jobs are given out by the system", () => {
    expect(dispatchSettingsProblem("manual", 0, 0, 0)).toBeNull();
    expect(dispatchSettingsProblem("offer", 20, 10, 20)).toContain("30 to 300");
    expect(dispatchSettingsProblem("assign", 0, 10, 20)).toBeNull();
  });
});

describe("trips (slice 2d)", () => {
  it("words a stop and checks the settings only when trips are on", () => {
    expect(stopText(2, 3)).toBe("Stop 2 of 3");
    expect(runSettingsProblem(false, 9, 0, 0, 0)).toBeNull();
    expect(runSettingsProblem(true, 5, 1500, 15, 25)).toContain("2 to 4");
    expect(runSettingsProblem(true, 3, 1500, 15, 25)).toBeNull();
  });
  it("offers Pick up all only while a stop is still waiting to be collected", () => {
    expect(canPickUpTrip({ stops: [{ status: "assigned" }] } as never)).toBe(true);
    expect(canPickUpTrip({ stops: [{ status: "delivered" }] } as never)).toBe(false);
  });
});

describe("live location (slice 2e)", () => {
  it("shares only with consent, never while paused, and only for a job or an opted-in available rider", () => {
    const base = { consented: true, onTheRoad: false, available: true, shareWhileAvailable: false, paused: false };
    expect(shouldShare({ ...base, consented: false, onTheRoad: true })).toBeNull();
    expect(shouldShare({ ...base, onTheRoad: true })).toBe("job");
    expect(shouldShare({ ...base, onTheRoad: true, paused: true })).toBeNull();
    expect(shouldShare(base)).toBeNull();
    expect(shouldShare({ ...base, shareWhileAvailable: true })).toBe("available");
  });
  it("words what the rider and the dispatcher see", () => {
    expect(sharingBanner("job")).toContain("this delivery");
    expect(retentionProblem(0)).toContain("1 to 90");
    expect(LOCATION_CONSENT_LINES.join(" ")).toContain("stop sharing at any time");
  });
});
