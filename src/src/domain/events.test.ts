import {
  EVENT_MODULES,
  badgeLabel,
  broughtInSummary,
  countdown,
  dateBlock,
  timelineTrack,
  moduleLabel,
  workspaceNote,
  workspaceStatus,
  timelineRows,
  blankEventForm,
  inputFromForm,
  normalizeWall,
  sameDayNextYear,
  timelineProblem,
  wallTime,
} from "./events";

describe("wallTime", () => {
  it("reads a moment in the event's own zone", () => {
    expect(wallTime("2027-03-01T08:00:00Z", "Africa/Johannesburg")).toBe("2027-03-01T10:00");
    expect(wallTime("2027-03-01T23:30:00Z", "Africa/Johannesburg")).toBe("2027-03-02T01:30");
  });
});

describe("normalizeWall", () => {
  it("accepts a space or a T and pads the hour", () => {
    expect(normalizeWall("2027-03-03 10:00")).toBe("2027-03-03T10:00");
    expect(normalizeWall(" 2027-03-03T9:05 ")).toBe("2027-03-03T09:05");
  });
  it("refuses anything that is not a real moment", () => {
    expect(normalizeWall("2027-02-30 10:00")).toBeNull();
    expect(normalizeWall("2027-03-03 24:00")).toBeNull();
    expect(normalizeWall("2027-03-03 10:60")).toBeNull();
    expect(normalizeWall("03/03/2027 10:00")).toBeNull();
    expect(normalizeWall("")).toBeNull();
  });
});

describe("timelineProblem", () => {
  const ok = {
    ...blankEventForm(),
    buildStart: "2027-03-01 08:00",
    liveStart: "2027-03-03 10:00",
    liveEnd: "2027-03-04 22:00",
    teardownEnd: "2027-03-05 18:00",
  };
  it("accepts an ordered timeline and one with no build or teardown", () => {
    expect(timelineProblem(ok)).toBeNull();
    expect(timelineProblem({ ...ok, buildStart: "", teardownEnd: "" })).toBeNull();
  });
  it("names what is wrong", () => {
    expect(timelineProblem({ ...ok, liveStart: "" })).toMatch(/doors open and close/);
    expect(timelineProblem({ ...ok, liveStart: "soon" })).toMatch(/Write times like/);
    expect(timelineProblem({ ...ok, buildStart: "later" })).toMatch(/Write times like/);
    expect(timelineProblem({ ...ok, liveEnd: ok.liveStart })).toMatch(/end after it starts/);
    expect(timelineProblem({ ...ok, buildStart: "2027-03-03 11:00" })).toMatch(/Build/);
    expect(timelineProblem({ ...ok, teardownEnd: "2027-03-04 21:00" })).toMatch(/Teardown/);
    expect(timelineProblem({ ...ok, teardownEnd: "2027-09-01 00:00" })).toMatch(/120 days/);
  });
});

describe("inputFromForm", () => {
  it("trims, normalises and turns blank optional fields into null", () => {
    expect(
      inputFromForm({
        ...blankEventForm(),
        name: "  Fest ",
        liveStart: "2027-03-03 10:00",
        liveEnd: "2027-03-04 22:00",
        expectedAttendance: " 5000 ",
      }),
    ).toMatchObject({
      name: "Fest",
      liveStart: "2027-03-03T10:00",
      buildStart: null,
      teardownEnd: null,
      expectedAttendance: 5000,
    });
  });
});

describe("sameDayNextYear", () => {
  it("keeps the time and moves the year", () => {
    expect(sameDayNextYear("2027-03-03T10:00")).toBe("2028-03-03 10:00");
    expect(sameDayNextYear("2027-12-31 23:59")).toBe("2028-12-31 23:59");
  });
});

describe("badgeLabel", () => {
  it("shows the phase while live, otherwise the status", () => {
    expect(badgeLabel({ status: "live", phase: "teardown" })).toBe("Teardown");
    expect(badgeLabel({ status: "scheduled", phase: "upcoming" })).toBe("Scheduled");
    // taken live before build starts: Live, never "Not started"
    expect(badgeLabel({ status: "live", phase: "upcoming" })).toBe("Live");
    expect(badgeLabel({ status: "draft", phase: null })).toBe("Draft");
  });
});

