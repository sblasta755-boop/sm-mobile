import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { AddItemsSheet } from "@/components/AddItemsSheet";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { CheckoutSheet } from "@/components/CheckoutSheet";
import { appAlert } from "@/components/Dialog";
import { useModules } from "@/features/modules";
import { enqueueOrder } from "@/features/orderQueue";
import { COURSE_NAMES } from "@/features/staffCart";
import { useSmartClean } from "@/features/store";
import { decideTableOrder, fireOrder, getSessionOrders, voidTableOrderLine } from "@/api/client";
import type { TableOrder, TableOrderLineDecision, TableSessionOrders } from "@/types/smartclean";
import { colors, radius, shadows, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const POLL_MS = 10_000;
const STATUS_LABEL: Record<TableOrder["status"], string> = {
  awaiting_confirmation: "Needs your answer",
  accepted: "Confirmed",
  partially_accepted: "Partly confirmed",
  declined: "Declined",
  cancelled: "Cancelled by guest",
};

function money(minor: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${currency} ${(minor / 100).toFixed(2)}`;
  }
}

interface Draft {
  order: TableOrder;
  decisions: Record<string, { accept: boolean; qty: number; reason: string }>;
}

/** The table's orders (accept, trim or decline, and add items) and its bill so far. */
export function WaiterOrders({ sessionId, ended, readOnly = false, tableName }: { sessionId: string; ended: boolean; /** Management looking at the table: orders are shown, not actioned. */ readOnly?: boolean; tableName?: string }) {
  const locked = ended || readOnly;
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const [data, setData] = useState<TableSessionOrders | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [declining, setDeclining] = useState<TableOrder | null>(null);
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState(false);
  const takesPayment = useModules().has("pos");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await getSessionOrders(token, sessionId));
    } catch {
      // The table screen already reports load problems; stay quiet here.
    }
  }, [token, sessionId]);

  useEffect(() => {
    void load();
    if (ended) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load, ended]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await load();
    } catch (error) {
      appAlert("Could not do that", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!data || (data.orders.length === 0 && !data.canOrder)) return null;
  const currency = data.bill?.currency ?? "ZAR";
  const m = (n: number) => money(n, currency);
  const bill = data.bill;

  const submitReview = async () => {
    if (!draft || !token) return;
    const lines: TableOrderLineDecision[] = draft.order.lines.map((l) => {
      const d = draft.decisions[l.id];
      return d.accept ? { lineId: l.id, action: "accept", qty: d.qty } : { lineId: l.id, action: "decline", reason: d.reason || "Sold out" };
    });
    await run(() => decideTableOrder(token, draft.order.id, { action: "review", lines }));
    setDraft(null);
  };

  const removeLine = (lineId: string, name: string) =>
    appAlert(`Take ${name} off the bill?`, "Use this when it was never served.", [
      { text: "Keep it", style: "cancel" },
      { text: "Take off", style: "destructive", onPress: () => { if (token) void run(() => voidTableOrderLine(token, lineId)); } },
    ]);

  return (
    <>
      {data.canAddItems && !locked && token ? (
        <>
          <Button
            variant="outline"
            style={{ marginBottom: spacing.md }}
            icon={<Ionicons name="add" size={18} color={colors.foreground} />}
            onPress={() => setAdding(true)}
          >
            Add items
          </Button>
          <AddItemsSheet
            token={token}
            sessionId={sessionId}
            tableName={tableName}
            money={money}
            visible={adding}
            saveForLater={(body) =>
              enqueueOrder({
                id: body.clientToken,
                userId: currentUser!.id,
                label: `Order for ${tableName ?? "a table"}`,
                path: `/table-service/sessions/${sessionId}/add-items`,
                body: { ...body },
              })
            }
            onClose={() => setAdding(false)}
            onAdded={() => void load()}
          />
        </>
      ) : null}
      {data.orders.length > 0 && (
        <View style={styles.panel}>
          <Text style={styles.label}>Orders</Text>
          {[...data.orders].reverse().map((order) => {
            const waiting = order.status === "awaiting_confirmation";
            const declined = order.status === "declined" || order.status === "cancelled";
            const tone = waiting
              ? { bg: colors.primary, fg: colors.primaryForeground }
              : declined
                ? { bg: colors.muted, fg: colors.mutedForeground }
                : { bg: colors.successSoft, fg: colors.success };
            return (
              <View key={order.id} style={[styles.order, waiting && styles.orderWaiting]}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderTitle}>Order {order.number}</Text>
                    {order.addedByStaff ? <Text style={styles.hint}>Added by waiter</Text> : null}
                    {order.guestName ? (
                      <Text style={styles.hint}>
                        {order.addedByStaff ? "for" : "by"} {order.guestName}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.pillText, { color: tone.fg }]}>{STATUS_LABEL[order.status]}</Text>
                  </View>
                </View>
                <View style={styles.lines}>
                  {order.lines.map((line) => (
                    <View key={line.id} style={styles.lineRow}>
                      <View style={styles.qty}>
                        <Text style={styles.qtyText}>{line.qty}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.body, line.status === "declined" && styles.struck]}>
                          {line.name}
                          {line.options.length > 0 ? ` (${line.options.join(", ")})` : ""}
                        </Text>
                        {line.held ? <Text style={styles.warn}>Held</Text> : null}
                        {line.note ? <Text style={styles.hint}>Note: {line.note}</Text> : null}
                        {line.status === "accepted" && line.qtyAccepted < line.qty ? <Text style={styles.warn}>Only {line.qtyAccepted} confirmed</Text> : null}
                      </View>
                      <Text style={[styles.price, line.status === "declined" && styles.struck]}>{m(line.lineTotalMinor)}</Text>
                      {!locked && line.qtyAccepted > 0 && (
                        <Pressable
                          onPress={() => removeLine(line.id, line.name)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${line.name}`}
                          style={({ pressed }) => [styles.removeBtn, pressed && { opacity: 0.6 }]}
                        >
                          <Ionicons name="close" size={14} color={colors.destructive} />
                        </Pressable>
                      )}
                    </View>
                  ))}
                </View>
                {!locked
                  ? [...new Set(order.lines.filter((l) => l.held).map((l) => l.course ?? null))].map((course) => (
                      <Button key={course ?? 0} loading={busy} onPress={async () => { if (token) await run(() => fireOrder(token, order.id, course)); }}>
                        {`Send ${course ? COURSE_NAMES[course].toLowerCase() : "held items"}`}
                      </Button>
                    ))
                  : null}
                {(order.stations?.length ?? 0) > 0 || (order.unsent ?? 0) > 0 ? (
                  <View>
                    {order.stations?.map((s) => (
                      <Text key={s.name} style={styles.hint}>
                        {s.name}: {s.status === "ready" ? "Ready" : "Waiting"}
                      </Text>
                    ))}
                    {(order.unsent ?? 0) > 0 ? <Text style={styles.hint}>{order.unsent} not sent to a station</Text> : null}
                  </View>
                ) : null}
                {order.note ? <Text style={styles.hint}>{order.addedByStaff ? "Note" : "Guest note"}: {order.note}</Text> : null}
                {waiting && !locked && (
                  <View style={styles.actions}>
                    <Button style={{ flex: 1 }} loading={busy} onPress={async () => { if (token) await run(() => decideTableOrder(token, order.id, { action: "accept_all" })); }}>
                      Accept all
                    </Button>
                    <Button
                      style={{ flex: 1 }}
                      variant="outline"
                      onPress={() => setDraft({ order, decisions: Object.fromEntries(order.lines.map((l) => [l.id, { accept: true, qty: l.qty, reason: "" }])) })}
                    >
                      Review
                    </Button>
                    <Button style={{ flex: 1 }} variant="outline" onPress={() => { setReason(""); setDeclining(order); }}>
                      Decline
                    </Button>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {bill && (bill.lines.length > 0 || bill.pendingCount > 0) && (
        <ReceiptPaper bill={bill} m={m} tableName={tableName} />
      )}

      {takesPayment && !ended && token && (bill?.lines.length ?? 0) > 0 ? (
        <Button variant="outline" onPress={() => setPaying(true)}>
          Pay and discounts
        </Button>
      ) : null}
      {paying && token ? (
        <CheckoutSheet
          token={token}
          kind="table"
          id={sessionId}
          onClose={() => {
            setPaying(false);
            void load();
          }}
          onPaid={() => {
            setPaying(false);
            void load();
          }}
        />
      ) : null}

      <Modal visible={draft !== null} transparent animationType="slide" onRequestClose={() => setDraft(null)}>
        <View style={styles.backdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.orderTitle}>Review order {draft?.order.number}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {draft?.order.lines.map((line) => {
                const d = draft.decisions[line.id];
                const set = (patch: Partial<typeof d>) => setDraft({ ...draft, decisions: { ...draft.decisions, [line.id]: { ...d, ...patch } } });
                return (
                  <View key={line.id} style={styles.reviewLine}>
                    <Text style={styles.body}>{line.name}{line.options.length > 0 ? ` (${line.options.join(", ")})` : ""}</Text>
                    <View style={styles.actions}>
                      <Pressable style={[styles.chip, d.accept && styles.chipOn]} onPress={() => set({ accept: true })}><Text style={[styles.chipText, d.accept && styles.chipTextOn]}>Serve</Text></Pressable>
                      <Pressable style={[styles.chip, !d.accept && styles.chipDanger]} onPress={() => set({ accept: false })}><Text style={[styles.chipText, !d.accept && styles.chipTextOn]}>Can't serve</Text></Pressable>
                      {d.accept && (
                        <View style={styles.stepper}>
                          <Pressable disabled={d.qty <= 1} onPress={() => set({ qty: d.qty - 1 })} hitSlop={8} accessibilityLabel="Fewer"><Text style={[styles.stepBtn, d.qty <= 1 && styles.dim]}>-</Text></Pressable>
                          <Text style={styles.body}>{d.qty} of {line.qty}</Text>
                          <Pressable disabled={d.qty >= line.qty} onPress={() => set({ qty: d.qty + 1 })} hitSlop={8} accessibilityLabel="More"><Text style={[styles.stepBtn, d.qty >= line.qty && styles.dim]}>+</Text></Pressable>
                        </View>
                      )}
                    </View>
                    {!d.accept && <TextInput style={styles.input} placeholder="Reason (e.g. sold out)" placeholderTextColor={colors.mutedForeground} value={d.reason} onChangeText={(t) => set({ reason: t })} maxLength={200} />}
                  </View>
                );
              })}
            </ScrollView>
            <Button loading={busy} onPress={submitReview}>Confirm</Button>
            <Button variant="outline" onPress={() => setDraft(null)}>Cancel</Button>
          </Card>
        </View>
      </Modal>

      <Modal visible={declining !== null} transparent animationType="slide" onRequestClose={() => setDeclining(null)}>
        <View style={styles.backdrop}>
          <Card style={styles.modalCard}>
            <Text style={styles.orderTitle}>Decline order {declining?.number}</Text>
            <TextInput style={styles.input} placeholder="Reason for the guest (optional)" placeholderTextColor={colors.mutedForeground} value={reason} onChangeText={setReason} maxLength={200} />
            <Button
              loading={busy}
              onPress={async () => {
                if (!declining || !token) return;
                await run(() => decideTableOrder(token, declining.id, { action: "decline_all", reason: reason.trim() || undefined }));
                setDeclining(null);
              }}
            >
              Decline order
            </Button>
            <Button variant="outline" onPress={() => setDeclining(null)}>Cancel</Button>
          </Card>
        </View>
      </Modal>
    </>
  );
}

