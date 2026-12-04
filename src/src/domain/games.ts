import type { MatchConfig, QualificationRule, TournamentFormat, TournamentMatch, GameStatus } from "@/api/client";

// Mirrors the web client's lib/smartclean/games.ts; keep both in step.

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  single_elim: "Knockout",
  round_robin: "Round robin",
};

export const STATUS_LABEL: Record<GameStatus, string> = {
  draft: "Not open yet",
  registration: "Registration open",
  closed: "Registration closed",
  running: "In play",
  completed: "Finished",
  cancelled: "Cancelled",
};

export type StatusTone = "success" | "info" | "warning" | "destructive" | "neutral" | "muted";

export const STATUS_TONE: Record<GameStatus, StatusTone> = {
  draft: "muted",
  registration: "info",
  closed: "warning",
  running: "success",
  completed: "neutral",
  cancelled: "muted",
};

/** Name of a round in a knockout, counted back from the final. */
export function roundName(round: number, rounds: number): string {
  const fromEnd = rounds - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semi-finals";
  if (fromEnd === 2) return "Quarter-finals";
  return `Round ${round}`;
}

/** Matches grouped by round, in position order. */
export function matchesByRound(matches: TournamentMatch[]): TournamentMatch[][] {
  const out: TournamentMatch[][] = [];
  for (const m of [...matches].sort((a, b) => a.round - b.round || a.position - b.position)) {
    (out[m.round - 1] ??= []).push(m);
  }
  return out.filter(Boolean);
}

/** Whether a match can have its winner picked: both players known, not a bye. */
export function canPick(m: TournamentMatch): boolean {
  return Boolean(m.a && m.b) && m.status !== "bye";
}

/** The start times offered when creating a tournament on a phone, as hours from now. */
export const START_CHOICES: { label: string; hours: number }[] = [
  { label: "Now", hours: 0 },
  { label: "In 1 hour", hours: 1 },
  { label: "In 2 hours", hours: 2 },
  { label: "In 4 hours", hours: 4 },
  { label: "Tomorrow", hours: 24 },
];

/** How a phone moves a game's start: by an amount, since it has no date picker. */
export const MOVE_CHOICES: { label: string; minutes: number }[] = [
  { label: "Keep", minutes: 0 },
  { label: "1 hour earlier", minutes: -60 },
  { label: "1 hour later", minutes: 60 },
  { label: "2 hours later", minutes: 120 },
  { label: "A day later", minutes: 1440 },
];

/** A game's start and end moved by some minutes. The end keeps its distance from the start; no end stays none. */
export function movedTimes(startsAt: string, endsAt: string | null, minutes: number): { startsAt: string; endsAt: string | null } {
  const shift = (iso: string) => new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
  return { startsAt: shift(startsAt), endsAt: endsAt ? shift(endsAt) : null };
}

/** How long before the start a game's time and match format lock, in words. */
export function editLockLabel(minutes: number): string {
  if (minutes <= 0) return "Until the game starts";
  if (minutes < 60) return `${minutes} minutes before the start`;
  if (minutes === 60) return "1 hour before the start";
  if (minutes < 1440) return `${minutes / 60} hours before the start`;
  return minutes === 1440 ? "1 day before the start" : `${Math.round(minutes / 1440)} days before the start`;
}

