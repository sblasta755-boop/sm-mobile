import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "@/components/Button";
import { Sheet } from "@/components/labels/fields";
import { DEFAULT_POOL_SETTINGS, POOL_REQUEST_LABEL, pool, poolTripPrice, priceText, withinBudget, type PoolRequestState } from "@/domain/pool";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const STATES: PoolRequestState[] = ["searching", "found", "nobody", "cancelled"];

/** Ask the Soma rider pool for a rider for one waiting job. SCREENS ONLY: the price comes from sample bands, and asking
 * ends in "not available yet". The states a real request will pass through are listed so they can be reviewed. */
export function RequestPoolSheet({ deliveryId, distanceM, onClose }: { deliveryId: string; distanceM: number | null; onClose: () => void }) {
  useThemeVersion();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const price = poolTripPrice(distanceM);
  const ok = withinBudget(price, DEFAULT_POOL_SETTINGS.maxPerTripCents);
  const ask = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setNote((await pool.requestRider({ deliveryId })).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Ask the Soma rider pool" onClose={() => !busy && onClose()}>
      <Text style={styles.sub}>An independent rider from the pool takes this delivery, with the same code, tracking and proof as your own riders.</Text>
      <Text style={styles.sub}>Preview. The price is from sample bands and nothing is sent.</Text>
      <Text style={styles.line}>Price for this trip: {priceText(price)}</Text>
      {!ok && price !== null ? <Text style={styles.warn}>That is above the most you set per trip.</Text> : null}
      <Text style={styles.title}>What you will see next</Text>
      {STATES.map((s) => (
        <Text key={s} style={styles.sub}>
          {"\u2022 "}
          {POOL_REQUEST_LABEL[s]}
        </Text>
      ))}
      {note ? <Text style={styles.line}>{note}</Text> : null}
      <Button loading={busy} disabled={busy || price === null} onPress={() => void ask()}>
        Ask the pool
      </Button>
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground, marginTop: spacing.sm },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "600", color: colors.warning },
  }),
);