describe("timelineRows", () => {
  const e = { buildStart: "2027-03-03T08:00:00Z", liveStart: "2027-03-03T08:00:00Z", liveEnd: "2027-03-04T08:00:00Z", teardownEnd: "2027-03-04T08:00:00Z" };
  it("leaves out a build or teardown that was never set", () => {
    expect(timelineRows(e).map(([, v]) => v)).toEqual([null, e.liveStart, e.liveEnd, null]);
  });
  it("keeps them when they differ", () => {
    const set = { ...e, buildStart: "2027-03-01T08:00:00Z", teardownEnd: "2027-03-05T08:00:00Z" };
    expect(timelineRows(set).map(([, v]) => v)).toEqual([set.buildStart, set.liveStart, set.liveEnd, set.teardownEnd]);
  });
});

describe("event modules", () => {
  it("a new event starts with incidents and the noticeboard, and sends its modules", () => {
    const f = { ...blankEventForm(), name: "Fest", liveStart: "2027-03-03 10:00", liveEnd: "2027-03-04 10:00" };
    expect(f.modules).toEqual(["incidents", "noticeboard"]);
    expect(inputFromForm(f).modules).toEqual(["incidents", "noticeboard"]);
  });
  it("names every module and falls back to the key", () => {
    for (const key of Object.keys(EVENT_MODULES)) expect(moduleLabel(key)).not.toBe(key);
    expect(moduleLabel("something_new")).toBe("something_new");
  });
});

describe("workspace wording", () => {
  it("tells each state apart", () => {
    expect(workspaceStatus({ hasWorkspace: true, status: "live" })).toBe("Workspace ready");
    expect(workspaceStatus({ hasWorkspace: false, status: "draft" })).toBe("Workspace made when published");
    expect(workspaceStatus({ hasWorkspace: false, status: "live" })).toBe("Workspace made when you open it");
    expect(workspaceNote({ hasWorkspace: false, status: "closed" })).toMatch(/has none/);
  });
});

describe("countdown and track", () => {
  const H = 3_600_000;
  const base = Date.parse("2027-03-03T08:00:00Z");
  const e = {
    status: "scheduled" as const,
    buildStart: new Date(base).toISOString(),
    liveStart: new Date(base + 10 * H).toISOString(),
    liveEnd: new Date(base + 20 * H).toISOString(),
    teardownEnd: new Date(base + 30 * H).toISOString(),
  };
  it("says where the event stands", () => {
    expect(countdown(e, base - 3 * H)).toBe("Build starts in 3 h");
    expect(countdown(e, base + 7 * H)).toBe("Build under way, doors open in 3 h");
    expect(countdown({ ...e, status: "live" }, base + 15 * H)).toBe("Doors open, closing in 5 h");
    expect(countdown({ ...e, status: "live" }, base + 25 * H)).toBe("Teardown, ends in 5 h");
    expect(countdown({ ...e, status: "draft" }, base)).toBe("Draft, not published yet");
    expect(countdown({ ...e, status: "closed" }, base + 30 * H + 72 * H)).toBe("Ended 3 d ago");
  });
  it("leaves out build and teardown when there are none, and measures progress", () => {
    const short = { ...e, buildStart: e.liveStart, teardownEnd: e.liveEnd };
    expect(timelineTrack(short, base).stops.map((s) => s.key)).toEqual(["open", "close"]);
    const mid = timelineTrack(e, base + 15 * H);
    expect(mid.stops.map((s) => s.reached)).toEqual([true, true, false, false]);
    expect(mid.progress).toBeCloseTo(0.5);
  });
  it("draws the doors-open day as a calendar block", () => {
    expect(dateBlock("2027-03-03T22:30:00Z", "Africa/Johannesburg")).toEqual({ weekday: "Thu", day: "4", month: "Mar" });
  });
});

describe("broughtInSummary", () => {
  it("says what came over, and when nothing did", () => {
    expect(broughtInSummary({ sites: 1, rooms: 12, checklists: 1, stockItems: 0, menuItems: 30 })).toBe(
      "Brought in 1 site: 12 rooms and tables, 30 menu items, 1 checklist.",
    );
    expect(broughtInSummary({ sites: 0, rooms: 0, checklists: 0, stockItems: 0, menuItems: 0 })).toBe(
      "Those sites are already in the event",
    );
  });
});