/** The note on a game's edit form: when the time and format lock, or that they already have. */
export function editLockNote(edit: { lockMinutes: number; structureLocksAt: string | null; structureLocked: boolean }): string {
  if (edit.structureLocked) {
    return "The time and match format are locked this close to the start. You can still change the name, the player limit and the season.";
  }
  if (edit.structureLocksAt) {
    const at = new Date(edit.structureLocksAt).toLocaleString("en-ZA", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    return `The time and match format can be changed until ${at}. The name, player limit and season can be changed until the game starts.`;
  }
  return "Everything can be changed until the game starts.";
}

export function startsLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-ZA", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Fill {weekday}, {date}, {time}, {month}, {site} in a template's name pattern, the same way the server does
 * when the name is left blank. A placeholder with no value stays as written. Mirrors the web client.
 */
export function renderPattern(pattern: string, ctx: { site: string; startsAt: Date }): string {
  const d = ctx.startsAt;
  const pad = (n: number) => String(n).padStart(2, "0");
  const values: Record<string, string> = {
    site: ctx.site,
    weekday: WEEKDAYS[d.getDay()],
    date: `${pad(d.getDate())} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    month: MONTHS[d.getMonth()],
  };
  return pattern.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

/** One line describing what a template sets, for lists. */
export function templateSummary(t: {
  config: { format?: TournamentFormat; match?: MatchConfig };
  defaults: { maxPlayers?: number; durationMinutes?: number };
}): string {
  const parts: string[] = [];
  if (t.config.format) parts.push(FORMAT_LABEL[t.config.format] ?? String(t.config.format));
  if (t.config.match && t.config.match.bestOf > 1) parts.push(bestOfLabel(t.config.match.bestOf));
  if (t.defaults.maxPlayers) parts.push(`up to ${t.defaults.maxPlayers} players`);
  if (t.defaults.durationMinutes) parts.push(`about ${Math.round(t.defaults.durationMinutes / 6) / 10} h`);
  return parts.join(" · ");
}

export const BEST_OF_CHOICES = [1, 3, 5, 7] as const;

export function bestOfLabel(n: number): string {
  return n <= 1 ? "Single game" : `Best of ${n}`;
}

export interface MatchLengthValue {
  bestOf: number;
  final: number;
  semi: number;
}

/** The three values behind a stored match setting; a longer final or semi-final defaults to the base length. */
export function fromMatchConfig(match: MatchConfig | undefined): MatchLengthValue {
  const bestOf = match?.bestOf ?? 1;
  return { bestOf, final: match?.perRound?.final ?? bestOf, semi: match?.perRound?.semi ?? bestOf };
}

/** The `match` setting to store: nothing for a plain single game, longer rounds only when they differ. */
export function matchConfig(bestOf: number, final: number, semi: number): MatchConfig | undefined {
  const perRound: NonNullable<MatchConfig["perRound"]> = {};
  if (final !== bestOf) perRound.final = final;
  if (semi !== bestOf) perRound.semi = semi;
  if (bestOf === 1 && Object.keys(perRound).length === 0) return undefined;
  return Object.keys(perRound).length ? { bestOf, perRound } : { bestOf };
}

/** Later rounds never run shorter than earlier ones. */
export function clampLength(next: MatchLengthValue): MatchLengthValue {
  const semi = Math.max(next.semi, next.bestOf);
  return { bestOf: next.bestOf, semi, final: Math.max(next.final, semi) };
}

/** The config a new game or template stores for its match length ("league" has one length for all). */
export function lengthConfig(length: MatchLengthValue, league: boolean): { match?: MatchConfig } {
  const match = league ? matchConfig(length.bestOf, length.bestOf, length.bestOf) : matchConfig(length.bestOf, length.final, length.semi);
  return match ? { match } : {};
}

// ---- Seasons and qualification ----

export const PERIOD_LABEL: Record<QualificationRule["source"]["period"], string> = {
  month: "the month it is played in",
  previous_month: "the month before it",
  season: "its season",
  custom: "a chosen period",
};

/** The default points for a placement, matching the server. Anyone placed lower still gets one point. */
export const DEFAULT_SEASON_POINTS: Record<string, number> = { "1": 10, "2": 6, "3": 4, "4": 3 };
export const SEASON_PLACES = [1, 2, 3, 4] as const;

export interface QualificationDraft {
  period: QualificationRule["source"]["period"];
  take: QualificationRule["take"];
  n: number;
  sites: QualificationRule["source"]["sites"];
}

export const emptyQualification = (): QualificationDraft => ({
  period: "month",
  take: "winners",
  n: 2,
  sites: "same",
});

/** The rule to send for a draft; a custom period needs dates, so the form only offers the others. */
export function toQualification(d: QualificationDraft): QualificationRule {
  return {
    source: { types: ["tournament"], period: d.period, sites: d.sites },
    take: d.take,
    ...(d.take === "top_n" ? { n: d.n } : {}),
  };
}

export function fromQualification(rule: QualificationRule | undefined): QualificationDraft | null {
  if (!rule) return null;
  return {
    period: rule.source.period,
    take: rule.take,
    n: rule.n ?? 2,
    sites: rule.source.sites ?? "same",
  };
}

/** One line for a game's qualification rule, e.g. "Winners of earlier tournaments in the month it is played in". */
export function qualificationLabel(rule: QualificationRule): string {
  const who = rule.take === "winners" ? "Winners" : `Top ${rule.n ?? 2} places`;
  const where = rule.source.sites === "all" ? " at any site" : "";
  return `${who} of earlier games${where} in ${PERIOD_LABEL[rule.source.period]}`;
}

/** A season's points per placement from the form's text boxes; blanks fall back to the defaults. */
export function pointsFromFields(fields: Record<string, string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const place of SEASON_PLACES) {
    const raw = (fields[String(place)] ?? "").trim();
    const n = raw === "" ? DEFAULT_SEASON_POINTS[String(place)] : Number(raw);
    out[String(place)] = Number.isFinite(n) ? Math.max(0, Math.min(1000, Math.round(n))) : 0;
  }
  return out;
}

export function seasonRange(startsAt: string, endsAt: string): string {
  const f = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return `${f(startsAt)} to ${f(endsAt)}`;
}

// ---- Recurring games ----

/** Monday first, matching the server's series rule (Monday is 0). */
export const SERIES_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function seriesRuleLabel(r: { every: string; weekday: number; time: string }): string {
  const day = SERIES_WEEKDAYS[r.weekday] ?? "";
  const every =
    r.every === "week" ? `Every ${day}` : r.every === "month_first" ? `First ${day} of the month` : `Last ${day} of the month`;
  return `${every} at ${r.time}`;
}
