import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Sheet } from "@/components/labels/fields";
import { listDeliveries, setLocationConsent, setShareWhileAvailable, stopSharingLocation } from "@/api/client";
import {
  LOCATION_CONSENT_LINES,
  SHARE_AVAILABLE_EVERY_MS,
  shouldShare,
  sharingBanner,
  type DeliveryMe,
} from "@/domain/delivery";
import { shareAvailableOnce, startDeliverySharing, stopDeliverySharing } from "@/features/deliveryLocation";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** For a rider: asks once, in plain words, before sharing; then shares while a delivery is on the road (and while
 * available, if they chose that). The phone's own indicator is on while it runs. */
export function LocationSharing({ token, me, onMe }: { token: string; me: DeliveryMe; onMe: (patch: Partial<DeliveryMe>) => void }) {
  useThemeVersion();
  const [onTheRoad, setOnTheRoad] = useState(false);
  const [paused, setPaused] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const mode = shouldShare({
    consented: me.locationConsented,
    onTheRoad,
    available: me.available,
    shareWhileAvailable: me.shareWhileAvailable,
    paused,
  });

  useEffect(() => {
    const check = () =>
      listDeliveries(token, { mine: true, q: "", siteId: null })
        .then((r) => setOnTheRoad(r.deliveries.some((d) => d.status === "picked_up" || d.status === "arrived")))
        .catch(() => undefined);
    void check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [token]);
  useEffect(() => {
    if (!onTheRoad) setPaused(false);
  }, [onTheRoad]);

  useEffect(() => {
    if (mode === "job") {
      void startDeliverySharing().then((ok) => {
        if (!ok) appAlert("Location is off", "Allow location for Šoma360 in your phone's settings to share it with the customer.");
      });
      return () => void stopDeliverySharing();
    }
    if (mode === "available") {
      void shareAvailableOnce().then((ok) => ok || setPaused(true));
      const t = setInterval(() => void shareAvailableOnce().then((ok) => ok || setPaused(true)), SHARE_AVAILABLE_EVERY_MS);
      return () => clearInterval(t);
    }
    return undefined;
  }, [mode]);

  const guard = async (fn: () => Promise<void>, failTitle: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      fail(failTitle, e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const allow = (granted: boolean) =>
    guard(async () => {
      await setLocationConsent(token, granted);
      onMe(granted ? { locationConsented: true } : { locationConsented: false, shareWhileAvailable: false });
      if (!granted) setDeclined(true);
    }, "Could not save this");
  const stop = () =>
    guard(async () => {
      await stopSharingLocation(token);
      await stopDeliverySharing();
      setPaused(true);
    }, "Could not stop sharing");
  const toggleAvailable = (on: boolean) =>
    guard(async () => {
      onMe({ shareWhileAvailable: (await setShareWhileAvailable(token, on)).shareWhileAvailable });
    }, "Could not change this");

  if (!me.isRider) return null;
  if (!me.locationConsented) {
    if (!onTheRoad || declined) return null;
    return (
      <Sheet title="Share your location for this delivery?" onClose={() => setDeclined(true)}>
        {LOCATION_CONSENT_LINES.map((l) => (
          <Text key={l} style={styles.sub}>
            {"\u2022 "}
            {l}
          </Text>
        ))}
        <Button loading={busy} disabled={busy} onPress={() => void allow(true)}>
          Allow
        </Button>
        <Button variant="outline" disabled={busy} onPress={() => setDeclined(true)}>
          Not now
        </Button>
      </Sheet>
    );
  }
  return (
    <View style={styles.stack}>
      {mode ? (
        <View style={styles.card} accessibilityRole="summary">
          <Text style={styles.title}>{sharingBanner(mode)}</Text>
          <Button variant="outline" fullWidth={false} loading={busy} disabled={busy} onPress={() => void stop()}>
            Stop sharing
          </Button>
        </View>
      ) : null}
      {!onTheRoad ? (
        <View style={styles.switchRow}>
          <View style={styles.grow}>
            <Text style={styles.title}>Share my location while I am available</Text>
            <Text style={styles.sub}>Lets dispatch offer you the jobs nearest to you. Only your latest point is kept.</Text>
          </View>
          {busy ? <ActivityIndicator color={colors.primary} /> : <Switch value={me.shareWhileAvailable} onValueChange={(on) => void toggleAvailable(on)} />}
        </View>
      ) : null}
      <Text style={[styles.sub, styles.link]} onPress={() => !busy && void allow(false)} accessibilityRole="button">
        Stop allowing location sharing
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.card },
    switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    link: { textDecorationLine: "underline" },
  }),
);