const MONO = Platform.select({ ios: "Menlo", default: "monospace" });
const TOOTH = 10;
// Widths of the bars in the little barcode at the foot of the slip.
const BARS = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 2, 3, 1];

/** A row of points along the paper's top or bottom edge, so it looks torn off a till roll. */
function TornEdge({ position }: { position: "top" | "bottom" }) {
  const [width, setWidth] = useState(0);
  const teeth = Math.max(1, Math.round(width / TOOTH));
  const step = width / teeth;
  let d = "";
  for (let i = 0; i < teeth; i++) {
    const x = i * step;
    d +=
      position === "top"
        ? `M${x} ${TOOTH} L${x + step / 2} 0 L${x + step} ${TOOTH} Z `
        : `M${x} 0 L${x + step / 2} ${TOOTH} L${x + step} 0 Z `;
  }
  return (
    <View style={{ height: TOOTH }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Svg width={width} height={TOOTH}>
          <Path d={d} fill={colors.card} />
        </Svg>
      )}
    </View>
  );
}

function Dashed() {
  return (
    <View style={styles.dashedClip}>
      <View style={styles.dashedLine} />
    </View>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.leaderRow}>
      <Text style={styles.mono}>{label}</Text>
      <Text style={styles.leader} numberOfLines={1}>{".".repeat(120)}</Text>
      <Text style={styles.mono}>{value}</Text>
    </View>
  );
}

