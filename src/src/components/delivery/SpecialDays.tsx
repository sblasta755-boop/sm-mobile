import { useState } from "react";
import { StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { InputField } from "@/components/labels/fields";
import { AddressSearchField } from "@/components/delivery/AddressSearchField";
import { dayFromDraft, dayLabel, dayProblem, type DaySpot, type SpecialDay } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

interface Draft {
  date: string;
  deliver: boolean;
  from: string;
  to: string;
  wantSpot: boolean;
  spotName: string;
  address: string;
  point: { lat: number; lng: number } | null;
  note: string;
}

const EMPTY: Draft = { date: "", deliver: true, from: "", to: "", wantSpot: false, spotName: "", address: "", point: null, note: "" };

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The days that are not the usual week: a market on Saturday, a closed Sunday, a festival day. Searchable, add one at a
 * time, remove any. Nothing is saved until the sheet's last step. */
export function SpecialDays({ token, days, onChange }: { token: string; days: SpecialDay[]; onChange: (days: SpecialDay[]) => void }) {
  useThemeVersion();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [filter, setFilter] = useState("");
  const today = localToday();
  const spot: DaySpot | null = draft?.point && draft.address ? { name: draft.spotName.trim(), address: draft.address, lat: draft.point.lat, lng: draft.point.lng } : null;
  const problem = draft ? dayProblem({ ...draft, spot }, days.map((d) => d.date), today) : null;
  const shown = days.filter((d) => dayLabel(d).toLowerCase().includes(filter.trim().toLowerCase()));

  const save = () => {
    if (!draft || problem) return;
    onChange([...days, dayFromDraft({ ...draft, spot })].sort((a, b) => a.date.localeCompare(b.date)));
    setDraft(null);
  };

  return (
    <View style={styles.stack}>
      <Text style={styles.muted}>Days that are not your usual week: closed, other hours, or you are somewhere else. A day not listed follows your usual hours.</Text>
      {days.length > 4 ? (
        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color={colors.mutedForeground} />
          <TextInput style={styles.search} accessibilityLabel="Search special days" placeholder="Search special days" placeholderTextColor={colors.mutedForeground} maxLength={60} value={filter} onChangeText={setFilter} />
        </View>
      ) : null}
      {shown.map((d) => (
        <View key={d.date} style={styles.row}>
          <View style={styles.grow}>
            <Text style={styles.line}>{dayLabel(d)}</Text>
            {d.note ? <Text style={styles.muted}>{d.note}</Text> : null}
          </View>
          <Button variant="outline" fullWidth={false} onPress={() => onChange(days.filter((x) => x.date !== d.date))}>
            Remove
          </Button>
        </View>
      ))}
      {days.length === 0 ? <Text style={styles.muted}>No special days.</Text> : null}
      {!draft ? (
        <Button variant="outline" onPress={() => setDraft({ ...EMPTY })}>
          Add a day
        </Button>
      ) : (
        <View style={styles.card}>
          <InputField label="Date (YYYY-MM-DD)" value={draft.date} onChange={(date) => setDraft({ ...draft, date })} maxLength={10} />
          <View style={styles.row}>
            <Text style={[styles.line, styles.grow]}>We are delivering this day</Text>
            <Switch value={draft.deliver} onValueChange={(deliver) => setDraft({ ...draft, deliver })} />
          </View>
          {draft.deliver ? (
            <>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <InputField label="From (optional)" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} maxLength={5} />
                </View>
                <View style={styles.grow}>
                  <InputField label="To" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} maxLength={5} />
                </View>
              </View>
              <View style={styles.row}>
                <Text style={[styles.line, styles.grow]}>We are somewhere else this day</Text>
                <Switch value={draft.wantSpot} onValueChange={(wantSpot) => setDraft({ ...draft, wantSpot })} />
              </View>
              {draft.wantSpot ? (
                <>
                  <InputField label="Name of the spot (optional)" value={draft.spotName} onChange={(spotName) => setDraft({ ...draft, spotName })} maxLength={80} />
                  <AddressSearchField
                    token={token}
                    value={draft.address}
                    onChange={(address) => setDraft({ ...draft, address })}
                    point={draft.point}
                    onPick={(hit) => setDraft({ ...draft, address: hit.displayName, point: { lat: hit.latitude, lng: hit.longitude } })}
                  />
                  <Text style={styles.muted}>Deliveries that day are measured from this spot.</Text>
                </>
              ) : null}
            </>
          ) : null}
          <InputField label="Note (optional)" value={draft.note} onChange={(note) => setDraft({ ...draft, note })} maxLength={200} />
          {problem && draft.date ? <Text style={styles.danger}>{problem}</Text> : null}
          <View style={styles.row}>
            <Button fullWidth={false} style={styles.grow} disabled={!!problem} onPress={save}>
              Add this day
            </Button>
            <Button variant="outline" fullWidth={false} style={styles.grow} onPress={() => setDraft(null)}>
              Cancel
            </Button>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
    card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    line: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    danger: { fontSize: typography.small, color: colors.destructive },
  }),
);
