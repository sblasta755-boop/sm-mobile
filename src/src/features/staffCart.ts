// The basket a waiter fills before adding items to a table. Mirrors
// smart-property-operations/src/src/lib/smartclean/staffCart.ts (and the item helpers in its menu.ts) - keep the two
// in step.

import type { AddItemsMenu } from "@/types/smartclean";

export type MenuChoiceItem = Pick<
  AddItemsMenu["items"][number],
  "id" | "name" | "priceMinor" | "isAvailable" | "scheduleOpen" | "scheduleLabel" | "options"
>;
type Group = MenuChoiceItem["options"][number];

export interface CartLine {
  /** The same item with the same choices and note is one line. */
  key: string;
  itemId: string;
  name: string;
  qty: number;
  optionIds: string[];
  optionNames: string[];
  note: string;
  unitMinor: number;
  /** 1 starters, 2 mains, 3 desserts. */
  course?: number;
  /** On the bill, but not sent to the kitchen until fired. */
  hold?: boolean;
}

/** Can it be ordered now: not sold out, and not outside the days and hours of a special. */
export const orderable = (item: MenuChoiceItem) => item.isAvailable && item.scheduleOpen !== false;

export const unavailableNote = (item: MenuChoiceItem) =>
  item.isAvailable && item.scheduleLabel ? `Available ${item.scheduleLabel}` : "Sold out";

export function unitPrice(item: MenuChoiceItem, optionIds: string[]): number {
  let unit = item.priceMinor;
  for (const group of item.options)
    for (const choice of group.choices) if (choice.id && optionIds.includes(choice.id)) unit += choice.priceMinor;
  return unit;
}

const optionNames = (item: MenuChoiceItem, optionIds: string[]) =>
  item.options.flatMap((g) => g.choices.filter((c) => c.id && optionIds.includes(c.id)).map((c) => c.name));

export function addToCart(cart: CartLine[], item: MenuChoiceItem, qty: number, optionIds: string[], note: string, maxQty: number): CartLine[] {
  const text = note.trim();
  const key = `${item.id}|${[...optionIds].sort().join(",")}|${text}`;
  if (cart.some((l) => l.key === key)) return cart.map((l) => (l.key === key ? { ...l, qty: Math.min(maxQty, l.qty + qty) } : l));
  return [
    ...cart,
    {
      key,
      itemId: item.id,
      name: item.name,
      qty: Math.min(maxQty, qty),
      optionIds,
      optionNames: optionNames(item, optionIds),
      note: text,
      unitMinor: unitPrice(item, optionIds),
    },
  ];
}

/** Zero or less takes the line out. */
export const setQty = (cart: CartLine[], key: string, qty: number, maxQty: number): CartLine[] =>
  qty <= 0 ? cart.filter((l) => l.key !== key) : cart.map((l) => (l.key === key ? { ...l, qty: Math.min(maxQty, qty) } : l));

export const cartCount = (cart: CartLine[]) => cart.reduce((n, l) => n + l.qty, 0);
export const cartTotal = (cart: CartLine[]) => cart.reduce((n, l) => n + l.qty * l.unitMinor, 0);

export const addButtonLabel = (count: number, total: string) =>
  count === 0 ? "Choose items" : `Add ${count} item${count === 1 ? "" : "s"} to bill - ${total}`;

/** The first choice the item insists on that has not been made. */
export const missingChoice = (item: MenuChoiceItem, picked: string[]): Group | undefined =>
  item.options.find((g) => g.required && !g.choices.some((c) => c.id && picked.includes(c.id)));

/** One choice swaps; several accumulate up to the group's limit. */
export function toggleChoice(group: Group, picked: string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((p) => p !== id);
  const mine = picked.filter((p) => group.choices.some((c) => c.id === p));
  const max = group.max ?? 1;
  if (max === 1) return [...picked.filter((p) => !mine.includes(p)), id];
  return mine.length >= max ? picked : [...picked, id];
}

export const toOrderLines = (cart: CartLine[]) =>
  cart.map((l) => ({
    itemId: l.itemId,
    qty: l.qty,
    optionIds: l.optionIds,
    note: l.note || undefined,
    ...(l.course ? { course: l.course } : {}),
    ...(l.hold ? { hold: true } : {}),
  }));

export const COURSE_NAMES: Record<number, string> = { 1: "Starters", 2: "Mains", 3: "Desserts" };

/** The choices offered for when a line is made, as one value: "" now, "2" mains now, "h2" mains held. */
export const TIMINGS: [string, string][] = [
  ["", "Send now"],
  ["1", "Starter"],
  ["2", "Main"],
  ["3", "Dessert"],
  ["h2", "Hold: main"],
  ["h3", "Hold: dessert"],
];
export const timingOf = (line: CartLine) => `${line.hold ? "h" : ""}${line.course ?? ""}`;
export const setTiming = (cart: CartLine[], key: string, value: string): CartLine[] =>
  cart.map((l) => (l.key === key ? { ...l, hold: value.startsWith("h"), course: Number(value.replace("h", "")) || undefined } : l));

/** One per basket: sending the same basket again (a retry, a double tap) is one order on the server. */
export const newClientToken = () => `staff-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
