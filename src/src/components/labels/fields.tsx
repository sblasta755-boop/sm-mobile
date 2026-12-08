import { useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/Button";
import { MonthTiles } from "@/components/MonthCalendar";
import { dayKey, monthTitle, parseDayKey } from "@/domain/calendarGrid";
import { longDate } from "@/domain/labels";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

export function InputField({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
  maxLength = 80,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  keyboard?: KeyboardTypeOptions;
  maxLength?: number;
}) {
  useThemeVersion();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        keyboardType={keyboard}
        maxLength={maxLength}
      />
    </View>
  );
}

/** A sheet from the bottom, clear of the phone's own buttons, that scrolls when it is tall. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} onPress={() => undefined}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.foreground} />
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  useThemeVersion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** A date as ISO text ("" for none), picked from the app's calendar or one of the quick choices. */
export function DateField({
  label,
  value,
  onChange,
  quick = [],
  note,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  quick?: { label: string; value: string }[];
  note?: string;
}) {
  useThemeVersion();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(new Date());
  const shown = value ? longDate(value) : "Not set";
  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
  };
  const move = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  return (
    <View style={styles.field}>
      <View style={styles.sheetHead}>
        <Text style={styles.label}>{label}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}. Change`}
        style={[styles.input, styles.trigger]}
        onPress={() => {
          setMonth(value ? parseDayKey(value) : new Date());
          setOpen(true);
        }}
      >
        <Text style={styles.value}>{shown}</Text>
        <Ionicons name="calendar-outline" size={18} color={colors.mutedForeground} />
      </Pressable>
      {quick.length > 0 ? (
        <View style={styles.chips}>
          {quick.map((q) => (
            <Chip key={q.label} label={q.label} selected={q.value === value} onPress={() => onChange(q.value)} />
          ))}
        </View>
      ) : null}
      {open ? (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <View style={styles.sheetHead}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => move(-1)} hitSlop={10}>
              <Ionicons name="chevron-back" size={22} color={colors.foreground} />
            </Pressable>
            <Text style={styles.value}>{monthTitle(month)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => move(1)} hitSlop={10}>
              <Ionicons name="chevron-forward" size={22} color={colors.foreground} />
            </Pressable>
          </View>
          <MonthTiles month={month} tile={() => ({})} selected={value || undefined} onSelect={pick} />
          <View style={styles.pair}>
            <View style={styles.grow}>
              <Button variant="outline" onPress={() => pick("")}>
                Leave empty
              </Button>
            </View>
            <View style={styles.grow}>
              <Button onPress={() => pick(dayKey(new Date()))}>Today</Button>
            </View>
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    field: { gap: spacing.xs },
    label: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    input: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.input,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.card,
      fontSize: typography.body,
      color: colors.foreground,
    },
    trigger: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    value: { fontSize: typography.body, color: colors.foreground },
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    sheet: {
      maxHeight: "85%",
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      padding: spacing.lg,
      gap: spacing.md,
    },
    sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
    sheetTitle: { fontSize: typography.body + 2, fontWeight: "700", color: colors.foreground },
    pair: { flexDirection: "row", gap: spacing.sm },
    grow: { flex: 1 },
    note: { fontSize: typography.small, color: colors.mutedForeground },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
    chip: {
      minHeight: 36,
      justifyContent: "center",
      paddingHorizontal: spacing.md,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.input,
    },
    chipOn: { borderColor: colors.primary, backgroundColor: colors.muted },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.primary },
  }),
);
