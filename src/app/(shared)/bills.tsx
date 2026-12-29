import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Print from "expo-print";
import { Ionicons } from "@expo/vector-icons";
import { billAction, getBill, getBills } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { useTakesTakeaway } from "@/components/TakeawayLink";
import { dayLabel, money, TENDERS, tenderName, toMinor } from "@/features/checkout";
import { receiptHtml } from "@/features/receiptHtml";
import { newClientToken } from "@/features/staffCart";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";
import type { BillRecord, BillSummary } from "@/types/smartclean";

const TENDER_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  cash: "cash-outline",
  card: "card-outline",
  eft: "business-outline",
  voucher: "ticket-outline",
  account: "person-outline",
};

/** Closed bills: find one, print or email it, or (a manager) give money back with a credit note. The web app has the
 * same screen (components/pos/Bills.tsx). */
export default function BillsScreen() {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const { state, currentUser } = useSmartClean();
  const allowed = useTakesTakeaway();
  const token = state.accessToken;
  const mine = currentUser?.siteIds ?? [];
  const sites = state.sites.filter((s) => mine.length === 0 || mine.includes(s.id));
  const [chosen, setChosen] = useState("");
  const siteId = chosen || sites[0]?.id;
  const [query, setQuery] = useState("");
  const [bills, setBills] = useState<BillSummary[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [bill, setBill] = useState<BillRecord | null>(null);
  const [email, setEmail] = useState("");
  const [credit, setCredit] = useState<{ clientToken: string; amount: string; method: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState("");
  const inFlight = useRef(false);
  // What is being searched for now, so a slow answer to an earlier search is dropped.
  const wanted = useRef("");
  wanted.current = `${siteId}|${query}`;

  const load = useCallback(async () => {
    if (!token || !siteId || !allowed) return;
    const asked = `${siteId}|${query}`;
    try {
      const next = await getBills(token, siteId, query.trim());
      if (wanted.current !== asked) return;
      setBills(next);
      setFailed(null);
    } catch (e) {
      if (wanted.current === asked) setFailed(e instanceof Error ? e.message : "Could not load the bills.");
    }
  }, [token, siteId, query, allowed]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 300);
    return () => clearTimeout(timer);
  }, [load]);

  const act = async (work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      appAlert("Could not do that", e instanceof Error ? e.message : "Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (!allowed || !token) {
    return (
      <Screen title="Bills">
        <Text style={styles.empty}>Bills are not available to you.</Text>
      </Screen>
    );
  }

  const open = (id: string) =>
    act(async () => {
      setEmail("");
      setCredit(null);
      setBill(await getBill(token, id));
    });
  const left = bill ? bill.totalMinor - bill.creditedMinor : 0;
  const creditMinor = credit ? toMinor(credit.amount) : null;
  const methods = [...new Set((bills ?? []).map((b) => b.method ?? "other"))];
  // A filter for a method no longer in the list (after a search) would hide everything.
  const paidBy = methods.includes(method) ? method : "";
  const shown = (bills ?? []).filter((b) => !paidBy || (b.method ?? "other") === paidBy);
  const days = [...new Set(shown.map((b) => dayLabel(b.paidAt)))];
  const sum = (amount: (b: BillSummary) => number) => shown.reduce((n, b) => n + amount(b), 0);
  const credited = sum((b) => b.creditedMinor);
  const stat = (label: string, value: string) => (
    <View style={styles.stat}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={styles.big}>{value}</Text>
    </View>
  );

  return (
    <Screen title="Bills">
      {sites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {sites.map((s) => (
            <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: s.id === siteId }} onPress={() => setChosen(s.id)} style={[styles.chip, s.id === siteId && styles.chipOn]}>
              <Text style={[styles.chipText, s.id === siteId && styles.chipTextOn]}>{s.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <TextInput style={styles.input} accessibilityLabel="Search bills" placeholder="Search receipt number or table" placeholderTextColor={colors.mutedForeground} value={query} onChangeText={setQuery} autoCorrect={false} />
      {methods.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {["", ...methods].map((m) => (
            <Pressable key={m || "all"} accessibilityRole="button" accessibilityState={{ selected: paidBy === m }} onPress={() => setMethod(m)} style={[styles.chip, paidBy === m && styles.chipOn]}>
              <Text style={[styles.chipText, paidBy === m && styles.chipTextOn]}>{m ? tenderName(m) : "All"}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {!bills ? (
        failed ? <Text style={styles.empty}>{failed}</Text> : <ActivityIndicator color={colors.primary} />
      ) : shown.length === 0 ? (
        <View style={styles.none}>
          <Ionicons name="receipt-outline" size={32} color={colors.primary} />
          <Text style={styles.empty}>No bills found.</Text>
        </View>
      ) : (
        <>
          <View style={styles.wrap}>
            {stat("Bills shown", String(shown.length))}
            {stat("Total", money(sum((b) => b.totalMinor), shown[0].currency))}
            {credited > 0 ? stat("Credited", money(credited, shown[0].currency)) : null}
          </View>
          {days.map((day) => (
            <View key={day}>
              <Text style={styles.day}>{day}</Text>
              {shown
                .filter((b) => dayLabel(b.paidAt) === day)
                .map((b) => (
                  <Pressable key={b.id} accessibilityRole="button" onPress={() => void open(b.id)} style={styles.card}>
                    <View style={styles.icon}>
                      <Ionicons name={TENDER_ICONS[b.method ?? "other"] ?? "receipt-outline"} size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title}>{b.title || "Bill"}</Text>
                      <Text style={styles.hint}>{b.number}</Text>
                      <Text style={styles.hint}>
                        {new Date(b.paidAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {tenderName(b.method)}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.title}>{money(b.totalMinor, b.currency)}</Text>
                      {b.creditedMinor ? <Text style={styles.hint}>{money(b.creditedMinor, b.currency)} credited</Text> : null}
                    </View>
                  </Pressable>
                ))}
            </View>
          ))}
        </>
      )}

      <Modal visible={bill !== null} transparent animationType="slide" onRequestClose={() => (credit ? setCredit(null) : setBill(null))}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={{ flex: 1 }} accessibilityLabel="Close" onPress={() => setBill(null)} />
          {bill ? (
            <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
              <Text style={styles.title}>{bill.number}</Text>
              <ScrollView contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
                {credit ? (
                  <>
                    <Text style={styles.hint}>Up to {money(left, bill.currency)}. The bill itself is not changed.</Text>
                    <TextInput style={styles.input} accessibilityLabel="Amount to give back" placeholder="Amount to give back" placeholderTextColor={colors.mutedForeground} keyboardType="decimal-pad" value={credit.amount} onChangeText={(amount) => setCredit({ ...credit, amount })} />
                    <View style={styles.wrap}>
                      {TENDERS.map(([key, label]) => (
                        <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: credit.method === key }} onPress={() => setCredit({ ...credit, method: key })} style={[styles.chip, credit.method === key && styles.chipOn]}>
                          <Text style={[styles.chipText, credit.method === key && styles.chipTextOn]}>{label}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <TextInput style={styles.input} accessibilityLabel="Reason" placeholder="Reason" placeholderTextColor={colors.mutedForeground} maxLength={200} value={credit.reason} onChangeText={(reason) => setCredit({ ...credit, reason })} />
                    <Button
                      loading={busy}
                      disabled={!creditMinor || creditMinor > left || !credit.reason.trim()}
                      onPress={() =>
                        void act(async () => {
                          setBill(await billAction(token, bill.id, "credit", { clientToken: credit.clientToken, amountMinor: creditMinor, method: credit.method, reason: credit.reason.trim() }));
                          setCredit(null);
                          await load();
                        })
                      }
                    >
                      Give credit
                    </Button>
                  </>
                ) : (
                  <>
                    {bill.document.lines.map((l, i) => (
                      <View key={i} style={styles.row}>
                        <Text style={[styles.body, { flex: 1 }]}>
                          {l.qty}x {l.name}
                        </Text>
                        <Text style={styles.body}>{money(l.lineTotalMinor, bill.currency)}</Text>
                      </View>
                    ))}
                    {bill.document.totals.discount ? <Text style={styles.body}>Discount -{money(bill.document.totals.discount, bill.currency)}</Text> : null}
                    <Text style={styles.title}>Total {money(bill.totalMinor, bill.currency)}</Text>
                    {bill.creditNotes.map((c) => (
                      <Text key={c.id} style={styles.hint}>
                        Credit note {c.number}: {money(c.amountMinor, bill.currency)}, {tenderName(c.method)}. {c.reason}
                      </Text>
                    ))}
                    <Button
                      variant="outline"
                      disabled={busy}
                      onPress={() =>
                        void act(async () => {
                          await Print.printAsync({ html: receiptHtml(bill, bill.prints > 0) });
                          setBill(await billAction(token, bill.id, "printed", {}));
                        })
                      }
                    >
                      {bill.prints > 0 ? "Print copy" : "Print"}
                    </Button>
                    <TextInput style={styles.input} accessibilityLabel="Email address" placeholder="Email the receipt to" placeholderTextColor={colors.mutedForeground} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
                    <Button
                      variant="outline"
                      loading={busy}
                      disabled={!email.includes("@")}
                      onPress={() =>
                        void act(async () => {
                          await billAction(token, bill.id, "email", { email: email.trim() });
                          appAlert("Receipt sent");
                        })
                      }
                    >
                      Email receipt
                    </Button>
                    {bill.canCredit && left > 0 ? (
                      <Button variant="outline" disabled={busy} onPress={() => setCredit({ clientToken: newClientToken(), amount: "", method: "cash", reason: "" })}>
                        Credit note
                      </Button>
                    ) : null}
                  </>
                )}
              </ScrollView>
              <Button variant="ghost" onPress={() => (credit ? setCredit(null) : setBill(null))}>
                {credit ? "Back" : "Close"}
              </Button>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chips: { gap: spacing.sm, paddingBottom: spacing.sm },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    input: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, marginBottom: spacing.sm, fontSize: typography.body, color: colors.foreground },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    card: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.card },
    row: { flexDirection: "row", gap: spacing.sm },
    stat: { flexGrow: 1, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.card },
    big: { fontSize: typography.body + 4, fontWeight: "800", color: colors.foreground },
    day: { fontSize: typography.small, fontWeight: "800", color: colors.mutedForeground, marginTop: spacing.md, marginBottom: spacing.sm },
    icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.muted },
    none: { alignItems: "center", padding: spacing.lg },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    sheet: { maxHeight: "90%", backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 10, borderTopRightRadius: radius.xl + 10, padding: spacing.lg, gap: spacing.sm },
    stack: { gap: spacing.sm },
  }),
);
