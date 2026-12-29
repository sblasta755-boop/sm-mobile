import { appAlert } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { useModules } from "@/features/modules";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { router } from "expo-router";
import { AccessibilityInfo, ActivityIndicator, Animated, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Screen } from "@/components/Screen";
import { StatusBadge } from "@/components/StatusBadge";
import { useSmartClean } from "@/features/store";
import { attendTableSession, claimTableSession, getPendingTableOrders, listTableSessions } from "@/api/client";
import { elapsedLabel, riskLabel, sortByRisk, startedLabel } from "@/features/tableRisk";
import { splitBlockedMessage } from "@/features/tableSplit";
import { SplitPartsPicker } from "@/components/SplitPartsPicker";
import { WaitingTables } from "@/components/WaitingTables";
import type { SplitPart } from "@/features/splitRequests";
import type { PendingTableOrder, TableSession } from "@/types/smartclean";
import { colors, radius, shadows, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

// How often to re-fetch the table grid while this screen is open. Push
// SHOULD tell the waiter about a new request the moment it lands
// (notify() fires one server-side, see TableSessionController.
// create_request), but delivery isn't guaranteed (device/FCM/APNs setup,
// connectivity, backgrounding), and this app's only other "live update"
// trigger is a push actually arriving (see pushNotifications.ts's
// addNotificationReceivedListener - there is no websocket and no other
// polling anywhere else in the app). Without this, a pending request sat
// invisible on this screen until the waiter force-closed and reopened
// the app. 20s keeps the grid reasonably current without hammering the
// API from every waiter's device at once.
const TABLES_POLL_MS = 20_000;

// A waiter's table-grid: every table they're operating right now, plus
// today's already-ended ones for quick reference. Mirrors the shape of
// the (supervise) group's own list screens (a Card per row, pull to
// refresh) rather than inventing a new list pattern.
export default function TablesScreen() {
  const reservationsOn = useModules().has("reservations");
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { state } = useSmartClean();
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimCode, setClaimCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  // A typed code that hit a table split into parts: choose a part.
  const [parts, setParts] = useState<{ value: string; sections: SplitPart[] } | null>(null);
  const [waitingOrders, setWaitingOrders] = useState<PendingTableOrder[]>([]);

  const load = useCallback(async () => {
    if (!state.accessToken) return;
    try {
      const rows = await listTableSessions(state.accessToken);
      setSessions(rows);
      // Fails harmlessly when the organisation does not use the built-in menu.
      getPendingTableOrders(state.accessToken).then(setWaitingOrders).catch(() => setWaitingOrders([]));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tables");
    }
  }, [state.accessToken]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    const interval = setInterval(() => {
      load().catch(() => {
        // Best-effort - the grid just keeps showing its last known state
        // until the next successful tick.
      });
    }, TABLES_POLL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const claim = useCallback(
    async (value: string) => {
      if (!state.accessToken || !value.trim()) return;
      setClaiming(true);
      setError(null);
      setParts(null);
      try {
        const result = await claimTableSession(state.accessToken, { value: value.trim().toUpperCase() });
        if (result.blocked) {
          setError(result.sections?.length ? splitBlockedMessage(result.sections) : (result.blockedReason ?? "This table is occupied"));
          if (result.sections?.length) {
            setParts({ value: value.trim().toUpperCase(), sections: result.sections });
          }
          return;
        }
        if (result.takeoverOffered) {
          // Hand off to the detail screen's own takeover prompt rather
          // than deciding here - it needs the reason/note form, which
          // belongs with the rest of the end/takeover UI.
          router.push({
            pathname: "/tables/[sessionId]",
            params: { sessionId: "takeover", qrValue: value.trim().toUpperCase(), servedByName: result.servedByName ?? "", staleSignal: result.staleSignal ?? "" },
          });
          return;
        }
        if (result.claimed && result.session) {
          if (result.reservationNotice) appAlert("This table is booked", result.reservationNotice);
          await load();
          router.push({
            pathname: "/tables/[sessionId]",
            params: {
              sessionId: result.session.id,
              needsCleanConfirm: result.cleaningConfirmationRequired ? "1" : "0",
            },
          });
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to claim table");
      } finally {
        setClaiming(false);
        setClaimCode("");
      }
    },
    [state.accessToken, load],
  );

  // "I've been to this table" - one tap clears the not-attended marker.
  const attend = useCallback(
    async (sessionId: string) => {
      if (!state.accessToken) return;
      const row = await attendTableSession(state.accessToken, sessionId);
      setSessions((current) => current.map((s) => (s.id === row.id ? row : s)));
    },
    [state.accessToken],
  );

  const active = sortByRisk(sessions.filter((s) => s.status !== "ended"));
  const ended = sessions.filter((s) => s.status === "ended").slice(0, 10);
  const needAttention = active.filter((s) => s.riskLevel === "at_risk" || s.riskLevel === "watch").length;
  const pendingTotal = active.reduce((sum, s) => sum + s.requests.filter((r) => !r.acknowledgedAt).length, 0);

  return (
    <Screen title="My Tables">
      {reservationsOn && (
        <Button variant="outline" onPress={() => router.push("/reservations" as never)}>
          Reservations
        </Button>
      )}
      {waitingOrders.length > 0 && <WaitingOrders orders={waitingOrders} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan table QR to claim a table"
        onPress={() => router.push("/scan")}
        style={({ pressed }) => [styles.heroWrap, pressed && styles.pressed]}
      >
        <LinearGradient
          colors={[colors.primary, `${colors.primary}B3`]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroGlow} pointerEvents="none" />
          <View style={styles.heroIcon}>
            <Ionicons name="qr-code-outline" size={24} color={colors.primaryForeground} />
          </View>
          <View style={styles.claimCopy}>
            <Text style={styles.heroTitle}>Claim a table</Text>
            <Text style={styles.heroHint}>Scan the QR on the table to start serving it</Text>
          </View>
          <View style={styles.heroCta}>
            <Ionicons name="scan" size={18} color={colors.primary} />
          </View>
        </LinearGradient>
      </Pressable>
      {state.accessToken ? <WaitingTables token={state.accessToken} /> : null}
      {error && <Text style={styles.errorText}>{error}</Text>}
      {parts && state.accessToken ? (
        <SplitPartsPicker
          token={state.accessToken}
          value={parts.value}
          parts={parts.sections}
          onOpen={(sessionId) => router.push({ pathname: "/tables/[sessionId]", params: { sessionId } })}
        />
      ) : null}

      {!loading && (
        <View style={styles.stats}>
          <Stat label="Open" value={active.length} />
          <View style={styles.statDivider} />
          <Stat label="Need attention" value={needAttention} tone={needAttention > 0 ? "danger" : undefined} />
          <View style={styles.statDivider} />
          <Stat label="Requests" value={pendingTotal} tone={pendingTotal > 0 ? "primary" : undefined} />
        </View>
      )}

      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : (
        <View style={{ opacity: refreshing ? 0.6 : 1 }}>
          <SectionHeader title="Active" count={active.length} />
          {active.length === 0 && (
            <View style={styles.empty}>
              <Ionicons name="restaurant-outline" size={28} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>No tables claimed yet</Text>
              <Text style={styles.emptyText}>Scan a table's QR above and it will show up here.</Text>
            </View>
          )}
          {active.map((session, index) => (
            <FadeIn key={session.id} index={index}>
              <SessionRow session={session} onAttend={attend} />
            </FadeIn>
          ))}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See the full history of tables you served"
            onPress={() => router.push("/tables/history")}
            style={({ pressed }) => [styles.historyLink, pressed && styles.pressed]}
          >
            <Ionicons name="time-outline" size={18} color={colors.primary} />
            <Text style={styles.historyLinkText}>Table history</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
          </Pressable>

          {ended.length > 0 && (
            <>
              <SectionHeader title="Recently ended" />
              <View style={styles.endedGroup}>
                {ended.map((session, index) => (
                  <EndedRow key={session.id} session={session} divider={index > 0} />
                ))}
              </View>
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const ORDER_LATE_MINUTES = 5;

/** The orders guests have sent that this waiter has yet to confirm. The oldest comes first; one that has waited
 * more than a few minutes is marked as late, so the waiter knows where to go first. */
function WaitingOrders({ orders }: { orders: PendingTableOrder[] }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (reduce || cancelled) return;
        loop = Animated.loop(
          Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
        );
        loop.start();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  const sorted = [...orders].sort((x, y) => x.order.placedAt.localeCompare(y.order.placedAt));
  const ring = {
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }],
  };

  return (
    <View style={styles.ordersCard} accessibilityRole="summary">
      <View style={styles.ordersHead}>
        <View style={styles.ordersBell}>
          <Animated.View style={[styles.ordersRing, ring]} />
          <Ionicons name="notifications" size={20} color={colors.primaryForeground} />
        </View>
        <View style={styles.ordersHeadCopy}>
          <Text style={styles.ordersTitle}>
            {orders.length} new order{orders.length === 1 ? "" : "s"}
          </Text>
          <Text style={styles.ordersSub}>Tap one to confirm or decline it</Text>
        </View>
        <View style={styles.ordersCount}>
          <Text style={styles.ordersCountText}>{orders.length}</Text>
        </View>
      </View>
      {sorted.map((o, index) => {
        const minutes = Math.max(0, Math.round((Date.now() - new Date(o.order.placedAt).getTime()) / 60000));
        const late = minutes >= ORDER_LATE_MINUTES;
        const items = o.order.lines.reduce((n, l) => n + l.qty, 0);
        return (
          <Pressable
            key={o.order.id}
            accessibilityRole="button"
            accessibilityLabel={`${o.locationName}, order ${o.order.number}, ${items} items, waiting ${elapsedLabel(o.order.placedAt)}`}
            style={({ pressed }) => [styles.ordersRow, index > 0 && styles.ordersRowDivider, pressed && styles.ordersRowPressed]}
            onPress={() => router.push(`/tables/${o.sessionId}`)}
          >
            <View style={styles.ordersTable}>
              <Text style={styles.ordersTableText} numberOfLines={1} adjustsFontSizeToFit>
                {o.locationName}
              </Text>
            </View>
            <View style={styles.ordersRowCopy}>
              <Text style={styles.ordersName} numberOfLines={1}>
                Order {o.order.number}
              </Text>
              <Text style={styles.ordersMeta}>
                {items} item{items === 1 ? "" : "s"}
              </Text>
            </View>
            <View style={[styles.ordersAge, late && styles.ordersAgeLate]}>
              <Ionicons name="time-outline" size={12} color={late ? colors.warningForeground : colors.mutedForeground} />
              <Text style={[styles.ordersAgeText, late && styles.ordersAgeTextLate]}>
                {minutes < 1 ? "Just now" : elapsedLabel(o.order.placedAt)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>
        );
      })}
    </View>
  );
}

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {count !== undefined && (
        <View style={styles.sectionCount}>
          <Text style={styles.sectionCountText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

/** Soft fade and rise as a card appears; skipped when the phone asks for reduced motion. */
function FadeIn({ index, children }: { index: number; children: ReactNode }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          value.setValue(1);
          return;
        }
        Animated.timing(value, { toValue: 1, duration: 260, delay: Math.min(index, 6) * 45, useNativeDriver: true }).start();
      })
      .catch(() => value.setValue(1));
    return () => {
      cancelled = true;
    };
  }, [value, index]);
  return (
    <Animated.View
      style={{
        opacity: value,
        transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "danger" | "primary" }) {
  return (
    <View style={styles.stat}>
      <Text
        style={[
          styles.statValue,
          tone === "danger" && { color: colors.destructive },
          tone === "primary" && { color: colors.primary },
        ]}
      >
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function EndedRow({ session, divider }: { session: TableSession; divider: boolean }) {
  const unanswered = session.requests.filter((r) => !r.acknowledgedAt).length;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.locationName ?? "Table"}, ended ${startedLabel(session.startedAt)}`}
      onPress={() => router.push(`/tables/${session.id}`)}
      style={({ pressed }) => [styles.endedRow, divider && styles.endedDivider, pressed && styles.endedPressed]}
    >
      <View style={styles.endedTile}>
        <Text style={styles.endedTileText} numberOfLines={1} adjustsFontSizeToFit>
          {session.locationName ?? "Table"}
        </Text>
      </View>
      <View style={styles.endedMain}>
        <Text style={styles.endedTitle}>{startedLabel(session.startedAt)}</Text>
        {unanswered > 0 && (
          <Text style={styles.rowSub}>
            {unanswered} request{unanswered === 1 ? "" : "s"} unanswered
          </Text>
        )}
      </View>
      <Text style={styles.endedLabel}>Ended</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

function SessionRow({ session, onAttend }: { session: TableSession; onAttend?: (sessionId: string) => Promise<void> }) {
  const risk = riskLabel(session.riskLevel);
  const tone = session.status === "bill_requested" ? "warning" : "success";
  const label = session.status === "bill_requested" ? "Bill requested" : "Active";
  const pendingRequests = session.requests.filter((r) => !r.acknowledgedAt);
  const riskColor = session.riskLevel === "at_risk" ? colors.destructive : colors.warning;
  const accent = risk ? riskColor : colors.success;
  const open = () => router.push(`/tables/${session.id}`);

  return (
    <View style={[styles.card, risk && { borderColor: `${riskColor}55` }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${session.locationName ?? "Table"}, ${label}${risk ? `, ${risk}` : ""}`}
        onPress={open}
        style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}
      >
        <View style={styles.cardTop}>
          <View style={[styles.tableTile, { backgroundColor: `${accent}1F` }]}>
            <Text style={[styles.tableTileText, { color: risk ? riskColor : colors.foreground }]} numberOfLines={1} adjustsFontSizeToFit>
              {session.locationName ?? "Table"}
            </Text>
          </View>
          <View style={styles.cardCopy}>
            {session.tableNickname ? (
              <Text style={styles.nickname} numberOfLines={1}>
                {session.tableNickname}
              </Text>
            ) : null}
            <StatusBadge tone={tone} label={label} />
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={13} color={colors.mutedForeground} />
              <Text style={styles.rowSub} numberOfLines={2}>
                Open {elapsedLabel(session.startedAt)} · since {startedLabel(session.startedAt)}
                {session.customerJoinedAt ? " · Guest joined" : ""}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
        </View>

        {risk && (
          <View style={[styles.riskBox, { backgroundColor: `${riskColor}14` }]}>
            <Ionicons name="alert-circle" size={16} color={riskColor} />
            <View style={styles.riskCopy}>
              <Text style={[styles.riskText, { color: riskColor }]}>{risk}</Text>
              {session.riskReasons?.[0] ? <Text style={styles.riskReason}>{session.riskReasons[0]}</Text> : null}
            </View>
          </View>
        )}
        {pendingRequests.length > 0 && (
          <View style={styles.pendingChip}>
            <Ionicons name="notifications" size={13} color={colors.primary} />
            <Text style={styles.pendingText}>
              {pendingRequests.length} pending request{pendingRequests.length === 1 ? "" : "s"}
            </Text>
          </View>
        )}
      </Pressable>

      {risk && onAttend && (
        <Pressable
          accessibilityRole="button"
          onPress={() => onAttend(session.id)}
          style={({ pressed }) => [styles.attend, pressed && styles.endedPressed]}
        >
          <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
          <Text style={styles.attendText}>I&apos;ve been to this table</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  ordersCard: {
    marginBottom: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.card,
    overflow: "hidden",
    ...shadows.card,
  },
  ordersHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.primary,
  },
  ordersBell: {
    width: 40,
    height: 40,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  ordersRing: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: radius.round,
    borderWidth: 2,
    borderColor: colors.primaryForeground,
  },
  ordersHeadCopy: { flex: 1, gap: 2 },
  ordersTitle: { fontSize: typography.h2, fontWeight: "800", color: colors.primaryForeground },
  ordersSub: { fontSize: typography.small, color: colors.primaryForeground, opacity: 0.85 },
  ordersCount: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primaryForeground,
  },
  ordersCountText: { fontSize: typography.h2, fontWeight: "800", color: colors.primary },
  ordersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  ordersRowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  ordersRowPressed: { backgroundColor: colors.accent },
  ordersTable: {
    minWidth: 44,
    height: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${colors.primary}1A`,
  },
  ordersTableText: { fontSize: typography.h1, fontWeight: "800", color: colors.primary, textTransform: "capitalize" },
  ordersRowCopy: { flex: 1, gap: 2 },
  ordersName: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
  ordersMeta: { fontSize: typography.small, color: colors.mutedForeground },
  ordersAge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.round,
    backgroundColor: colors.muted,
  },
  ordersAgeLate: { backgroundColor: colors.warningSoft },
  ordersAgeText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
  ordersAgeTextLate: { color: colors.warningForeground },
  pressed: { opacity: 0.85, transform: [{ scale: 0.975 }] },
  heroWrap: {
    marginBottom: spacing.md,
    borderRadius: radius.xl + 6,
    ...shadows.raised,
    shadowColor: colors.primary,
    shadowOpacity: 0.28,
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl + 6,
    overflow: "hidden",
  },
  heroGlow: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  heroTitle: { fontSize: typography.h1, fontWeight: "800", color: colors.primaryForeground, letterSpacing: -0.2 },
  heroHint: { fontSize: typography.small, color: colors.primaryForeground, opacity: 0.85 },
  heroCta: {
    width: 40,
    height: 40,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primaryForeground,
  },
  claimCopy: { flex: 1, gap: 2 },
  errorText: { fontSize: typography.small, color: colors.destructive, marginBottom: spacing.sm },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.lg,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statDivider: { width: 1, height: 28, backgroundColor: colors.border },
  statValue: { fontSize: 28, letterSpacing: -0.5, fontWeight: "800", color: colors.foreground, fontVariant: ["tabular-nums"] },
  statLabel: { fontSize: typography.tiny, color: colors.mutedForeground, fontWeight: "600" },
  loader: { marginTop: spacing.xl },
  historyLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 48,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  historyLinkText: { flex: 1, fontSize: typography.body, fontWeight: "600", color: colors.foreground },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    color: colors.mutedForeground,
  },
  sectionCount: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.round,
    alignItems: "center",
    backgroundColor: colors.muted,
  },
  sectionCountText: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
  empty: {
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xl,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  emptyTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
  emptyText: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
  card: {
    marginBottom: spacing.md,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: "hidden",
    ...shadows.card,
  },
  cardMain: { padding: spacing.lg, gap: spacing.md },
  cardTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  tableTile: {
    minWidth: 58,
    height: 58,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  tableTileText: { fontSize: typography.title, fontWeight: "800", textTransform: "capitalize" },
  cardCopy: { flex: 1, gap: 6 },
  nickname: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
  metaRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  rowSub: { flexShrink: 1, fontSize: typography.small, color: colors.mutedForeground },
  riskBox: { flexDirection: "row", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.lg },
  riskCopy: { flex: 1, gap: 2 },
  riskText: { fontSize: typography.small, fontWeight: "700" },
  riskReason: { fontSize: typography.small, color: colors.foreground },
  pendingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.round,
    backgroundColor: `${colors.primary}1A`,
  },
  pendingText: { fontSize: typography.small, color: colors.primary, fontWeight: "700" },
  attend: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 46,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  attendText: { fontSize: typography.body, fontWeight: "700", color: colors.primary },
  endedGroup: {
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  endedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  endedDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  endedPressed: { backgroundColor: colors.accent },
  endedTile: {
    minWidth: 38,
    height: 38,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.muted,
  },
  endedTileText: { fontSize: typography.body, fontWeight: "800", color: colors.mutedForeground, textTransform: "capitalize" },
  endedMain: { flex: 1, gap: 2 },
  endedTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
  endedLabel: { fontSize: typography.small, color: colors.mutedForeground },
}));
