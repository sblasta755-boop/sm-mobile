import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useModules } from "@/features/modules";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** The way into the leaderboard from a supervisor's or manager's home screen. */
export function LeaderboardLink() {
  useThemeVersion();
  if (!useModules().has("gamification")) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/leaderboard" as never)} style={styles.card}>
      <View style={styles.icon}>
        <Ionicons name="trophy-outline" size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.hint}>Points by role</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      padding: spacing.md,
      marginBottom: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    icon: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, backgroundColor: colors.muted },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
