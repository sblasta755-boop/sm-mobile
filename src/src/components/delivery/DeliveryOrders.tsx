import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { answerStaffOrder, listStaffOrders } from "@/api/client";
import { EmptyState } from "@/components/delivery/parts";
import {
  DECLINE_REASONS,
  ORDER_STATUS_LABEL,
  PAYMENT_LABEL,
  answerCountdown,
  parsePrepMinutes,
  randsText,
  type StaffOrder,
} from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const REFRESH_MS = 15000;
type Filter = "open" | "placed" | "history";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "Open orders" },
  { value: "placed", label: "Waiting for you" },
  { value: "history", label: "Finished" },
];
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** The orders customers placed on the ordering page: accept (with a prep time) or decline (with a reason). */
export function DeliveryOrders({ token, siteId, onWaiting }: { token: string; siteId: string | null; onWaiting?: (n: number) => void }) {
  useThemeVersion();
  const [rows, setRows] = useState<StaffOrder[] | null>(null);
  const [filter, setFilter] = useState<Filter>("open");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [answering, setAnswering] = useState<{ order: StaffOrder; kind: "accept" | "decline" } | null>(null);
  const [prep, setPrep] = useState("20");
  const [reason, setReason] = useState(DECLINE_REASONS[0]);

  const load = useCallback(() => {
    listStaffOrders(token, { siteId, q: search.trim(), status: filter === "history" ? undefined : filter })
      .then((r) => {
        setRows(filter === "history" ? r.orders.filter((o) => !["placed", "accepted", "on_the_way"].includes(o.status)) : r.orders);
        onWaiting?.(r.waiting);
      })
      .catch((e) => {
        setRows([]);
        fail("Could not load orders", e);
      });
  }, [token, siteId, search, filter, onWaiting]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      load();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  // One press at a time per order: the buttons lock until the server answers.
  const run = async (o: StaffOrder, fn: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(o.id);
    try {
      await fn();
      load();
      return true;
    } catch (e) {
      fail("Could not update the order", e);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!answering) return;
    const { order, kind } = answering;
    if (kind === "accept") {
      const minutes = parsePrepMinutes(prep);
      if (minutes === null) return appAlert("Preparation time", "Enter 1 to 240 minutes.");
      if (await run(order, () => answerStaffOrder(token, order.id, "accept", { prepMinutes: minutes }))) setAnswering(null);
    } else if (await run(order, () => answerStaffOrder(token, order.id, "decline", { reason }))) setAnswering(null);
  };

  const cancel = (o: StaffOrder) =>
    appAlert(`Cancel order ${o.number}?`, "The delivery is cancelled too. This only works before the rider picks it up.", [
      { text: "Keep it", style: "cancel" },
      { text: "Cancel the order", style: "destructive", onPress: () => void run(o, () => answerStaffOrder(token, o.id, "cancel", { reason: "Cancelled by the kitchen" })) },
    ]);

  return (
    <View style={styles.stack}>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={17} color={colors.mutedForeground} />
        <TextInput
          style={styles.search}
          accessibilityLabel="Search orders"
          placeholder="Search number, name, phone or address"
          placeholderTextColor={colors.mutedForeground}
          maxLength={60}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <ChoiceField
        label="Show"
        value={filter}
        choices={FILTERS}
        onChange={(v) => {
          setRows(null);
          setFilter(v as Filter);
        }}
      />
      {rows === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : rows.length === 0 ? (
        <EmptyState title="No orders" text="Orders placed on your ordering page show up here, and you get a notification." />
      ) : (
        rows.map((o) => {
          const locked = busy === o.id;
          return (
            <View key={o.id} style={styles.card}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Text style={styles.title}>
                    Order {o.number} - {o.contactName}
                  </Text>
                  <Text style={styles.sub}>{o.contactPhone}</Text>
                </View>
                <Text style={styles.pill}>{ORDER_STATUS_LABEL[o.status]}</Text>
              </View>
              {o.lines.map((l, i) => (
                <Text key={i} style={styles.line}>
                  {l.quantity} x {l.name}
                </Text>
              ))}
              <Text style={styles.line}>{o.address}</Text>
              {o.addressNotes ? <Text style={styles.sub}>{o.addressNotes}</Text> : null}
              {o.note ? <Text style={styles.line}>{o.note}</Text> : null}
              <Text style={styles.line}>
                {randsText(o.totalCents)} ({randsText(o.feeCents)} delivery) - {PAYMENT_LABEL[o.paymentMode]}
              </Text>
              {o.status === "declined" || o.status === "expired" ? <Text style={styles.sub}>{o.declinedReason}</Text> : null}
              {o.status === "placed" ? (
                <>
                  <Text style={styles.warn}>{answerCountdown(o.answerBy, now)}</Text>
                  <View style={styles.row}>
                    <Button
                      fullWidth={false}
                      style={styles.grow}
                      loading={locked}
                      disabled={locked}
                      onPress={() => {
                        setPrep("20");
                        setAnswering({ order: o, kind: "accept" });
                      }}
                    >
                      Accept
                    </Button>
                    <Button
                      variant="outline"
                      fullWidth={false}
                      style={styles.grow}
                      disabled={locked}
                      onPress={() => {
                        setReason(DECLINE_REASONS[0]);
                        setAnswering({ order: o, kind: "decline" });
                      }}
                    >
                      Decline
                    </Button>
                  </View>
                </>
              ) : null}
              {o.status === "accepted" ? (
                <Button variant="outline" loading={locked} disabled={locked} onPress={() => cancel(o)}>
                  Cancel order
                </Button>
              ) : null}
            </View>
          );
        })
      )}
      {answering ? (
        <Sheet title={answering.kind === "accept" ? `Accept order ${answering.order.number}` : `Decline order ${answering.order.number}`} onClose={() => busy === null && setAnswering(null)}>
          {answering.kind === "accept" ? (
            <InputField label="Minutes until it is ready" value={prep} onChange={setPrep} keyboard="number-pad" maxLength={3} />
          ) : (
            <ChoiceField label="Reason" value={reason} choices={DECLINE_REASONS.map((r) => ({ value: r, label: r }))} onChange={setReason} />
          )}
          <Button loading={busy === answering.order.id} disabled={busy !== null} onPress={() => void submit()}>
            {answering.kind === "accept" ? "Accept" : "Decline"}
          </Button>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "600", color: colors.warning },
    pill: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
  }),
);
