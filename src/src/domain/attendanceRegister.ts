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

type Mark = "in" | "leave" | "closed" | "absent" | "none";

function markFinder(data: RegisterData, today: string) {
  const worked = new Set(data.days.map((d) => `${d.userId}|${d.workDate}`));
  return (person: RegisterPerson, day: string): Mark => {
    if (worked.has(`${person.id}|${day}`)) return "in";
    if (data.leave.some((l) => l.userId === person.id && l.startDate <= day && l.endDate >= day))
      return "leave";
    if (person.siteIds.length && person.siteIds.every((s) => data.closed[s]?.[day]))
      return "closed";
    // Left blank: a day still to come, or before the person had an account.
    const joined = person.createdAt ? localParts(person.createdAt).day : "";
    if (day > today || day < joined) return "none";
    return "absent";
  };
}

const WORDS: Record<Mark, string> = {
  in: "In",
  leave: "Leave",
  closed: "Closed",
  absent: "Not in",
  none: "",
};

/** The marks as icons, matching the table on screen. Lines run from -1 to 1 around the circle's centre. */
export const MARK_ICONS: Record<
  string,
  { fill: string; stroke: string; lines: [number, number, number, number][] }
> = {
  In: {
    fill: "#059669",
    stroke: "#ffffff",
    lines: [
      [-0.5, 0, -0.15, 0.4],
      [-0.15, 0.4, 0.55, -0.35],
    ],
  },
  "Not in": {
    fill: "#dc2626",
    stroke: "#ffffff",
    lines: [
      [-0.4, -0.4, 0.4, 0.4],
      [-0.4, 0.4, 0.4, -0.4],
    ],
  },
  Leave: {
    fill: "#2563eb",
    stroke: "#ffffff",
    lines: [
      [-0.2, -0.5, -0.2, 0.45],
      [-0.2, 0.45, 0.35, 0.45],
    ],
  },
  Closed: { fill: "#e5e7eb", stroke: "#4b5563", lines: [[-0.45, 0, 0.45, 0]] },
};

