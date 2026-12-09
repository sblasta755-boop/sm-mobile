import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { FormSteps, type FormStep } from "@/components/FormSteps";
import { appAlert } from "@/components/Dialog";
import {
  createGameSeries,
  listGameTemplates,
  listPoolTables,
  type GameTemplate,
  type PoolTableChoice,
  type SeriesRule,
} from "@/api/client";
import { SERIES_WEEKDAYS } from "@/domain/games";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** A recurring game: each coming game is made from a template ahead of time, with its announcement. */
export default function GameSeriesScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter((s) => currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id));
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [templates, setTemplates] = useState<GameTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [tables, setTables] = useState<PoolTableChoice[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [every, setEvery] = useState<SeriesRule["every"]>("week");
  const [weekday, setWeekday] = useState(4);
  const [time, setTime] = useState("19:00");
  const [leadDays, setLeadDays] = useState("7");
  const [announce, setAnnounce] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    listGameTemplates(token)
      .then((all) => {
        const live = all.filter((t) => !t.archived);
        setTemplates(live);
        setTemplateId((cur) => cur || live[0]?.id || "");
      })
      .catch(() => setTemplates([]));
  }, [token]);

  useEffect(() => {
    if (!token || !siteId) return;
    setPicked([]);
    listPoolTables(token, siteId)
      .then(setTables)
      .catch(() => setTables([]));
  }, [token, siteId]);

  const submit = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await createGameSeries(token, {
        siteId,
        name: name.trim(),
        templateId,
        rule: { every, weekday, time, leadDays: Number(leadDays) || 7 },
        locationIds: picked,
        announce,
      });
      router.replace({ pathname: "/games", params: { tab: "series" } } as never);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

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

  const steps: FormStep[] = [
    {
      key: "game",
      title: "The game",
      blurb: "What to call it, where, and which template it is made from.",
      blocked: !name.trim() ? "Give it a name" : !siteId || !templateId ? "Choose a site and a template" : null,
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput value={name} onChangeText={setName} maxLength={120} style={styles.input} accessibilityLabel="Name" />
        </View>
        {sites.length > 1 && (
          <View style={styles.field}>
            <Text style={styles.label}>Site</Text>
            <View style={styles.chips}>{sites.map((s) => chip(s.name, s.id === siteId, () => setSiteId(s.id)))}</View>
          </View>
        )}
        <View style={styles.field}>
          <Text style={styles.label}>Template</Text>
          <View style={styles.chips}>{templates.map((t) => chip(t.name, t.id === templateId, () => setTemplateId(t.id)))}</View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Pool tables</Text>
          {tables.length === 0 ? (
            <Text style={styles.muted}>This site has no pool tables.</Text>
          ) : (
            <View style={styles.chips}>
              {tables.map((t) =>
                chip(t.name, picked.includes(t.id), () =>
                  setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id])),
                ),
              )}
            </View>
          )}
        </View>
        <View style={styles.row}>
          <Text style={[styles.body, styles.grow]}>Announce each game when it is created</Text>
          <Switch value={announce} onValueChange={setAnnounce} />
        </View>
        </>
      ),
    },
    {
      key: "schedule",
      title: "Schedule",
      blurb: "How often it happens and when each game is created.",
      blocked: null,
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>How often</Text>
          <View style={styles.chips}>
            {chip("Every week", every === "week", () => setEvery("week"))}
            {chip("First of the month", every === "month_first", () => setEvery("month_first"))}
            {chip("Last of the month", every === "month_last", () => setEvery("month_last"))}
          </View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Day</Text>
          <View style={styles.chips}>{SERIES_WEEKDAYS.map((d, i) => chip(d, weekday === i, () => setWeekday(i)))}</View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Starts (HH:MM)</Text>
          <TextInput value={time} onChangeText={setTime} maxLength={5} style={styles.input} accessibilityLabel="Starts" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Create it this many days ahead</Text>
          <TextInput
            value={leadDays}
            onChangeText={(v) => setLeadDays(v.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            style={styles.input}
            accessibilityLabel="Days ahead"
          />
        </View>
        </>
      ),
    },
  ];

  return (
    <FormSteps
      title="New recurring game"
      backTo="/games"
      steps={steps}
      submitLabel="Save"
      saving={saving}
      onSubmit={submit}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    body: { fontSize: typography.body, color: colors.foreground },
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
