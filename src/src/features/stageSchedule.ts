import { listBookablePeople, listSiteBookings, listStaffGroups } from "@/api/client";
import { appAlert } from "@/components/Dialog";
import { draftKey, stageIn } from "@/domain/rosterDraft";
import { dayWindows, groupFollowUps, nameList, partnersOf, type StageItem } from "@/domain/staffGroups";
import { getDrafts, setDrafts } from "@/features/rosterDraftStore";

const busy = new Set<string>();

const askWholeGroup = (title: string, message: string) =>
  new Promise<boolean>((resolve) =>
    appAlert(title, message, [
      { text: "Only who I chose", style: "cancel", onPress: () => resolve(false) },
      { text: "Whole group", onPress: () => resolve(true) },
    ]),
  );

/**
 * The one way changes get into the schedule draft, so staff groups apply wherever the change was made: the people
 * grouped with someone being booked are marked too, and for a removal or change the manager is asked.
 *
 * Returns a sentence about who was added or left out, for the screen to show (empty when there is nothing to say),
 * or null when the same change is already being worked out.
 */
export async function stageSchedule(token: string | null | undefined, siteId: string, items: StageItem[]): Promise<string | null> {
  // A second press while the first is still being worked out does nothing.
  const id = `${siteId}|${JSON.stringify(items)}`;
  if (busy.has(id)) return null;
  busy.add(id);
  const apply = (list: StageItem[]) => setDrafts((all) => list.reduce((acc, i) => stageIn(acc, siteId, i.userId, i.date, i.entry), all));
  try {
    const draft = getDrafts()[siteId] ?? {};
    let follow: ReturnType<typeof groupFollowUps>;
    try {
      const groups = token ? await listStaffGroups(token, siteId) : [];
      if (!token || !items.some((i) => partnersOf(groups, i.userId).length > 0)) {
        apply(items);
        return "";
      }
      const windows = dayWindows(items.map((i) => i.date));
      const [bookings, people] = await Promise.all([
        Promise.all(windows.map((w) => listSiteBookings(token, w.start, w.end, siteId))),
        Promise.all(windows.map((w) => listBookablePeople(token, siteId, "all", w))),
      ]);
      follow = groupFollowUps({
        items,
        draft,
        groups,
        bookings: bookings.flat(),
        people: (people[0] ?? []).map((p) => ({ ...p, onLeaveDates: people.flatMap((rows) => rows.find((r) => r.id === p.id)?.onLeaveDates ?? []) })),
      });
    } catch {
      apply(items);
      return "Could not check staff groups, so only the people you chose are marked. Check the others before sending.";
    }
    apply([...items, ...follow.adds]);

    if (follow.others.length > 0) {
      // A mark being taken back has no entry, so its name comes from the draft it was in.
      const others = [...new Set(follow.others.map((i) => i.entry?.userName ?? draft[draftKey(i.userId, i.date)]?.userName ?? ""))];
      const removing = items.some((i) => i.entry === null || i.entry.kind === "cancel");
      const whole = await askWholeGroup(
        removing ? "Remove the rest of the group too?" : "Change the rest of the group too?",
        `${nameList(others)} ${others.length === 1 ? "works" : "work"} in the same group.`,
      );
      if (whole) apply(follow.others);
    }

    const added = follow.adds.flatMap((i) => (i.entry?.kind === "add" ? [i.entry.userName] : []));
    return [
      added.length > 0 ? `${nameList(added)} also marked: they are in the same group.` : "",
      follow.away.length > 0 ? `${nameList(follow.away.map((a) => a.userName))} not added on some days: on approved leave.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  } finally {
    busy.delete(id);
  }
}
