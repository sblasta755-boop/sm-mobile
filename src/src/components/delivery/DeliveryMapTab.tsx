import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { appAlert } from "@/components/Dialog";
import { DeliveryMapView, type MapMark } from "@/components/delivery/DeliveryMapView";
import { EmptyState } from "@/components/delivery/parts";
import { getRiderLocations } from "@/api/client";
import type { MapConfig, RiderOnMap } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const REFRESH_MS = 10000;

/** The dispatcher's map: riders who are sharing, with the drop-offs they are heading to. */
export function DeliveryMapTab({ token, siteId }: { token: string; siteId: string | null }) {
  useThemeVersion();
  const [riders, setRiders] = useState<RiderOnMap[] | null>(null);
  const [map, setMap] = useState<MapConfig | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    getRiderLocations(token, siteId)
      .then((r) => {
        setRiders(r.riders);
        setMap(r.map);
      })
      .catch((e) => {
        setRiders([]);
        appAlert("Could not load the map", e instanceof Error ? e.message : "Please try again.");
      });
  }, [token, siteId]);
  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const shown = useMemo(() => (riders ?? []).filter((r) => r.riderName.toLowerCase().includes(search.trim().toLowerCase())), [riders, search]);
  const marks = useMemo<MapMark[]>(
    () =>
      shown.flatMap((r) => [
        { id: r.riderId, lat: r.lat, lng: r.lng, kind: "rider" as const, label: r.riderName, faded: r.state !== "live" },
        ...r.jobs.flatMap((j) => (j.point ? [{ id: j.id, lat: j.point.lat, lng: j.point.lng, kind: "stop" as const, label: j.reference || j.address }] : [])),
      ]),
    [shown],
  );

  if (riders === null || !map) return <ActivityIndicator color={colors.primary} />;
  return (
    <View style={styles.stack}>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={17} color={colors.mutedForeground} />
        <TextInput style={styles.search} accessibilityLabel="Search riders" placeholder="Search a rider" placeholderTextColor={colors.mutedForeground} maxLength={60} value={search} onChangeText={setSearch} />
      </View>
      {riders.length === 0 ? (
        <EmptyState title="Nobody is sharing a location" text="Riders show here while they carry a delivery, or while they are available if they chose to share." />
      ) : (
        <>
          <DeliveryMapView map={map} marks={marks} />
          {shown.map((r) => (
            <View key={r.riderId} style={styles.card}>
              <View style={styles.row}>
                <Text style={[styles.title, styles.grow]}>{r.riderName}</Text>
                <Text style={styles.sub}>{r.state === "live" ? "live" : r.seen}</Text>
              </View>
              <Text style={styles.sub}>{r.jobs.length > 0 ? r.jobs.map((j) => j.reference || j.address).join(", ") : "Available"}</Text>
            </View>
          ))}
        </>
      )}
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
    card: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
