import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { checkoutAction, getCheckout } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { cashOptions, evenShare, fromMinor, money, TENDERS, tenderName, toMinor } from "@/features/checkout";
import { newClientToken } from "@/features/staffCart";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";
import type { CheckoutView } from "@/types/smartclean";

const TENDER_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  cash: "cash-outline",
  card: "card-outline",
  eft: "business-outline",
  voucher: "ticket-outline",
  account: "person-outline",
  other: "ellipsis-horizontal",
};

type Send = (action: string, body: Record<string, unknown>) => Promise<boolean>;
type Step = { name: "bill" } | { name: "pay" } | { name: "discount" } | { name: "reverse"; paymentId: string };

/** A bill being paid on the phone: discounts, the payments so far and what is still owed. It closes itself when
 * nothing is owed. The web app has the same screen (components/pos/Checkout.tsx). Anything that needs a manager is
 * done by a manager on their own sign-in. */
export function CheckoutSheet({ token, kind, id, onClose, onPaid }: { token: string; kind: "table" | "takeaway"; id: string; onClose: () => void; onPaid: () => void }) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<CheckoutView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ name: "bill" });
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(() => {
    getCheckout(token, kind, id).then(setView, (e) => setFailed(e instanceof Error ? e.message : "Could not load the bill."));
  }, [token, kind, id]);
  useEffect(load, [load]);

  const send: Send = async (action, body) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      const next = await checkoutAction(token, kind, id, action, body);
      setView(next);
      setStep({ name: "bill" });
      if (!next.open) {
        const change = next.payments[next.payments.length - 1]?.changeMinor ?? 0;
        appAlert("Paid in full", change ? `Change ${money(change, next.currency)}` : undefined);
        onPaid();
      }
      return true;
    } catch (e) {
      appAlert("Could not do that", e instanceof Error ? e.message : "Try again.");
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const back = () => (step.name === "bill" ? !busy && onClose() : setStep({ name: "bill" }));
  const amount = (n: number) => money(n, view?.currency ?? "ZAR");
  const row = (label: string, value: string, big = false) => (
    <View key={label} style={styles.row}>
      <Text style={[big ? styles.title : styles.body, { flex: 1 }]}>{label}</Text>
      <Text style={big ? styles.title : styles.body}>{value}</Text>
    </View>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={back}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1 }} accessibilityLabel="Close" onPress={back} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.title}>{view?.title ?? "Payment"}</Text>
          {!view ? (
            failed ? <Text style={styles.hint}>{failed}</Text> : <ActivityIndicator color={colors.primary} />
          ) : step.name === "pay" ? (
            <PayForm view={view} busy={busy} send={send} />
          ) : step.name === "discount" ? (
            <DiscountForm view={view} busy={busy} send={send} />
          ) : step.name === "reverse" ? (
            <ReasonForm label="Why is this payment being reversed?" button="Reverse payment" busy={busy} onSend={(reason) => void send("reverse-payment", { paymentId: step.paymentId, reason })} />
          ) : (
            <ScrollView contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
              {view.lines.map((l) => (
                <View key={l.id} style={[styles.row, styles.line]}>
                  <Text style={styles.qty}>{l.qty}x</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.body}>{l.name}</Text>
                    {l.options?.length ? <Text style={styles.hint}>{l.options.join(", ")}</Text> : null}
                  </View>
                  <Text style={styles.body}>{amount(l.lineTotalMinor)}</Text>
                </View>
              ))}
              {row("Subtotal", amount(view.totals.subtotal))}
              {view.totals.discount ? row("Discount", `-${amount(view.totals.discount)}`) : null}
              {view.totals.service ? row("Service", amount(view.totals.service)) : null}
              {row("VAT", amount(view.totals.vat))}
              {view.totals.tip ? row("Tip", amount(view.totals.tip)) : null}
              {row("Total", amount(view.totals.total), true)}

              {view.adjustments.map((a) => (
                <View key={a.id} style={styles.chipRow}>
                  <Text style={[styles.body, { flex: 1 }]}>
                    {a.kind === "comp" ? "Comp" : "Discount"}: {a.reason} (-{amount(a.amountMinor)})
                  </Text>
                  {view.open ? (
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => void send("remove-discount", { adjustmentId: a.id })} style={styles.link}>
                      <Text style={styles.linkText}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {view.payments.map((p) => (
                <View key={p.id} style={styles.chipRow}>
                  <Text style={[styles.body, { flex: 1 }]}>
                    {tenderName(p.method)} {amount(p.amountMinor)}
                    {p.tipMinor ? ` + ${amount(p.tipMinor)} tip` : ""}
                    {p.changeMinor ? `, change ${amount(p.changeMinor)}` : ""}
                  </Text>
                  {view.open ? (
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => setStep({ name: "reverse", paymentId: p.id })} style={styles.link}>
                      <Text style={styles.linkText}>Reverse</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}

              {view.open ? (
                <>
                  {row("Still owed", amount(view.dueMinor), true)}
                  <Button variant="outline" disabled={busy || view.lines.length === 0} onPress={() => setStep({ name: "discount" })}>
                    Discount
                  </Button>
                  <Button
                    loading={busy}
                    disabled={view.lines.length === 0}
                    // Nothing owed after a comp: closing needs no payment form.
                    onPress={() => (view.totals.total === 0 ? void send("pay", { clientToken: newClientToken(), method: "other", amountMinor: 0 }) : setStep({ name: "pay" }))}
                  >
                    {view.totals.total === 0 ? "Close, nothing to pay" : "Take payment"}
                  </Button>
                </>
              ) : null}
            </ScrollView>
          )}
          <Button variant="ghost" disabled={busy} onPress={back}>
            {step.name === "bill" ? "Close" : "Back"}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, value, onChange, numeric }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.hint}>{label}</Text>
      <TextInput style={styles.input} accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={numeric ? "decimal-pad" : "default"} maxLength={numeric ? 12 : 200} />
    </View>
  );
}

function Choices({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup">
      {options.map(([key, label]) => (
        <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: value === key }} onPress={() => onChange(key)} style={[styles.chip, value === key && styles.chipOn]}>
          <Text style={[styles.chipText, value === key && styles.chipTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Form({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function PayForm({ view, busy, send }: { view: CheckoutView; busy: boolean; send: Send }) {
  // One per opening of the form, so a second press is the same payment.
  const [clientToken] = useState(newClientToken);
  const [method, setMethod] = useState("card");
  const [amount, setAmount] = useState(fromMinor(view.dueMinor));
  const [tip, setTip] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [guestId, setGuestId] = useState<string | null>(null);

  const amountMinor = toMinor(amount);
  const tipMinor = tip.trim() ? toMinor(tip) : 0;
  const tenderedMinor = method === "cash" && tendered.trim() ? toMinor(tendered) : null;
  const change = tenderedMinor != null ? tenderedMinor - (amountMinor ?? 0) - (tipMinor ?? 0) : null;
  const ok =
    amountMinor != null &&
    amountMinor > 0 &&
    amountMinor <= view.dueMinor &&
    tipMinor != null &&
    !(method === "cash" && tendered.trim() && (change == null || change < 0)) &&
    !(method === "account" && !reference.trim());
  const shares = view.split?.shares.filter((s) => s.totalMinor > s.paidMinor) ?? [];

  return (
    <Form>
      <Text style={[styles.hint, styles.centre]}>Still owed</Text>
      <Text style={styles.due}>{money(view.dueMinor, view.currency)}</Text>
      <View style={styles.tiles} accessibilityRole="radiogroup">
        {TENDERS.map(([key, label]) => (
          <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: method === key }} onPress={() => setMethod(key)} style={[styles.tile, method === key && styles.tileOn]}>
            <Ionicons name={TENDER_ICONS[key] ?? "ellipsis-horizontal"} size={20} color={method === key ? colors.primary : colors.mutedForeground} />
            <Text style={[styles.tileText, method === key && styles.tileTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        variant={guestId === null && amountMinor === view.dueMinor ? "primary" : "outline"}
        onPress={() => {
          setGuestId(null);
          setAmount(fromMinor(view.dueMinor));
        }}
      >
        {`Full amount ${money(view.dueMinor, view.currency)}`}
      </Button>
      {shares.map((s) => (
        <Button
          key={s.guestId}
          variant="outline"
          onPress={() => {
            setGuestId(s.guestId);
            setAmount(fromMinor(Math.min(view.dueMinor, s.totalMinor - s.paidMinor)));
          }}
        >
          {`${s.name}: ${money(s.totalMinor - s.paidMinor, view.currency)}`}
        </Button>
      ))}
      <Choices
        options={[["2", "1 of 2"], ["3", "1 of 3"], ["4", "1 of 4"]]}
        value={String([2, 3, 4].find((n) => guestId === null && amountMinor === evenShare(view.dueMinor, n)) ?? "")}
        onChange={(n) => {
          setGuestId(null);
          setAmount(fromMinor(evenShare(view.dueMinor, Number(n))));
        }}
      />
      <Field label="Amount" value={amount} onChange={setAmount} numeric />
      <Field label="Tip on top (optional)" value={tip} onChange={setTip} numeric />
      {method === "cash" ? (
        <>
          <Field label="Cash handed over (optional)" value={tendered} onChange={setTendered} numeric />
          {amountMinor != null && amountMinor > 0 ? (
            <Choices
              options={cashOptions(amountMinor + (tipMinor ?? 0)).map((n): [string, string] => [fromMinor(n), money(n, view.currency)])}
              value={tendered}
              onChange={setTendered}
            />
          ) : null}
          {change != null && change >= 0 ? <Text style={styles.title}>Change {money(change, view.currency)}</Text> : null}
        </>
      ) : (
        <Field label={method === "account" ? "Whose account" : "Reference (optional)"} value={reference} onChange={setReference} />
      )}
      <Button
        loading={busy}
        disabled={!ok}
        onPress={() =>
          void send("pay", {
            clientToken,
            method,
            amountMinor,
            tipMinor,
            ...(tenderedMinor != null ? { tenderedMinor } : {}),
            reference: reference.trim() || undefined,
            guestId: guestId ?? undefined,
          })
        }
      >
        {ok ? `Record payment of ${money(amountMinor, view.currency)}` : "Record payment"}
      </Button>
    </Form>
  );
}

function DiscountForm({ view, busy, send }: { view: CheckoutView; busy: boolean; send: Send }) {
  const [clientToken] = useState(newClientToken);
  const [lineId, setLineId] = useState("");
  const [kind, setKind] = useState("percent");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const minor = toMinor(value);
  const ok = !!reason.trim() && (kind === "comp" || (minor != null && minor > 0 && (kind !== "percent" || minor <= 10_000)));

  return (
    <Form>
      <Choices options={[["", "Whole bill"], ...view.lines.map((l): [string, string] => [l.id, `${l.qty}x ${l.name}`])]} value={lineId} onChange={setLineId} />
      <Choices options={[["percent", "Percentage off"], ["amount", "Amount off"], ["comp", "Comp"]]} value={kind} onChange={setKind} />
      {kind !== "comp" ? <Field label={kind === "percent" ? "Percentage" : "Amount"} value={value} onChange={setValue} numeric /> : null}
      <Field label="Reason" value={reason} onChange={setReason} />
      <Text style={styles.hint}>Over {view.discountLimitPercent}% of the bill, or any comp, needs a manager.</Text>
      <Button
        loading={busy}
        disabled={!ok}
        onPress={() =>
          void send("discount", {
            clientToken,
            lineId: lineId || undefined,
            reason: reason.trim(),
            discountKind: kind === "comp" ? "comp" : "discount",
            // A percentage typed as 12.5 reads as 1250 hundredths.
            ...(kind === "percent" ? { percent: (minor ?? 0) / 100 } : {}),
            ...(kind === "amount" ? { amountMinor: minor } : {}),
          })
        }
      >
        Apply
      </Button>
    </Form>
  );
}

function ReasonForm({ label, button, busy, onSend }: { label: string; button: string; busy: boolean; onSend: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Form>
      <Field label={label} value={reason} onChange={setReason} />
      <Button variant="destructive" loading={busy} disabled={!reason.trim()} onPress={() => onSend(reason.trim())}>
        {button}
      </Button>
    </Form>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    sheet: { maxHeight: "90%", backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 10, borderTopRightRadius: radius.xl + 10, padding: spacing.lg, gap: spacing.sm },
    stack: { gap: spacing.sm },
    row: { flexDirection: "row", gap: spacing.sm },
    line: { paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    qty: { minWidth: 28, fontSize: typography.small, fontWeight: "800", color: colors.foreground },
    centre: { textAlign: "center" },
    due: { textAlign: "center", fontSize: typography.body + 14, fontWeight: "800", color: colors.foreground },
    tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    tile: { width: "31%", flexGrow: 1, minHeight: 60, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border },
    tileOn: { borderColor: colors.primary },
    tileText: { fontSize: typography.tiny, fontWeight: "700", color: colors.mutedForeground },
    tileTextOn: { color: colors.primary },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    hint: { fontSize: typography.tiny, color: colors.mutedForeground },
    chipRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, paddingHorizontal: spacing.md },
    link: { minHeight: 40, justifyContent: "center" },
    linkText: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
    choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    input: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, fontSize: typography.body, color: colors.foreground },
  }),
);
