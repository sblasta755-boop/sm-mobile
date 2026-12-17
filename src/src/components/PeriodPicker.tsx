// The period control every report uses: previous / next, shortcuts, and a calendar. The chosen dates are
// always written out. Mirrors the web app's components/smartclean/PeriodPicker.tsx.
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MonthTiles } from "@/components/MonthCalendar";
import { dayKey, monthTitle, parseDayKey } from "@/domain/calendarGrid";
import {
  formatPeriod,
  matchingPreset,
  periodFor,
  periodPresets,
  rangeFromTaps,
  stepPeriod,
  type Period,
  type PeriodOptions,
  type PeriodUnit,
} from "@/domain/period";
import { addDays } from "@/domain/scheduleDates";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const TITLES: Record<PeriodUnit, string> = { day: "Day", week: "Week", month: "Month", range: "Period" };

const HINTS: Record<PeriodUnit, string> = {
  day: "Tap a day.",
  week: "Tap any day to choose its week.",
  month: "Tap any day to choose its month.",
  range: "Tap the first day, then the last day.",
};

export function PeriodPicker({
  unit,
  value,
  onChange,
  label,
  future,
  maxDays,
  maxDate,
  today = dayKey(new Date()),
}: PeriodOptions & {
  unit: PeriodUnit;
  value: Period;
  onChange: (next: Period) => void;
  label?: string;
  today?: string;
}) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [month, setMonth] = useState(() => parseDayKey(value.start));
  const presets = periodPresets(unit, today, { future, maxDays, maxDate });
  const current = matchingPreset(presets, value);
  const title = label ?? TITLES[unit];

  const show = () => {
    setFirst(null);
    setMonth(parseDayKey(value.start));
    setOpen(true);
  };
  const choose = (next: Period) => {
    onChange(next);
    setOpen(false);
  };
  const tap = (day: string) => {
    if (unit !== "range") return choose(periodFor(unit, day));
    if (!first) return setFirst(day);
    choose(rangeFromTaps(first, day));
  };
  const nextBlocked = !!maxDate && stepPeriod(unit, value, 1).start > maxDate;

  const shown = first ? { start: first, end: first } : value;
  const selected: string[] = [];
  for (let d = shown.start; d <= shown.end && selected.length < 400; d = addDays(d, 1)) selected.push(d);
  const shift = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const arrow = (name: "chevron-back" | "chevron-forward", hint: string, onPress: () => void, off = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      disabled={off}
      onPress={onPress}
      style={[styles.step, off && styles.off]}
    >
      <Ionicons name={name} size={18} color={colors.foreground} />
    </Pressable>
  );

  return (
    <View>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.row}>
        {arrow("chevron-back", `Previous ${title.toLowerCase()}`, () => onChange(stepPeriod(unit, value, -1)))}
        <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${title.toLowerCase()}`} onPress={show} style={styles.value}>
          {current ? <Text style={styles.preset}>{current.label}</Text> : null}
          <Text style={styles.dates}>{formatPeriod(value)}</Text>
        </Pressable>
        {arrow("chevron-forward", `Next ${title.toLowerCase()}`, () => onChange(stepPeriod(unit, value, 1)), nextBlocked)}
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} accessibilityLabel="Close" onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.heading}>{title}</Text>
            <View style={styles.chips}>
              {presets.map((p) => (
                <Pressable
                  key={p.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: current?.key === p.key }}
                  onPress={() => choose({ start: p.start, end: p.end })}
                  style={[styles.chip, current?.key === p.key && styles.chipOn]}
                >
                  <Text style={[styles.chipText, current?.key === p.key && styles.chipTextOn]}>{p.label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.row}>
              {arrow("chevron-back", "Earlier month", () => shift(-1))}
              <Text style={[styles.dates, styles.month]}>{monthTitle(month)}</Text>
              {arrow("chevron-forward", "Later month", () => shift(1))}
            </View>
            <MonthTiles
              month={month}
              today={today}
              selected={selected}
              onSelect={tap}
              tile={(day) => ({ disabled: !!maxDate && day > maxDate })}
            />
            <Text style={styles.preset}>{first ? "Now tap the last day." : HINTS[unit]}</Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    label: { fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground, marginBottom: spacing.xs },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    step: {
      width: 44,
      height: 44,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    off: { opacity: 0.35 },
    value: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.sm,
    },
    preset: { fontSize: typography.tiny, color: colors.mutedForeground, textAlign: "center" },
    dates: { fontSize: typography.small, fontWeight: "700", color: colors.foreground, textAlign: "center" },
    month: { flex: 1 },
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
    sheet: {
      maxHeight: "85%",
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
    },
    body: { padding: spacing.md, gap: spacing.md },
    heading: { fontSize: typography.h2, fontWeight: "800", color: colors.foreground },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
