import { useCallback, useMemo, useState } from "react";
import { Redirect, router, useFocusEffect } from "expo-router";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { BookingCard } from "@/components/BookingCard";
import { ScheduleMap } from "@/components/ScheduleMap";
import { RosterView } from "@/components/RosterView";
import { CalendarFrame, CalendarLegend, DotStrip, MonthTiles, type DayTileData } from "@/components/MonthCalendar";
import { heatColor, monthDays, monthTitle } from "@/domain/calendarGrid";
import { appAlert } from "@/components/Dialog";
import { NoticeChips } from "@/components/NoticeBits";
import { listMyBookings, listSiteBookings, type StaffBooking } from "@/api/client";
import { DraftBar } from "@/components/DraftBar";
import { useDrafts } from "@/features/rosterDraftStore";
import { stageSchedule } from "@/features/stageSchedule";
import { addDays, bookingShifts, bookingTime, isPastDay, mondayOf, dateKey, dayHeading, groupByDay, mapsUrl, parseDateKey } from "@/domain/schedule";
import { useCanBook, useScheduleOn } from "@/features/schedule";
import { useCanPostNotices, useNoticeCalendar, useNoticeboardOn } from "@/features/noticeboard";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { useClosedDays } from "@/features/useClosedDays";
import { colors, radius, shadows, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const AHEAD_DAYS = 30;

/** When and where a person is booked, as a list or on a map. Managers can also see everyone's bookings and book people. */
export default function ScheduleScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { state, currentUser } = useSmartClean();
  const on = useScheduleOn();
  const canBook = useCanBook();
  const homePath = useHomePath();
  const [scope, setScope] = useState<"mine" | "all">("mine");
  // The phone has no remembered pick: it opens on the view management set for the person's site, else the list.
  const [ownView, setView] = useState<"list" | "map" | "calendar" | "roster" | null>(null);
  const mySite = state.sites.find((x) => x.active && currentUser?.siteIds?.includes(x.id)) ?? state.sites.find((x) => x.active);
  const siteView = mySite?.scheduleView && (mySite.scheduleView !== "roster" || canBook) ? mySite.scheduleView : null;
  const view = ownView ?? siteView ?? "list";
  const [monthStart, setMonthStart] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [pickedDay, setPickedDay] = useState(() => dateKey(new Date()));
  const [bookings, setBookings] = useState<StaffBooking[] | null>(null);
  const [mapDay, setMapDay] = useState<string | null>(null);
  const drafts = useDrafts();

  const load = useCallback(async () => {
    if (!state.accessToken) return;
    // The calendar shows six whole weeks around the month; the list and map show the next 30 days.
    const gridStart = mondayOf(monthStart);
    const start = view === "calendar" ? dateKey(gridStart) : dateKey(new Date());
    const end = view === "calendar" ? dateKey(addDays(gridStart, 41)) : dateKey(addDays(new Date(), AHEAD_DAYS));
    try {
      setBookings(
        scope === "all" && canBook
          ? await listSiteBookings(state.accessToken, start, end)
          : await listMyBookings(state.accessToken, start, end),
      );
    } catch (error) {
      appAlert("Could not load the schedule", error instanceof Error ? error.message : "Please try again.");
    }
  }, [state.accessToken, scope, canBook, view, monthStart]);

  useFocusEffect(
    useCallback(() => {
      if (on) void load();
    }, [on, load]),
  );

  // Dated notices for the same window the bookings cover, shown on their days.
  const noticeRange = useMemo(() => {
    const gridStart = mondayOf(monthStart);
    return view === "calendar"
      ? { start: dateKey(gridStart), end: dateKey(addDays(gridStart, 41)) }
      : { start: dateKey(new Date()), end: dateKey(addDays(new Date(), AHEAD_DAYS)) };
  }, [view, monthStart]);
  const notices = useNoticeCalendar(noticeRange.start, noticeRange.end);
  const noticeboardOn = useNoticeboardOn();
  const canPostNotice = useCanPostNotices();
  const openNotice = (id: string) => router.push(`/notice/${id}` as never);

  const groups = useMemo(() => groupByDay(bookings ?? []), [bookings]);
  const activeDay = mapDay && groups.some((g) => g.date === mapDay) ? mapDay : (groups[0]?.date ?? null);
  const pins = useMemo(() => {
    const items = groups.find((g) => g.date === activeDay)?.items ?? [];
    const bySite = new Map<string, { site: StaffBooking["site"]; lines: string[] }>();
    for (const b of items) {
      const entry = bySite.get(b.siteId) ?? { site: b.site, lines: [] };
      entry.lines.push(`${scope === "all" ? `${b.userName}: ` : ""}${bookingTime(b)}`);
      bySite.set(b.siteId, entry);
    }
    return [...bySite.values()];
  }, [groups, activeDay, scope]);
  const plotted = pins.filter((p) => p.site.latitude != null && p.site.longitude != null);

  // Days every site in view is shut: nothing can be booked on them.
  const gridFirst = dateKey(mondayOf(monthStart));
  const shut = useClosedDays(view === "calendar" ? gridFirst : undefined, view === "calendar" ? dateKey(addDays(mondayOf(monthStart), 41)) : undefined);
  const viewSiteIds = (scope === "all" && canBook ? state.sites.filter((s) => s.active) : state.sites.filter((s) => s.active && (currentUser?.siteIds ?? []).includes(s.id))).map((s) => s.id);
  const closedOn = (day: string) => shut.allShut(viewSiteIds.length ? viewSiteIds : state.sites.filter((s) => s.active).map((s) => s.id), day);
  if (!on) return <Redirect href={homePath as never} />;

  // The roster is everyone's. Choosing "Mine" from it goes to the person's own list.
  const shownScope = view === "roster" ? "all" : scope;
  const chooseScope = (next: "mine" | "all") => {
    if (next === shownScope) return;
    if (view === "roster") setView("list");
    if (next !== scope) {
      setBookings(null);
      setScope(next);
    }
  };

  // On the calendar the pinned button books the day that is picked, when that day can still be booked.
  const bookDay = view === "calendar" && !isPastDay(pickedDay) && !closedOn(pickedDay) ? pickedDay : null;
  const actions = canBook ? (
    <>
      <Button variant="outline" fullWidth={false} icon={<Ionicons name="document-text-outline" size={18} color={colors.foreground} />} onPress={() => router.push("/schedule-report" as never)}>
        Reports
      </Button>
      <Button style={styles.book} fullWidth={false} icon={<Ionicons name="add" size={20} color={colors.primaryForeground} />} onPress={() => router.push((bookDay ? `/schedule-book?date=${bookDay}` : "/schedule-book") as never)}>
        {bookDay ? `Book for ${parseDateKey(bookDay).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" })}` : "Book staff"}
      </Button>
    </>
  ) : undefined;

  // Removing a booking only marks it; the person is told when the schedules are sent.
  const cancel = async (b: StaffBooking) => {
    const entry = {
      kind: "cancel" as const,
      bookingId: b.id,
      userId: b.userId,
      userName: b.userName,
      date: b.date,
      label: b.shiftNames.length > 0 ? bookingShifts(b) : bookingTime(b),
    };
    const note = await stageSchedule(state.accessToken, b.siteId, [{ userId: b.userId, date: b.date, entry }]);
    if (note === null) return;
    appAlert("Marked to remove", `${b.userName} on ${dayHeading(b.date).toLowerCase()} is marked to be removed. ${note ? `${note} ` : ""}Press Send schedules at the top to tell them.`);
  };

  const renderCard = (b: StaffBooking) => (
    <BookingCard
      key={b.id}
      booking={b}
      showPerson={scope === "all"}
      pending={drafts[b.siteId]?.[`${b.userId}|${b.date}`]?.kind === "cancel" ? "removed" : drafts[b.siteId]?.[`${b.userId}|${b.date}`]?.kind === "update" ? "changed" : null}
      onCancel={canBook && scope === "all" && !isPastDay(b.date) ? () => void cancel(b) : undefined}
    />
  );

  const bookedOn = (day: string) => (bookings ?? []).filter((b) => b.date === day && b.status !== "cancelled").length;
  const busiest = Math.max(1, ...monthDays(monthStart, 1).map(bookedOn));
  const bookingTile = (day: string): DayTileData => {
    const count = bookedOn(day);
    const closed = closedOn(day);
    const label = `${dayHeading(day)}, ${closed ? `${closed}, ` : ""}${count === 0 ? "no bookings" : `${count} booked`}`;
    if (count === 0 && closed) return { tone: "muted", disabled: true, label };
    return count === 0 ? { label } : { intensity: count / busiest, badge: count, label };
  };

  return (
    <Screen title={shownScope === "all" ? "Schedule" : "My schedule"} footer={actions}>
      {canBook && (
        <View style={styles.scope}>
          {([["mine", "Mine", "person-outline"], ["all", "Everyone", "people-outline"]] as const).map(([k, label, icon]) => (
            <Pressable key={k} style={[styles.scopeItem, shownScope === k && styles.scopeOn]} onPress={() => chooseScope(k)} accessibilityRole="button" accessibilityState={{ selected: shownScope === k }}>
              <Ionicons name={icon} size={16} color={shownScope === k ? colors.primary : colors.mutedForeground} />
              <Text style={[styles.scopeText, shownScope === k && styles.scopeTextOn]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.tabs}>
        {([["list", "List", "list-outline"], ["calendar", "Calendar", "calendar-outline"], ["map", "Map", "map-outline"], ...(canBook ? [["roster", "Roster", "grid-outline"] as const] : [])] as const).map(([k, label, icon]) => (
          <Pressable key={k} style={[styles.tab, view === k && styles.tabOn]} onPress={() => setView(k)} accessibilityRole="tab" accessibilityLabel={siteView === k ? `${label}, starred` : label} accessibilityState={{ selected: view === k }}>
            <Ionicons name={icon} size={20} color={view === k ? colors.primary : colors.mutedForeground} />
            <View style={styles.tabLabel}>
              <Text style={[styles.tabText, view === k && styles.tabTextOn]}>{label}</Text>
              {siteView === k ? <Ionicons name="star" size={10} color={colors.warning} /> : null}
            </View>
          </Pressable>
        ))}
      </View>
      {canBook && <DraftBar siteName={(id) => state.sites.find((x) => x.id === id)?.name ?? "this site"} onSent={() => void load()} />}

      {!bookings && view !== "roster" && <ActivityIndicator color={colors.primary} />}
      {bookings && view !== "calendar" && view !== "roster" && groups.length === 0 && (
        <View style={styles.clear}>
          <View style={styles.clearIcon}>
            <Ionicons name="calendar-clear-outline" size={32} color={colors.primary} />
          </View>
          <Text style={styles.clearTitle}>{scope === "all" ? "No one is booked" : "Nothing booked"}</Text>
          <Text style={styles.clearText}>
            {scope === "all" ? "No one is booked in the next 30 days." : "You are not booked for anything in the next 30 days."}
          </Text>
          {canBook && scope === "mine" ? (
            <Button variant="ghost" fullWidth={false} onPress={() => { setBookings(null); setScope("all"); }}>
              See everyone's schedule
            </Button>
          ) : null}
        </View>
      )}

      {view === "roster" && canBook && <RosterView />}

      {bookings && groups.length > 0 && view === "map" && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {groups.map((g) => (
              <Pressable key={g.date} style={[styles.chip, activeDay === g.date && styles.chipOn]} onPress={() => setMapDay(g.date)}>
                <Text style={[styles.chipText, activeDay === g.date && styles.chipTextOn]}>
                  {parseDateKey(g.date).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric" })}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScheduleMap
            pins={plotted.map((p) => ({ id: p.site.id, name: p.site.name, address: p.site.address, latitude: p.site.latitude as number, longitude: p.site.longitude as number, lines: p.lines }))}
          />
          {pins.length > plotted.length && (
            <Text style={styles.muted}>Not on the map (no location set): {pins.filter((p) => p.site.latitude == null).map((p) => p.site.name).join(", ")}.</Text>
          )}
          {pins.map((p) => (
            <Pressable key={p.site.id} accessibilityRole="button" onPress={() => void Linking.openURL(mapsUrl(p.site))}>
              <Text style={styles.link}>Directions to {p.site.name}</Text>
            </Pressable>
          ))}
        </>
      )}

      {view === "calendar" && (
        <>
          <CalendarFrame
            id="schedule"
            title={monthTitle(monthStart)}
            caption="Staff bookings"
            onPrev={() => { setBookings(null); setMonthStart((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)); }}
            onNext={() => { setBookings(null); setMonthStart((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)); }}
            onToday={() => { setBookings(null); setMonthStart(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setPickedDay(dateKey(new Date())); }}
            collapsedSummary={
              <DotStrip
                month={monthStart}
                tile={(day) => (parseDateKey(day).getMonth() === monthStart.getMonth() ? bookingTile(day) : { tone: "muted" })}
                right={`${(bookings ?? []).filter((b) => b.status !== "cancelled").length} booked`}
              />
            }
          >
            <MonthTiles month={monthStart} tile={bookingTile} selected={pickedDay} onSelect={setPickedDay} />
            <CalendarLegend
              items={[
                { label: "Booked", color: heatColor(colors.card, colors.primary, 0.6) },
                { label: "Today", ring: true },
                { label: "Free" },
                { label: "Closed", color: colors.muted },
              ]}
            />
          </CalendarFrame>
          <Text style={styles.dayHeading}>{dayHeading(pickedDay)}</Text>
          <NoticeChips entries={notices.get(pickedDay)} onOpen={openNotice} />
          {closedOn(pickedDay) && <Text style={styles.muted}>{closedOn(pickedDay)}. Nothing can be booked on this day.</Text>}
          {noticeboardOn && canPostNotice && !isPastDay(pickedDay) && (
            <Button
              variant="outline"
              icon={<Ionicons name="megaphone-outline" size={18} color={colors.primary} />}
              onPress={() => {
                const booked = [...new Set((bookings ?? []).filter((b) => b.date === pickedDay && b.status !== "cancelled").map((b) => b.userId))];
                router.push(`/notice-new?date=${pickedDay}${booked.length ? `&people=${booked.join(",")}` : ""}` as never);
              }}
            >
              Add a notice for this day
            </Button>
          )}
          {isPastDay(pickedDay) && <Text style={styles.muted}>This day has passed, so it can be viewed but not changed.</Text>}
          {(bookings ?? []).filter((b) => b.date === pickedDay && b.status !== "cancelled").map(renderCard)}
          {bookings && !(bookings ?? []).some((b) => b.date === pickedDay && b.status !== "cancelled") && (
            <Text style={styles.muted}>{isPastDay(pickedDay) ? "No one was booked on this day." : "No one is booked on this day."}</Text>
          )}
        </>
      )}

      {bookings && view === "list" &&
        [...new Set([...groups.map((g) => g.date), ...notices.keys()])].sort().map((date) => (
          <View key={date} style={styles.day}>
            <Text style={styles.dayHeading}>{dayHeading(date)}</Text>
            <NoticeChips entries={notices.get(date)} onOpen={openNotice} />
            {(groups.find((g) => g.date === date)?.items ?? []).map(renderCard)}
          </View>
        ))}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    scope: { flexDirection: "row", padding: 4, marginBottom: spacing.sm, borderRadius: radius.round, backgroundColor: colors.muted },
    scopeItem: { flex: 1, minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.round },
    scopeOn: { backgroundColor: colors.card, ...shadows.card },
    scopeText: { fontSize: typography.body, fontWeight: "700", color: colors.mutedForeground },
    scopeTextOn: { color: colors.foreground },
    tabs: { flexDirection: "row", marginBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
    tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 4, borderBottomWidth: 3, borderBottomColor: "transparent" },
    tabOn: { borderBottomColor: colors.primary },
    tabLabel: { flexDirection: "row", alignItems: "center", gap: 3 },
    tabText: { fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground },
    tabTextOn: { color: colors.primary },
    book: { flex: 1 },
    clear: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
    clearIcon: { width: 72, height: 72, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: colors.muted },
    clearTitle: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
    clearText: { fontSize: typography.body, textAlign: "center", color: colors.mutedForeground },
    chips: { gap: spacing.sm, paddingVertical: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.white },
    day: { gap: spacing.sm, marginTop: spacing.sm },
    dayHeading: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    card: { gap: spacing.xs },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    site: { flex: 1, fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    time: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
    person: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    note: { padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.muted, gap: 2 },
    noteLabel: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
    noteText: { fontSize: typography.small, color: colors.foreground },
    link: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
    danger: { fontSize: typography.small, fontWeight: "700", color: colors.destructive },
  }),
);
