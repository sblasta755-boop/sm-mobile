import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { AccessibilityInfo, ActivityIndicator, Animated, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { EndTableSheet } from "@/components/EndTableSheet";
import { SplitTableActions } from "@/components/SplitTableActions";
import { SplitRequestsCard } from "@/components/SplitRequestsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { WaiterOrders } from "@/components/WaiterOrders";
import { REQUEST_INFO, TableUnavailable } from "@/components/TableUnavailable";
import { useSmartClean } from "@/features/store";
import {
  acknowledgeTableRequest,
  acknowledgeTableRequestsOfKind,
  attendTableSession,
  endTableSession,
  presentTableSessionBill,
  claimTableSession,
  confirmTableSessionClean,
  resolveTable,
  snoozeTableSessionBill,
} from "@/api/client";
import { elapsedLabel, startedLabel } from "@/features/tableRisk";
import { acknowledgeLabel, groupRequests, type RequestGroup } from "@/features/tableRequests";
import { attempt } from "@/features/tableActions";
import { appAlert } from "@/components/Dialog";
import type { TableRequestKind, TableResolve, TableSession, WaiterSessionEndReason } from "@/types/smartclean";
import { colors, radius, shadows, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const MANAGEMENT_ROLES: string[] = ["org_admin", "operations_manager", "site_manager", "supervisor"];

const END_REASONS: { value: WaiterSessionEndReason; label: string; autoTask: boolean }[] = [
  { value: "paid", label: "Paid", autoTask: true },
  { value: "walked_out", label: "Walked out", autoTask: true },
  { value: "moved_table", label: "Moved to another table", autoTask: false },
  { value: "duplicate_or_error", label: "Duplicate / scanned by mistake", autoTask: false },
  { value: "other", label: "Other", autoTask: false },
];

// Refreshed a little before the token's own ~3 min TTL so the displayed
// QR never sits visibly stale for long - the backend only actually
// rotates it once the current one is within 5s of expiring (see
// TableSessionController.refresh_token), so calling this more often
// than the TTL is harmless, just a no-op most of the time.
// How often to re-fetch this session while its screen is open - the
// only "live update" channel a waiter actually has here (see
// SESSION_POLL_MS's own note in tables/index.tsx for why push can't be
// relied on alone). 15s keeps a new table request/bill-request status
// change from sitting invisible for the up-to-30s a customer might
// otherwise wait to see the waiter respond.
const SESSION_POLL_MS = 15_000;

export default function TableSessionDetailScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const params = useLocalSearchParams<{
    sessionId: string;
    needsCleanConfirm?: string;
    qrValue?: string;
    servedByName?: string;
    staleSignal?: string;
  }>();
  const { state, currentUser } = useSmartClean();
  const isTakeoverFlow = params.sessionId === "takeover";
  // A manager comes here from a home card, not from My Tables, so "back" is wherever they were.
  const isManagement = !!currentUser && MANAGEMENT_ROLES.includes(currentUser.role);
  const backTo = isManagement ? undefined : "/tables";

  const [session, setSession] = useState<TableSession | null>(null);
  // Set when the link points at a table with no session of yours (unclaimed, with someone else, or gone).
  const [unavailable, setUnavailable] = useState<TableResolve | null>(null);
  const [loading, setLoading] = useState(!isTakeoverFlow);
  const [error, setError] = useState<string | null>(null);
  const [cleanPromptOpen, setCleanPromptOpen] = useState(!isManagement && params.needsCleanConfirm === "1");
  const [confirmingClean, setConfirmingClean] = useState(false);

  const [endOpen, setEndOpen] = useState(false);

  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [snoozeNote, setSnoozeNote] = useState("");
  const [snoozing, setSnoozing] = useState(false);
  // The server refused table work because the waiter is not clocked in.
  const [notClockedIn, setNotClockedIn] = useState(false);
  // One waiter action at a time: while one is on its way every action button locks, and a second tap is ignored (the
  // ref is read at once, so two taps in the same moment cannot both pass).
  const [acting, setActing] = useState(false);
  const actingNow = useRef(false);

  const [takeoverBusy, setTakeoverBusy] = useState(false);
  const [takeoverReason, setTakeoverReason] = useState<WaiterSessionEndReason>("other");
  const [takeoverNote, setTakeoverNote] = useState("");

  const load = useCallback(async () => {
    if (!state.accessToken || isTakeoverFlow) return;
    try {
      // A notification can name a table nobody has claimed, so ask what the table is doing rather than for a session.
      const result = await resolveTable(state.accessToken, params.sessionId);
      if (result.state === "session" && result.session) {
        setSession(result.session);
        setUnavailable(null);
      } else {
        setSession(null);
        setUnavailable(result);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load table");
    }
  }, [state.accessToken, params.sessionId, isTakeoverFlow]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  // Live-update polling while this session's screen is open. Table
  // requests/bill status arrive via notify() server-side, which SHOULD
  // reach this device by push - but push delivery isn't guaranteed
  // (device/FCM/APNs setup, connectivity, backgrounding) and this app
  // has no other live channel (no websocket - see the mobile env's
  // unused EXPO_PUBLIC_WS_API_URL), so a waiter looking at an open table
  // must not depend on a push arriving to see a new request. Short
  // enough that a customer's "call waiter" tap shows up promptly; only
  // runs while this specific screen is mounted, not app-wide.
  useEffect(() => {
    if (isTakeoverFlow || (session ? session.status === "ended" : unavailable?.state !== "unclaimed")) return;
    const interval = setInterval(() => {
      if (!state.accessToken) return;
      load().catch(() => {
        // Best-effort - the screen just keeps showing its last known
        // state until the next successful tick.
      });
    }, SESSION_POLL_MS);
    return () => clearInterval(interval);
  }, [session?.id, session?.status, unavailable?.state, state.accessToken, isTakeoverFlow, load]);

  // Every waiter action goes through here, so a refusal is always shown: an alert now, and for "not clocked in" a
  // banner at the top as well. (The message used to land at the very bottom of a long page, or nowhere.)
  const act = useCallback(
    async (fn: () => Promise<TableSession>): Promise<boolean> => {
      if (actingNow.current) return false;
      actingNow.current = true;
      setActing(true);
      const outcome = await attempt(fn).finally(() => {
        actingNow.current = false;
        setActing(false);
      });
      if (!outcome.ok) {
        setNotClockedIn(!!outcome.notClockedIn);
        appAlert(outcome.notClockedIn ? "You are not clocked in" : "Could not do that", outcome.message);
        return false;
      }
      setNotClockedIn(false);
      setSession(outcome.value as TableSession);
      return true;
    },
    [],
  );

  const confirmClean = useCallback(
    async (clean: boolean) => {
      if (!state.accessToken || !session) return;
      setConfirmingClean(true);
      try {
        if (await act(() => confirmTableSessionClean(state.accessToken as string, session.id, clean))) setCleanPromptOpen(false);
      } finally {
        setConfirmingClean(false);
      }
    },
    [state.accessToken, session, act],
  );

  // Tapped or scanned the wrong table: close it again, without a cleaning task.
  const wrongTable = useCallback(async () => {
    if (!state.accessToken || !session) return;
    setConfirmingClean(true);
    try {
      if (await act(() => endTableSession(state.accessToken as string, session.id, { reason: "duplicate_or_error" }))) {
        setCleanPromptOpen(false);
        router.replace("/tables");
      }
    } finally {
      setConfirmingClean(false);
    }
  }, [state.accessToken, session, act]);

  const doSnooze = useCallback(async () => {
    if (!state.accessToken || !session || !snoozeNote.trim()) return;
    setSnoozing(true);
    try {
      if (await act(() => snoozeTableSessionBill(state.accessToken as string, session.id, snoozeNote.trim()))) {
        setSnoozeOpen(false);
        setSnoozeNote("");
      }
    } finally {
      setSnoozing(false);
    }
  }, [state.accessToken, session, snoozeNote, act]);

  const doAcknowledge = useCallback(
    async (group: RequestGroup) => {
      if (!state.accessToken || !session) return;
      await act(() =>
        group.count > 1
          ? acknowledgeTableRequestsOfKind(state.accessToken as string, session.id, group.kind)
          : acknowledgeTableRequest(state.accessToken as string, session.id, group.ids[0]),
      );
    },
    [state.accessToken, session, act],
  );

  const doTakeover = useCallback(async () => {
    if (!state.accessToken || !params.qrValue) return;
    setTakeoverBusy(true);
    setError(null);
    try {
      const result = await claimTableSession(state.accessToken, {
        value: params.qrValue,
        confirmTakeover: true,
        takeoverReason,
        takeoverNote: takeoverNote || undefined,
      });
      if (result.claimed && result.session) {
        if (result.reservationNotice) appAlert("This table is booked", result.reservationNotice);
        router.replace({
          pathname: "/tables/[sessionId]",
          params: {
            sessionId: result.session.id,
            needsCleanConfirm: result.cleaningConfirmationRequired ? "1" : "0",
          },
        });
      } else {
        setError(result.blockedReason ?? "Could not take over this table");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to take over table");
    } finally {
      setTakeoverBusy(false);
    }
  }, [state.accessToken, params.qrValue, takeoverReason, takeoverNote]);

  if (isTakeoverFlow) {
    return (
      <Screen title="Table occupied" backTo={backTo}>
        <Card style={styles.section}>
          <Text style={styles.title}>Currently served by {params.servedByName || "another waiter"}</Text>
          <Text style={styles.hint}>{params.staleSignal}</Text>
          <Text style={styles.label}>Reason to take over</Text>
          <View style={styles.reasonList}>
            {END_REASONS.map((r) => (
              <Pressable
                key={r.value}
                style={[styles.reasonChip, takeoverReason === r.value && styles.reasonChipActive]}
                onPress={() => setTakeoverReason(r.value)}
              >
                <Text style={[styles.reasonChipText, takeoverReason === r.value && styles.reasonChipTextActive]}>
                  {r.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.noteInput}
            placeholder="Optional note"
            placeholderTextColor={colors.mutedForeground}
            value={takeoverNote}
            onChangeText={setTakeoverNote}
            multiline
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <Button loading={takeoverBusy} onPress={doTakeover}>
            End their session and take over
          </Button>
          <Button variant="outline" style={styles.cancelButton} onPress={() => router.back()}>
            Cancel
          </Button>
        </Card>
      </Screen>
    );
  }

  if (!loading && !session && unavailable) {
    const canClaim = currentUser?.role === "waiter" || currentUser?.role === "cleaner";
    return (
      <Screen title={unavailable.locationName ?? "Table"} backTo={backTo}>
        <TableUnavailable info={unavailable} canClaim={canClaim} />
      </Screen>
    );
  }

  if (loading || !session) {
    return (
      <Screen title="Table" backTo={backTo}>
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      </Screen>
    );
  }

  const pendingRequests = session.requests.filter((r) => !r.acknowledgedAt);
  const ended = session.status === "ended";
  const billRequested = session.status === "bill_requested";
  const atRisk = session.riskLevel === "at_risk";
  const riskColor = atRisk ? colors.destructive : colors.warning;
  const showRisk = !ended && session.riskLevel && session.riskLevel !== "ok";
  const heroColor = showRisk ? riskColor : billRequested ? colors.warning : colors.success;

  return (
    <Screen title={session.locationName ?? "Table"} backTo={backTo}>
      <FadeIn index={0}>
        <View style={styles.hero}>
          <View style={[styles.heroTile, { backgroundColor: `${heroColor}1F` }]}>
            <Text style={[styles.heroTileText, { color: showRisk ? riskColor : colors.foreground }]} numberOfLines={1} adjustsFontSizeToFit>
              {session.locationName ?? "Table"}
            </Text>
          </View>
          <View style={styles.heroCopy}>
            {session.tableNickname ? (
              <Text style={styles.heroNickname} numberOfLines={1}>
                {session.tableNickname}
              </Text>
            ) : null}
            <StatusBadge
              tone={billRequested ? "warning" : ended ? "muted" : "success"}
              label={billRequested ? "Bill requested" : ended ? "Ended" : "Active"}
            />
            <Text style={styles.heroMeta}>
              {ended ? "Started" : `Open ${elapsedLabel(session.startedAt)} · since`} {startedLabel(session.startedAt)}
            </Text>
            <View style={styles.heroGuest}>
              <Ionicons
                name={session.customerJoinedAt ? "people" : "hourglass-outline"}
                size={13}
                color={session.customerJoinedAt ? colors.success : colors.mutedForeground}
              />
              <Text style={styles.heroMeta}>
                {session.customerJoinedAt ? "Guest has joined" : "Waiting for the guest to scan"}
              </Text>
            </View>
          </View>
        </View>
      </FadeIn>

      {!isManagement && !ended && (session.splitRequests?.length ?? 0) > 0 && state.accessToken ? (
        <SplitRequestsCard
          token={state.accessToken}
          requests={session.splitRequests ?? []}
          section={session.section}
          onDecided={() => void load()}
          onHandedOver={() => router.replace("/tables")}
        />
      ) : null}

      {notClockedIn && !isManagement ? (
        <View accessibilityRole="alert" style={styles.notClocked}>
          <Ionicons name="alert-circle" size={20} color={colors.destructive} />
          <View style={{ flex: 1 }}>
            <Text style={styles.notClockedTitle}>You are not clocked in</Text>
            <Text style={styles.notClockedText}>Clock in to work with this table.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/scan")}
            style={({ pressed }) => [styles.notClockedButton, pressed && styles.pressed]}
          >
            <Text style={styles.notClockedButtonText}>Clock in</Text>
          </Pressable>
        </View>
      ) : null}

      {isManagement && !ended ? (
        <View style={styles.viewOnly}>
          <Ionicons name="eye-outline" size={16} color={colors.mutedForeground} style={{ marginTop: 1 }} />
          <Text style={styles.viewOnlyText}>
            View only. {session.waiterName ? `${session.waiterName} is serving this table. ` : ""}You can close it, nothing else.
          </Text>
        </View>
      ) : null}

      {ended && session.endedByManagement ? (
        <View style={styles.endedBy}>
          <Ionicons name="eye-outline" size={14} color={colors.mutedForeground} />
          <Text style={styles.endedByText}>
            Closed by management{session.endedByName ? ` (${session.endedByName})` : ""}
          </Text>
        </View>
      ) : null}

      {showRisk && (
        <FadeIn index={1}>
          <View style={[styles.alert, { borderColor: `${riskColor}55`, backgroundColor: `${riskColor}12` }]}>
            <View style={styles.alertHead}>
              <Ionicons name="alert-circle" size={20} color={riskColor} />
              <Text style={[styles.alertTitle, { color: riskColor }]}>
                {atRisk ? "This table may be leaving" : "Check on this table"}
              </Text>
            </View>
            {(session.riskReasons ?? []).map((reason) => (
              <View key={reason} style={styles.reasonRow}>
                <View style={[styles.reasonDot, { backgroundColor: riskColor }]} />
                <Text style={styles.reasonText}>{reason}</Text>
              </View>
            ))}
            {!isManagement ? (
              <Pressable
                accessibilityRole="button"
                disabled={acting}
                accessibilityState={{ disabled: acting, busy: acting }}
                style={({ pressed }) => [styles.alertAction, pressed && styles.pressed, acting && styles.locked]}
                onPress={() => {
                  if (state.accessToken) void act(() => attendTableSession(state.accessToken as string, session.id));
                }}
              >
                {acting ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />}
                <Text style={styles.actionText}>I&apos;ve been to this table</Text>
              </Pressable>
            ) : null}
          </View>
        </FadeIn>
      )}

      {billRequested && (
        <FadeIn index={2}>
          <View style={styles.panel}>
            <View style={styles.panelHead}>
              <View style={[styles.panelIcon, { backgroundColor: colors.warningSoft }]}>
                <Ionicons name="receipt-outline" size={20} color={colors.warningForeground} />
              </View>
              <View style={styles.panelCopy}>
                <Text style={styles.panelTitle}>Bill requested</Text>
                <Text style={styles.hint}>
                  {session.billReminderCount
                    ? `${session.billReminderCount} reminder(s) sent.`
                    : isManagement
                      ? "Waiting for the waiter to take payment."
                      : "Confirm once paid, or snooze if you're already on it."}
                </Text>
              </View>
            </View>
            {!isManagement ? (
              <View style={styles.billActions}>
                <Button style={{ flex: 1 }} onPress={() => setEndOpen(true)}>
                  Confirm paid
                </Button>
                <Button variant="outline" style={{ flex: 1 }} onPress={() => setSnoozeOpen(true)}>
                  Snooze
                </Button>
              </View>
            ) : null}
          </View>
        </FadeIn>
      )}

      {pendingRequests.length > 0 && (
        <FadeIn index={3}>
          <View style={styles.reqPanel}>
            <View style={styles.reqHead}>
              <Text style={styles.eyebrow}>Pending requests</Text>
              <View style={styles.reqCount}>
                <Text style={styles.reqCountText}>{groupRequests(pendingRequests).length}</Text>
              </View>
            </View>
            {groupRequests(pendingRequests).map((group) => {
              const info = REQUEST_INFO[group.kind as TableRequestKind] ?? REQUEST_INFO.assistance;
              const tone = info.tone();
              const minutes = Math.max(0, Math.round((Date.now() - new Date(group.oldestAt).getTime()) / 60000));
              const late = minutes >= 10;
              const slow = minutes >= 5;
              const waitColor = late ? colors.destructive : slow ? colors.warningForeground : colors.mutedForeground;
              const waitBg = late ? `${colors.destructive}1A` : slow ? colors.warningSoft : colors.muted;
              return (
                <View key={group.kind} style={[styles.reqCard, { borderColor: `${tone}40` }]}>
                  <View style={styles.reqTop}>
                    <View style={[styles.reqIcon, { backgroundColor: `${tone}1F` }]}>
                      <Ionicons name={info.icon} size={20} color={tone} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.reqTitleRow}>
                        <Text style={styles.reqTitle}>{info.label}</Text>
                        {group.count > 1 ? (
                          <View style={styles.reqCountPill} accessibilityLabel={`${group.count} requests`}>
                            <Text style={styles.reqCountPillText}>x{group.count}</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={[styles.waitPill, { backgroundColor: waitBg }]}>
                        <Ionicons name="time-outline" size={12} color={waitColor} />
                        <Text style={[styles.waitText, { color: waitColor }]}>
                          {minutes < 1 ? "Just now" : `Waiting ${elapsedLabel(group.oldestAt)}`}
                        </Text>
                      </View>
                    </View>
                  </View>
                  {group.notes.map((note) => (
                    <View key={note} style={[styles.reqNote, { borderLeftColor: tone }]}>
                      <Text style={styles.reqNoteText}>{note}</Text>
                    </View>
                  ))}
                  {group.moreNotes > 0 ? <Text style={styles.hint}>+{group.moreNotes} more notes</Text> : null}
                  {!isManagement ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${acknowledgeLabel(group.count)} ${info.label}`}
                      disabled={acting}
                      accessibilityState={{ disabled: acting, busy: acting }}
                      onPress={() => doAcknowledge(group)}
                      style={({ pressed }) => [styles.reqAck, pressed && styles.pressed, acting && styles.locked]}
                    >
                      {acting ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : <Ionicons name="checkmark" size={18} color={colors.primaryForeground} />}
                      <Text style={styles.reqAckText}>{acknowledgeLabel(group.count)}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        </FadeIn>
      )}

      <WaiterOrders sessionId={session.id} ended={ended} readOnly={isManagement} tableName={session.locationName ?? undefined} />

      {session.status === "active" && !isManagement && (
        <FadeIn index={4}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bill presented"
            disabled={acting}
            accessibilityState={{ disabled: acting, busy: acting }}
            style={({ pressed }) => [styles.tip, pressed && styles.pressed, acting && styles.locked]}
            onPress={() => {
              if (state.accessToken) void act(() => presentTableSessionBill(state.accessToken as string, session.id));
            }}
          >
            <View style={styles.requestIcon}>
              <Ionicons name="receipt-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.panelCopy}>
              <Text style={styles.panelTitle}>Bill presented</Text>
              <Text style={styles.hint}>
                Tap when you take the bill to the table without being asked. It starts the same bill reminders, so it
                is tracked until it&apos;s paid.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
          </Pressable>
        </FadeIn>
      )}

      {!ended && !isManagement && state.accessToken ? (
        <SplitTableActions
          token={state.accessToken}
          session={session}
          onSession={setSession}
          onHandedOver={() => router.replace("/tables")}
        />
      ) : null}

      {!ended && (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.endButton, pressed && styles.pressed]}
          onPress={() => setEndOpen(true)}
        >
          <Ionicons name="stop-circle-outline" size={18} color={colors.destructive} />
          <Text style={styles.endText}>{isManagement ? "Close this table" : "End table session"}</Text>
        </Pressable>
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      {/* Clean-confirmation prompt - shown right after a fresh claim or
          a completed takeover, per TableSessionController.claim's
          cleaningConfirmationRequired flag. */}
      <Modal
        visible={cleanPromptOpen}
        transparent
        animationType="fade"
        // Android back does what "Wrong table" does, as closing the question does on the web.
        onRequestClose={() => !confirmingClean && void wrongTable()}
      >
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.title}>Is this table clean?</Text>
            <Text style={styles.hint}>If not, we'll create a cleaning task before you start serving.</Text>
            <View style={styles.billActions}>
              <Button style={{ flex: 1 }} loading={confirmingClean} onPress={() => confirmClean(true)}>
                Yes, clean
              </Button>
              <Button
                variant="outline"
                style={{ flex: 1 }}
                loading={confirmingClean}
                onPress={() => confirmClean(false)}
              >
                No, needs cleaning
              </Button>
            </View>
            <Button variant="ghost" loading={confirmingClean} onPress={wrongTable}>
              Wrong table, close it
            </Button>
          </Card>
        </View>
      </Modal>

      {/* Manual end - reason required. */}
      <EndTableSheet
        accessToken={state.accessToken}
        sessionId={session.id}
        tableName={session.locationName ?? undefined}
        servedBy={session.waiterName}
        byManagement={isManagement}
        visible={endOpen}
        onClose={() => setEndOpen(false)}
        onEnded={(row) => {
          setSession(row);
          setEndOpen(false);
          // A manager closing a table arrived from the home card, not from My Tables.
          if (isManagement && router.canGoBack()) router.back();
          else router.replace("/tables");
        }}
      />

      {/* Snooze bill reminder. */}
      <Modal visible={snoozeOpen} transparent animationType="slide" onRequestClose={() => setSnoozeOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.title}>Snooze bill reminder</Text>
            <Text style={styles.hint}>
              This clears the current request - the customer will need to request the bill again for reminders to resume.
            </Text>
            <TextInput
              style={styles.noteInput}
              placeholder="Reason (required)"
              placeholderTextColor={colors.mutedForeground}
              value={snoozeNote}
              onChangeText={setSnoozeNote}
              multiline
            />
            <Button loading={snoozing} disabled={!snoozeNote.trim() || acting} onPress={doSnooze}>
              Snooze
            </Button>
            <Button variant="outline" style={styles.cancelButton} onPress={() => setSnoozeOpen(false)}>
              Cancel
            </Button>
          </Card>
        </View>
      </Modal>
    </Screen>
  );
}

/** Soft fade and rise as a block appears; skipped when the phone asks for reduced motion. */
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
    <Animated.View style={{ opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}


const styles = themedStyles(() => StyleSheet.create({
  section: {
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: typography.h1,
    fontWeight: "800",
    color: colors.foreground,
  },
  hint: {
    fontSize: typography.small,
    color: colors.mutedForeground,
  },
  label: {
    fontSize: typography.small,
    fontWeight: "700",
    color: colors.foreground,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.975 }] },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    ...shadows.card,
  },
  heroTile: { minWidth: 72, height: 72, paddingHorizontal: spacing.sm, borderRadius: radius.xl + 2, alignItems: "center", justifyContent: "center" },
  heroTileText: { fontSize: 30, fontWeight: "800", textTransform: "capitalize", letterSpacing: -0.5 },
  heroCopy: { flex: 1, gap: 6 },
  heroNickname: { fontSize: typography.h1, fontWeight: "800", color: colors.foreground },
  heroMeta: { fontSize: typography.small, color: colors.mutedForeground },
  heroGuest: { flexDirection: "row", alignItems: "center", gap: 6 },
  alert: { marginBottom: spacing.md, padding: spacing.lg, gap: spacing.sm, borderRadius: radius.xl + 6, borderWidth: 1 },
  alertHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  alertTitle: { fontSize: typography.h2, fontWeight: "800" },
  reasonRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  reasonDot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  reasonText: { flex: 1, fontSize: typography.body, color: colors.foreground },
  alertAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 46,
    marginTop: spacing.xs,
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionText: { fontSize: typography.body, fontWeight: "700", color: colors.primary },
  panel: {
    marginBottom: spacing.md,
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    ...shadows.card,
  },
  panelHead: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  panelIcon: { width: 44, height: 44, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  panelCopy: { flex: 1, gap: 2 },
  panelTitle: { fontSize: typography.h2, fontWeight: "700", color: colors.foreground },
  eyebrow: { fontSize: typography.tiny, fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.2, color: colors.mutedForeground },
  requestIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.primary}1A` },
  reqPanel: {
    marginBottom: spacing.md,
    padding: spacing.md,
    gap: spacing.md,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    ...shadows.card,
  },
  reqHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  reqCount: { minWidth: 22, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.round, alignItems: "center", backgroundColor: colors.primary },
  reqCountText: { fontSize: typography.tiny, fontWeight: "800", color: colors.primaryForeground },
  reqCard: { padding: spacing.md, gap: spacing.md, borderRadius: radius.xl + 2, borderWidth: 1, backgroundColor: colors.background },
  reqTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  reqIcon: { width: 46, height: 46, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  reqTitle: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
  waitPill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.round },
  waitText: { fontSize: typography.small, fontWeight: "700" },
  reqNote: { paddingLeft: spacing.md, paddingVertical: 2, borderLeftWidth: 3 },
  reqNoteText: { fontSize: typography.body, fontStyle: "italic", color: colors.foreground },
  reqAck: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 46, borderRadius: radius.xl, backgroundColor: colors.primary },
  reqTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  reqCountPill: { borderRadius: radius.round, backgroundColor: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  reqCountPillText: { fontSize: typography.small, fontWeight: "800", color: colors.primaryForeground },
  reqAckText: { fontSize: typography.body, fontWeight: "700", color: colors.primaryForeground },
  tip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  qrWrap: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: "#fff",
    borderRadius: radius.md,
  },
  billActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  locked: { opacity: 0.6 },
  notClocked: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: `${colors.destructive}4D`,
    backgroundColor: `${colors.destructive}12`,
  },
  notClockedTitle: { fontSize: typography.small, fontWeight: "800", color: colors.destructive },
  notClockedText: { fontSize: typography.small, color: colors.foreground },
  notClockedButton: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.round, backgroundColor: colors.primary },
  notClockedButtonText: { fontSize: typography.small, fontWeight: "700", color: colors.primaryForeground },
  viewOnly: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.muted,
  },
  viewOnlyText: { flex: 1, fontSize: typography.tiny, color: colors.mutedForeground },
  endedBy: { flexDirection: "row", alignItems: "center", gap: spacing.xs, marginBottom: spacing.md, paddingHorizontal: spacing.xs },
  endedByText: { fontSize: typography.tiny, color: colors.mutedForeground },
  endButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 50,
    marginTop: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: `${colors.destructive}55`,
  },
  endText: { fontSize: typography.body, fontWeight: "700", color: colors.destructive },
  errorText: {
    marginTop: spacing.sm,
    fontSize: typography.tiny,
    color: colors.destructive,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  modalCard: {
    width: "100%",
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: radius.xl + 10,
    borderTopRightRadius: radius.xl + 10,
  },
  reasonList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  reasonChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.round,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  reasonChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  reasonChipText: {
    fontSize: typography.small,
    fontWeight: "600",
    color: colors.foreground,
  },
  reasonChipTextActive: {
    color: colors.primaryForeground,
  },
  noteInput: {
    borderWidth: 1,
    borderColor: colors.input,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.small,
    color: colors.foreground,
    backgroundColor: colors.background,
    minHeight: 60,
    textAlignVertical: "top",
  },
  cancelButton: {
    marginTop: spacing.xs,
  },
}));