function icon(word: string): string {
  const mark = MARK_ICONS[word];
  if (!mark) return "";
  const lines = mark.lines
    .map(([a, b, c, d]) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`)
    .join("");
  return `<svg class="mark" role="img" aria-label="${word}" viewBox="-1 -1 2 2"><circle r="1" fill="${mark.fill}"/><g stroke="${mark.stroke}" stroke-width="0.24" stroke-linecap="round">${lines}</g></svg>`;
}

/** The shade behind each role heading, the same in the printout, PDF and Excel. */
export const ROLE_FILL = "#c7d7f0";

const escape = (value: string | number) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Group {
  role: string;
  rows: (string | number)[][];
}

export interface RegisterInput {
  range: Range;
  today: string;
  people: RegisterPerson[];
  data: RegisterData;
  organisation: string;
  siteLabel: string;
  preparedBy: string;
  /** Only these roles; none chosen means every role. */
  roles?: string[];
  /** Who to list; everyone when not given. */
  show?: RegisterShow;
}

export type RegisterShow = "all" | "in" | "absent" | "leave";

/** The choices for who to list. Over several days, "not in" means they missed at least one. */
export function showOptions(range: Range): { value: RegisterShow; label: string }[] {
  return [
    { value: "all", label: "Everyone" },
    { value: "in", label: "Came in" },
    { value: "absent", label: range.start === range.end ? "Not in" : "Missed a day" },
    { value: "leave", label: "On leave" },
  ];
}

/** The people the register lists once the role and attendance filters are applied. */
export function registerPeople(input: RegisterInput): RegisterPerson[] {
  const { roles = [], show = "all", range } = input;
  const mark = markFinder(input.data, input.today);
  const days = show === "all" ? [] : daysOf(range);
  return input.people.filter(
    (p) =>
      (!roles.length || roles.includes(p.role)) &&
      (show === "all" || days.some((day) => mark(p, day) === show)),
  );
}

interface Section {
  /** The page heading; empty when there is only one table. */
  heading: string;
  style: "list" | "week" | "grid";
  head: string[];
  /** The columns holding marks: the first, and the one after the last. */
  marks: [number, number];
  /** Everyone, under their role. */
  groups: Group[];
}

function table(section: Section): string {
  const { head, groups, marks, style } = section;
  const [from, to] = marks;
  const cells = (row: (string | number)[]) =>
    row
      .map((c, i) =>
        i >= from && i < to ? `<td class="m">${icon(String(c))}</td>` : `<td>${escape(c)}</td>`,
      )
      .join("");
  const body = groups
    .map(
      (g) =>
        `<tbody><tr class="role"><td colspan="${head.length}">${escape(g.role)} (${g.rows.length})</td></tr>${g.rows
          .map((row) => `<tr>${cells(row)}</tr>`)
          .join("")}</tbody>`,
    )
    .join("");
  return `<table class="${style}"><thead><tr>${head.map((h) => `<th>${escape(h)}</th>`).join("")}</tr></thead>${body}</table>`;
}

function sections(input: RegisterInput): Section[] {
  const { range, today, data } = input;
  const byName = registerPeople(input).sort((a, b) => a.name.localeCompare(b.name));
  const roles = [...new Set(byName.map((p) => p.role))].sort((a, b) => a.localeCompare(b));
  const grouped = (row: (person: RegisterPerson, index: number) => (string | number)[]) =>
    roles.map((role) => ({ role, rows: byName.filter((p) => p.role === role).map(row) }));
  const mark = markFinder(data, today);
  const days = daysOf(range);
  const totals = (person: RegisterPerson, over: string[]) => {
    const found = over.map((day) => mark(person, day));
    const count = (wanted: Mark) => found.filter((m) => m === wanted).length;
    return [count("in"), count("absent"), count("leave")];
  };
  const TOTALS = ["Days in", "Not in", "Leave"];

  if (days.length === 1) {
    const groups = grouped((p, i) => [i + 1, p.name, p.site, WORDS[mark(p, days[0])]]);
    const head = ["#", "Employee", "Site", "In / not in"];
    return [{ heading: "", style: "list", head, marks: [3, 4], groups }];
  }

  if (days.length <= 7) {
    const groups = grouped((p) => [
      p.name,
      p.site,
      ...days.map((day) => WORDS[mark(p, day)]),
      ...totals(p, days),
    ]);
    const head = ["Employee", "Site", ...days.map(shortDay), ...TOTALS];
    return [{ heading: "", style: "week", head, marks: [2, 2 + days.length], groups }];
  }

  // A year to date has no use for empty pages for the months still to come.
  const months = [...new Set(days.filter((d) => d <= today).map((d) => d.slice(0, 7)))];
  const grids = months.map((month): Section => {
    const inMonth = days.filter((d) => d.startsWith(month));
    const groups = grouped((p) => [
      p.name,
      ...inMonth.map((day) => WORDS[mark(p, day)]),
      ...totals(p, inMonth),
    ]);
    const head = ["Employee", ...inMonth.map((d) => String(Number(d.slice(8)))), ...TOTALS];
    return {
      heading: `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
      style: "grid",
      head,
      marks: [1, 1 + inMonth.length],
      groups,
    };
  });
  if (months.length < 2) return grids;
  const groups = grouped((p) => [p.name, p.site, ...totals(p, days)]);
  const head = ["Employee", "Site", ...TOTALS];
  const summary: Section = {
    heading: "Summary for the whole period",
    style: "list",
    head,
    marks: [0, 0],
    groups,
  };
  return [summary, ...grids];
}

export function registerFileName(range: Range): string {
  return `attendance-register-${range.start}${range.start === range.end ? "" : `-to-${range.end}`}`;
}

/** The lines under the title, the same in every format. */
function headerLines(input: RegisterInput): string[] {
  const count = registerPeople(input).length;
  const shown = showOptions(input.range).find((o) => o.value === input.show && o.value !== "all");
  const filters = [
    ...(input.roles?.length ? [`Roles: ${input.roles.join(", ")}`] : []),
    ...(shown ? [`Showing: ${shown.label.toLowerCase()} only`] : []),
  ];
  return [
    `${input.organisation} | ${input.siteLabel}`,
    `${periodLabel(input.range)} | ${count} ${count === 1 ? "person" : "people"}`,
    `Prepared by ${input.preparedBy} on ${longDay(input.today)}`,
    ...(filters.length ? [filters.join(" | ")] : []),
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
      marks: s.marks,
      groups: s.groups,
    })),
  };
}

/** A table's lines: each role's name, then its people. */
const grouped = (groups: Group[], width = 1): (string | number)[][] =>
  groups.flatMap((g) => [
    [`${g.role} (${g.rows.length})`, ...Array<string>(width - 1).fill("")],
    ...g.rows,
  ]);

