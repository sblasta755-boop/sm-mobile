import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { MatchLength } from "@/components/MatchLength";
import { appAlert } from "@/components/Dialog";
import {
  getGame,
  listGameSeasons,
  updateGame,
  type GameEditInput,
  type GameSeason,
  type GameView,
  type TournamentFormat,
} from "@/api/client";
import {
  FORMAT_LABEL,
  MOVE_CHOICES,
  editLockNote,
  fromMatchConfig,
  matchConfig,
  movedTimes,
  startsLabel,
  type MatchLengthValue,
} from "@/domain/games";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/**
 * Edit a game that has not started: the name, player limit and season until it starts, and the start time and match
 * format until the organisation's lock time before the start. The start is moved by an amount, as a phone has no
 * date picker; the end moves with it. Same rules as the web console's Edit dialog.
 */
export default function EditGameScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [view, setView] = useState<GameView | null>(null);
  const [name, setName] = useState("");
  const [maxPlayers, setMaxPlayers] = useState("");
  const [move, setMove] = useState(0);
  const [format, setFormat] = useState<TournamentFormat>("single_elim");
  const [length, setLength] = useState<MatchLengthValue>({ bestOf: 1, final: 1, semi: 1 });
  const [seasons, setSeasons] = useState<GameSeason[]>([]);
  const [seasonId, setSeasonId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tell, setTell] = useState(true);

  useEffect(() => {
    if (!token || !id) return;
    getGame(token, id)
      .then((g) => {
        setView(g);
        setName(g.name);
        setMaxPlayers(g.maxPlayers ? String(g.maxPlayers) : "");
        setFormat(g.format);
        setLength(fromMatchConfig(g.config.match));
        setSeasonId(g.seasonId);
        return listGameSeasons(token, { siteId: g.siteId });
      })
      .then(setSeasons)
      .catch((e) => appAlert("Could not load the game", e instanceof Error ? e.message : undefined));
  }, [token, id]);

  if (!view) {
    return (
      <Screen title="Edit game">
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const edit = view.edit;
  const locked = edit?.structureLocked ?? false;
  const newTimes = movedTimes(view.startsAt, view.endsAt, move);
  const limit = Number(maxPlayers);
  const problem = !name.trim()
    ? "Give the game a name"
    : maxPlayers && (limit < 2 || !Number.isInteger(limit))
      ? "A game needs room for at least two players"
      : maxPlayers && limit < view.entrantCount
        ? `${view.entrantCount} players are already registered`
        : null;

  const save = async () => {
    if (!token || problem) return;
    setSaving(true);
    try {
      const input: GameEditInput = {};
      if (name.trim() !== view.name) input.name = name.trim();
      if (maxPlayers) {
        if (limit !== view.maxPlayers) input.maxPlayers = limit;
      } else if (view.maxPlayers) input.clearMax = true;
      if (seasonId === null) {
        if (view.seasonId) input.clearSeason = true;
      } else if (seasonId !== view.seasonId) input.seasonId = seasonId;
      if (!locked) {
        if (move !== 0) {
          input.startsAt = newTimes.startsAt;
          if (newTimes.endsAt) input.endsAt = newTimes.endsAt;
        }
        if (edit?.hasMatchFormat) {
          const match = matchConfig(length.bestOf, length.final, length.semi) ?? { bestOf: 1 };
          const same = JSON.stringify(match) === JSON.stringify(view.config.match ?? { bestOf: 1 });
          if (format !== view.format) input.format = format;
          if (!same || format !== view.format) input.match = match;
        }
      }
      let told = 0;
      if (Object.keys(input).length > 0) {
        if (!tell) input.notifyPlayers = false;
        told = (await updateGame(token, view.id, input)).notified?.email ?? 0;
      }
      appAlert("Game updated", told > 0 ? `${told} ${told === 1 ? "player was" : "players were"} emailed.` : undefined, [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e) {
      appAlert("Could not update the game", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void, disabled = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn, disabled && styles.chipOff]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen title="Edit game">
      <View style={styles.stack}>
        {edit && (
          <Card>
            <Text style={styles.muted}>{editLockNote(edit)}</Text>
          </Card>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput value={name} onChangeText={setName} maxLength={120} style={styles.input} accessibilityLabel="Name" />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Starts</Text>
          <Text style={styles.body}>{startsLabel(newTimes.startsAt)}</Text>
          <View style={styles.chips}>{MOVE_CHOICES.map((c) => chip(c.label, c.minutes === move, () => setMove(c.minutes), locked))}</View>
          {view.endsAt && <Text style={styles.muted}>The expected end moves with the start.</Text>}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Player limit (optional)</Text>
          <TextInput
            value={maxPlayers}
            onChangeText={(v) => setMaxPlayers(v.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            style={styles.input}
            accessibilityLabel="Player limit"
          />
          {view.entrantCount > 0 && <Text style={styles.muted}>{view.entrantCount} registered.</Text>}
        </View>

        {view.entrantCount > 0 && (
          <View style={styles.row}>
            <Text style={[styles.body, styles.grow]}>
              Tell the {view.entrantCount} registered {view.entrantCount === 1 ? "player" : "players"} if the time or format changes
            </Text>
            <Switch value={tell} onValueChange={setTell} accessibilityLabel="Tell the registered players" />
          </View>
        )}

        {edit?.hasMatchFormat && (
          <View style={[styles.field, locked && styles.dim]} pointerEvents={locked ? "none" : "auto"}>
            <Text style={styles.label}>Format</Text>
            <View style={styles.chips}>
              {(["single_elim", "round_robin"] as const).map((f) => chip(FORMAT_LABEL[f], format === f, () => setFormat(f), locked))}
            </View>
            <MatchLength value={length} onChange={setLength} knockout={format === "single_elim"} />
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.label}>Season</Text>
          <View style={styles.chips}>
            {chip("No season", seasonId === null, () => setSeasonId(null))}
            {seasons.filter((s) => !s.archived || s.id === view.seasonId).map((s) => chip(s.name, seasonId === s.id, () => setSeasonId(s.id)))}
          </View>
        </View>

        {problem && <Text style={styles.error}>{problem}</Text>}
        <Button onPress={() => void save()} disabled={saving || !!problem}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    dim: { opacity: 0.5 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    body: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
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
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipOff: { opacity: 0.5 },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
