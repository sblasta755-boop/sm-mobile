// Payments and closed bills on the phone. Mirrors smart-property-operations/src/src/lib/smartclean/checkout.ts: keep
// the two in step. The server works out every amount; this only fills in forms.

export const TENDERS: [string, string][] = [
  ["cash", "Cash"],
  ["card", "Card"],
  ["eft", "EFT"],
  ["voucher", "Voucher"],
  ["account", "On account"],
  ["other", "Other"],
];
export const tenderName = (method?: string | null) =>
  method === "mixed" ? "Split payment" : (TENDERS.find(([key]) => key === method)?.[1] ?? method ?? "");

/** "12,50" or "12.5" as 1250. Null when it is not an amount. */
export function toMinor(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  return /^\d+(\.\d{0,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

export const fromMinor = (minor: number) => (minor / 100).toFixed(2);

/** One person's part of an even split, rounded up so the last one never owes a stray cent more. */
export const evenShare = (dueMinor: number, people: number) => Math.min(dueMinor, Math.ceil(dueMinor / Math.max(1, people)));

export const money = (minor: number, currency: string) => `${currency === "ZAR" ? "R" : `${currency} `}${(minor / 100).toFixed(2)}`;

/** Quick "cash handed over" choices: the exact amount, then the next round R50, R100 and R200. */
export const cashOptions = (needMinor: number) => [
  ...new Set([needMinor, ...[5_000, 10_000, 20_000].map((n) => Math.ceil(needMinor / n) * n)]),
];

/** The day a bill was paid, as a heading: "Today", "Yesterday" or the date. */
export function dayLabel(iso: string, now = new Date()) {
  const day = new Date(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day.toDateString() === now.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