/** The rows of one spreadsheet sheet: the header lines, then the table. */
export function sheetRows(
  doc: ReturnType<typeof registerTables>,
  table: ReturnType<typeof registerTables>["tables"][number],
): (string | number)[][] {
  // A role line is padded to the table's width so that the whole row can be shaded.
  return [
    [doc.title],
    ...doc.lines.map((l) => [l]),
    [],
    table.head,
    ...grouped(table.groups, table.head.length),
  ];
}

/** The parts of SheetJS used to open a finished .xlsx (a zip) and put it back together. */
export interface ZipTools {
  read: (data: Uint8Array, options: { type: "array" }) => unknown;
  find: (zip: never, path: string) => { content?: ArrayLike<number> } | null;
  write: (zip: never, options: { fileType: "zip"; type: "array" | "base64" }) => unknown;
}

/**
 * Shades the role headings in an .xlsx. SheetJS writes no cell styles, so the style is added to the file it
 * wrote: one bold, filled style, given to every cell on the role lines.
 */
export function shadeRoleRows(
  zipTools: unknown,
  file: ArrayBuffer,
  doc: ReturnType<typeof registerTables>,
  type: "array" | "base64",
): unknown {
  const tools = zipTools as ZipTools;
  const zip = tools.read(new Uint8Array(file), { type: "array" }) as never;
  // One character per byte, so names in UTF-8 come through untouched.
  const rewrite = (path: string, change: (xml: string) => string) => {
    const part = tools.find(zip, path);
    if (!part?.content) return;
    const bytes = Array.from(part.content);
    let xml = "";
    for (const byte of bytes) xml += String.fromCharCode(byte);
    const out = Uint8Array.from(change(xml), (c) => c.charCodeAt(0));
    Object.assign(part, { content: out, size: out.length });
  };
  // Adds an entry to one of the style lists and returns its position.
  let position = 0;
  const append = (xml: string, list: string, entry: string) =>
    xml.replace(
      new RegExp(`<${list} count="(\\d+)"([^>]*)>([\\s\\S]*?)</${list}>`),
      (_, count: string, attrs: string, body: string) => {
        position = Number(count);
        return `<${list} count="${position + 1}"${attrs}>${body}${entry}</${list}>`;
      },
    );
  let style = 0;
  rewrite("/xl/styles.xml", (xml) => {
    let next = append(xml, "fonts", '<font><b/><sz val="12"/><name val="Calibri"/></font>');
    const font = position;
    const colour = `FF${ROLE_FILL.slice(1).toUpperCase()}`;
    next = append(
      next,
      "fills",
      `<fill><patternFill patternType="solid"><fgColor rgb="${colour}"/></patternFill></fill>`,
    );
    const fill = position;
    next = append(
      next,
      "cellXfs",
      `<xf numFmtId="0" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`,
    );
    style = position;
    return next;
  });
  doc.tables.forEach((table, index) => {
    // Title, the header lines, a blank line and the column names come first.
    let row = doc.lines.length + 4;
    const roleRows = new Set<number>();
    for (const group of table.groups) {
      roleRows.add(row);
      row += group.rows.length + 1;
    }
    rewrite(`/xl/worksheets/sheet${index + 1}.xml`, (xml) =>
      xml.replace(/<c r="([A-Z]+)(\d+)"/g, (cell, _column, number: string) =>
        roleRows.has(Number(number)) ? `${cell} s="${style}"` : cell,
      ),
    );
  });
  return tools.write(zip, { fileType: "zip", type });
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
    rows.push([], ...(t.heading ? [[t.heading]] : []), t.head, ...grouped(t.groups));
  }
  return `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}`;
}

export function registerHtml(input: RegisterInput): string {
  const body = sections(input)
    .map((s) => `<section>${s.heading ? `<h2>${escape(s.heading)}</h2>` : ""}${table(s)}</section>`)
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
.role td { background: ${ROLE_FILL}; font-weight: bold; text-align: left !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
td.m { text-align: center; }
.mark { width: 14px; height: 14px; vertical-align: middle; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.grid .mark { width: 9px; height: 9px; }
.key span { margin-right: 14px; }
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
<p class="key">${Object.keys(MARK_ICONS)
    .map((word) => `<span>${icon(word)} ${word}</span>`)
    .join("")}</p>
${body}
<p class="sign">Checked by: ______________________ &nbsp; Signature: ______________________ &nbsp; Date: ______________</p>
</body></html>`;
}
