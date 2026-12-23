import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { answerOffer, getMyOffers, setDeliveryAvailable } from "@/api/client";
import { distanceText, offerCountdownText, offerSecondsLeft, randsText, type DeliveryMe, type RiderOffer } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const POLL_MS = 5000;
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** Job offers for this rider, with a live countdown. Accept and Decline lock until the server answers; an offer that
 * was too late says so plainly. Only the street and suburb are shown until the job is accepted. Offers are not
 * queued offline: with no signal the offer simply lapses. */
export function DeliveryOffers({ token, onTaken }: { token: string; onTaken: () => void }) {
  useThemeVersion();
  const [offers, setOffers] = useState<RiderOffer[]>([]);
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);

  const load = useCallback(() => {
    getMyOffers(token)
      .then((o) => {
        setOffers(o);
        setFetchedAt(Date.now());
      })
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    if (offers.length === 0) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [offers.length]);

  const answer = async (o: RiderOffer, kind: "accept" | "decline") => {
    if (lock.current) return;
    lock.current = true;
    setBusy(o.id);
    try {
      await answerOffer(token, o.id, kind);
      if (kind === "accept") onTaken();
    } catch (e) {
      fail("Could not answer this offer", e);
    } finally {
      lock.current = false;
      setBusy(null);
      load();
    }
  };

  const live = offers.filter((o) => offerSecondsLeft(o.secondsLeft, fetchedAt, now) > 0);
  if (live.length === 0) return null;
  return (
    <View style={styles.stack} accessibilityLabel="Job offers">
      {live.map((o) => {
        const locked = busy === o.id;
        return (
          <View key={o.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.title, styles.grow]}>New job offer</Text>
              <Text style={styles.warn}>{offerCountdownText(offerSecondsLeft(o.secondsLeft, fetchedAt, now))}</Text>
            </View>
            <Text style={styles.line}>
              {o.pickupName || "Pickup"} to {o.place}
            </Text>
            <Text style={styles.sub}>
              {o.distanceM !== null ? `${distanceText(o.distanceM)} - ` : ""}Fee {randsText(o.feeCents)}
            </Text>
            <Text style={styles.sub}>You see the full address once you accept.</Text>
            <View style={styles.row}>
              <Button fullWidth={false} style={styles.grow} loading={locked} disabled={locked} onPress={() => void answer(o, "accept")}>
                Accept
              </Button>
              <Button variant="outline" fullWidth={false} style={styles.grow} disabled={locked} onPress={() => void answer(o, "decline")}>
                Decline
              </Button>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** "I'm available for jobs": a rider's own switch. Managers who also ride keep "I'm delivering now" instead. */
export function AvailabilitySwitch({ token, me, onChange }: { token: string; me: DeliveryMe; onChange: (available: boolean) => void }) {
  useThemeVersion();
  const [saving, setSaving] = useState(false);
  const flip = async (on: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      onChange((await setDeliveryAvailable(token, on)).available);
    } catch (e) {
      fail("Could not change this", e);
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={styles.switchRow}>
      <View style={styles.grow}>
        <Text style={styles.title}>I am available for jobs</Text>
        <Text style={styles.sub}>Turn this off to stop being offered new jobs. Jobs you already have stay yours.</Text>
      </View>
      {saving ? <ActivityIndicator color={colors.primary} /> : <Switch value={me.available} onValueChange={(on) => void flip(on)} />}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.card },
    switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "700", color: colors.warning },
  }),
);
