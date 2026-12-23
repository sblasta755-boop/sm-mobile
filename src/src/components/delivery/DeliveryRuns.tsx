import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { createRun, getMyTrip, getRunSuggestions, listDeliveryRiders, moveTripStop, pickUpTrip } from "@/api/client";
import { canPickUpTrip, randsText, stopText, type DeliveryRider, type RunSuggestion, type Trip } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const REFRESH_MS = 20000;
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** For a dispatcher: nearby waiting jobs that could share a trip. A person confirms; "Not now" only hides it here. */
export function RunSuggestions({ token, siteId, onMade }: { token: string; siteId: string | null; onMade: () => void }) {
  useThemeVersion();
  const [rows, setRows] = useState<RunSuggestion[]>([]);
  const [riders, setRiders] = useState<DeliveryRider[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);

  const load = useCallback(() => {
    getRunSuggestions(token, siteId).then(setRows).catch(() => setRows([]));
  }, [token, siteId]);
  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => {
    listDeliveryRiders(token, siteId).then(setRiders).catch(() => setRiders([]));
  }, [token, siteId]);

  const make = async (key: string, s: RunSuggestion) => {
    if (lock.current) return;
    const riderId = s.riderId ?? pick[key];
    if (!riderId) return appAlert("Who takes it", "Choose who takes this trip.");
    lock.current = true;
    setBusy(key);
    try {
      await createRun(token, s.jobs.map((j) => j.id), riderId);
      onMade();
      load();
    } catch (e) {
      fail("Could not make this trip", e);
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const shown = rows.filter((s) => !hidden.includes(s.jobs.map((j) => j.id).join()));
  if (shown.length === 0) return null;
  return (
    <View style={styles.stack} accessibilityLabel="Suggested trips">
      {shown.map((s) => {
        const key = s.jobs.map((j) => j.id).join();
        return (
          <View key={key} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.title, styles.grow]}>These {s.jobs.length} could go on one trip</Text>
              <Text style={styles.sub}>{s.savingText}</Text>
            </View>
            {s.jobs.map((j) => (
              <Text key={j.id} style={styles.line}>
                {j.reference || "Delivery"}: {j.address} (waiting {j.waited} min)
              </Text>
            ))}
            {s.riderId ? (
              <Text style={styles.sub}>With {s.riderName}</Text>
            ) : (
              <ChoiceField
                label="Who takes this trip"
                value={pick[key] ?? ""}
                choices={[{ value: "", label: "Choose a rider" }, ...riders.map((r) => ({ value: r.id, label: r.name }))]}
                onChange={(v) => setPick({ ...pick, [key]: v })}
              />
            )}
            <View style={styles.row}>
              <Button fullWidth={false} style={styles.grow} loading={busy === key} disabled={busy !== null} onPress={() => void make(key, s)}>
                Make this a trip
              </Button>
              <Button variant="outline" fullWidth={false} disabled={busy !== null} onPress={() => setHidden([...hidden, key])}>
                Not now
              </Button>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** For a rider: their open trip with the stops in order. One tap picks everything up; each stop is then delivered on
 * its own from the normal job list. */
export function MyTrip({ token, onChanged }: { token: string; onChanged: () => void }) {
  useThemeVersion();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const load = useCallback(() => {
    getMyTrip(token).then(setTrip).catch(() => setTrip(null));
  }, [token]);
  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const act = async (fn: () => Promise<Trip>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      setTrip(await fn());
      onChanged();
    } catch (e) {
      fail("Could not do this", e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (!trip) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        Your trip, {trip.stops.length} stops{trip.state === "out" ? " (on the road)" : ""}
      </Text>
      {trip.stops.map((s, i) => (
        <View key={s.deliveryId} style={styles.stop}>
          <View style={styles.grow}>
            <Text style={styles.title}>{stopText(s.position, trip.stops.length)}</Text>
            <Text style={styles.line}>
              {s.name ? `${s.name}, ` : ""}
              {s.address}
            </Text>
            {s.cashDueCents > 0 && s.status !== "delivered" ? <Text style={styles.warn}>Cash to collect {randsText(s.cashDueCents)}</Text> : null}
            <Text style={styles.sub}>{s.status.replace("_", " ")}</Text>
          </View>
          {trip.state === "planned" ? (
            <View style={styles.moves}>
              <Button variant="ghost" fullWidth={false} disabled={busy || i === 0} onPress={() => void act(() => moveTripStop(token, trip.id, s.deliveryId, "up"))}>
                Up
              </Button>
              <Button variant="ghost" fullWidth={false} disabled={busy || i === trip.stops.length - 1} onPress={() => void act(() => moveTripStop(token, trip.id, s.deliveryId, "down"))}>
                Down
              </Button>
            </View>
          ) : null}
        </View>
      ))}
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
      {canPickUpTrip(trip) ? (
        <Button loading={busy} disabled={busy} onPress={() => void act(() => pickUpTrip(token, trip.id))}>
          Pick up all
        </Button>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.card },
    stop: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
    moves: { flexDirection: "column" },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
    warn: { fontSize: typography.small, fontWeight: "600", color: colors.warning },
  }),
);
