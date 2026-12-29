import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useKeepAwake } from "expo-keep-awake";
import { markPrepReady, startPrep } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { usePrep } from "@/components/usePrep";
import { PrepWaste } from "@/components/PrepWaste";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { ticketText, urgency, waitingFor } from "@/features/prep";
import { COURSE_NAMES } from "@/features/staffCart";
import { colors, radius, shadows, spacing, status, themedStyles, typography, useThemeVersion } from "@/theme";

const TONES = { fresh: "success", due: "warning", late: "destructive" } as const;

/** What this person's stations have to make, oldest first. For any role that receives for a station. */
export default function PrepScreen() {
  useThemeVersion();
  // A kitchen tablet showing orders must not go dark.
  useKeepAwake();
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const { data, failed, load, token } = usePrep(true);
  const [query, setQuery] = useState("");
  const [station, setStation] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const sending = useRef(false);

  const act = async (id: string, send: typeof markPrepReady, failure: string) => {
    if (sending.current || !token) return;
    sending.current = true;
    setBusy(id);
    try {
      await send(token, id);
    } catch (error) {
      appAlert(failure, error instanceof Error ? error.message : "Try again.");
    } finally {
      await load();
      sending.current = false;
      setBusy(null);
    }
  };

  if (!data) {
    return (
      <Screen title="Prep orders">
        {failed ? <Text style={styles.empty}>Could not load the orders. Trying again.</Text> : <ActivityIndicator color={colors.primary} />}
      </Screen>
    );
  }
  if (data.stations.length === 0) {
    return (
      <Screen title="Prep orders">
        <Text style={styles.empty}>No orders are sent to you. A manager sets this up on the web, under Tables, Menu, Where orders go.</Text>
      </Screen>
    );
  }

  const here = station ? data.tickets.filter((t) => t.stationId === station) : data.tickets;
  const shown = fuzzyFilter(here, query, ticketText);
  const chips = [{ id: null as string | null, label: "All" }, ...data.stations.map((s) => ({ id: s.id as string | null, label: s.name }))];

  const making = here.filter((t) => t.makingAt).length;
  const oldest = here.reduce<string | null>((first, t) => (!first || t.sentAt < first ? t.sentAt : first), null);
  const stats = [
    { label: "Waiting", value: String(here.length - making), color: colors.foreground },
    { label: "Being made", value: String(making), color: colors.primary },
    { label: "Longest wait", value: oldest ? waitingFor(oldest) : "None", color: oldest ? status[TONES[urgency(oldest)]].fg : colors.foreground },
  ];
  const countFor = (id: string | null) => (id ? data.tickets.filter((t) => t.stationId === id) : data.tickets).length;

  return (
    <Screen title="Prep orders">
      <View style={styles.stats}>
        {stats.map((stat, index) => (
          <View key={stat.label} style={[styles.stat, index > 0 && styles.statRule]}>
            <Text style={[styles.statValue, { color: stat.color }]} numberOfLines={1} adjustsFontSizeToFit>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>
      <PrepWaste />
      <View style={styles.search}>
        <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
        <TextInput
          style={styles.input}
          accessibilityLabel="Search orders"
          placeholder="Search table, item or waiter"
          placeholderTextColor={colors.mutedForeground}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      {data.stations.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map((chip) => (
            <Pressable
              key={chip.id ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: station === chip.id }}
              onPress={() => setStation(chip.id)}
              style={[styles.chip, station === chip.id && styles.chipOn]}
            >
              <Text style={[styles.chipText, station === chip.id && styles.chipTextOn]}>{chip.label}</Text>
              <View style={[styles.count, station === chip.id && styles.countOn]}>
                <Text style={styles.countText}>{countFor(chip.id)}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {shown.length === 0 ? (
        <View style={styles.clear}>
          <Ionicons name={query.trim() ? "search-outline" : "checkmark-circle-outline"} size={40} color={colors.mutedForeground} />
          <Text style={styles.empty}>{query.trim() ? "No order matches." : "Nothing waiting."}</Text>
        </View>
      ) : null}
      <View style={styles.grid}>
      {shown.map((ticket) => {
        const tone = status[TONES[urgency(ticket.sentAt)]];
        const items = ticket.lines.reduce((sum, line) => sum + (line.removed ? 0 : line.qty), 0);
        const meta = [
          ticket.kind === "delivery" ? "Delivery" : ticket.kind === "reservation" ? "Booking" : `Order ${ticket.orderNumber}`,
          ticket.stationName,
          ticket.waiterName,
          ticket.readyBy ? `ready by ${new Date(ticket.readyBy).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : null,
        ].filter(Boolean).join(" · ");
        return (
          <View key={ticket.id} style={{ width: `${100 / columns}%`, paddingHorizontal: columns > 1 ? spacing.xs : 0 }}>
            <Card style={styles.ticket} padded={false}>
              <View style={[styles.accent, { backgroundColor: tone.fg }]} />
              <View style={styles.head}>
                <View style={styles.flex}>
                  <Text style={styles.title}>{ticket.tableName}</Text>
                  <Text style={styles.hint}>{meta}</Text>
                </View>
                <View style={[styles.age, { backgroundColor: tone.bg }]}>
                  <Ionicons name="time-outline" size={14} color={tone.fg} />
                  <Text style={[styles.ageText, { color: tone.fg }]}>{waitingFor(ticket.sentAt)}</Text>
                </View>
              </View>
              {ticket.rush || ticket.course ? (
                <View style={styles.tags}>
                  {ticket.rush ? <Text style={[styles.tag, styles.rush]}>Rush</Text> : null}
                  {ticket.course ? <Text style={styles.tag}>{COURSE_NAMES[ticket.course]}</Text> : null}
                </View>
              ) : null}
              <View style={styles.lines}>
                {ticket.lines.map((line) => (
                  <View key={line.id} style={styles.line}>
                    <View style={styles.qty}>
                      <Text style={[styles.qtyText, line.removed && styles.removed]}>{line.qty}</Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.item, line.removed && styles.removed]}>{line.name}</Text>
                      {line.options.length > 0 ? <Text style={[styles.hint, line.removed && styles.removed]}>{line.options.join(", ")}</Text> : null}
                      {line.note ? <Text style={[styles.note, line.removed && styles.removed]}>{line.note}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
              {ticket.note ? <Text style={[styles.note, styles.orderNote]}>Order note: {ticket.note}</Text> : null}
              <View style={styles.foot}>
                <View style={styles.state}>
                  <View style={[styles.dot, ticket.makingAt ? styles.dotOn : null]} />
                  <Text style={[styles.stateText, ticket.makingAt ? styles.stateOn : null]}>
                    {ticket.makingAt ? `Being made${ticket.madeByName ? ` by ${ticket.madeByName}` : ""}` : "Waiting to be made"}
                  </Text>
                  <Text style={styles.hint}>{items === 1 ? "1 item" : `${items} items`}</Text>
                </View>
                {ticket.canAct ? (
                  <View style={styles.actions}>
                    {!ticket.makingAt ? (
                      <View style={styles.flex}>
                        <Button variant="outline" disabled={busy !== null} onPress={() => void act(ticket.id, startPrep, "Could not start it")}>
                          Start making
                        </Button>
                      </View>
                    ) : null}
                    <View style={styles.flex}>
                      <Button
                        loading={busy === ticket.id}
                        disabled={busy !== null}
                        onPress={() => void act(ticket.id, markPrepReady, "Could not mark it ready")}
                        icon={<Ionicons name="checkmark" size={18} color={colors.primaryForeground} />}
                      >
                        Ready
                      </Button>
                    </View>
                  </View>
                ) : null}
              </View>
            </Card>
          </View>
        );
      })}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    search: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      marginBottom: spacing.sm,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.input,
      backgroundColor: colors.background,
    },
    input: { flex: 1, fontSize: typography.body, color: colors.foreground, paddingVertical: spacing.sm },
    stats: { flexDirection: "row", marginBottom: spacing.md, paddingVertical: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, ...shadows.card },
    stat: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: spacing.xs },
    statRule: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
    statValue: { fontSize: typography.title, fontWeight: "800", fontVariant: ["tabular-nums"] },
    statLabel: { fontSize: typography.small, color: colors.mutedForeground },
    chips: { gap: spacing.sm, paddingBottom: spacing.md },
    chip: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    count: { minWidth: 24, height: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, borderRadius: radius.round, backgroundColor: colors.muted },
    countOn: { backgroundColor: colors.card },
    countText: { fontSize: typography.small, fontWeight: "800", color: colors.foreground },
    clear: { alignItems: "center", paddingVertical: spacing.xxl },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    grid: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" },
    flex: { flex: 1 },
    ticket: { marginBottom: spacing.md },
    accent: { height: 4 },
    head: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.md },
    title: { fontSize: typography.h1, fontWeight: "800", letterSpacing: -0.3, color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    age: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.round },
    ageText: { fontSize: typography.small, fontWeight: "800", fontVariant: ["tabular-nums"] },
    tags: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    tag: { overflow: "hidden", paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.sm, fontSize: typography.small, fontWeight: "800", color: colors.foreground, backgroundColor: colors.muted },
    rush: { color: colors.white, backgroundColor: colors.destructive },
    lines: { paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    line: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingVertical: 10 },
    qty: { minWidth: 30, height: 30, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: colors.muted },
    qtyText: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    item: { fontSize: typography.h2, lineHeight: 22, paddingTop: 4, fontWeight: "600", color: colors.foreground },
    note: { fontSize: typography.small, fontWeight: "600", color: colors.primary, marginTop: 2 },
    orderNote: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
    removed: { textDecorationLine: "line-through", color: colors.mutedForeground },
    foot: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.muted },
    state: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    dot: { width: 8, height: 8, borderRadius: radius.round, backgroundColor: colors.mutedForeground },
    dotOn: { backgroundColor: colors.primary },
    stateText: { flex: 1, fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground },
    stateOn: { color: colors.primary },
    actions: { flexDirection: "row", gap: spacing.sm },
  }),
);
