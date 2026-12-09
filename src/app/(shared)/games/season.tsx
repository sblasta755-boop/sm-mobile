import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import {
  createGameSeason,
  listGameSeasons,
  updateGameSeason,
  type GameSeason,
} from "@/api/client";
import {
  DEFAULT_SEASON_POINTS,
  SEASON_PLACES,
  pointsFromFields,
} from "@/domain/games";
import { useSmartClean } from "@/features/store";
import {
  colors,
  radius,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

const day = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayStart = (v: string) => new Date(`${v}T00:00`).toISOString();

/** Create a season, or with ?id= edit one. Dates are typed as YYYY-MM-DD. */
export default function GameSeasonScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter(
    (s) =>
      currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id),
  );
  const [existing, setExisting] = useState<GameSeason | null>(null);
  const [name, setName] = useState("");
  const [siteId, setSiteId] = useState<string | null>(null);
  const [from, setFrom] = useState(day(new Date()));
  const [to, setTo] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return day(d);
  });
  const [fields, setFields] = useState<Record<string, string>>(
    Object.fromEntries(
      SEASON_PLACES.map((p) => [
        String(p),
        String(DEFAULT_SEASON_POINTS[String(p)]),
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !id) return;
    listGameSeasons(token, { includeArchived: true })
      .then((all) => {
        const s = all.find((x) => x.id === id);
        if (!s) return;
        setExisting(s);
        setName(s.name);
        setFrom(day(new Date(s.startsAt)));
        setTo(day(new Date(s.endsAt)));
        setFields(
          Object.fromEntries(
            SEASON_PLACES.map((p) => [
              String(p),
              String(s.points[String(p)] ?? 0),
            ]),
          ),
        );
      })
      .catch((e) =>
        appAlert(
          "Could not load the season",
          e instanceof Error ? e.message : undefined,
        ),
      );
  }, [token, id]);

  const valid = name.trim() && DAY_RE.test(from) && DAY_RE.test(to);

  const save = async () => {
    if (!token) return;
    setSaving(true);
    try {
      const points = pointsFromFields(fields);
      const range = { startsAt: dayStart(from), endsAt: dayStart(to) };
      if (existing)
        await updateGameSeason(token, existing.id, {
          name: name.trim(),
          points,
          ...range,
        });
      else
        await createGameSeason(token, {
          name: name.trim(),
          siteId,
          points,
          ...range,
        });
      router.replace({
        pathname: "/games",
        params: { tab: "seasons" },
      } as never);
    } catch (e) {
      appAlert(
        "Could not save the season",
        e instanceof Error ? e.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={existing ? "Edit season" : "New season"}
      backTo="/games"
      footer={
        <Button disabled={!valid || saving} loading={saving} onPress={save}>
          Save season
        </Button>
      }
    >
      <View style={styles.stack}>
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={120}
            style={styles.input}
            accessibilityLabel="Name"
          />
        </View>
        {!existing && (
          <View style={styles.field}>
            <Text style={styles.label}>For</Text>
            <View style={styles.chips}>
              {[{ id: null, name: "Every site" }, ...sites].map((s) => (
                <Pressable
                  key={s.id ?? "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: siteId === s.id }}
                  onPress={() => setSiteId(s.id)}
                  style={[styles.chip, siteId === s.id && styles.chipOn]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      siteId === s.id && styles.chipTextOn,
                    ]}
                  >
                    {s.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <View style={styles.field}>
          <Text style={styles.label}>Starts (YYYY-MM-DD)</Text>
          <TextInput
            value={from}
            onChangeText={setFrom}
            style={styles.input}
            accessibilityLabel="Starts"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Ends (YYYY-MM-DD)</Text>
          <TextInput
            value={to}
            onChangeText={setTo}
            style={styles.input}
            accessibilityLabel="Ends"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Points per place</Text>
          <View style={styles.chips}>
            {SEASON_PLACES.map((p) => (
              <View key={p} style={styles.points}>
                <Text style={styles.muted}>
                  {p === 1
                    ? "1st"
                    : p === 2
                      ? "2nd"
                      : p === 3
                        ? "3rd"
                        : `${p}th`}
                </Text>
                <TextInput
                  value={fields[String(p)]}
                  onChangeText={(v) =>
                    setFields((f) => ({
                      ...f,
                      [String(p)]: v.replace(/[^0-9]/g, ""),
                    }))
                  }
                  keyboardType="number-pad"
                  style={styles.input}
                  accessibilityLabel={`Points for place ${p}`}
                />
              </View>
            ))}
          </View>
          <Text style={styles.muted}>Any other place scores 1 point.</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    label: {
      fontSize: typography.small,
      color: colors.mutedForeground,
      fontWeight: "700",
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    points: { width: 72, gap: 4 },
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
