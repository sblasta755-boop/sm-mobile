import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { usePrep } from "@/components/usePrep";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** The way into Prep orders from a home screen, shown only to people who have a station to look at. */
export function PrepLink() {
  useThemeVersion();
  const { state } = useSmartClean();
  const { data } = usePrep(Boolean(state.tenant?.tableServiceEnabled));
  if (!data || data.stations.length === 0) return null;
  const waiting = data.tickets.length;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/prep" as never)} style={styles.card}>
      <View style={styles.icon}>
        <Ionicons name="restaurant-outline" size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Prep orders</Text>
        <Text style={styles.hint}>{waiting ? `${waiting} waiting` : "Nothing waiting"}</Text>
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
