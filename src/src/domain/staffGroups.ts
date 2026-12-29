/**
 * Staff groups: people at a site who work together. Booking one of them books the others; removing or changing one
 * asks whether the others should follow. These are the rules for what follows, with no UI in them.
 */
import { draftKey, updateEntry, type Draft, type DraftEntry } from "./rosterDraft";

export type StaffGroup = {
  id: string;
  siteId: string;
  name: string;
  members: { id: string; name: string }[];
};

/** A change to one person's day, or (entry null) taking a mark back. */
export type StageItem = { userId: string; date: string; entry: DraftEntry | null };

type Booking = {
  id: string;
  userId: string;
  userName: string;
  date: string;
  status: string;
  shiftIds: string[];
  shiftNames: string[];
  startTime: string | null;
  endTime: string | null;
  instructions: string;
};

/** The people grouped with someone, without the person themselves. */
export function partnersOf(groups: StaffGroup[], userId: string): { id: string; name: string }[] {
  const group = groups.find((g) => g.members.some((m) => m.id === userId));
  return group ? group.members.filter((m) => m.id !== userId) : [];
}

const labelOf = (b: Booking) =>
  b.shiftNames.length > 0
    ? b.shiftNames.join(" + ")
    : b.startTime && b.endTime
      ? `${b.startTime}-${b.endTime}`
      : b.startTime
        ? `from ${b.startTime}`
        : "All day";

/**
 * What the chosen changes mean for the people grouped with those they are about.
 *
 * `adds` are applied without asking. `others` (removals, changes, marks taken back) are only applied if the manager
 * says the whole group should follow. `away` are partners left out because they are on leave.
 * `draft` is the site's draft as it was before the chosen changes; `people` are those the manager may book.
 */
export function groupFollowUps({
  items,
  draft,
  groups,
  bookings,
  people,
}: {
  items: StageItem[];
  draft: Draft;
  groups: StaffGroup[];
  bookings: Booking[];
  people: { id: string; name: string; onLeaveDates?: string[] }[];
}): { adds: StageItem[]; others: StageItem[]; away: { userName: string; date: string }[] } {
  const adds: StageItem[] = [];
  const others: StageItem[] = [];
  const away: { userName: string; date: string }[] = [];
  const seen = new Set(items.map((i) => draftKey(i.userId, i.date)));

  for (const item of items) {
    const { date, entry } = item;
    const mine = draft[draftKey(item.userId, date)];
    for (const partner of partnersOf(groups, item.userId)) {
      const key = draftKey(partner.id, date);
      const person = people.find((p) => p.id === partner.id);
      if (seen.has(key) || !person) continue;
      const marked = draft[key];
      const booked = bookings.find(
        (b) => b.userId === partner.id && b.date === date && b.status !== "cancelled",
      );
      const push = (list: StageItem[], next: DraftEntry | null) => {
        seen.add(key);
        list.push({ userId: partner.id, date, entry: next });
      };

      if (!entry) {
        // A mark taken back: the same kind of mark on a partner may go too.
        if (mine && marked?.kind === mine.kind) push(others, null);
      } else if (entry.kind === "add") {
        if (booked) {
          if (marked?.kind === "cancel") push(adds, null);
        } else if (person.onLeaveDates?.includes(date)) {
          seen.add(key);
          away.push({ userName: person.name, date });
        } else if (!marked) {
          push(adds, { ...entry, userId: partner.id, userName: person.name });
        }
      } else if (entry.kind === "update") {
        if (booked) {
          if (marked?.kind === "cancel") continue;
          const next = updateEntry(
            booked,
            { hours: entry.hours, instructions: entry.instructions },
            entry.label,
          );
          if (next || marked) push(others, next);
        } else if (marked?.kind === "add") {
          push(others, {
            ...marked,
            hours: entry.hours,
            instructions: entry.instructions,
            label: entry.label,
          });
        }
      } else if (booked) {
        if (marked?.kind !== "cancel") {
          push(others, {
            kind: "cancel",
            bookingId: booked.id,
            userId: partner.id,
            userName: booked.userName,
            date,
            label: labelOf(booked),
          });
        }
      } else if (marked?.kind === "add") {
        push(others, null);
      }
    }
  }
  return { adds, others, away };
}

/** The first and last day of each stretch of at most 90 days, so a long spread of days can be fetched in parts. */
export function dayWindows(dates: string[]): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  let startMs = 0;
  for (const date of [...new Set(dates)].sort()) {
    const ms = Date.parse(date);
    const last = out[out.length - 1];
    if (last && ms - startMs <= 90 * 86_400_000) last.end = date;
    else {
      out.push({ start: date, end: date });
      startMs = ms;
    }
  }
  return out;
}

/** "Ann", "Ann and Ben", "Ann, Ben and Cat". */
export function nameList(names: string[]): string {
  const unique = [...new Set(names)];
  return unique.length < 2
    ? (unique[0] ?? "")
    : `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
}