/** The bill drawn as a till receipt, the same as the guest sees: torn top and bottom edges, dotted item lines, totals
 * and a barcode. It prints down the screen when it appears (skipped for reduced motion). */
function ReceiptPaper({ bill, m, tableName }: { bill: NonNullable<TableSessionOrders["bill"]>; m: (n: number) => string; tableName?: string }) {
  const reveal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) return reveal.setValue(1);
        Animated.timing(reveal, { toValue: 1, duration: 600, useNativeDriver: true }).start();
      })
      .catch(() => reveal.setValue(1));
    return () => {
      cancelled = true;
    };
  }, [reveal]);

  const t = bill.totals;
  const count = bill.lines.reduce((n, l) => n + l.qty, 0);
  const now = new Date();
  const stamp = `${now.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}  ${now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;

  return (
    <Animated.View
      style={[
        styles.paperWrap,
        { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] },
      ]}
    >
      <TornEdge position="top" />
      <View style={styles.paper}>
        <View style={styles.paperHead}>
          <View style={styles.paperIcon}>
            <Ionicons name="receipt-outline" size={20} color={colors.primaryForeground} />
          </View>
          <Text style={styles.paperTitle}>{tableName ? `Table ${tableName}` : "Table"}</Text>
          <Text style={styles.paperSub}>Bill so far</Text>
          <Text style={styles.paperStamp}>{stamp}</Text>
        </View>

        <Dashed />
        <View style={styles.leaderRow}>
          <Text style={styles.colHead}>Qty · Item</Text>
          <Text style={styles.colHead}>Amount</Text>
        </View>
        <View style={styles.paperLines}>
          {bill.lines.map((line, i) => (
            <View key={i} style={styles.paperLine}>
              <View style={{ flex: 1 }}>
                <Text style={styles.mono}>
                  <Text style={styles.monoBold}>{line.qty}×</Text> {line.name}
                </Text>
                {line.options.length > 0 ? <Text style={styles.monoMuted}>{line.options.join(", ")}</Text> : null}
              </View>
              <Text style={styles.mono}>{m(line.lineTotalMinor)}</Text>
            </View>
          ))}
        </View>
        <Dashed />

        <View style={{ gap: 4 }}>
          <ReceiptRow label={`Subtotal (${count} item${count === 1 ? "" : "s"})`} value={m(t.subtotal)} />
          {t.discount ? <ReceiptRow label="Discount" value={`-${m(t.discount)}`} /> : null}
          {t.service > 0 && <ReceiptRow label={`Service ${bill.serviceChargeBp / 100}%`} value={m(t.service)} />}
          {bill.vatRateBp > 0 && <ReceiptRow label={`VAT ${bill.vatRateBp / 100}%${bill.pricesIncludeVat ? " incl." : ""}`} value={m(t.vat)} />}
        </View>

        <View style={styles.doubleRule}>
          <View style={styles.ruleLine} />
          <View style={styles.ruleLine} />
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>TOTAL</Text>
          <Text style={styles.totalValue}>{m(t.total)}</Text>
        </View>
        <Dashed />

        {bill.pendingCount > 0 && (
          <View style={styles.pendingNote}>
            <Ionicons name="time-outline" size={16} color={colors.warningForeground} />
            <Text style={styles.pendingNoteText}>
              {bill.pendingCount} item{bill.pendingCount > 1 ? "s" : ""} ({m(bill.pendingTotalMinor)}) not confirmed yet, so not on this bill.
            </Text>
          </View>
        )}

        <View style={styles.paperFoot}>
          <Text style={styles.thanks}>THANK YOU</Text>
          <View style={styles.barcode} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {BARS.map((w, i) => (
              <View key={i} style={{ width: w, marginRight: 2, height: 36, backgroundColor: i % 2 === 0 ? colors.foreground : "transparent" }} />
            ))}
          </View>
        </View>
      </View>
      <TornEdge position="bottom" />
    </Animated.View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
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
  label: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground, textTransform: "uppercase", letterSpacing: 1.2 },
  order: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl + 2, padding: spacing.md, gap: spacing.md },
  orderWaiting: { borderColor: colors.primary, backgroundColor: `${colors.primary}0D` },
  orderTitle: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
  pill: { paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.round },
  pillText: { fontSize: typography.tiny, fontWeight: "700" },
  lines: { gap: spacing.sm },
  lineRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  qty: { minWidth: 26, height: 26, paddingHorizontal: 6, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.muted },
  qtyText: { fontSize: typography.small, fontWeight: "800", color: colors.foreground },
  price: { fontSize: typography.body, fontWeight: "600", color: colors.foreground, fontVariant: ["tabular-nums"] },
  removeBtn: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.destructive}14` },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  body: { fontSize: typography.body, color: colors.foreground },
  hint: { fontSize: typography.small, color: colors.mutedForeground },
  warn: { fontSize: typography.small, color: colors.warning },
  struck: { textDecorationLine: "line-through", color: colors.mutedForeground },
  actions: { flexDirection: "row", gap: spacing.xs, alignItems: "center", flexWrap: "wrap" },
  paperWrap: { marginBottom: spacing.md, marginHorizontal: spacing.xs },
  paper: { paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, gap: spacing.md, backgroundColor: colors.card },
  paperHead: { alignItems: "center", gap: 4 },
  paperIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, marginBottom: spacing.xs },
  paperTitle: { fontFamily: MONO, fontSize: typography.h1, fontWeight: "700", letterSpacing: 3, textTransform: "uppercase", color: colors.foreground },
  paperSub: { fontFamily: MONO, fontSize: typography.small, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  paperStamp: { fontFamily: MONO, fontSize: typography.small, color: colors.mutedForeground },
  dashedClip: { height: 1, overflow: "hidden" },
  dashedLine: { height: 3, borderWidth: 1, borderStyle: "dashed", borderColor: colors.mutedForeground, borderRadius: 0 },
  colHead: { fontFamily: MONO, fontSize: typography.tiny, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground },
  paperLines: { gap: spacing.sm },
  paperLine: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  mono: { fontFamily: MONO, fontSize: 13, color: colors.foreground },
  monoBold: { fontFamily: MONO, fontSize: 13, fontWeight: "700", color: colors.foreground },
  monoMuted: { fontFamily: MONO, fontSize: typography.small, color: colors.mutedForeground },
  leaderRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 4 },
  leader: { flex: 1, fontFamily: MONO, fontSize: 13, color: colors.border, overflow: "hidden" },
  doubleRule: { gap: 2 },
  ruleLine: { height: 1, backgroundColor: colors.mutedForeground },
  totalRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  totalLabel: { fontFamily: MONO, fontSize: typography.h2, fontWeight: "700", letterSpacing: 3, color: colors.foreground },
  totalValue: { fontFamily: MONO, fontSize: typography.title, fontWeight: "700", color: colors.foreground },
  pendingNote: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.warningSoft },
  pendingNoteText: { flex: 1, fontSize: typography.small, color: colors.warningForeground },
  paperFoot: { alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  thanks: { fontFamily: MONO, fontSize: typography.small, letterSpacing: 4, color: colors.foreground },
  barcode: { flexDirection: "row", opacity: 0.7 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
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
  reviewLine: { gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.round, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipDanger: { backgroundColor: colors.destructive, borderColor: colors.destructive },
  chipText: { fontSize: typography.small, color: colors.foreground },
  chipTextOn: { color: colors.primaryForeground },
  stepper: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginLeft: "auto" },
  stepBtn: { fontSize: typography.h1, color: colors.foreground, paddingHorizontal: spacing.sm },
  dim: { opacity: 0.3 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm, color: colors.foreground, fontSize: typography.body },
}));
