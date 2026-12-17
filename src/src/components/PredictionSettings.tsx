import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { setGamePredictions, type GameView } from "@/api/client";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { colors, radius, spacing, typography, themedStyles } from "@/theme";

const MINUTES = [1, 2, 3, 5, 10];

/** Predict the winner: on or off, and how long after Show VS people can vote. Can change while the game runs. */
export function PredictionSettings({
  token,
  view,
  onView,
}: {
  token: string;
  view: GameView;
  onView: (view: GameView) => void;
}) {
  const [busy, setBusy] = useState(false);
  const current = view.predictions;
  if (!current) return null;
  const save = async (next: { enabled: boolean; closeMinutes: number }) => {
    setBusy(true);
    try {
      onView(await setGamePredictions(token, view.id, next));
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={styles.title}>Predict the winner</Text>
          <Text style={styles.muted}>Signed-in players vote on their phones once you press Show VS.</Text>
        </View>
        {busy && <ActivityIndicator color={colors.primary} />}
        <Switch
          accessibilityLabel="Predict the winner"
          value={current.enabled}
          disabled={busy}
          onValueChange={(enabled) => void save({ ...current, enabled })}
          trackColor={{ true: colors.primary }}
        />
      </View>
      {current.enabled && (
        <View style={styles.chips}>
          <Text style={styles.muted}>Closes after</Text>
          {MINUTES.map((m) => {
            const on = m === current.closeMinutes;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: busy }}
                disabled={busy || on}
                onPress={() => void save({ enabled: true, closeMinutes: m })}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{m} min</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    grow: { flex: 1 },
    title: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
