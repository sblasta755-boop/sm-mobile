// The printable attendance register for a day, week, month, year or date range. The same file lives in both apps
// (web: lib/smartclean/attendanceRegister.ts, native: domain/attendanceRegister.ts): keep them identical.

export type RegisterMode = "day" | "week" | "month" | "year" | "range";

export const REGISTER_MODES: { value: RegisterMode; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "range", label: "Date range" },
];

export const REGISTER_MAX_DAYS = 366;
/** The most days the server answers for in one request. */
const SLICE_DAYS = 62;

export interface RegisterPerson {
  id: string;
  name: string;
  role: string;
  site: string;
  siteIds: string[];
  createdAt?: string;
}

export interface RegisterDay {
  userId: string;
  workDate: string;
  clockInAt?: string | null;
  clockOutAt?: string | null;
  workedMinutes?: number | null;
}

export interface RegisterLeave {
  userId: string;
  startDate: string;
  endDate: string;
}

type ClosedBySite = Record<string, Record<string, { reason: string }>>;

export interface RegisterData {
  days: RegisterDay[];
  leave: RegisterLeave[];
  closed: ClosedBySite;
}

export interface Range {
  start: string;
  end: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const keyOf = (d: Date) => d.toISOString().slice(0, 10);

export function shiftDay(day: string, by: number): string {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + by);
  return keyOf(d);
}

/** The same day some months away, held to the end of a shorter month. */
export function shiftMonth(day: string, by: number): string {
  const d = utc(day);
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d.getUTCDate(), last));
  return keyOf(first);
}

/** The first and last day to print. A week runs Monday to Sunday. */
export function registerRange(mode: RegisterMode, date: string, from: string, to: string): Range {
  if (mode === "range") return { start: from, end: to };
  if (mode === "day") return { start: date, end: date };
  if (mode === "week") {
    const start = shiftDay(date, -((utc(date).getUTCDay() + 6) % 7));
    return { start, end: shiftDay(start, 6) };
  }
  if (mode === "month") {
    const start = `${date.slice(0, 7)}-01`;
    return { start, end: shiftDay(shiftMonth(start, 1), -1) };
  }
  return { start: `${date.slice(0, 4)}-01-01`, end: `${date.slice(0, 4)}-12-31` };
}

function dayCount({ start, end }: Range): number {
  return Math.round((utc(end).getTime() - utc(start).getTime()) / 864e5) + 1;
}

/** Why this period cannot be printed, or null when it can. */
export function rangeProblem(range: Range, today: string): string | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(range.start) || !iso.test(range.end)) return "Choose both dates.";
  if (range.start > range.end) return "The end date is before the start date.";
  if (range.start > today) return "That period has not started yet.";
  if (dayCount(range) > REGISTER_MAX_DAYS) return "Choose a period of one year or less.";
  return null;
}

function daysOf({ start, end }: Range): string[] {
  return Array.from({ length: dayCount({ start, end }) }, (_, i) => shiftDay(start, i));
}

/** Everything the register needs, asked for in pieces the server accepts. */
export async function loadRegisterData(
  range: Range,
  fetchers: {
    timesheet: (
      start: string,
      end: string,
    ) => Promise<{ days: RegisterDay[]; leave?: RegisterLeave[] }>;
    closed: (start: string, end: string) => Promise<{ days: ClosedBySite }>;
  },
): Promise<RegisterData> {
  const data: RegisterData = { days: [], leave: [], closed: {} };
  for (let from = range.start; from <= range.end; from = shiftDay(from, SLICE_DAYS)) {
    const last = shiftDay(from, SLICE_DAYS - 1);
    const to = last < range.end ? last : range.end;
    const [sheet, shut] = await Promise.all([
      fetchers.timesheet(from, to),
      fetchers.closed(from, to),
    ]);
    data.days.push(...sheet.days);
    data.leave.push(...(sheet.leave ?? []));
    for (const [site, byDay] of Object.entries(shut.days))
      data.closed[site] = { ...data.closed[site], ...byDay };
  }
  return data;
}

// ---- Layout ----

