import { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  actOnPreorder,
  actOnReservation,
  eraseReservationGuest,
  getReservationTables,
  listReservationRequests,
  listReservations,
  moveReservation,
  recordReservationDeposit,
} from "@/api/client";
import { BookableTablesSheet } from "@/components/BookableTablesSheet";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { ReservationCalendarView } from "@/components/ReservationCalendarView";
import { ReservationCard } from "@/components/ReservationCard";
import { AnalyticsView, WaitlistView } from "@/components/ReservationExtras";
import { appAlert } from "@/components/Dialog";
import { ReferralsView } from "@/components/ReferralsView";
import { ReservationFloorView } from "@/components/ReservationFloorView";
import {
  Field,
  TableChooser,
  useReservationSites,
} from "@/components/reservations";
import { Screen } from "@/components/Screen";
import { TextPrompt } from "@/components/TextPrompt";
import {
  ACTION_LABEL,
  bookingDayText,
  shiftDay,
  venueToday,
  weekOf,
  type PreorderAction,
  type Reservation,
  type ReservationAction,
  type ReservationDay,
  type ReservationFreeTable,
} from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import {
  colors,
  radius,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

/** Cancelled, declined and missed bookings are listed but not counted, the same as their people. */
const counts = (b: Reservation) =>
  !["cancelled", "declined", "no_show"].includes(b.status);
const REFRESH_MS = 30000;
const MANAGERS = ["org_admin", "operations_manager", "site_manager"];
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

const VIEWS = {
  list: { label: "List", icon: "list-outline" },
  calendar: { label: "Calendar", icon: "calendar-outline" },
  floor: { label: "Floor", icon: "grid-outline" },
  requests: { label: "Requests", icon: "mail-unread-outline" },
  waitlist: { label: "Waiting list", icon: "time-outline" },
  links: { label: "Staff links", icon: "link-outline" },
  figures: { label: "Figures", icon: "bar-chart-outline" },
} as const;

const GROUPS = [
  ["coming", "Still to come"],
  ["here", "Here now"],
  ["closed", "Finished and closed"],
] as const;

const groupOf = (b: Reservation) =>
  b.status === "arrived"
    ? "here"
    : ["requested", "quoted", "confirmed"].includes(b.status)
      ? "coming"
      : "closed";

function IconButton({
  name,
  label,
  disabled,
  onPress,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, (pressed || disabled) && styles.dimmed]}
    >
      <Ionicons name={name} size={20} color={colors.foreground} />
    </Pressable>
  );
}

