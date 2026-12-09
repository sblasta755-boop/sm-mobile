// Event rules the screens share. Mirrors smart-property-operations/src/src/lib/smartclean/events.ts: keep the two the same.
// The only difference: here the moments are typed as text ("2027-03-03 10:00"), so they are normalised first.
import type { EventInput, EventPhase, EventStatus, SomaEvent } from "@/api/client";

export const DEFAULT_TIMEZONE = "Africa/Johannesburg";
export const MANAGERS = ["org_admin", "operations_manager"];

export const STATUS_LABEL: Record<EventStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  live: "Live",
  closed: "Closed",
  archived: "Archived",
};

export const PHASE_LABEL: Record<EventPhase, string> = {
  upcoming: "Not started",
  build: "Build",
  live: "Live",
  teardown: "Teardown",
  ended: "Ended",
};

/** What the badge on an event says: the phase while it runs, otherwise the status. */
export function badgeLabel(e: Pick<SomaEvent, "status" | "phase">): string {
  // A live event never says "Not started": taken live before build begins, it is simply Live.
  if (e.status === "live") return e.phase && e.phase !== "upcoming" && e.phase !== "ended" ? PHASE_LABEL[e.phase] : "Live";
  return STATUS_LABEL[e.status];
}

/** The four moments of an event for display. Build and teardown are null when they were left out (the server
 * then stores the doors times), so the screen can say so instead of repeating the same time twice. */
export function timelineRows(e: Pick<SomaEvent, "buildStart" | "liveStart" | "liveEnd" | "teardownEnd">): [string, string | null][] {
  return [
    ["Build starts", e.buildStart === e.liveStart ? null : e.buildStart],
    ["Doors open", e.liveStart],
    ["Doors close", e.liveEnd],
    ["Teardown ends", e.teardownEnd === e.liveEnd ? null : e.teardownEnd],
  ];
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A moment as wall-clock "YYYY-MM-DDTHH:mm", read in `timeZone`. */
export function wallTime(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** "Fri 14 Mar, 18:00" in the event's own zone. */
export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** Typed text ("2027-03-03 10:00" or with a T) as "YYYY-MM-DDTHH:mm", or null when it is not a real moment. */
export function normalizeWall(text: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
  const probe = new Date(Date.UTC(y, mo - 1, d, h, mi));
  const real =
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === mo - 1 &&
    probe.getUTCDate() === d &&
    h < 24 &&
    mi < 60;
  return real ? `${m[1]}-${m[2]}-${m[3]}T${pad(h)}:${m[5]}` : null;
}

export type EventFormValues = {
  name: string;
  description: string;
  venue: string;
  timezone: string;
  expectedAttendance: string;
  buildStart: string;
  liveStart: string;
  liveEnd: string;
  teardownEnd: string;
  siteIds: string[];
  ownSites: boolean;
};

export const blankEventForm = (): EventFormValues => ({
  name: "",
  description: "",
  venue: "",
  timezone: DEFAULT_TIMEZONE,
  expectedAttendance: "",
  buildStart: "",
  liveStart: "",
  liveEnd: "",
  teardownEnd: "",
  siteIds: [],
  ownSites: false,
});

/** The form for an existing event; moments show as "YYYY-MM-DD HH:mm". */
export function formFromEvent(e: SomaEvent): EventFormValues {
  const typed = (iso: string) => wallTime(iso, e.timezone).replace("T", " ");
  return {
    name: e.name,
    description: e.description,
    venue: e.venue,
    timezone: e.timezone,
    expectedAttendance: e.expectedAttendance == null ? "" : String(e.expectedAttendance),
    buildStart: typed(e.buildStart),
    liveStart: typed(e.liveStart),
    liveEnd: typed(e.liveEnd),
    teardownEnd: typed(e.teardownEnd),
    siteIds: [...e.siteIds],
    ownSites: e.ownSites,
  };
}

/** Why the timeline cannot be saved yet, or null. Same rules as the server (event_rules.check_timeline). */
export function timelineProblem(f: EventFormValues): string | null {
  if (!f.liveStart.trim() || !f.liveEnd.trim()) return "Say when the doors open and close";
  const liveStart = normalizeWall(f.liveStart);
  const liveEnd = normalizeWall(f.liveEnd);
  if (!liveStart || !liveEnd) return "Write times like 2027-03-03 10:00";
  const build = f.buildStart.trim() ? normalizeWall(f.buildStart) : null;
  const teardown = f.teardownEnd.trim() ? normalizeWall(f.teardownEnd) : null;
  if ((f.buildStart.trim() && !build) || (f.teardownEnd.trim() && !teardown)) return "Write times like 2027-03-03 10:00";
  if (liveEnd <= liveStart) return "The event must end after it starts";
  if (build && build > liveStart) return "Build cannot start after the doors open";
  if (teardown && teardown < liveEnd) return "Teardown cannot end before the event does";
  const span = new Date(teardown ?? liveEnd).getTime() - new Date(build ?? liveStart).getTime();
  if (span > 120 * 86_400_000) return "An event can span at most 120 days";
  return null;
}

export function inputFromForm(f: EventFormValues): EventInput {
  const attendance = f.expectedAttendance.trim() ? Math.round(Number(f.expectedAttendance)) : null;
  return {
    name: f.name.trim(),
    description: f.description.trim(),
    venue: f.venue.trim(),
    timezone: f.timezone.trim(),
    expectedAttendance: attendance != null && Number.isFinite(attendance) ? attendance : null,
    buildStart: f.buildStart.trim() ? normalizeWall(f.buildStart) : null,
    liveStart: normalizeWall(f.liveStart) ?? "",
    liveEnd: normalizeWall(f.liveEnd) ?? "",
    teardownEnd: f.teardownEnd.trim() ? normalizeWall(f.teardownEnd) : null,
    siteIds: f.siteIds,
    ownSites: f.ownSites,
  };
}

/** The same time of day one year on (the usual "run it again next year" start), as "YYYY-MM-DD HH:mm". */
export function sameDayNextYear(wall: string): string {
  const [date, time] = wall.replace(" ", "T").split("T");
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y + 1, m - 1, d));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())} ${time}`;
}

/** Whether this runtime knows the IANA zone name (so a typo is caught before the server sees it). */
export function isValidZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

export const COMMON_ZONES = [
  "Africa/Johannesburg",
  "Africa/Harare",
  "Africa/Nairobi",
  "Africa/Lagos",
  "Africa/Cairo",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Dubai",
  "Asia/Singapore",
  "Australia/Sydney",
  "UTC",
];

/** One plain sentence for each field of the event form, so nobody has to guess what a moment means. */
export const FIELD_HELP = {
  timeline:
    "An event opens its workspace when build starts and closes itself when teardown ends. Doors open and close are when guests are in.",
  timezone: "Where the event happens. Every time below is read in this zone, whatever zone you are in.",
  buildStart:
    "When setup begins: stages, stalls, equipment, signage. Leave empty if there is no setup period; the event then opens at doors open.",
  liveStart: "When guests can come in. This is the start of the event itself.",
  liveEnd: "When the event ends for guests.",
  teardownEnd:
    "When packing up is finished. The event closes itself then and its sites switch off. Leave empty to close when doors close.",
  sites: "The venues or areas that make up the event. Staff at these sites will see the event.",
} as const;