/** Site-local time (a fixed +02:00, like the server), whatever zone the device is in. */
function localParts(iso: string) {
  const shifted = new Date(Date.parse(iso) + 2 * 3600_000).toISOString();
  return { day: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );
const WEEKDAYS = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
const longDay = (day: string) =>
  `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
const shortDay = (day: string) =>
  `${WEEKDAYS[utc(day).getUTCDay()]} ${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)}`;

export function periodLabel(range: Range): string {
  return range.start === range.end
    ? `${WEEKDAYS[utc(range.start).getUTCDay()]} ${longDay(range.start)}`
    : `${longDay(range.start)} to ${longDay(range.end)}`;
}

const hours = (minutes: number) => (Math.round(minutes / 6) / 10).toFixed(1);

type Mark = "in" | "leave" | "closed" | "absent" | "none";

interface Cell {
  mark: Mark;
  clockIn: string;
  clockOut: string;
  minutes: number;
}

function cellFinder(data: RegisterData, today: string) {
  const worked = new Map<string, RegisterDay[]>();
  for (const d of data.days) {
    const key = `${d.userId}|${d.workDate}`;
    worked.set(key, [...(worked.get(key) ?? []), d]);
  }
  return (person: RegisterPerson, day: string): Cell => {
    const empty = { clockIn: "", clockOut: "", minutes: 0 };
    const rows = worked.get(`${person.id}|${day}`);
    if (rows) {
      // Two sites in one day: the first arrival, the last departure, the hours added up.
      const ins = rows.flatMap((r) => r.clockInAt ?? []).sort();
      const outs = rows.flatMap((r) => r.clockOutAt ?? []).sort();
      const out = outs.length ? localParts(outs[outs.length - 1]) : null;
      return {
        mark: "in",
        clockIn: ins.length ? localParts(ins[0]).time : "",
        clockOut: out ? `${out.time}${out.day > day ? " (+1)" : ""}` : "",
        minutes: rows.reduce((n, r) => n + (r.workedMinutes ?? 0), 0),
      };
    }
    if (data.leave.some((l) => l.userId === person.id && l.startDate <= day && l.endDate >= day))
      return { mark: "leave", ...empty };
    if (person.siteIds.length && person.siteIds.every((s) => data.closed[s]?.[day]))
      return { mark: "closed", ...empty };
    // Not absent: a day still to come, today before it is over, or before the person had an account.
    const joined = person.createdAt ? localParts(person.createdAt).day : "";
    if (day >= today || day < joined) return { mark: "none", ...empty };
    return { mark: "absent", ...empty };
  };
}

const escape = (value: string | number) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function table(head: string[], rows: (string | number)[][], className: string): string {
  const cells = (row: (string | number)[], tag: string) =>
    row.map((c) => `<${tag}>${escape(c)}</${tag}>`).join("");
  return `<table class="${className}"><thead><tr>${cells(head, "th")}</tr></thead><tbody>${rows
    .map((row) => `<tr>${cells(row, "td")}</tr>`)
    .join("")}</tbody></table>`;
}

export interface RegisterInput {
  range: Range;
  today: string;
  people: RegisterPerson[];
  data: RegisterData;
  organisation: string;
  siteLabel: string;
  preparedBy: string;
}

interface Section {
  /** The page heading; empty when there is only one table. */
  heading: string;
  style: "list" | "week" | "grid";
  head: string[];
  rows: (string | number)[][];
}

function sections(input: RegisterInput): Section[] {
  const { range, today, data } = input;
  const people = [...input.people].sort((a, b) => a.name.localeCompare(b.name));
  const cell = cellFinder(data, today);
  const days = daysOf(range);
  const totals = (person: RegisterPerson, over: string[]) => {
    const cells = over.map((day) => cell(person, day));
    const count = (mark: Mark) => cells.filter((c) => c.mark === mark).length;
    return [
      count("in"),
      count("absent"),
      count("leave"),
      hours(cells.reduce((n, c) => n + c.minutes, 0)),
    ];
  };
  const TOTALS = ["Days in", "Absent", "Leave", "Hours"];

  if (days.length === 1) {
    const day = days[0];
    const status = (c: Cell) => {
      if (c.mark === "leave") return "On leave";
      if (c.mark === "closed") return "Site closed";
      if (c.mark === "absent") return "Absent";
      if (c.mark === "none") return day === today ? "Not clocked in" : "";
      if (c.clockOut) return "Present";
      return day === today ? "Still on shift" : "No clock-out";
    };
    const rows = people.map((p, i) => {
      const c = cell(p, day);
      const worked = c.minutes ? hours(c.minutes) : "";
      return [i + 1, p.name, p.role, p.site, c.clockIn, c.clockOut, worked, status(c), ""];
    });
    const head = [
      "#",
      "Employee",
      "Role",
      "Site",
      "Clock in",
      "Clock out",
      "Hours",
      "Status",
      "Signature",
    ];
    return [{ heading: "", style: "list", head, rows }];
  }

  if (days.length <= 7) {
    const text = (c: Cell) => {
      if (c.mark === "in") return `${c.clockIn || "?"} - ${c.clockOut || "?"}`;
      return { leave: "Leave", closed: "Closed", absent: "Absent", none: "" }[c.mark];
    };
    const rows = people.map((p) => [
      p.name,
      p.role,
      p.site,
      ...days.map((day) => text(cell(p, day))),
      ...totals(p, days),
    ]);
    const head = ["Employee", "Role", "Site", ...days.map(shortDay), ...TOTALS];
    return [{ heading: "", style: "week", head, rows }];
  }

  const code: Record<Mark, string> = { in: "P", leave: "L", closed: "C", absent: "A", none: "" };
  // A year to date has no use for empty pages for the months still to come.
  const months = [...new Set(days.filter((d) => d <= today).map((d) => d.slice(0, 7)))];
  const grids = months.map((month): Section => {
    const inMonth = days.filter((d) => d.startsWith(month));
    const rows = people.map((p) => [
      p.name,
      ...inMonth.map((day) => code[cell(p, day).mark]),
      ...totals(p, inMonth),
    ]);
    const head = ["Employee", ...inMonth.map((d) => String(Number(d.slice(8)))), ...TOTALS];
    return {
      heading: `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
      style: "grid",
      head,
      rows,
    };
  });
  if (months.length < 2) return grids;
  const rows = people.map((p) => [p.name, p.role, p.site, ...totals(p, days)]);
  const head = ["Employee", "Role", "Site", ...TOTALS];
  return [{ heading: "Summary for the whole period", style: "list", head, rows }, ...grids];
}

