import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createTakeawayOrder, getTakeawayMenu, getTakeawayOrders, takeawayAction } from "@/api/client";
import { AddItemsSheet } from "@/components/AddItemsSheet";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { CheckoutSheet } from "@/components/CheckoutSheet";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { useTakesTakeaway } from "@/components/TakeawayLink";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { isUnreachable } from "@/domain/orderQueue";
import { enqueueOrder, menuOrSaved } from "@/features/orderQueue";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";
import type { TakeawayOrder } from "@/types/smartclean";

const KITCHEN = { waiting: "In the kitchen", ready: "Ready", none: "" };

const money = (minor: number, currency: string) => `${currency === "ZAR" ? "R" : `${currency} `}${(minor / 100).toFixed(2)}`;

/** Takeaway and walk-up orders from a waiter's own phone. The web app has the same screen
 * (smart-property-operations/src/src/components/pos/Takeaway.tsx): keep the two in step. */
export default function TakeawayScreen() {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const { state, currentUser } = useSmartClean();
  const allowed = useTakesTakeaway();
  const token = state.accessToken;
  const mine = currentUser?.siteIds ?? [];
  const sites = state.sites.filter((s) => mine.length === 0 || mine.includes(s.id));
  const [chosen, setChosen] = useState("");
  const siteId = chosen || sites[0]?.id;

  const [orders, setOrders] = useState<TakeawayOrder[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<TakeawayOrder | "new" | null>(null);
  const [paying, setPaying] = useState<TakeawayOrder | null>(null);
  const [cancelling, setCancelling] = useState<TakeawayOrder | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  // The site on screen now, so a slow answer for another one is dropped.
  const current = useRef(siteId);
  current.current = siteId;

  const load = useCallback(async () => {
    if (!token || !siteId || !allowed) return;
    try {
      const next = await getTakeawayOrders(token, siteId);
      if (current.current !== siteId) return;
      setOrders(next);
      setFailed(null);
    } catch (e) {
      if (current.current === siteId) setFailed(e instanceof Error ? e.message : "Could not load the orders.");
    }
  }, [token, siteId, allowed]);

  useEffect(() => {
    setOrders(null);
    void load();
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (work: () => Promise<unknown>, failure: string) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
      return true;
    } catch (e) {
      appAlert(failure, e instanceof Error ? e.message : "Try again.");
      return false;
    } finally {
      await load();
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (!allowed || !token || !siteId) {
    return (
      <Screen title="Takeaway orders">
        <Text style={styles.empty}>Takeaway orders are not available to you.</Text>
      </Screen>
    );
  }

  const shown = fuzzyFilter(orders ?? [], query, (o) => [`${o.number}`, o.name, ...o.lines.map((l) => l.name)]);

  const sheet = (visible: boolean, title: string, close: () => void, body: React.ReactNode) => (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1 }} accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.title}>{title}</Text>
          {body}
          <Button variant="ghost" onPress={close}>
            Back
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return (
    <Screen title="Takeaway orders">
      {sites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {sites.map((s) => (
            <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: s.id === siteId }} onPress={() => setChosen(s.id)} style={[styles.chip, s.id === siteId && styles.chipOn]}>
              <Text style={[styles.chipText, s.id === siteId && styles.chipTextOn]}>{s.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Button onPress={() => setAdding("new")}>New order</Button>
      <TextInput style={styles.search} accessibilityLabel="Search orders" placeholder="Search number, name or item" placeholderTextColor={colors.mutedForeground} value={query} onChangeText={setQuery} autoCorrect={false} />

      {!orders ? (
        failed ? <Text style={styles.empty}>{failed}</Text> : <ActivityIndicator color={colors.primary} />
      ) : shown.length === 0 ? (
        <Text style={styles.empty}>{query.trim() ? "No order matches." : "No open takeaway orders."}</Text>
      ) : (
        shown.map((o) => (
          <Card key={o.id} style={[styles.order, o.kitchen === "ready" && styles.orderReady]}>
            <View style={styles.row}>
              <View style={styles.number}>
                <Text style={styles.numberText}>{o.number}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>{o.name || `Order ${o.number}`}</Text>
                <Text style={styles.hint} numberOfLines={1}>
                  {new Date(o.placedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  {o.takenBy ? ` · ${o.takenBy}` : ""}
                </Text>
              </View>
              {o.kitchen !== "none" ? (
                <Text style={[styles.pill, o.kitchen === "ready" ? styles.pillReady : styles.pillWaiting]}>{KITCHEN[o.kitchen]}</Text>
              ) : null}
            </View>
            <View style={styles.rule} />
            {o.lines.map((l) => {
              const detail = [...l.options, l.note].filter(Boolean).join(", ");
              return (
                <View key={l.id} style={[styles.row, { alignItems: "flex-start" }]}>
                  <Text style={styles.qty}>{l.qty}x</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.body}>{l.name}</Text>
                    {detail ? <Text style={styles.hint}>{detail}</Text> : null}
                  </View>
                  <Text style={styles.hint}>{money(l.lineTotalMinor, o.money.currency)}</Text>
                </View>
              );
            })}
            <View style={styles.rule} />
            <View style={styles.row}>
              <Text style={[styles.hint, { flex: 1 }]}>Total</Text>
              <Text style={styles.total}>{money(o.totalMinor, o.money.currency)}</Text>
            </View>
            <Button disabled={busy} onPress={() => setPaying(o)}>
              Pay
            </Button>
            <View style={styles.row}>
              <Button style={{ flex: 1 }} variant="outline" disabled={busy} onPress={() => setAdding(o)}>
                Add items
              </Button>
              <Button style={{ flex: 1 }} variant="ghost" disabled={busy} onPress={() => { setReason(""); setCancelling(o); }}>
                Cancel order
              </Button>
            </View>
          </Card>
        ))
      )}

      {adding ? (
        <AddItemsSheet
          visible
          token={token}
          money={money}
          askName={adding === "new"}
          title={adding === "new" ? "New takeaway order" : `Add to order ${adding.number}`}
          description="It goes to the kitchen straight away."
          load={() => menuOrSaved(`menu:${siteId}`, () => getTakeawayMenu(token, siteId), isUnreachable)}
          submit={async (body) => {
            try {
              return await (adding === "new" ? createTakeawayOrder(token, siteId, body) : takeawayAction(token, adding.id, "add", body));
            } catch (e) {
              if (!isUnreachable(e)) throw e;
              // Kept on the phone and sent later; the same token means it can only be added once.
              await enqueueOrder({
                id: body.clientToken,
                userId: currentUser!.id,
                label: adding === "new" ? `Takeaway for ${body.name || "a customer"}` : `Items for takeaway ${adding.number}`,
                path: adding === "new" ? `/pos/sites/${siteId}/takeaway` : `/pos/takeaway/${adding.id}/add`,
                body: { ...body },
              });
              return { queued: true };
            }
          }}
          onClose={() => setAdding(null)}
          onAdded={() => void load()}
        />
      ) : null}

      {paying ? (
        <CheckoutSheet
          token={token}
          kind="takeaway"
          id={paying.id}
          onClose={() => {
            setPaying(null);
            void load();
          }}
          onPaid={() => {
            setPaying(null);
            void load();
          }}
        />
      ) : null}

      {sheet(
        cancelling !== null,
        `Cancel order ${cancelling?.number ?? ""}?`,
        () => setCancelling(null),
        <>
          <TextInput style={styles.search} accessibilityLabel="Reason" placeholder="Reason" placeholderTextColor={colors.mutedForeground} value={reason} onChangeText={setReason} maxLength={200} />
          <Button
            variant="destructive"
            loading={busy}
            disabled={!reason.trim()}
            onPress={async () => {
              if (cancelling && (await act(() => takeawayAction(token, cancelling.id, "cancel", { reason: reason.trim() }), "Could not cancel it"))) setCancelling(null);
            }}
          >
            Cancel order
          </Button>
        </>,
      )}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chips: { gap: spacing.sm, paddingBottom: spacing.sm },
    chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    search: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.input,
      borderRadius: radius.xl,
      paddingHorizontal: spacing.md,
      marginVertical: spacing.sm,
      fontSize: typography.body,
      color: colors.foreground,
    },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    order: { gap: spacing.sm, marginBottom: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    total: { fontSize: typography.body + 6, fontWeight: "800", color: colors.foreground },
    orderReady: { borderWidth: 1, borderColor: colors.success },
    number: { minWidth: 44, height: 44, paddingHorizontal: spacing.sm, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
    numberText: { fontSize: typography.body + 2, fontWeight: "800", color: colors.primary },
    pill: { overflow: "hidden", borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: typography.tiny, fontWeight: "700", color: colors.foreground },
    pillReady: { backgroundColor: colors.successSoft, color: colors.success },
    pillWaiting: { backgroundColor: colors.warningSoft, color: colors.warningForeground },
    rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    qty: { minWidth: 28, fontSize: typography.small, fontWeight: "800", color: colors.foreground },
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 10, borderTopRightRadius: radius.xl + 10, padding: spacing.lg, gap: spacing.sm },
  }),
);
