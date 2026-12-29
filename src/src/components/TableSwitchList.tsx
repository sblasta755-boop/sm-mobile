import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { Field } from "@/components/reservations";
import type { ReservationTableSetting } from "@/domain/reservations";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Switches each table on or off for guest booking. With `seats`, also sets how many it takes. */
export function TableSwitchList({
  tables,
  onChange,
  seats = false,
}: {
  tables: ReservationTableSetting[];
  onChange: (next: ReservationTableSetting[]) => void;
  seats?: boolean;
}) {
  useThemeVersion();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const shown = tables.filter((t) => `${t.name} ${t.floor}`.toLowerCase().includes(term));
  const ids = new Set(shown.map((t) => t.id));
  const setShown = (bookable: boolean) =>
    onChange(tables.map((t) => (ids.has(t.id) ? { ...t, bookable } : t)));
  const change = (id: string, patch: Partial<ReservationTableSetting>) =>
    onChange(tables.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  if (tables.length === 0) {
    return <Text style={styles.muted}>This site has no tables yet. Add them in the site layout.</Text>;
  }

  return (
    <View style={styles.list}>
      <Field label="Search tables" value={search} onChange={setSearch} />
      <Text style={styles.text}>
        {tables.filter((t) => t.bookable).length} of {tables.length} can be booked
      </Text>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Button variant="outline" disabled={!shown.length} onPress={() => setShown(true)}>
            {term ? "Found on" : "All on"}
          </Button>
        </View>
        <View style={styles.grow}>
          <Button variant="outline" disabled={!shown.length} onPress={() => setShown(false)}>
            {term ? "Found off" : "All off"}
          </Button>
        </View>
      </View>
      {shown.map((t) => (
        <View key={t.id} style={styles.row}>
          <Text style={[styles.text, styles.grow]}>
            {t.name}
            {t.floor ? ` · ${t.floor}` : ""}
          </Text>
          {seats && (
            <View style={styles.seats}>
              <Field
                label="Seats"
                value={t.capacity ? String(t.capacity) : ""}
                placeholder={String(t.seats)}
                keyboard="number-pad"
                maxLength={3}
                onChange={(v) => change(t.id, { capacity: Number(v.replace(/\D/g, "")) || null })}
              />
            </View>
          )}
          <Switch
            accessibilityLabel={`${t.name} can be booked`}
            value={t.bookable}
            onValueChange={(v) => change(t.id, { bookable: v })}
          />
        </View>
      ))}
      {shown.length === 0 && <Text style={styles.muted}>No tables match</Text>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    list: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
    grow: { flex: 1 },
    seats: { width: 90 },
    text: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
