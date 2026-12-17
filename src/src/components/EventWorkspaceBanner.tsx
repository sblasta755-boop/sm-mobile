import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { appAlert } from "@/components/Dialog";
import { useSmartClean } from "@/features/store";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/**
 * Shown on every screen while a manager is inside an event's own workspace, so it is never mistaken for their
 * organisation: everything they see and change here belongs to the event only. "Back" returns to the organisation.
 */
export function EventWorkspaceBanner() {
  useThemeVersion();
  const { eventWorkspace, leaveEventWorkspace } = useSmartClean();
  const [leaving, setLeaving] = useState(false);
  if (!eventWorkspace) return null;

  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      const eventId = eventWorkspace.eventId;
      await leaveEventWorkspace();
      router.replace(`/event/${eventId}` as never);
    } catch (error) {
      appAlert("Could not go back yet", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setLeaving(false);
    }
  };

  return (
    <View style={styles.bar}>
      <Ionicons name="flag-outline" size={16} color={colors.foreground} />
      <Text style={styles.text} numberOfLines={2}>
        Event workspace: <Text style={styles.strong}>{eventWorkspace.name}</Text>.{" "}
        {eventWorkspace.readOnly ? "The event has closed, so this is read-only." : "Everything here belongs to this event only."}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to my organisation" disabled={leaving} onPress={() => void leave()} hitSlop={8}>
        {leaving ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.action}>Back</Text>}
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.warningSoft,
    },
    text: { flex: 1, fontSize: typography.small, color: colors.foreground },
    strong: { fontWeight: "700" },
    action: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
  }),
);
