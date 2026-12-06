import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { useSmartClean } from "@/features/store";
import { getMyTableHistory } from "@/api/client";
import {
  buildTimeline,
  durationText,
  money,
  outcomeText,
  stamp,
  type TableHistory,
  type TableHistoryEntry,
} from "@/features/tableHistory";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const PERIODS = [
  { days: 1, label: "Today" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
] as const;

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// Every table this waiter served, newest first, each opening into the full timeline with dates and times.
export default function TableHistoryScreen() {
  useThemeVersion();
  const { state } = useSmartClean();
  const [days, setDays] = useState<number>(7);
  const [data, setData] = useState<TableHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!state.accessToken) return;
    const today = new Date();
    const start = new Date(today);
    start.setDate(start.getDate() - (days - 1));
    try {
      setError(null);
      setData(await getMyTableHistory(state.accessToken, { fromDate: dayKey(start), toDate: dayKey(today) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load the history");
    }
  }, [state.accessToken, days]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const summary = useMemo(() => {
    const rows = data?.sessions ?? [];
    const paid = rows.filter((r) => r.bill);
    return {
      served: rows.length,
      takings: paid.reduce((sum, r) => sum + (r.bill?.totals.total ?? 0), 0),
      currency: paid[0]?.bill?.currency ?? "ZAR",
    };
  }, [data]);

  return (
    <Screen title="Table history">
      <View style={styles.periods} accessibilityRole="radiogroup">
        {PERIODS.map((p) => (
          <Pressable
            key={p.days}
            accessibilityRole="radio"
            accessibilityState={{ checked: days === p.days }}
            onPress={() => setDays(p.days)}
            style={[styles.period, days === p.days && styles.periodOn]}
          >
            <Text style={[styles.periodText, days === p.days && styles.periodTextOn]}>{p.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : (
        <>
          <View style={styles.summary}>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryValue}>{summary.served}</Text>
              <Text style={styles.summaryLabel}>Tables served</Text>
            </View>
            <View style={styles.summaryCell}>
              <Text style={styles.summaryValue}>{money(summary.takings, summary.currency) || "-"}</Text>
              <Text style={styles.summaryLabel}>Paid bills</Text>
            </View>
          </View>
          {(data?.sessions.length ?? 0) === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="time-outline" size={28} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>No tables in this period</Text>
              <Text style={styles.emptyText}>Pick a longer period above.</Text>
            </View>
          ) : (
            data?.sessions.map((entry) => (
              <HistoryCard
                key={entry.sessionId}
                entry={entry}
                open={openId === entry.sessionId}
                onToggle={() => setOpenId(openId === entry.sessionId ? null : entry.sessionId)}
              />
            ))
          )}
          {data && data.total > data.shown && (
            <Text style={styles.more}>Showing the latest {data.shown} of {data.total}. Pick a shorter period to see the rest.</Text>
          )}
        </>
      )}
    </Screen>
  );
}

function HistoryCard({ entry, open, onToggle }: { entry: TableHistoryEntry; open: boolean; onToggle: () => void }) {
  const outcome = outcomeText(entry);
  const bad = entry.endReason === "walked_out";
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${entry.locationName ?? "Table"}, ${outcome}, ${stamp(entry.startedAt)}`}
        onPress={onToggle}
        style={({ pressed }) => [styles.cardHead, pressed && styles.pressed]}
      >
        <View style={styles.tile}>
          <Text style={styles.tileText} numberOfLines={1} adjustsFontSizeToFit>
            {entry.locationName ?? "Table"}
          </Text>
        </View>
        <View style={styles.cardMain}>
          <Text style={styles.cardTitle}>{outcome}</Text>
          <Text style={styles.cardSub}>{stamp(entry.startedAt)}</Text>
          <Text style={styles.cardSub}>
            {durationText(entry.minutesOpen)}
            {entry.bill ? `  -  ${money(entry.bill.totals.total, entry.bill.currency)}` : ""}
          </Text>
        </View>
        <View style={styles.badgeCol}>
          <View style={[styles.badge, bad && styles.badgeBad]}>
            <Text style={[styles.badgeText, bad && styles.badgeTextBad]}>{outcome}</Text>
          </View>
          {entry.endedByManagement ? <Text style={styles.byManagement}>Closed by management</Text> : null}
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.mutedForeground} />
      </Pressable>
      {open && (
        <View style={styles.timeline}>
          {buildTimeline(entry).map((event, index) => (
            <View key={`${event.at}-${index}`} style={styles.event}>
              <View style={styles.dot} />
              <View style={styles.eventBody}>
                <Text style={styles.eventTitle}>{event.title}</Text>
                <Text style={styles.eventTime}>{stamp(event.at)}</Text>
                {event.detail ? <Text style={styles.eventDetail}>{event.detail}</Text> : null}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    periods: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md },
    period: {
      flex: 1,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    periodOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    periodText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    periodTextOn: { color: colors.primaryForeground },
    loader: { marginTop: spacing.xl },
    error: { color: colors.destructive, marginTop: spacing.lg },
    summary: {
      flexDirection: "row",
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      marginBottom: spacing.md,
    },
    summaryCell: { flex: 1, alignItems: "center", paddingVertical: spacing.md },
    summaryValue: { fontSize: typography.title, fontWeight: "700", color: colors.foreground },
    summaryLabel: { fontSize: typography.tiny, color: colors.mutedForeground },
    empty: {
      alignItems: "center",
      gap: spacing.xs,
      paddingVertical: spacing.xl,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border,
    },
    emptyTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    emptyText: { fontSize: typography.small, color: colors.mutedForeground },
    more: { fontSize: typography.tiny, color: colors.mutedForeground, textAlign: "center", marginTop: spacing.sm },
    card: {
      marginBottom: spacing.sm,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      overflow: "hidden",
    },
    cardHead: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 64 },
    pressed: { opacity: 0.7 },
    tile: {
      width: 48,
      height: 48,
      borderRadius: radius.lg,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.muted,
      paddingHorizontal: 4,
    },
    tileText: { fontSize: typography.small, fontWeight: "700", color: colors.foreground },
    cardMain: { flex: 1 },
    cardTitle: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    cardSub: { fontSize: typography.tiny, color: colors.mutedForeground },
    badgeCol: { alignItems: "flex-end", gap: 2 },
    byManagement: { fontSize: typography.tiny, color: colors.mutedForeground },
    badge: { borderRadius: radius.xl, backgroundColor: colors.muted, paddingHorizontal: spacing.sm, paddingVertical: 2 },
    badgeBad: { backgroundColor: `${colors.destructive}22` },
    badgeText: { fontSize: typography.tiny, fontWeight: "600", color: colors.mutedForeground },
    badgeTextBad: { color: colors.destructive },
    timeline: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      padding: spacing.md,
      gap: spacing.md,
    },
    event: { flexDirection: "row", gap: spacing.md },
    dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: colors.primary },
    eventBody: { flex: 1 },
    eventTitle: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    eventTime: { fontSize: typography.tiny, color: colors.mutedForeground },
    eventDetail: { fontSize: typography.small, color: colors.foreground, marginTop: 2 },
  }),
);
