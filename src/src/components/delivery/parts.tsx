import { Pressable, StyleSheet, Text, View } from "react-native";
import { STATUS_LABEL, type DeliveryStatus } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const TONE: Record<DeliveryStatus, string> = {
  new: "#f59e0b",
  assigned: "#8b5cf6",
  picked_up: "#0ea5e9",
  arrived: "#6366f1",
  delivered: "#10b981",
  failed: "#dc2626",
  cancelled: "#94a3b8",
};

export const statusColor = (status: DeliveryStatus) => TONE[status];

export function StatusPill({ status }: { status: DeliveryStatus }) {
  useThemeVersion();
  return (
    <View style={[styles.pill, { backgroundColor: `${TONE[status]}26` }]}>
      <Text style={[styles.pillText, { color: TONE[status] }]}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  useThemeVersion();
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function FilterChip({ label, count, on, onPress }: { label: string; count: number; on: boolean; onPress: () => void }) {
  useThemeVersion();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>
        {label} {count}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pill: { alignSelf: "flex-start", borderRadius: radius.round, paddingHorizontal: 10, paddingVertical: 4 },
    pillText: { fontSize: typography.tiny, fontWeight: "700" },
    empty: { alignItems: "center", gap: spacing.xs, padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, backgroundColor: colors.card },
    emptyTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    emptyText: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
