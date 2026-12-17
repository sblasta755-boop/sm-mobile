// The one set of rules for report periods: the shortcuts, stepping back and forward, and how a period reads.
// Mirrors the web app's lib/smartclean/period.ts. Days are "YYYY-MM-DD" keys.
import { addDays, monthRange, weekStart } from "./scheduleDates";

/** What a report can be asked for: one day, one whole week, one whole month, or any run of days. */
export type PeriodUnit = "day" | "week" | "month" | "range";

export type Period = { start: string; end: string };

export type PeriodPreset = Period & { key: string; label: string };

export type PeriodOptions = {
  /** Offer what is coming too (rosters, leave): whole weeks and months, and next week and month. */
  future?: boolean;
  /** The longest run the report accepts, in days. Longer shortcuts are not offered. */
  maxDays?: number;
  /** The latest day that can be chosen. */
  maxDate?: string;
};

export const periodDays = ({ start, end }: Period) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;

const addMonths = (day: string, n: number) => {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
};

const week = (day: string): Period => {
  const start = weekStart(day);
  return { start, end: addDays(start, 6) };
};

/** The whole period of this unit that holds the day. */
export function periodFor(unit: PeriodUnit, day: string): Period {
  if (unit === "week") return week(day);
  if (unit === "month") return monthRange(day);
  return { start: day, end: day };
}

export function periodPresets(
  unit: PeriodUnit,
  today: string,
  { future = false, maxDays, maxDate }: PeriodOptions = {},
): PeriodPreset[] {
  const p = (key: string, label: string, period: Period) => ({ key, label, ...period });
  const day = (d: string) => periodFor("day", d);
  const thisWeek = week(today);
  const thisMonth = monthRange(today);
  // A look back stops at today; a roster shows the whole week or month.
  const sofar = (period: Period) => (future ? period : { start: period.start, end: today });
  const lastWeek = week(addDays(today, -7));
  const nextWeek = week(addDays(today, 7));
  const lastMonth = monthRange(addMonths(today, -1));
  const nextMonth = monthRange(addMonths(today, 1));

  let list: PeriodPreset[];
  if (unit === "day") {
    list = [p("today", "Today", day(today)), p("yesterday", "Yesterday", day(addDays(today, -1)))];
    if (future) list.push(p("tomorrow", "Tomorrow", day(addDays(today, 1))));
  } else if (unit === "week") {
    list = [p("this-week", "This week", thisWeek), p("last-week", "Last week", lastWeek)];
    if (future) list.push(p("next-week", "Next week", nextWeek));
  } else if (unit === "month") {
    list = [p("this-month", "This month", thisMonth), p("last-month", "Last month", lastMonth)];
    if (future) list.push(p("next-month", "Next month", nextMonth));
  } else {
    list = [
      p("today", "Today", day(today)),
      p("yesterday", "Yesterday", day(addDays(today, -1))),
      p("this-week", "This week", sofar(thisWeek)),
      p("last-week", "Last week", lastWeek),
      p("this-month", "This month", sofar(thisMonth)),
      p("last-month", "Last month", lastMonth),
      p("last-7", "Last 7 days", { start: addDays(today, -6), end: today }),
      p("last-30", "Last 30 days", { start: addDays(today, -29), end: today }),
      p(
        "this-year",
        "This year",
        sofar({ start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` }),
      ),
    ];
    if (future) {
      list.splice(4, 0, p("next-week", "Next week", nextWeek));
      list.splice(7, 0, p("next-month", "Next month", nextMonth));
    }
  }
  return list.filter(
    (x) => (!maxDays || periodDays(x) <= maxDays) && (!maxDate || x.start <= maxDate),
  );
}

export const matchingPreset = (presets: PeriodPreset[], { start, end }: Period) =>
  presets.find((p) => p.start === start && p.end === end);

/** The period before (-1) or after (1): a month steps by months, anything else by its own length. */
export function stepPeriod(unit: PeriodUnit, period: Period, by: 1 | -1): Period {
  const { start, end } = period;
  const month = monthRange(start);
  const inOneMonth = start === month.start && end.slice(0, 7) === start.slice(0, 7);
  // "This month so far" is still a month: stepping from it lands on whole months.
  if (unit === "month" || (unit === "range" && inOneMonth && periodDays(period) > 7))
    return monthRange(addMonths(start, by));
  if (start === weekStart(start) && periodDays(period) <= 7 && periodDays(period) > 1)
    return week(addDays(start, 7 * by));
  const length = periodDays(period);
  return { start: addDays(start, length * by), end: addDays(end, length * by) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Wed 16 Dec 2026", "14 - 20 Dec 2026", "December 2026", "1 Nov - 16 Dec 2026". */
export function formatPeriod(period: Period): string {
  const { start, end } = period;
  const parts = (day: string) => day.split("-").map(Number);
  const [y1, m1, d1] = parts(start);
  const [y2, m2, d2] = parts(end);
  const text = (y: number, m: number, d: number) => `${d} ${MONTHS[m - 1]} ${y}`;
  if (start === end)
    return `${DAYS[new Date(Date.UTC(y1, m1 - 1, d1)).getUTCDay()]} ${text(y1, m1, d1)}`;
  const month = monthRange(start);
  if (start === month.start && end === month.end) return `${LONG_MONTHS[m1 - 1]} ${y1}`;
  if (y1 !== y2) return `${text(y1, m1, d1)} - ${text(y2, m2, d2)}`;
  if (m1 !== m2) return `${d1} ${MONTHS[m1 - 1]} - ${text(y2, m2, d2)}`;
  return `${d1} - ${text(y2, m2, d2)}`;
}

/** A second tap on the calendar closes the range, whichever way round the two days were tapped. */
export const rangeFromTaps = (first: string, second: string): Period =>
  first <= second ? { start: first, end: second } : { start: second, end: first };
