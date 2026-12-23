import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { BarRows } from "@/components/PlatformHomeKit";
import { getTableAnalytics } from "@/api/client";
import { useSmartClean } from "@/features/store";
import { useHomePath } from "@/features/roles";
import {
  END_REASON_LABEL,
  KIND_LABEL,
  WEEKDAYS,
  amountsText,
  deltaOf,
  deltaText,
  heatLevel,
  minutesText,
  moneyText,
  responseText,
  type TableAnalytics,
} from "@/features/tableAnalytics";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const MANAGERS = ["org_admin", "operations_manager", "site_manager", "supervisor"];
const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
] as const;

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </View>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      <View style={{ marginTop: spacing.sm }}>{children}</View>
    </Card>
  );
}

/** Table service analytics for managers and supervisors: volume, speed, walk-outs, ratings, money and menu. */
export default function TableAnalyticsScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const homePath = useHomePath();
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<TableAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waiterQuery, setWaiterQuery] = useState("");
  const [tableQuery, setTableQuery] = useState("");
  const token = state.accessToken;

  const load = useCallback(async () => {
    if (!token) return;
    const today = new Date();
    const first = new Date(today);
    first.setDate(first.getDate() - (days - 1));
    try {
      setError(null);
      setData(await getTableAnalytics(token, { fromDate: dayKey(first), toDate: dayKey(today) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load the analytics");
    }
  }, [token, days]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const waiters = useMemo(() => {
    const q = waiterQuery.trim().toLowerCase();
    return (data?.waiters ?? []).filter((w) => !q || (w.name ?? w.waiterId).toLowerCase().includes(q));
  }, [data, waiterQuery]);
  const tables = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    return (data?.tables ?? []).filter((t) => !q || (t.name ?? t.locationId).toLowerCase().includes(q));
  }, [data, tableQuery]);
  const heat = useMemo(() => {
    const cells = new Map<string, number>();
    let max = 0;
    for (const b of data?.busyTimes ?? []) {
      cells.set(`${b.weekday}-${b.hour}`, b.count);
      max = Math.max(max, b.count);
    }
    return { cells, max };
  }, [data]);

  if (currentUser && !MANAGERS.includes(currentUser.role)) return <Redirect href={homePath as never} />;

  const k = data?.kpis;
  const p = data?.previous;
  const money = k?.money[0];
  const maxDay = Math.max(...(data?.trend ?? []).map((d) => d.sessions), 1);

  return (
    <Screen title="Table analytics">
      <View style={styles.periods} accessibilityRole="radiogroup">
        {PERIODS.map((o) => (
          <Pressable
            key={o.days}
            accessibilityRole="radio"
            accessibilityState={{ checked: days === o.days }}
            onPress={() => setDays(o.days)}
            style={[styles.period, days === o.days && styles.periodOn]}
          >
            <Text style={[styles.periodText, days === o.days && styles.periodTextOn]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : !data || !k || !p ? null : k.sessions === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="bar-chart-outline" size={28} color={colors.mutedForeground} />
          <Text style={styles.emptyTitle}>No tables served in this period</Text>
          <Text style={styles.emptyText}>Pick a longer period above.</Text>
        </View>
      ) : (
        <>
          <View style={styles.grid}>
            <Stat label="Tables served" value={String(k.sessions)} hint={deltaText(deltaOf(k.sessions, p.sessions))} />
            <Stat
              label="Walk-out rate"
              value={k.walkoutRate == null ? "-" : `${k.walkoutRate}%`}
              hint={`${k.walkedOut} of ${k.ended} finished`}
            />
            <Stat
              label="Average time at a table"
              value={minutesText(k.avgTurnMinutes)}
              hint={k.medianTurnMinutes != null ? `Typical ${minutesText(k.medianTurnMinutes)}` : undefined}
            />
            <Stat
              label="Bill asked to paid"
              value={minutesText(k.avgPayWaitMinutes)}
              hint={deltaText(deltaOf(k.avgPayWaitMinutes, p.avgPayWaitMinutes))}
            />
            <Stat label="Guest requests" value={String(k.requests)} hint={deltaText(deltaOf(k.requests, p.requests))} />
            <Stat
              label="Average response"
              value={responseText(k.avgResponseSeconds)}
              hint={deltaText(deltaOf(k.avgResponseSeconds, p.avgResponseSeconds))}
            />
            <Stat
              label="Average rating"
              value={k.avgRating == null ? "-" : k.avgRating.toFixed(2)}
              hint={`${k.ratingCount} ${k.ratingCount === 1 ? "rating" : "ratings"}`}
            />
            {data.moneyVisible && money ? (
              <Stat
                label="Sales before tips"
                value={moneyText(money.revenue, money.currency)}
                hint={`Tips ${moneyText(money.tips, money.currency)}`}
              />
            ) : null}
          </View>

          <Section title="Tables served each day">
            <View style={styles.bars} accessibilityLabel="Tables served each day">
              {data.trend.map((d) => (
                <View key={d.date} style={styles.barCol} accessibilityLabel={`${d.date}: ${d.sessions} tables`}>
                  <View style={[styles.bar, { height: Math.max(3, (d.sessions / maxDay) * 80) }]} />
                </View>
              ))}
            </View>
            <View style={styles.axis}>
              <Text style={styles.axisText}>{data.trend[0]?.date.slice(5)}</Text>
              <Text style={styles.axisText}>{data.trend[data.trend.length - 1]?.date.slice(5)}</Text>
            </View>
          </Section>

          <Section title="Busiest times" hint="When tables were opened. Darker is busier.">
            {WEEKDAYS.map((day, d) => (
              <View key={day} style={styles.heatRow}>
                <Text style={styles.heatDay}>{day}</Text>
                {Array.from({ length: 24 }, (_, h) => {
                  const count = heat.cells.get(`${d}-${h}`) ?? 0;
                  return (
                    <View
                      key={h}
                      accessibilityLabel={`${day} ${pad(h)}:00, ${count} tables`}
                      style={[styles.heatCell, { opacity: count ? 0.2 + 0.8 * heatLevel(count, heat.max) : 0.07 }]}
                    />
                  );
                })}
              </View>
            ))}
            <View style={styles.heatRow}>
              <Text style={styles.heatDay} />
              <Text style={styles.axisText}>0h</Text>
              <View style={{ flex: 1 }} />
              <Text style={styles.axisText}>12h</Text>
              <View style={{ flex: 1 }} />
              <Text style={styles.axisText}>23h</Text>
            </View>
          </Section>

          <Section title="How guests were served" hint="Average wait for a waiter to answer.">
            {data.requestsByKind.map((r) => (
              <View key={r.kind} style={styles.kindRow}>
                <Text style={styles.kindName}>{KIND_LABEL[r.kind] ?? r.kind}</Text>
                <Text style={styles.kindDetail}>
                  {r.count === 0
                    ? "None"
                    : `${r.count} asked, ${responseText(r.avgResponseSeconds)} avg, ${r.promptPct ?? 0}% within 2 min${r.unanswered ? `, ${r.unanswered} unanswered` : ""}`}
                </Text>
              </View>
            ))}
          </Section>

          <Section title="How tables ended">
            <BarRows
              rows={data.endReasons.map((r) => ({
                label: END_REASON_LABEL[r.key] ?? r.key,
                value: r.count,
                tone: r.key === "paid" ? "good" : r.key === "walked_out" ? "bad" : "muted",
              }))}
            />
          </Section>

          <Section title="Time at the table">
            <BarRows rows={data.turnBuckets.map((b) => ({ label: b.label, value: b.count }))} />
          </Section>

          <Section title="Ratings" hint="Guests rate the waiter anonymously.">
            <BarRows
              rows={[...data.ratingDistribution]
                .reverse()
                .map((r) => ({ label: `${r.stars} star${r.stars === 1 ? "" : "s"}`, value: r.count, tone: "warn" as const }))}
            />
          </Section>

          <Section title="Waiters" hint="For context and coaching, not a league table.">
            <TextInput
              value={waiterQuery}
              onChangeText={setWaiterQuery}
              placeholder="Search waiters"
              placeholderTextColor={colors.mutedForeground}
              accessibilityLabel="Search waiters"
              style={styles.search}
            />
            {waiters.length === 0 ? <Text style={styles.emptyText}>No waiters match.</Text> : null}
            {waiters.map((w) => (
              <View key={w.waiterId} style={styles.listRow}>
                <Text style={styles.listName}>{w.name ?? w.waiterId}</Text>
                <Text style={styles.listDetail}>
                  {`${w.sessions} tables, ${w.walkedOut} walk-outs, ${minutesText(w.avgTurnMinutes)} avg, response ${responseText(w.avgResponseSeconds)}, rating ${w.avgRating == null ? "-" : `${w.avgRating.toFixed(2)} (${w.ratingCount})`}`}
                  {data.moneyVisible ? `, tips ${amountsText(w.tips)}` : ""}
                </Text>
              </View>
            ))}
          </Section>

          <Section title="Tables" hint="Most used first.">
            <TextInput
              value={tableQuery}
              onChangeText={setTableQuery}
              placeholder="Search tables"
              placeholderTextColor={colors.mutedForeground}
              accessibilityLabel="Search tables"
              style={styles.search}
            />
            {tables.length === 0 ? <Text style={styles.emptyText}>No tables match.</Text> : null}
            {tables.map((t) => (
              <View key={t.locationId} style={styles.listRow}>
                <Text style={styles.listName}>{t.name ?? t.locationId}</Text>
                <Text style={styles.listDetail}>
                  {`${t.sessions} served, ${t.walkedOut} walk-outs, ${minutesText(t.avgTurnMinutes)} avg`}
                  {data.moneyVisible ? `, sales ${amountsText(t.revenue)}` : ""}
                </Text>
              </View>
            ))}
          </Section>

          {data.delivery && data.delivery.placed > 0 ? (
            <Section title="Delivery" hint="Orders from the delivery ordering page. Kept apart from the table figures above.">
              <View style={styles.grid}>
                <Stat label="Orders taken" value={String(data.delivery.sold)} />
                <Stat label="Declined or missed" value={String(data.delivery.declined + data.delivery.expired)} />
                <Stat label="Items sold" value={String(data.delivery.items)} />
                <Stat label="Delivered" value={String(data.delivery.delivered)} />
              </View>
              {data.moneyVisible ? (
                <Text style={styles.listDetail}>
                  {`Items ${moneyText(data.delivery.itemsCents, "ZAR")}, delivery fees ${moneyText(data.delivery.feesCents, "ZAR")}, orders total ${moneyText(data.delivery.totalCents, "ZAR")}.`}
                </Text>
              ) : null}
            </Section>
          ) : null}

          {data.menu ? (
            <>
              <Section
                title="Best sellers"
                hint={`${data.menu.orders} orders placed, decided in ${responseText(data.menu.avgDecisionSeconds)} on average.`}
              >
                {data.menu.topItems.length === 0 ? (
                  <Text style={styles.emptyText}>No menu orders in this period.</Text>
                ) : (
                  <BarRows rows={data.menu.topItems.map((i) => ({ label: i.name, value: i.qty }))} />
                )}
              </Section>
              <Section title="Payment and declined orders" hint={`${data.menu.declinedOrders} declined.`}>
                <BarRows rows={data.menu.paymentMethods.map((m) => ({ label: m.key, value: m.count }))} />
                {data.menu.declineReasons.length > 0 ? (
                  <View style={{ marginTop: spacing.md }}>
                    <BarRows
                      rows={data.menu.declineReasons.map((r) => ({ label: r.reason, value: r.count, tone: "warn" as const }))}
                    />
                  </View>
                ) : null}
              </Section>
            </>
          ) : null}
        </>
      )}
    </Screen>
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
    grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md },
    stat: {
      width: "48.5%",
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      padding: spacing.md,
    },
    statValue: { fontSize: typography.title, fontWeight: "700", color: colors.foreground },
    statLabel: { fontSize: typography.tiny, color: colors.mutedForeground },
    statHint: { fontSize: typography.tiny, color: colors.mutedForeground, marginTop: 2 },
    section: { marginBottom: spacing.md },
    sectionTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sectionHint: { fontSize: typography.tiny, color: colors.mutedForeground },
    bars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: 84 },
    barCol: { flex: 1, justifyContent: "flex-end" },
    bar: { borderRadius: 2, backgroundColor: colors.primary },
    axis: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs },
    axisText: { fontSize: typography.tiny, color: colors.mutedForeground },
    heatRow: { flexDirection: "row", alignItems: "center", gap: 1, marginBottom: 2 },
    heatDay: { width: 32, fontSize: typography.tiny, color: colors.mutedForeground },
    heatCell: { flex: 1, height: 16, borderRadius: 2, backgroundColor: colors.primary },
    kindRow: { marginBottom: spacing.sm },
    kindName: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    kindDetail: { fontSize: typography.tiny, color: colors.mutedForeground },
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
    listRow: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
    listName: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    listDetail: { fontSize: typography.tiny, color: colors.mutedForeground },
  }),
);
