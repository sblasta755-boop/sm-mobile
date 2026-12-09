import { Pressable, StyleSheet, Text, View } from "react-native";
import { BEST_OF_CHOICES, bestOfLabel, clampLength, type MatchLengthValue } from "@/domain/games";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

function Row({
  label,
  value,
  min,
  onPick,
}: {
  label: string;
  value: number;
  min: number;
  onPick: (n: number) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {BEST_OF_CHOICES.filter((n) => n >= min).map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityState={{ selected: n === value }}
            onPress={() => onPick(n)}
            style={[styles.chip, n === value && styles.chipOn]}
          >
            <Text style={[styles.chipText, n === value && styles.chipTextOn]}>{bestOfLabel(n)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * How long each match is: a single game or a best of 3, 5 or 7. For a knockout the semi-finals and final
 * may be longer than the earlier rounds (never shorter).
 */
export function MatchLength({
  value,
  onChange,
  knockout,
}: {
  value: MatchLengthValue;
  onChange: (next: MatchLengthValue) => void;
  knockout: boolean;
}) {
  useThemeVersion();
  const set = (patch: Partial<MatchLengthValue>) => onChange(clampLength({ ...value, ...patch }));
  return (
    <View style={styles.stack}>
      <Row label={knockout ? "Early rounds" : "Each match"} value={value.bestOf} min={1} onPick={(n) => set({ bestOf: n })} />
      {knockout && (
        <>
          <Row label="Semi-finals" value={value.semi} min={value.bestOf} onPick={(n) => set({ semi: n })} />
          <Row label="Final" value={value.final} min={value.semi} onPick={(n) => set({ final: n })} />
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    field: { gap: spacing.sm },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
