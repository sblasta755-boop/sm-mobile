// Cash drawers and day reports on the phone. Mirrors smart-property-operations/src/src/lib/smartclean/cash.ts: keep the
// two in step. The server works out every figure.
import { money } from "./checkout";

export type Movement = { id: string; kind: string; amountMinor: number; reason: string; at: string };

/** `expectedMinor` stays null until the drawer is closed, so the count is blind. */
export type Drawer = {
  id: string;
  name: string;
  drawer: string;
  floatMinor: number;
  openedBy: string | null;
  openedAt: string;
  closedAt: string | null;
  closedBy: string | null;
  countedMinor: number | null;
  expectedMinor: number | null;
  differenceMinor: number | null;
  note: string | null;
  movements: Movement[];
};

export type DayRow = { id: string; number: number; from: string; to: string; totalMinor: number | null };
export type ReportRow = { label: string; qty: number | null; amountMinor: number | null; note: string | null };

export type DayReport = {
  title: string;
  closedBy?: string | null;
  siteName: string;
  currency: string;
  from: string;
  to: string;
  summary: ReportRow[];
  sections: { title: string; rows: ReportRow[] }[];
};

export type CashState = {
  currency: string;
  drawers: Drawer[];
  closed: Drawer[];
  days: DayRow[];
  tills: { id: string; name: string }[];
  report?: DayReport;
  closedDrawer?: Drawer;
};

export const MOVEMENTS: [string, string][] = [
  ["paid_in", "Paid in"],
  ["paid_out", "Paid out"],
  ["drop", "Drop"],
];
export const movementName = (kind: string) => MOVEMENTS.find(([k]) => k === kind)?.[1] ?? kind;

export const differenceText = (minor: number, currency: string) =>
  minor === 0 ? "Balanced" : `${money(Math.abs(minor), currency)} ${minor < 0 ? "short" : "over"}`;

export const reportSections = (report: DayReport) => [{ title: "Summary", rows: report.summary }, ...report.sections];

export const reportFileName = (report: DayReport) =>
  `${report.title}-${report.siteName}-${report.to.slice(0, 10)}`.replace(/[^\w-]+/g, "-").toLowerCase();

/** The header and rows shared by the CSV and Excel files; amounts stay numbers. */
export function reportRows(report: DayReport): (string | number)[][] {
  return [
    ["Section", "Item", "Quantity", `Amount (${report.currency})`, "Note"],
    ...reportSections(report).flatMap((s) =>
      s.rows.map((r) => [s.title, r.label, r.qty ?? "", r.amountMinor == null ? "" : r.amountMinor / 100, r.note ?? ""]),
    ),
  ];
}

// A leading = + - @ would run as a formula in a spreadsheet; numbers are left alone.
const csvCell = (value: string | number) => {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

export const reportCsvText = (report: DayReport) =>
  `\ufeff${reportRows(report).map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

const esc = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function reportHtml(report: DayReport, organisation: string, color: string): string {
  const when = `${new Date(report.from).toLocaleString()} to ${new Date(report.to).toLocaleString()}`;
  const sections = reportSections(report)
    .map(
      (s) =>
        `<h2>${esc(s.title)}</h2><table>${s.rows
          .map(
            (r) =>
              `<tr><td>${esc(r.label)}${r.note ? `<div class="n">${esc(r.note)}</div>` : ""}</td><td class="r">${r.qty ?? ""}</td><td class="r">${
                r.amountMinor == null ? "" : esc(money(r.amountMinor, report.currency))
              }</td></tr>`,
          )
          .join("")}</table>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body { font: 11px Helvetica, Arial, sans-serif; margin: 24px; color: #111827; }
header { border-left: 6px solid ${esc(color)}; padding-left: 10px; margin-bottom: 14px; }
h1 { font-size: 18px; margin: 0; }
h2 { font-size: 12px; margin: 14px 0 4px; color: ${esc(color)}; }
table { width: 100%; border-collapse: collapse; }
td { padding: 4px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
.r { text-align: right; white-space: nowrap; width: 80px; }
.n { color: #64748b; font-size: 10px; }
</style></head><body><header><h1>${esc(report.title)}, ${esc(report.siteName)}</h1><div>${esc(organisation)}</div><div class="n">${esc(when)}${
    report.closedBy ? `. Closed by ${esc(report.closedBy)}` : ""
  }</div></header>${sections}</body></html>`;
}
