import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { getGamePlayer, listGamePlayers, mergeGamePlayers, setGamePlayerBlocked, type GameHistory, type StaffPlayer } from "@/api/client";
import { startsLabel } from "@/domain/games";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** One player: contact details, results, table visits, and a block switch for people who run games. */
export default function GamePlayerScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [data, setData] = useState<(GameHistory & { player: StaffPlayer }) | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    getGamePlayer(token, id)
      .then(setData)
      .catch((e) => appAlert("Could not load the player", e instanceof Error ? e.message : undefined));
  }, [token, id]);

  const toggle = (blocking: boolean) => {
    if (!token || !data) return;
    appAlert(
      blocking ? `Block ${data.player.displayName}?` : `Unblock ${data.player.displayName}?`,
      blocking
        ? "They keep their history but cannot register for games, and are signed out."
        : "They can register for games again.",
      [
        { text: "Not now", style: "cancel" },
        {
          text: blocking ? "Block" : "Unblock",
          style: blocking ? "destructive" : "default",
          onPress: () =>
            void setGamePlayerBlocked(token, data.player.id, blocking)
              .then((r) => setData({ ...data, player: r.player }))
              .catch((e) => appAlert("Could not save", e instanceof Error ? e.message : undefined)),
        },
      ],
    );
  };

  const [merging, setMerging] = useState(false);
  const [mergeQuery, setMergeQuery] = useState("");
  const [found, setFound] = useState<StaffPlayer[]>([]);

  useEffect(() => {
    if (!token || !merging || mergeQuery.trim().length < 2) {
      setFound([]);
      return;
    }
    const t = setTimeout(() => {
      listGamePlayers(token, { q: mergeQuery.trim(), limit: 8 })
        .then((r) => setFound(r.players.filter((x) => x.id !== id)))
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(t);
  }, [token, merging, mergeQuery, id]);

  const merge = (keep: StaffPlayer) => {
    if (!token || !data) return;
    appAlert(
      `Merge ${data.player.displayName} into ${keep.displayName}?`,
      `${data.player.displayName}'s games, results and table visits move to ${keep.displayName}, and this account is deleted. This cannot be undone.`,
      [
        { text: "Not now", style: "cancel" },
        {
          text: "Merge",
          style: "destructive",
          onPress: () =>
            void mergeGamePlayers(token, data.player.id, keep.id)
              .then(() => router.replace({ pathname: "/games/player", params: { id: keep.id } } as never))
              .catch((e) => appAlert("Could not merge", e instanceof Error ? e.message : undefined)),
        },
      ],
    );
  };

  const p = data?.player;
  return (
    <Screen title={p?.displayName ?? "Player"} backTo="/games">
      {!data || !p ? (
        <Text style={styles.muted}>Loading...</Text>
      ) : (
        <View style={styles.stack}>
          <Card>
            <Text style={styles.muted}>@{p.username}</Text>
            <Text style={styles.body}>{p.isGuest ? "Guest, no account" : p.email}</Text>
            {p.phone ? <Text style={styles.body}>{p.phone}</Text> : null}
            <Text style={styles.muted}>
              {p.marketingOptIn ? "Wants announcements." : "Has not asked for announcements."}
              {p.lastSeenAt ? ` Last seen ${startsLabel(p.lastSeenAt)}.` : ""}
            </Text>
            {p.status === "blocked" && <Text style={styles.title}>Blocked from games</Text>}
          </Card>
          <Card>
            <Text style={styles.body}>
              {data.trophies.titles} {data.trophies.titles === 1 ? "title" : "titles"} · {data.trophies.games}{" "}
              {data.trophies.games === 1 ? "game" : "games"} · {data.trophies.wins} of {data.trophies.played} matches won
            </Text>
          </Card>
          <Text style={styles.title}>Games</Text>
          {data.games.length === 0 ? (
            <Text style={styles.muted}>None yet.</Text>
          ) : (
            data.games.map((g) => (
              <Card key={g.id}>
                <View style={styles.row}>
                  <Text style={[styles.body, styles.grow]} numberOfLines={1}>
                    {g.name}
                    {g.qualified ? " (qualified)" : ""}
                  </Text>
                  <Text style={styles.muted}>
                    {g.champion ? "Winner" : g.placement ? `Place ${g.placement}` : startsLabel(g.startsAt)}
                  </Text>
                </View>
              </Card>
            ))
          )}
          {data.visits.length > 0 && (
            <>
              <Text style={styles.title}>Table visits</Text>
              {data.visits.map((v) => (
                <Card key={v.sessionId}>
                  <View style={styles.row}>
                    <Text style={[styles.body, styles.grow]} numberOfLines={1}>
                      {v.tableName} · {v.siteName}
                    </Text>
                    <Text style={styles.muted}>{startsLabel(v.startedAt)}</Text>
                  </View>
                </Card>
              ))}
            </>
          )}
          <Button variant="outline" onPress={() => setMerging((m) => !m)}>
            Merge into another account
          </Button>
          {merging && (
            <View style={styles.stack}>
              <TextInput
                value={mergeQuery}
                onChangeText={setMergeQuery}
                placeholder="Name, username or email of the account to keep"
                placeholderTextColor={colors.mutedForeground}
                style={styles.input}
                accessibilityLabel="Search for the account to keep"
              />
              {found.map((f) => (
                <Pressable key={f.id} accessibilityRole="button" onPress={() => merge(f)}>
                  <Card>
                    <Text style={styles.body}>
                      {f.displayName} <Text style={styles.muted}>@{f.username}</Text>
                    </Text>
                    <Text style={styles.muted}>{f.isGuest ? "Guest" : f.email}</Text>
                  </Card>
                </Pressable>
              ))}
            </View>
          )}
          <Button variant={p.status === "blocked" ? "outline" : "destructive"} onPress={() => toggle(p.status !== "blocked")}>
            {p.status === "blocked" ? "Unblock" : "Block from games"}
          </Button>
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    body: { fontSize: typography.body, color: colors.foreground },
    title: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
  }),
);
