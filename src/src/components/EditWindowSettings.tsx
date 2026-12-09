import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { getGameEditWindow, setGameEditWindow } from "@/api/client";
import { editLockLabel } from "@/domain/games";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** How long before a game starts its time and match format lock. Name, player limit and season stay editable until it starts. */
export function EditWindowSettings({ canRun }: { canRun: boolean }) {
  useThemeVersion();
  const token = useSmartClean().state.accessToken;
  const [minutes, setMinutes] = useState<number | null>(null);
  const [options, setOptions] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    getGameEditWindow(token)
      .then((r) => {
        setMinutes(r.minutes);
        setOptions(r.options);
      })
      .catch(() => undefined);
  }, [token]);

  if (minutes === null) return null;
  const pick = async (value: number) => {
    if (!token || !canRun || saving || value === minutes) return;
    setSaving(true);
    try {
      setMinutes((await setGameEditWindow(token, value)).minutes);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card>
      <Text style={styles.title}>Editing a game</Text>
      <Text style={styles.muted}>
        A game can be edited until it starts. Its start time and match format lock a set time before the start, because players have signed up for them. The name, player limit and season stay editable until the game starts.
      </Text>
      <View style={styles.chips}>
        {options.map((m) => (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityState={{ selected: m === minutes, disabled: !canRun }}
            onPress={() => void pick(m)}
            style={[styles.chip, m === minutes && styles.chipOn]}
          >
            <Text style={[styles.chipText, m === minutes && styles.chipTextOn]}>{editLockLabel(m)}</Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
