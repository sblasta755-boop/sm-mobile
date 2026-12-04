import type { TournamentMatch } from "@/api/client";
import {
  editLockLabel,
  editLockNote,
  movedTimes,
  canPick,
  clampLength,
  fromMatchConfig,
  lengthConfig,
  matchConfig,
  matchesByRound,
  emptyQualification,
  fromQualification,
  pointsFromFields,
  qualificationLabel,
  toQualification,
  renderPattern,
  roundName,
  templateSummary,
} from "./games";

const m = (round: number, position: number, extra: Partial<TournamentMatch> = {}): TournamentMatch => ({
  round,
  position,
  a: "a",
  b: "b",
  winner: null,
  status: "ready",
  tableId: null,
  bestOf: 1,
  aScore: 0,
  bScore: 0,
  series: [],
  ...extra,
});

describe("tournament helpers", () => {
  it("names rounds back from the final", () => {
    expect(roundName(3, 3)).toBe("Final");
    expect(roundName(2, 3)).toBe("Semi-finals");
    expect(roundName(1, 3)).toBe("Quarter-finals");
    expect(roundName(1, 4)).toBe("Round 1");
  });

  it("groups matches by round in position order", () => {
    const groups = matchesByRound([m(2, 0), m(1, 1), m(1, 0)]);
    expect(groups.map((g) => g.map((x) => `${x.round}.${x.position}`))).toEqual([["1.0", "1.1"], ["2.0"]]);
  });

  it("only lets a winner be picked when both players are known and it is not a bye", () => {
    expect(canPick(m(1, 0))).toBe(true);
    expect(canPick(m(1, 0, { b: null, status: "pending" }))).toBe(false);
    expect(canPick(m(1, 0, { status: "bye" }))).toBe(false);
  });
});

describe("template helpers", () => {
  it("fills placeholders and leaves unknown ones visible", () => {
    const startsAt = new Date(2026, 11, 4, 19, 30);
    expect(renderPattern("{weekday} cup at {site}, {date} {time}", { site: "Main", startsAt })).toBe(
      "Friday cup at Main, 04 Dec 2026 19:30",
    );
    expect(renderPattern("Hello {nope}", { site: "Main", startsAt })).toBe("Hello {nope}");
  });

  it("summarises a template in one line", () => {
    expect(
      templateSummary({ config: { format: "round_robin" }, defaults: { maxPlayers: 8, durationMinutes: 120 } }),
    ).toBe("Round robin · up to 8 players · about 2 h");
    expect(templateSummary({ config: {}, defaults: {} })).toBe("");
  });
});

describe("series helpers", () => {
  it("stores nothing for a single game and only the differing rounds otherwise", () => {
    expect(matchConfig(1, 1, 1)).toBeUndefined();
    expect(matchConfig(3, 3, 3)).toEqual({ bestOf: 3 });
    expect(matchConfig(3, 5, 3)).toEqual({ bestOf: 3, perRound: { final: 5 } });
    expect(lengthConfig({ bestOf: 3, semi: 5, final: 7 }, true)).toEqual({ match: { bestOf: 3 } });
    expect(lengthConfig({ bestOf: 1, semi: 1, final: 1 }, false)).toEqual({});
  });

  it("reads a stored setting back and keeps later rounds at least as long", () => {
    expect(fromMatchConfig({ bestOf: 3, perRound: { final: 5 } })).toEqual({ bestOf: 3, semi: 3, final: 5 });
    expect(fromMatchConfig(undefined)).toEqual({ bestOf: 1, semi: 1, final: 1 });
    expect(clampLength({ bestOf: 5, semi: 3, final: 1 })).toEqual({ bestOf: 5, semi: 5, final: 5 });
  });

  it("mentions the series in a template summary", () => {
    expect(templateSummary({ config: { format: "single_elim", match: { bestOf: 3 } }, defaults: {} })).toBe("Knockout · Best of 3");
  });
});

describe("qualification", () => {
  it("builds the rule a draft describes and reads it back", () => {
    const rule = toQualification({ ...emptyQualification(), take: "top_n", n: 3 });
    expect(rule).toEqual({ source: { types: ["tournament"], period: "month", sites: "same" }, take: "top_n", n: 3 });
    expect(fromQualification(rule)).toEqual({ period: "month", take: "top_n", n: 3, sites: "same" });
    expect(fromQualification(undefined)).toBeNull();
    expect(toQualification(emptyQualification())).not.toHaveProperty("n");
  });

  it("describes a rule in one line", () => {
    expect(qualificationLabel(toQualification(emptyQualification()))).toBe(
      "Winners of earlier games in the month it is played in",
    );
  });
});

describe("pointsFromFields", () => {
  it("falls back to the defaults for blanks and clamps the rest", () => {
    expect(pointsFromFields({ "1": "20", "2": "", "3": "-5", "4": "abc" })).toEqual({ "1": 20, "2": 6, "3": 0, "4": 0 });
  });
});

describe("editing a game on a phone", () => {
  it("moves the start and the end together, and leaves no end as none", () => {
    const start = new Date(2026, 11, 3, 22, 0).toISOString();
    const end = new Date(2026, 11, 4, 1, 0).toISOString();
    const moved = movedTimes(start, end, 120);
    expect(new Date(moved.startsAt).getHours()).toBe(0);
    expect(new Date(moved.endsAt as string).getTime() - new Date(moved.startsAt).getTime()).toBe(3 * 3_600_000);
    expect(movedTimes(start, null, -60).endsAt).toBeNull();
    expect(movedTimes(start, end, 0).startsAt).toBe(start);
  });

  it("says how long before the start the time locks", () => {
    expect(editLockLabel(0)).toBe("Until the game starts");
    expect(editLockLabel(30)).toBe("30 minutes before the start");
    expect(editLockLabel(60)).toBe("1 hour before the start");
    expect(editLockLabel(120)).toBe("2 hours before the start");
    expect(editLockLabel(1440)).toBe("1 day before the start");
  });

  it("explains what is open, and what has locked", () => {
    expect(editLockNote({ lockMinutes: 0, structureLocksAt: null, structureLocked: false })).toMatch(/until the game starts/i);
    expect(editLockNote({ lockMinutes: 60, structureLocksAt: new Date(2026, 11, 3, 21, 0).toISOString(), structureLocked: false })).toMatch(/can be changed until/);
    expect(editLockNote({ lockMinutes: 60, structureLocksAt: null, structureLocked: true })).toMatch(/locked/);
  });
});
