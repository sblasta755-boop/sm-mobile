/** Label printing: the shapes the server uses and the page the phone's print screen gets. The web app has the same
 * rules in smart-property-operations/src/src/lib/smartclean/labels.ts. Default values and the label picture come
 * from the server. */

export type LabelFieldType = "product" | "user" | "text" | "date";
export type LabelDateRule = "today" | "defrost" | "use_by" | "blank";
export type LabelFont = "sans" | "condensed" | "serif" | "mono";
export type LabelTextSize = "small" | "medium" | "large";

export interface LabelField {
  id: string;
  label: string;
  type: LabelFieldType;
  rule: LabelDateRule;
}

export interface LabelTemplateInput {
  name: string;
  siteId: string | null;
  widthMm: number;
  heightMm: number;
  font: LabelFont;
  textSize: LabelTextSize;
  fields: LabelField[];
  showOrgLogo: boolean;
  showSomaLogo: boolean;
}

export interface LabelTemplate extends LabelTemplateInput {
  id: string;
  builtIn: boolean;
}

export interface LabelProductInput {
  name: string;
  siteId: string | null;
  useByDays: number | null;
  useByFrom: "prep" | "defrost";
}

export interface LabelProduct extends LabelProductInput {
  id: string;
}

export interface LabelDraft {
  templateId: string;
  siteId: string | null;
  productId: string | null;
  productName: string;
  /** Only the rows the person changed. */
  values: Record<string, string>;
}

export interface LabelPreview {
  values: Record<string, string>;
  image: string;
  widthMm: number;
  heightMm: number;
}

export interface LabelPrintRecord {
  id: string;
  templateName: string;
  productName: string;
  rows: { label: string; value: string }[];
  widthMm: number;
  heightMm: number;
  copies: number;
  printedByName: string;
  createdAt: string;
}

export type LabelPrintResult = LabelPrintRecord & { image: string };

export const MAX_COPIES = 20;
export const MAX_ROWS = 8;

export const FONT_OPTIONS: { value: LabelFont; label: string }[] = [
  { value: "sans", label: "Standard" },
  { value: "condensed", label: "Narrow" },
  { value: "serif", label: "Serif" },
  { value: "mono", label: "Typewriter" },
];

export const SIZE_OPTIONS: { value: LabelTextSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];

export const TYPE_OPTIONS: { value: LabelFieldType; label: string }[] = [
  { value: "product", label: "Product name" },
  { value: "date", label: "Date" },
  { value: "user", label: "Person" },
  { value: "text", label: "Text" },
];

export const RULE_OPTIONS: { value: LabelDateRule; label: string }[] = [
  { value: "today", label: "Prep date (today)" },
  { value: "defrost", label: "Defrost date" },
  { value: "use_by", label: "Use-by (worked out)" },
  { value: "blank", label: "Left empty" },
];

export function clampCopies(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(MAX_COPIES, Math.round(value))) : 1;
}

export function newRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function describeUseBy(product: LabelProductInput): string {
  if (product.useByDays === null) return "No use-by date";
  const days = product.useByDays === 1 ? "1 day" : `${product.useByDays} days`;
  return `Use by ${days} after ${product.useByFrom === "defrost" ? "defrosting" : "preparing"}`;
}

/** A page exactly the size of the label, one per copy, for the phone's print screen or a PDF. */
export function printDocument(
  image: string,
  widthMm: number,
  heightMm: number,
  copies: number,
): string {
  const label = `<img src="${image}" alt="Label">`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Label</title><style>
@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
html, body { margin: 0; padding: 0; }
img { display: block; width: ${widthMm}mm; height: ${heightMm}mm; image-rendering: pixelated; break-after: page; }
img:last-of-type { break-after: auto; }
</style></head><body>${Array(clampCopies(copies)).fill(label).join("")}
</body></html>`;
}

/** Page size in points, which is what the PDF maker takes. */
export function mmToPoints(mm: number): number {
  return Math.round((mm * 72) / 25.4);
}

/** Names for a drop-down, made unique so two things called the same can still be told apart. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
}

/** ISO date text moved by whole days, without time-zone drift. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "Tue, 8 Dec 2026": day before month and the month in words, so it cannot be misread. */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** One-tap choices for a date row. Use-by counts from the prep date. */
export function quickDates(
  rule: LabelDateRule,
  today: string,
  prepDate: string,
): { label: string; value: string }[] {
  if (rule === "use_by") {
    const from = prepDate || today;
    return [1, 3, 5, 7].map((n) => ({ label: `+${n}d`, value: addDays(from, n) }));
  }
  return [
    { label: "Today", value: today },
    { label: "Tomorrow", value: addDays(today, 1) },
  ];
}