export function registerFileName(range: Range): string {
  return `attendance-register-${range.start}${range.start === range.end ? "" : `-to-${range.end}`}`;
}

const KEY =
  "P = present, A = absent, L = on leave, C = site closed. A blank day was not expected or is not over.";

/** The lines under the title, the same in every format. */
function headerLines(input: RegisterInput): string[] {
  const count = input.people.length;
  return [
    `${input.organisation} | ${input.siteLabel}`,
    `${periodLabel(input.range)} | ${count} ${count === 1 ? "person" : "people"}`,
    `Prepared by ${input.preparedBy} on ${longDay(input.today)}`,
    ...(dayCount(input.range) > 7 ? [KEY] : []),
  ];
}

/** The register as plain tables, one per spreadsheet sheet or PDF page. */
export function registerTables(input: RegisterInput) {
  const found = sections(input);
  return {
    title: "Attendance register",
    lines: headerLines(input),
    tables: found.map((s) => ({
      name: s.heading.startsWith("Summary") ? "Summary" : s.heading || "Register",
      heading: s.heading,
      grid: s.style === "grid",
      head: s.head,
      rows: s.rows,
    })),
  };
}

/** The rows of one spreadsheet sheet: the header lines, then the table, with hours as numbers. */
export function sheetRows(
  doc: ReturnType<typeof registerTables>,
  table: ReturnType<typeof registerTables>["tables"][number],
): (string | number)[][] {
  const typed = table.rows.map((row) =>
    row.map((c) => (typeof c === "string" && /^\d+\.\d$/.test(c) ? Number(c) : c)),
  );
  return [[doc.title], ...doc.lines.map((l) => [l]), [], table.head, ...typed];
}

/** Quotes a cell; text a spreadsheet would run as a formula gets a leading apostrophe. */
function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Every table in one file, with a byte-order mark so Excel reads names correctly. */
export function registerCsv(input: RegisterInput): string {
  const doc = registerTables(input);
  const rows: (string | number)[][] = [[doc.title], ...doc.lines.map((l) => [l])];
  for (const t of doc.tables) {
    rows.push([], ...(t.heading ? [[t.heading]] : []), t.head, ...t.rows);
  }
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
}

export function registerHtml(input: RegisterInput): string {
  const body = sections(input)
    .map(
      (s) =>
        `<section>${s.heading ? `<h2>${escape(s.heading)}</h2>` : ""}${table(s.head, s.rows, s.style)}</section>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${registerFileName(input.range)}</title><style>
@page { size: A4 landscape; margin: 10mm; }
body { font-family: Helvetica, Arial, sans-serif; color: #111; margin: 0; font-size: 10px; }
h1 { font-size: 16px; margin: 0 0 4px; }
h2 { font-size: 12px; margin: 12px 0 6px; }
p { margin: 2px 0; }
section + section { break-before: page; page-break-before: always; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #999; padding: 3px 4px; text-align: left; }
th { background: #eee; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.list td { height: 18px; }
.list th:last-child { min-width: 70px; }
.week { font-size: 9px; }
.grid { font-size: 8px; }
.grid th, .grid td { padding: 3px 1px; text-align: center; }
.grid th:first-child, .grid td:first-child { text-align: left; padding-left: 4px; }
.sign { margin-top: 28px; font-size: 10px; }
</style></head><body>
<h1>Attendance register</h1>
${headerLines(input)
  .map((line) => `<p>${escape(line)}</p>`)
  .join("")}
${body}
<p class="sign">Checked by: ______________________ &nbsp; Signature: ______________________ &nbsp; Date: ______________</p>
</body></html>`;
}
