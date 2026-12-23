import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { EmptyState } from "@/components/delivery/parts";
import { distanceText, offerCountdownText, randsText, since } from "@/domain/delivery";
import { payoutTotals, pool, poolPreviewOn, previewOffers, previewPayouts, setPoolPreviewOn } from "@/domain/pool";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** The rider's Pool tab: join the pool, offers from different vendors, and a statement. SCREENS ONLY, with sample data
 * that is labelled as such; accepting or declining ends in "not available yet". */
export function PoolTab() {
  useThemeVersion();
  const [preview, setPreview] = useState(poolPreviewOn());
  const [left, setLeft] = useState<Record<string, number>>({});
  const offers = preview ? previewOffers() : [];
  const payouts = preview ? previewPayouts() : [];
  const totals = payoutTotals(payouts);

  useEffect(() => {
    if (!preview) return;
    setLeft(Object.fromEntries(previewOffers().map((o) => [o.id, o.secondsLeft])));
    const t = setInterval(() => setLeft((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.max(0, v - 1)]))), 1000);
    return () => clearInterval(t);
  }, [preview]);

  const answer = async (id: string, accept: boolean) => {
    const r = await pool.answerOffer({ offerId: id, accept });
    appAlert("Soma rider pool", r.message);
  };
  const join = () => router.push("/delivery/pool-apply" as never);

  if (!preview)
    return (
      <View style={styles.stack}>
        <EmptyState title="The Soma rider pool is not open yet" text="When it opens, independent riders can take deliveries from several businesses and be paid per trip." />
        <Button onPress={join}>Join the pool</Button>
        <Button
          variant="outline"
          onPress={() => {
            setPoolPreviewOn(true);
            setPreview(true);
          }}
        >
          Preview with sample data
        </Button>
      </View>
    );
  return (
    <View style={styles.stack}>
      <Text style={styles.note}>
        Sample data for preview. Nothing here is real.{" "}
        <Text
          style={styles.link}
          accessibilityRole="button"
          onPress={() => {
            setPoolPreviewOn(false);
            setPreview(false);
          }}
        >
          Turn the preview off
        </Text>
      </Text>
      <Button variant="outline" onPress={join}>
        Join the pool
      </Button>
      <Text style={styles.title}>Offers near you</Text>
      {offers.map((o) => (
        <View key={o.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.title, styles.grow]}>{o.vendor}</Text>
            <Text style={styles.warn}>{offerCountdownText(left[o.id] ?? o.secondsLeft)}</Text>
          </View>
          <Text style={styles.line}>To {o.place}</Text>
          <Text style={styles.sub}>
            {distanceText(o.distanceM)} - Pay {randsText(o.payCents)}
          </Text>
          <Text style={styles.sub}>You see the full address once you accept.</Text>
          <View style={styles.row}>
            <Button fullWidth={false} style={styles.grow} onPress={() => void answer(o.id, true)}>
              Accept
            </Button>
            <Button variant="outline" fullWidth={false} style={styles.grow} onPress={() => void answer(o.id, false)}>
              Decline
            </Button>
          </View>
        </View>
      ))}
      <Text style={styles.title}>Your statement</Text>
      <View style={styles.card}>
        <Text style={styles.line}>Paid out: {randsText(totals.paidCents)}</Text>
        <Text style={styles.line}>Waiting: {randsText(totals.waitingCents)}</Text>
        <Text style={styles.sub}>{totals.trips} trips. Payouts are made by the payment partner.</Text>
      </View>
      {payouts.map((p) => (
        <View key={p.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.line, styles.grow]}>
              {p.label}: {p.tripsCount} trips
            </Text>
            <Text style={styles.line}>{randsText(p.payCents + p.tipsCents)}</Text>
          </View>
          <Text style={styles.sub}>
            {p.state === "paid" ? "Paid" : "Waiting"} - {since(p.at)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "700", color: colors.warning },
    note: { fontSize: typography.small, color: colors.mutedForeground, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border },
    link: { textDecorationLine: "underline" },
  }),
);
