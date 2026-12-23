import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { InputField, Sheet } from "@/components/labels/fields";
import { EmptyState } from "@/components/delivery/parts";
import { randsText, since } from "@/domain/delivery";
import {
  PAYMENT_STATE_LABEL,
  canRefund,
  differenceLabel,
  gateway,
  paymentSummary,
  previewPayments,
  reconcile,
  refundProblem,
  type PaymentRow,
} from "@/domain/payments";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** The vendor's Payments tab: what was collected, tipped and refunded, a Refund action, and the day's reconciliation.
 * UI only: with no provider connected it shows an empty state, and a preview with sample data (clearly labelled) lets
 * the screens be reviewed. Refunds call the stub gateway and change nothing. */
export function DeliveryPayments() {
  useThemeVersion();
  const [preview, setPreview] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [reason, setReason] = useState("");
  const rows = useMemo(() => (preview ? previewPayments() : []), [preview]);
  const shown = useMemo(
    () => rows.filter((r) => `${r.reference} ${PAYMENT_STATE_LABEL[r.state]}`.toLowerCase().includes(search.trim().toLowerCase())),
    [rows, search],
  );
  const sum = paymentSummary(rows);
  const lines = reconcile({ cashExpectedCents: 42000, cashHandedInCents: 41500, cardExpectedCents: sum.netCents, cardSettledCents: sum.netCents });

  const refund = async () => {
    if (!refunding || busy) return;
    const bad = refundProblem(refunding, reason);
    if (bad) return appAlert("Refund", bad);
    setBusy(true);
    try {
      const out = await gateway.refund({ paymentId: refunding.id, reason: reason.trim() });
      setRefunding(null);
      appAlert("Refund", out.message);
    } finally {
      setBusy(false);
    }
  };

  if (!preview)
    return (
      <View style={styles.stack}>
        <EmptyState title="Online payments are not connected yet" text="Customers pay cash or by card at the door. When online payment is connected, what was collected, tips and refunds show here." />
        <Button variant="outline" onPress={() => setPreview(true)}>
          Preview with sample data
        </Button>
      </View>
    );
  return (
    <View style={styles.stack}>
      <Text style={styles.note}>
        Sample data for preview. Nothing here is real and nothing can be refunded yet.{" "}
        <Text style={styles.link} onPress={() => setPreview(false)} accessibilityRole="button">
          Turn the preview off
        </Text>
      </Text>
      <View style={styles.card}>
        <Text style={styles.line}>Collected: {randsText(sum.collectedCents)}</Text>
        <Text style={styles.line}>Tips for riders: {randsText(sum.tipsCents)}</Text>
        <Text style={styles.line}>Refunded: {randsText(sum.refundedCents)}</Text>
        <Text style={styles.title}>Due to you: {randsText(sum.netCents)}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Today against what we expected</Text>
        {lines.map((l) => (
          <View key={l.label} style={styles.row}>
            <Text style={[styles.line, styles.grow]}>
              {l.label}: {randsText(l.actualCents)} of {randsText(l.expectedCents)}
            </Text>
            <Text style={l.ok ? styles.sub : styles.warn}>{differenceLabel(l.differenceCents)}</Text>
          </View>
        ))}
        <Text style={styles.sub}>A difference is shown, never fixed for you.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Soma pool riders</Text>
        <Text style={styles.sub}>3 trips this week, {randsText(14500)} owed to the pool (sample).</Text>
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={17} color={colors.mutedForeground} />
        <TextInput style={styles.search} accessibilityLabel="Search payments" placeholder="Search an order or a status" placeholderTextColor={colors.mutedForeground} maxLength={60} value={search} onChangeText={setSearch} />
      </View>
      {shown.length === 0 ? (
        <EmptyState title="No payments match" text="Try another word." />
      ) : (
        shown.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.title, styles.grow]}>
                {r.reference} - {randsText(r.amountCents + r.tipCents)}
              </Text>
              <Text style={styles.pill}>{PAYMENT_STATE_LABEL[r.state]}</Text>
            </View>
            <Text style={styles.sub}>
              {r.tipCents > 0 ? `Includes a ${randsText(r.tipCents)} tip. ` : ""}
              {r.reason ? `${r.reason}. ` : ""}
              {since(r.at)}
            </Text>
            {canRefund(r) ? (
              <Button
                variant="outline"
                fullWidth={false}
                onPress={() => {
                  setReason("");
                  setRefunding(r);
                }}
              >
                Refund
              </Button>
            ) : null}
          </View>
        ))
      )}
      {refunding ? (
        <Sheet title={`Refund ${refunding.reference}`} onClose={() => !busy && setRefunding(null)}>
          <Text style={styles.sub}>{randsText(refunding.amountCents)} goes back to the customer. The tip is refunded with it.</Text>
          <InputField label="Reason" value={reason} onChange={setReason} maxLength={200} />
          <Button loading={busy} disabled={busy} onPress={() => void refund()}>
            Refund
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
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "700", color: colors.warning },
    pill: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    note: { fontSize: typography.small, color: colors.mutedForeground, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border },
    link: { textDecorationLine: "underline" },
  }),
);
