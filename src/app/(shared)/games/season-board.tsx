import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Screen } from "@/components/Screen";
import { GameLeaderboard } from "@/components/GameLeaderboard";
import { appAlert } from "@/components/Dialog";
import { getSeasonLeaderboard, type SeasonLeaderboard } from "@/api/client";
import { seasonRange } from "@/domain/games";
import { useSmartClean } from "@/features/store";
import {
  colors,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

/** One season's leaderboard: each finished game's placements scored by the season's points table. */
export default function SeasonBoardScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [board, setBoard] = useState<SeasonLeaderboard | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    getSeasonLeaderboard(token, id)
      .then(setBoard)
      .catch((e) =>
        appAlert(
          "Could not load the leaderboard",
          e instanceof Error ? e.message : undefined,
        ),
      );
  }, [token, id]);

  return (
    <Screen title={board?.season.name ?? "Season"} backTo="/games">
      {!board ? (
        <Text style={styles.muted}>Loading...</Text>
      ) : (
        <View style={styles.stack}>
          <Text style={styles.muted}>
            {seasonRange(board.season.startsAt, board.season.endsAt)} ·{" "}
            {board.games} finished {board.games === 1 ? "game" : "games"}
          </Text>
          <Text style={styles.muted}>
            Points per place:{" "}
            {Object.entries(board.season.points)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([place, pts]) => `${place}: ${pts}`)
              .join(", ")}
            ; any other place scores 1.
          </Text>
          <GameLeaderboard entries={board.entries} />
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
    title: {
      fontSize: typography.body,
      color: colors.foreground,
      fontWeight: "700",
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
