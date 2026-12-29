import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Checkbox } from "@/components/Checkbox";
import { peopleText, type ReservationFreeTable } from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** The sites this person works with; the server enforces the same. */
export function useReservationSites() {
  const { state, currentUser } = useSmartClean();
  return useMemo(() => {
    const mine = state.sites.filter((s) => currentUser?.siteIds.includes(s.id));
    return currentUser?.role === "org_admin" || mine.length === 0 ? state.sites : mine;
  }, [state.sites, currentUser]);
}

export function Field({
  label,
  value,
  onChange,
  keyboard,
  multiline,
  maxLength,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboard?: "default" | "number-pad" | "phone-pad" | "email-address" | "numbers-and-punctuation";
  multiline?: boolean;
  maxLength?: number;
  placeholder?: string;
}) {
  useThemeVersion();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard}
        autoCapitalize={keyboard === "email-address" ? "none" : "sentences"}
        multiline={multiline}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function TableChooser({
  tables,
  value,
  onChange,
}: {
  tables: ReservationFreeTable[] | null;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  useThemeVersion();
  const [search, setSearch] = useState("");
  if (!tables) return <Text style={styles.muted}>Loading tables...</Text>;
  const term = search.trim().toLowerCase();
  const shown = tables.filter((t) => `${t.name} ${t.floor}`.toLowerCase().includes(term));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((i) => i !== id) : [...value, id]);
  return (
    <View style={styles.list}>
      <Field label="Search tables" value={search} onChange={setSearch} />
      {shown.map((t) => (
        <Pressable
          key={t.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: value.includes(t.id), disabled: !t.free }}
          disabled={!t.free}
          onPress={() => toggle(t.id)}
          style={[styles.row, !t.free && styles.off]}
        >
          <Checkbox checked={value.includes(t.id)} disabled={!t.free} onChange={() => toggle(t.id)} />
          <Text style={styles.name}>
            {t.name}
            {t.floor ? ` · ${t.floor}` : ""}
          </Text>
          <Text style={styles.muted}>{t.free ? peopleText(t.seats) : "Booked"}</Text>
        </Pressable>
      ))}
      {shown.length === 0 && <Text style={styles.muted}>No tables</Text>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    field: { gap: spacing.xs },
    label: { fontSize: typography.small, color: colors.mutedForeground },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      fontSize: typography.body,
      color: colors.foreground,
    },
    multiline: { minHeight: 80, textAlignVertical: "top" },
    list: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
    off: { opacity: 0.5 },
    name: { flex: 1, fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
