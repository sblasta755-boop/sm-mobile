import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import {
  PERIOD_LABEL,
  qualificationLabel,
  toQualification,
  type QualificationDraft,
} from "@/domain/games";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

// A chosen period needs dates, which the form does not collect; it is still read back if a template has one.
const PERIODS: QualificationDraft["period"][] = ["month", "previous_month", "season"];

/**
 * "Invite winners of earlier games": turns a game into a super tournament. Off (null) means anyone may
 * register as usual; on, staff fill the entrants from past results with one button on the game screen.
 */
export function QualificationFields({
  value,
  onChange,
}: {
  value: QualificationDraft | null;
  onChange: (next: QualificationDraft | null) => void;
}) {
  useThemeVersion();
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text style={[styles.body, styles.grow]}>Invite winners of earlier games</Text>
        <Switch
          value={value !== null}
          onValueChange={(on) => onChange(on ? { period: "month", take: "winners", n: 2, sites: "same" } : null)}
          accessibilityLabel="Invite winners of earlier games"
        />
      </View>
      {value && (
        <>
          <Text style={styles.label}>Who</Text>
          <View style={styles.chips}>
            {chip("Winner of each game", value.take === "winners", () => onChange({ ...value, take: "winners" }))}
            {chip("Top places of each game", value.take === "top_n", () => onChange({ ...value, take: "top_n" }))}
          </View>
          {value.take === "top_n" && (
            <>
              <Text style={styles.label}>How many places</Text>
              <View style={styles.chips}>
                {[2, 3, 4, 8].map((n) => chip(String(n), value.n === n, () => onChange({ ...value, n })))}
              </View>
            </>
          )}
          <Text style={styles.label}>From games in</Text>
          <View style={styles.chips}>
            {PERIODS.map((p) =>
              chip(PERIOD_LABEL[p], (value.period === "custom" ? "month" : value.period) === p, () =>
                onChange({ ...value, period: p }),
              ),
            )}
          </View>
          <View style={styles.row}>
            <Text style={[styles.body, styles.grow]}>Include games at other sites</Text>
            <Switch
              value={value.sites === "all"}
              onValueChange={(on) => onChange({ ...value, sites: on ? "all" : "same" })}
              accessibilityLabel="Include games at other sites"
            />
          </View>
          <Text style={styles.muted}>{qualificationLabel(toQualification(value))}. Staff invite them from the game.</Text>
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    box: { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    body: { fontSize: typography.body, color: colors.foreground },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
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
