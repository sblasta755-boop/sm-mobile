import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { GameLeaderboardEntry } from "@/api/client";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase();
}

const PLACE = ["1st", "2nd", "3rd"];

/**
 * Ranked players: the leader in a feature card filled with the organisation's primary colour, the next two as
 * tinted cards, then a row per player with a bar for their points against the leader's. Colours come from the theme.
 */
export function GameLeaderboard({ entries }: { entries: GameLeaderboardEntry[] }) {
  useThemeVersion();
  if (entries.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.muted}>No finished games yet.</Text>
      </View>
    );
  }
  const [first, ...others] = entries;
  const best = Math.max(1, first.points);
  return (
    <View style={styles.stack}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroBadge}>{PLACE[0]}</Text>
          {first.titles > 0 && (
            <View style={styles.heroTitles}>
              <Ionicons name="trophy" size={14} color={colors.primaryForeground} />
              <Text style={styles.heroTitlesText}>{first.titles}</Text>
            </View>
          )}
        </View>
        <View style={styles.heroBody}>
          <View style={styles.heroAvatar}>
            <Text style={styles.heroAvatarText}>{initials(first.name)}</Text>
          </View>
          <View style={styles.grow}>
            <Text style={styles.heroName} numberOfLines={1}>
              {first.name}
            </Text>
            <Text style={styles.heroSub} numberOfLines={1}>
              @{first.username} · {first.wins} {first.wins === 1 ? "win" : "wins"} · {Math.round(first.winRate * 100)}%
            </Text>
          </View>
          <Text style={styles.heroPoints}>
            {first.points}
            <Text style={styles.heroPts}> pts</Text>
          </Text>
        </View>
      </View>

      {others.map((e, i) => (
        <View key={e.playerId} style={[styles.row, i < 2 && styles.rowTop]}>
          <View style={[styles.rank, i < 2 && styles.rankTop]}>
            <Text style={[styles.rankText, i < 2 && styles.rankTextTop]}>{e.rank}</Text>
          </View>
          <View style={styles.grow}>
            <Text style={styles.name} numberOfLines={1}>
              {e.name} <Text style={styles.muted}>@{e.username}</Text>
            </Text>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${Math.max(4, Math.round((e.points / best) * 100))}%` }]} />
            </View>
            <Text style={styles.muted}>
              {e.played} played · {e.wins} {e.wins === 1 ? "win" : "wins"} · {Math.round(e.winRate * 100)}%
              {e.titles > 0 ? ` · ${e.titles} ${e.titles === 1 ? "title" : "titles"}` : ""}
            </Text>
          </View>
          <Text style={styles.points}>
            {e.points}
            <Text style={styles.muted}> pts</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    grow: { flex: 1 },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    empty: { padding: spacing.lg, alignItems: "center" },
    hero: {
      backgroundColor: colors.primary,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.md,
    },
    heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    heroBadge: {
      fontSize: typography.small,
      fontWeight: "700",
      color: colors.primaryForeground,
      backgroundColor: "rgba(255,255,255,0.2)",
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.lg,
      overflow: "hidden",
    },
    heroTitles: { flexDirection: "row", alignItems: "center", gap: 4 },
    heroTitlesText: { color: colors.primaryForeground, fontWeight: "700", fontSize: typography.small },
    heroBody: { flexDirection: "row", alignItems: "center", gap: spacing.md },
    heroAvatar: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: "rgba(255,255,255,0.2)",
      alignItems: "center",
      justifyContent: "center",
    },
    heroAvatarText: { color: colors.primaryForeground, fontWeight: "700", fontSize: typography.body },
    heroName: { color: colors.primaryForeground, fontWeight: "700", fontSize: typography.body },
    heroSub: { color: colors.primaryForeground, opacity: 0.8, fontSize: typography.small },
    heroPoints: { color: colors.primaryForeground, fontWeight: "800", fontSize: 28 },
    heroPts: { fontSize: typography.small, fontWeight: "500" },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      padding: spacing.md,
    },
    rowTop: { borderColor: colors.primary },
    rank: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.muted,
      alignItems: "center",
      justifyContent: "center",
    },
    rankTop: { backgroundColor: colors.primary },
    rankText: { fontWeight: "700", color: colors.foreground },
    rankTextTop: { color: colors.primaryForeground },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.muted, overflow: "hidden", marginVertical: 4 },
    bar: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
    points: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
  }),
);
