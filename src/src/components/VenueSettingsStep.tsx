import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Checkbox } from "@/components/Checkbox";
import { Field } from "@/components/reservations";
import type { VenueSpace, VenueSpaceChoice } from "@/domain/reservations";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const FIELDS = [
  ["capacity", "Most people", 1],
  ["hireFeeCents", "Hire fee", 100],
  ["minSpendCents", "Minimum spend", 100],
  ["depositCents", "Deposit", 100],
] as const;

/** Which spaces guests may ask for, at what usual price. The web app's version is VenueSettingsStep.tsx. */
export function VenueSettingsStep({
  spaces,
  value,
  onChange,
}: {
  spaces: VenueSpace[];
  value: VenueSpaceChoice[];
  onChange: (next: VenueSpaceChoice[]) => void;
}) {
  useThemeVersion();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const offer = (key: string, on: boolean) =>
    onChange(
      on
        ? [...value, { key, capacity: 0, hireFeeCents: 0, minSpendCents: 0, depositCents: 0 }]
        : value.filter((s) => s.key !== key),
    );
  return (
    <>
      <Field label="Search spaces" value={search} onChange={setSearch} />
      {spaces
        .filter((s) => s.name.toLowerCase().includes(term))
        .map((s) => {
          const row = value.find((v) => v.key === s.key);
          return (
            <View key={s.key} style={styles.space}>
              <View style={styles.row}>
                <Checkbox checked={!!row} onChange={(on) => offer(s.key, on)} />
                <Text style={[styles.text, styles.grow]}>{s.name}</Text>
                <Text style={styles.muted}>{s.seats} seats</Text>
              </View>
              {row
                ? FIELDS.map(([key, label, scale]) => (
                    <Field
                      key={key}
                      label={label}
                      placeholder={key === "capacity" ? String(s.seats) : "0"}
                      value={row[key] ? String(row[key] / scale) : ""}
                      keyboard="number-pad"
                      maxLength={9}
                      onChange={(text) => {
                        const amount = Math.round(Number(text.replace(/\D/g, "")) * scale);
                        onChange(value.map((v) => (v.key === s.key ? { ...v, [key]: amount } : v)));
                      }}
                    />
                  ))
                : null}
            </View>
          );
        })}
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    space: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    text: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