/** The day's bookings. The web app's version is components/smartclean/reservations/ReservationsScreen.tsx. */
export default function ReservationsScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const insets = useSafeAreaInsets();
  const sites = useReservationSites();
  const [chosen, setChosen] = useState("");
  const siteId = sites.some((s) => s.id === chosen)
    ? chosen
    : (sites[0]?.id ?? "");
  const [day, setDay] = useState(venueToday);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "calendar" | "floor" | "requests" | "waitlist" | "links" | "figures">("list");
  const [requests, setRequests] = useState<Reservation[] | null>(null);
  const [data, setData] = useState<ReservationDay | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState<{
    booking: Reservation;
    action: ReservationAction;
  } | null>(null);
  const [moving, setMoving] = useState<Reservation | null>(null);
  const [tables, setTables] = useState<ReservationFreeTable[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [choosingTables, setChoosingTables] = useState(false);

  const load = useCallback(async () => {
    if (!token || !siteId) return;
    try {
      setData(await listReservations(token, siteId, day, search.trim()));
      if (view === "requests") setRequests((await listReservationRequests(token, siteId)).items);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }, [token, siteId, day, search, view]);

  useFocusEffect(
    useCallback(() => {
      const wait = setTimeout(load, search ? 300 : 0);
      const timer = setInterval(load, REFRESH_MS);
      return () => {
        clearTimeout(wait);
        clearInterval(timer);
      };
    }, [load, search]),
  );

  const run = async (
    booking: Reservation,
    action: ReservationAction,
    reason: string,
  ) => {
    if (!token || busy) return;
    setBusy(`${booking.id}:${action}`);
    try {
      await actOnReservation(token, booking.id, action, reason);
      await load();
    } catch (e) {
      appAlert("Could not update the booking", message(e));
    } finally {
      setBusy("");
    }
  };

  const actFood = async (booking: Reservation, action: PreorderAction, method = "cash") => {
    if (!token || busy) return;
    setBusy(`${booking.id}:food:${action}:${method}`);
    try {
      await actOnPreorder(token, booking.id, action, method);
      await load();
    } catch (e) {
      appAlert("Could not update the food order", message(e));
    } finally {
      setBusy("");
    }
  };

  const deposit = async (booking: Reservation, method: string) => {
    if (!token || busy) return;
    setBusy(`${booking.id}:deposit:${method}`);
    try {
      await recordReservationDeposit(token, booking.id, method);
      await load();
    } catch (e) {
      appAlert("Could not record the deposit", message(e));
    } finally {
      setBusy("");
    }
  };

  const press = (booking: Reservation, action: ReservationAction) => {
    if (action === "decline" || action === "cancel") {
      setAsking({ booking, action });
    } else if (action === "no_show") {
      appAlert(
        `Mark ${booking.name} as not arrived?`,
        "Their table is released.",
        [
          { text: "Keep it", style: "cancel" },
          {
            text: ACTION_LABEL.no_show,
            style: "destructive",
            onPress: () => void run(booking, action, ""),
          },
        ],
      );
    } else {
      void run(booking, action, "");
    }
  };

  const openMove = (booking: Reservation) => {
    if (!token) return;
    setMoving(booking);
    setPicked(booking.tables.map((t) => t.id));
    setTables(null);
    getReservationTables(token, {
      siteId: booking.siteId,
      date: booking.date,
      time: booking.time,
      party: booking.party,
      ignore: booking.id,
    })
      .then((r) => setTables(r.tables))
      .catch((e) => {
        setTables([]);
        appAlert("Could not load the tables", message(e));
      });
  };

  const move = async () => {
    if (!token || !moving || busy) return;
    setBusy("move");
    try {
      await moveReservation(token, moving.id, picked);
      setMoving(null);
      await load();
    } catch (e) {
      appAlert("Could not change the table", message(e));
    } finally {
      setBusy("");
    }
  };

  const manager = !!currentUser && MANAGERS.includes(currentUser.role);

  const erase = async (booking: Reservation) => {
    if (!token || busy) return;
    setBusy(`${booking.id}:erase`);
    try {
      const done = await eraseReservationGuest(token, booking.id);
      await load();
      appAlert(
        "Guest details erased",
        done.upcoming ? "Bookings still to come were left as they are." : undefined,
      );
    } catch (e) {
      appAlert("Could not erase the details", message(e));
    } finally {
      setBusy("");
    }
  };

  const eraseGuest = (booking: Reservation) =>
    appAlert(
      `Erase ${booking.name}'s details?`,
      "Their name, phone, email and notes are removed from this and their other past bookings. This cannot be undone.",
      [
        { text: "Keep them", style: "cancel" },
        { text: "Erase", style: "destructive", onPress: () => void erase(booking) },
      ],
    );

  const card = (b: Reservation) => (
    <ReservationCard
      key={b.id}
      booking={b}
      token={token}
      manager={manager}
      busy={busy}
      showDate={!!search.trim()}
      onAction={(action) => press(b, action)}
      onFood={(action, method) => void actFood(b, action, method)}
      onDeposit={(method) => void deposit(b, method)}
      onQuote={() =>
        router.push({ pathname: "/reservation-quote", params: { siteId: b.siteId, id: b.id } } as never)
      }
      onMove={() => openMove(b)}
      onErase={() => eraseGuest(b)}
    />
  );

  return (
    <Screen
      title="Reservations"
      footer={
        <View style={styles.footer}>
          {manager && (
            <View style={styles.grow}>
              <Button
                variant="outline"
                disabled={!siteId}
                onPress={() =>
                  router.push({ pathname: "/reservation-venue", params: { siteId, date: day } } as never)
                }
              >
                Venue booking
              </Button>
            </View>
          )}
          <View style={styles.grow}>
            <Button
              disabled={!siteId}
              onPress={() =>
                router.push({
                  pathname: "/reservation-new",
                  params: { siteId, date: day },
                } as never)
              }
            >
              New booking
            </Button>
          </View>
        </View>
      }
    >
      <View style={styles.stack}>
        {sites.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {sites.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityState={{ selected: s.id === siteId }}
                onPress={() => {
                  setChosen(s.id);
                  setData(null);
                  setRequests(null);
                }}
                style={[styles.chip, s.id === siteId && styles.chipOn]}
              >
                <Text
                  style={[
                    styles.chipText,
                    s.id === siteId && styles.chipTextOn,
                  ]}
                >
                  {s.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <View style={styles.row}>
          <View style={styles.grow}>
            <Button
              variant="outline"
              icon={<Ionicons name="share-social-outline" size={16} color={colors.foreground} />}
              onPress={() => router.push("/booking-link" as never)}
            >
              My booking link
            </Button>
          </View>
          {manager && (
            <IconButton
              name="settings-outline"
              label="Booking settings"
              disabled={!siteId}
              onPress={() =>
                router.push({ pathname: "/reservation-settings", params: { siteId } } as never)
              }
            />
          )}
        </View>
        <View style={styles.tabs}>
          {(
            ["list", "calendar", "floor", "requests", "waitlist", ...(manager ? (["links", "figures"] as const) : [])] as const
          ).map((v) => {
            const on = view === v;
            return (
              <Pressable
                key={v}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setView(v);
                  setSearch("");
                }}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Ionicons name={VIEWS[v].icon} size={18} color={on ? colors.primary : colors.mutedForeground} />
                <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1}>
                  {VIEWS[v].label}
                </Text>
                {v === "requests" && data?.awaitingApproval ? (
                  <Text style={styles.count}>{data.awaitingApproval}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        {(view === "list" || view === "floor") && (
          <>
            <View style={styles.dayCard}>
              <View style={styles.row}>
                <Text style={styles.dayTitle}>
                  {search.trim() ? "Search results" : bookingDayText(day)}
                </Text>
                {day !== venueToday() ? (
                  <Text style={styles.today} accessibilityRole="button" onPress={() => setDay(venueToday())}>
                    Today
                  </Text>
                ) : null}
              </View>
              <View style={styles.week}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous week"
                  onPress={() => setDay((d) => shiftDay(d, -7))}
                  style={styles.weekArrow}
                >
                  <Ionicons name="chevron-back" size={16} color={colors.mutedForeground} />
                </Pressable>
                {weekOf(day).map((d) => (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={bookingDayText(d)}
                    accessibilityState={{ selected: d === day }}
                    onPress={() => setDay(d)}
                    style={[styles.weekDay, d === venueToday() && styles.weekToday, d === day && styles.weekOn]}
                  >
                    <Text style={[styles.weekName, d === day && styles.weekTextOn]}>
                      {bookingDayText(d).slice(0, 3)}
                    </Text>
                    <Text style={[styles.weekNumber, d === day && styles.weekTextOn]}>{Number(d.slice(8))}</Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next week"
                  onPress={() => setDay((d) => shiftDay(d, 7))}
                  style={styles.weekArrow}
                >
                  <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
                </Pressable>
              </View>
              {data && !search.trim() ? (
                <View style={styles.tiles}>
                  {(
                    [
                      ["Bookings", data.items.filter(counts).length],
                      ["Guests", data.covers],
                      ["To come", data.items.filter((b) => groupOf(b) === "coming").length],
                      ["Here now", data.items.filter((b) => groupOf(b) === "here").length],
                    ] as const
                  ).map(([label, value]) => (
                    <View key={label} style={styles.tile}>
                      <Text style={styles.tileValue}>{value}</Text>
                      <Text style={styles.tileLabel}>{label}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
            <Field
              label="Search upcoming by name, phone or reference"
              value={search}
              onChange={(v) => {
                setSearch(v);
                setView("list");
              }}
            />
          </>
        )}
        {view === "waitlist" && token && siteId ? (
          <WaitlistView key={siteId} token={token} siteId={siteId} />
        ) : view === "figures" && token && siteId ? (
          <AnalyticsView
            key={siteId}
            token={token}
            siteId={siteId}
            siteName={sites.find((s) => s.id === siteId)?.name ?? ""}
          />
        ) : view === "links" && token && siteId ? (
          <ReferralsView
            key={siteId}
            token={token}
            siteId={siteId}
            siteName={sites.find((s) => s.id === siteId)?.name ?? ""}
          />
        ) : view === "requests" ? (
          !requests ? (
            <Text style={styles.muted}>{error || "Loading..."}</Text>
          ) : requests.length === 0 ? (
            <Text style={styles.muted}>Nothing is waiting, and there are no venue bookings to come.</Text>
          ) : (
            requests.map((b) => (
              <View key={b.id} style={styles.card}>
                <Text style={styles.name}>{bookingDayText(b.date)}</Text>
                {card(b)}
              </View>
            ))
          )
        ) : (
          <>
            {view === "calendar" && token && siteId ? (
              <>
                <ReservationCalendarView
                  key={siteId}
                  token={token}
                  siteId={siteId}
                  day={day}
                  onDay={(chosen) => {
                    setData(null);
                    setDay(chosen);
                  }}
                  version={data}
                />
                <Text style={styles.day}>{bookingDayText(day)}</Text>
              </>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!data && !error && <Text style={styles.muted}>Loading...</Text>}
            {(view === "list" || view === "calendar") && data?.items.length === 0 && (
              <Card>
                <View style={styles.empty}>
                  <Ionicons name="calendar-outline" size={32} color={colors.mutedForeground} />
                  <Text style={styles.name}>
                    {search.trim() ? "No bookings match" : "No bookings for this day"}
                  </Text>
                  <Text style={[styles.muted, styles.centred]}>
                    {search.trim()
                      ? "Try part of the name, the phone number or the reference."
                      : "Bookings made online or added by staff appear here."}
                  </Text>
                </View>
              </Card>
            )}
            {view === "floor" && token && siteId ? (
              <>
                {manager && (
                  <Button
                    variant="outline"
                    icon={<Ionicons name="toggle-outline" size={16} color={colors.foreground} />}
                    onPress={() => setChoosingTables(true)}
                  >
                    Tables guests can book
                  </Button>
                )}
                <ReservationFloorView
                  key={`${siteId}:${day}`}
                  token={token}
                  siteId={siteId}
                  day={day}
                  version={data}
                  card={card}
                />
              </>
            ) : (
              search.trim() ? (
                data?.items.map(card)
              ) : (
                GROUPS.map(([key, title]) => {
                  const items = data?.items.filter((b) => groupOf(b) === key) ?? [];
                  return items.length ? (
                    <View key={key} style={styles.group}>
                      <Text style={styles.groupTitle}>
                        {title} ({items.length})
                      </Text>
                      {items.map(card)}
                    </View>
                  ) : null;
                })
              )
            )}
          </>
        )}
      </View>

      {choosingTables && token && (
        <BookableTablesSheet
          token={token}
          siteId={siteId}
          onClose={() => setChoosingTables(false)}
          onSaved={() => {
            setChoosingTables(false);
            void load();
          }}
        />
      )}

      <TextPrompt
        visible={!!asking}
        title={
          asking ? `${ACTION_LABEL[asking.action]}: ${asking.booking.name}` : ""
        }
        label="Reason, shown to the guest (optional)"
        confirmLabel={asking ? ACTION_LABEL[asking.action] : "OK"}
        required={false}
        onCancel={() => setAsking(null)}
        onSubmit={(text) => {
          const what = asking;
          setAsking(null);
          if (what)
            void run(what.booking, what.action, text.trim().slice(0, 200));
        }}
      />

      <Modal
        visible={!!moving}
        transparent
        animationType="slide"
        onRequestClose={() => setMoving(null)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { paddingBottom: insets.bottom + spacing.lg },
            ]}
          >
            <Text style={styles.name}>Change table</Text>
            <ScrollView keyboardShouldPersistTaps="handled">
              <TableChooser
                tables={tables}
                value={picked}
                onChange={setPicked}
              />
            </ScrollView>
            <Button
              disabled={picked.length === 0 || !!busy}
              loading={busy === "move"}
              onPress={move}
            >
              Move
            </Button>
            <Button variant="outline" onPress={() => setMoving(null)}>
              Cancel
            </Button>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    tabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs,
      padding: spacing.xs,
      borderRadius: radius.lg,
      backgroundColor: colors.muted,
    },
    tab: {
      flexBasis: "23%",
      flexGrow: 1,
      maxWidth: "25%",
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      minHeight: 52,
      borderRadius: radius.md,
    },
    tabOn: { backgroundColor: colors.card },
    tabText: { fontSize: typography.tiny, fontWeight: "600", color: colors.mutedForeground },
    tabTextOn: { color: colors.primary },
    count: {
      fontSize: typography.tiny,
      fontWeight: "700",
      color: colors.primaryForeground,
      backgroundColor: colors.primary,
      borderRadius: radius.round,
      paddingHorizontal: 6,
      overflow: "hidden",
      position: "absolute",
      top: 2,
      right: 2,
    },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    dimmed: { opacity: 0.6 },
    today: { fontSize: typography.small, fontWeight: "700", color: colors.primary, padding: spacing.xs },
    dayCard: {
      gap: spacing.sm,
      padding: spacing.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
    },
    dayTitle: { flex: 1, fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    week: { flexDirection: "row", alignItems: "stretch", gap: 2 },
    weekArrow: { width: 24, alignItems: "center", justifyContent: "center" },
    weekDay: {
      flex: 1,
      alignItems: "center",
      paddingVertical: spacing.xs,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: "transparent",
    },
    weekToday: { borderColor: colors.primary },
    weekOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    weekName: { fontSize: typography.tiny, color: colors.mutedForeground },
    weekNumber: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    weekTextOn: { color: colors.primaryForeground },
    tiles: {
      flexDirection: "row",
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: spacing.sm,
    },
    tile: { flex: 1, alignItems: "center" },
    tileValue: { fontSize: typography.title, fontWeight: "700", color: colors.foreground },
    tileLabel: { fontSize: typography.tiny, color: colors.mutedForeground },
    group: { gap: spacing.sm },
    groupTitle: {
      fontSize: typography.tiny,
      fontWeight: "700",
      letterSpacing: 0.8,
      textTransform: "uppercase",
      color: colors.mutedForeground,
    },
    empty: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.lg },
    centred: { textAlign: "center" },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    footer: { flexDirection: "row", gap: spacing.sm },
    chips: { gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    day: {
      textAlign: "center",
      fontSize: typography.body,
      fontWeight: "700",
      color: colors.foreground,
    },
    card: { gap: spacing.xs },
    name: {
      fontSize: typography.body,
      fontWeight: "600",
      color: colors.foreground,
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
    backdrop: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      maxHeight: "85%",
      gap: spacing.sm,
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.md,
      borderTopRightRadius: radius.md,
    },
  }),
);
