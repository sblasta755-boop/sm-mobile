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
  modules: string[];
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
  modules: ["incidents", "noticeboard"],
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
    modules: [...(e.modules ?? [])],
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
    modules: f.modules,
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
    "When packing up is finished. The event closes itself then: its workspace becomes read-only and its staff accounts switch off. Leave empty to close when doors close.",
  modules:
    "Each event gets its own workspace when you publish it: its own sites, staff, tasks and records, kept apart from your organisation and from other events. Choose what the workspace can do.",
  workspace:
    "This event's own workspace. Set up its sites, rooms and staff there. Nothing in it mixes with your organisation or other events.",
} as const;

/** What each module does inside an event workspace (keys from EVENT_MODULE_CHOICES on the server). */
export const EVENT_MODULES: Record<string, { label: string; help: string }> = {
  incidents: { label: "Incidents", help: "Staff and guests report problems by QR; the control room follows them up." },
  noticeboard: { label: "Noticeboard", help: "Briefings and notices for event staff, with read receipts." },
  scheduling: { label: "Scheduling", help: "Book staff onto shifts at each site for each day." },
  wayfinding: { label: "Wayfinding", help: "Guests scan a QR to find gates, stages, toilets and first aid." },
  wall_screens: { label: "Wall screens", help: "Live displays for a control room or a staff area." },
  checklist_templates: { label: "Checklists", help: "Reusable checklists for gates, stalls and opening and closing." },
  inspections: { label: "Inspections", help: "Scored walk-arounds of each site." },
  stock: { label: "Stock", help: "Consumables and stock counts per site." },
  assets: { label: "Assets", help: "Radios, barriers and equipment handed out and returned." },
  maintenance: { label: "Maintenance", help: "Faults and contractor jobs during build and the event." },
  task_workflows: { label: "Task workflows", help: "Step-by-step work with sign-off, such as gate opening." },
};

export const moduleLabel = (key: string) => EVENT_MODULES[key]?.label ?? key;

/** What the event page says about the event's workspace, by state. */
export function workspaceNote(e: Pick<SomaEvent, "hasWorkspace" | "status">): string {
  if (e.hasWorkspace) return FIELD_HELP.workspace;
  if (e.status === "draft")
    return "Publish the event to make its own workspace. It starts empty and stays apart from your organisation.";
  if (e.status === "scheduled" || e.status === "live")
    return "This event has no workspace yet. Open workspace makes it: it starts empty and stays apart from your organisation.";
  return "This event closed before events had their own workspaces, so it has none.";
}

/** One short line for the events list. */
export function workspaceStatus(e: Pick<SomaEvent, "hasWorkspace" | "status">): string {
  if (e.hasWorkspace) return "Workspace ready";
  if (e.status === "draft") return "Workspace made when published";
  if (e.status === "scheduled" || e.status === "live") return "Workspace made when you open it";
  return "No workspace";
}


/** "45 min", "3 h", "2 d": a short span for countdowns. */
export function shortSpan(ms: number): string {
  const min = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} d`;
}

type Moments = Pick<SomaEvent, "status" | "buildStart" | "liveStart" | "liveEnd" | "teardownEnd">;

/** One line on where the event stands now, e.g. "Doors open in 3 h" or "Live, ends in 5 h". */
export function countdown(e: Moments, now = Date.now()): string {
  const t = (iso: string) => new Date(iso).getTime();
  if (e.status === "draft") return "Draft, not published yet";
  if (e.status === "archived") return "Archived";
  if (e.status === "closed" || now >= t(e.teardownEnd)) return `Ended ${shortSpan(now - t(e.teardownEnd))} ago`;
  if (now < t(e.buildStart)) {
    return t(e.buildStart) === t(e.liveStart)
      ? `Doors open in ${shortSpan(t(e.liveStart) - now)}`
      : `Build starts in ${shortSpan(t(e.buildStart) - now)}`;
  }
  if (now < t(e.liveStart)) return `Build under way, doors open in ${shortSpan(t(e.liveStart) - now)}`;
  if (now < t(e.liveEnd)) return `Doors open, closing in ${shortSpan(t(e.liveEnd) - now)}`;
  return `Teardown, ends in ${shortSpan(t(e.teardownEnd) - now)}`;
}

export type TrackStop = { key: string; label: string; iso: string; reached: boolean };

/** The stops on the event's timeline (build and teardown only when they differ) and how far along "now" is (0 to 1). */
export function timelineTrack(e: Moments, now = Date.now()): { stops: TrackStop[]; progress: number } {
  const stops: TrackStop[] = [];
  const add = (key: string, label: string, iso: string) =>
    stops.push({ key, label, iso, reached: now >= new Date(iso).getTime() });
  if (e.buildStart !== e.liveStart) add("build", "Build", e.buildStart);
  add("open", "Doors open", e.liveStart);
  add("close", "Doors close", e.liveEnd);
  if (e.teardownEnd !== e.liveEnd) add("teardown", "Teardown ends", e.teardownEnd);
  const from = new Date(stops[0].iso).getTime();
  const to = new Date(stops[stops.length - 1].iso).getTime();
  const progress = to > from ? Math.min(1, Math.max(0, (now - from) / (to - from))) : now >= to ? 1 : 0;
  return { stops, progress };
}

/** The doors-open day as a calendar block: { weekday: "Fri", day: "18", month: "Dec" } in the event's zone. */
export function dateBlock(iso: string, timeZone: string): { weekday: string; day: string; month: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { weekday: get("weekday"), day: get("day"), month: get("month") };
}

/** "Brought in 1 site: 12 rooms and tables, 30 menu items, 2 checklists." */
export function broughtInSummary(t: {
  sites: number;
  rooms: number;
  checklists: number;
  stockItems: number;
  menuItems: number;
}): string {
  if (!t.sites) return "Those sites are already in the event";
  const parts = [
    [t.rooms, "room and table", "rooms and tables"],
    [t.menuItems, "menu item", "menu items"],
    [t.checklists, "checklist", "checklists"],
    [t.stockItems, "stock item", "stock items"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  const head = `Brought in ${t.sites} site${t.sites === 1 ? "" : "s"}`;
  return parts.length ? `${head}: ${parts.join(", ")}.` : `${head}.`;
}
