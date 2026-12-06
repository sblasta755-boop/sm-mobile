import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { EndTableSheet } from "@/components/EndTableSheet";
import { getTableOverview } from "@/api/client";
import { useSmartClean } from "@/features/store";
import { useHomePath } from "@/features/roles";
import {
  RISK_LABEL,
  filterFloor,
  sortFloor,
  type TableOverviewSession,
} from "@/features/tableFloor";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const MANAGERS = ["org_admin", "operations_manager", "site_manager", "supervisor"];
const POLL_MS = 20_000;

const openFor = (startedAt: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
};

/** Every open table on the manager's sites, worst first, each with a Close button. */
export default function TablesFloorScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const homePath = useHomePath();
  const token = state.accessToken;
  const [rows, setRows] = useState<TableOverviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState<TableOverviewSession | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      setRows(sortFloor((await getTableOverview(token)).sessions));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load the tables");
    }
  }, [token]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
    const interval = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const shown = useMemo(() => filterFloor(rows, query), [rows, query]);

  if (currentUser && (!MANAGERS.includes(currentUser.role) || !state.tenant?.tableServiceEnabled)) {
    return <Redirect href={homePath as never} />;
  }

  return (
    <Screen title="Tables">
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search tables or waiters"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Search tables or waiters"
        style={styles.search}
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/table-analytics" as never)}
        style={({ pressed }) => [styles.analytics, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name="bar-chart-outline" size={18} color={colors.primary} />
        <Text style={styles.analyticsText}>Table analytics</Text>
      </Pressable>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : shown.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="restaurant-outline" size={28} color={colors.mutedForeground} />
          <Text style={styles.emptyTitle}>{rows.length === 0 ? "No tables are open" : "No tables match"}</Text>
        </View>
      ) : (
        shown.map((s) => {
          const tone = s.riskLevel === "at_risk" ? colors.destructive : s.riskLevel === "watch" ? colors.warning : colors.success;
          return (
            <View key={s.id} style={styles.card}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${s.locationName ?? "Table"}, ${RISK_LABEL[s.riskLevel]}`}
                onPress={() =>
                  router.push({ pathname: "/table-session/[sessionId]", params: { sessionId: s.id } } as never)
                }
                style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}
              >
                <View style={[styles.dot, { backgroundColor: tone }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {s.locationName ?? "Table"}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {(s.waiterName ?? "Nobody serving") + " - open " + openFor(s.startedAt) + " - " + RISK_LABEL[s.riskLevel]}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Close ${s.locationName ?? "table"}`}
                onPress={() => setClosing(s)}
                style={({ pressed }) => [styles.close, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
          );
        })
      )}

      <EndTableSheet
        accessToken={token}
        sessionId={closing?.id ?? null}
        tableName={closing?.locationName ?? undefined}
        servedBy={closing?.waiterName}
        byManagement
        visible={closing !== null}
        onClose={() => setClosing(null)}
        onEnded={() => {
          setClosing(null);
          void load();
        }}
      />
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    search: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      paddingHorizontal: spacing.md,
      color: colors.foreground,
      backgroundColor: colors.card,
      marginBottom: spacing.sm,
    },
    analytics: { flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: 44, marginBottom: spacing.sm },
    analyticsText: { fontSize: typography.small, fontWeight: "600", color: colors.primary },
    loader: { marginTop: spacing.xl },
    error: { color: colors.destructive, marginTop: spacing.lg },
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
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginBottom: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    main: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    name: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    sub: { fontSize: typography.tiny, color: colors.mutedForeground },
    close: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.destructive,
    },
    closeText: { fontSize: typography.small, fontWeight: "600", color: colors.destructive },
  }),
);
