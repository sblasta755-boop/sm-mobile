import { useCallback, useState } from "react";
import { Redirect, router, useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { SearchableList } from "@/components/SearchableList";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import { listEvents, type EventScope, type SomaEvent } from "@/api/client";
import { badgeLabel, formatInZone } from "@/domain/events";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Events: current, draft and past, with a new-event button for managers. Everyone else sees their sites' events. */
export default function EventsScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { state } = useSmartClean();
  const on = useEventsOn();
  const canManage = useCanManageEvents();
  const homePath = useHomePath();
  const [scope, setScope] = useState<EventScope>("current");
  const [events, setEvents] = useState<SomaEvent[] | null>(null);
  const token = state.accessToken;

  // Reloads on focus, so a change made on the detail screen shows when you come back, and phases stay fresh.
  useFocusEffect(
    useCallback(() => {
      if (!on || !token) return;
      let live = true;
      listEvents(token, scope)
        .then((rows) => live && setEvents(rows))
        .catch((error) => {
          if (!live) return;
          setEvents((cur) => cur ?? []);
          appAlert("Could not load events", error instanceof Error ? error.message : "Please try again.");
        });
      return () => {
        live = false;
      };
    }, [on, token, scope]),
  );

  if (!on) return <Redirect href={homePath as never} />;

  const tab = (value: EventScope, label: string) => (
    <Pressable
      key={value}
      accessibilityRole="tab"
      accessibilityState={{ selected: scope === value }}
      style={[styles.chip, scope === value && styles.chipOn]}
      onPress={() => {
        setEvents(null);
        setScope(value);
      }}
    >
      <Text style={[styles.chipText, scope === value && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen title="Events">
      <Text style={styles.muted}>Festivals, conferences, expos and matches, from build to teardown.</Text>
      {canManage && (
        <Button style={styles.newButton} icon={<Ionicons name="add" size={20} color={colors.primaryForeground} />} onPress={() => router.push("/event-new" as never)}>
          New event
        </Button>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {tab("current", "Current")}
        {canManage && tab("drafts", "Drafts")}
        {tab("past", "Past")}
      </ScrollView>

      {!events && <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />}
      {events && events.length === 0 && (
        <Card style={styles.empty}>
          <Ionicons name="flag-outline" size={32} color={colors.primary} />
          <Text style={styles.emptyTitle}>
            {scope === "drafts" ? "No drafts" : scope === "past" ? "No past events" : "No events right now"}
          </Text>
          <Text style={[styles.muted, styles.center]}>
            {canManage && scope === "current" ? "Create an event to plan a build, a live period and a teardown." : "When an event is planned for your site, it shows up here."}
          </Text>
        </Card>
      )}
      {events && events.length > 0 && (
        <SearchableList items={events} fields={(e) => [e.name, e.venue, ...e.sites.map((s) => s.name)]} label="Search events">
          {(shown) => (
            <View style={{ gap: spacing.sm }}>
              {shown.map((e) => (
                <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={e.name} onPress={() => router.push(`/event/${e.id}` as never)}>
                  <Card style={styles.card}>
                    <View style={styles.cardTop}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {e.name}
                      </Text>
                      <StatusBadge tone={e.status === "live" ? "success" : e.status === "scheduled" ? "info" : "muted"} label={badgeLabel(e)} />
                    </View>
                    {!!e.venue && <Text style={styles.muted}>{e.venue}</Text>}
                    <Text style={styles.when}>
                      {formatInZone(e.liveStart, e.timezone)} to {formatInZone(e.liveEnd, e.timezone)}
                    </Text>
                    <Text style={styles.muted}>
                      {e.sites.length} site{e.sites.length === 1 ? "" : "s"}
                    </Text>
                  </Card>
                </Pressable>
              ))}
            </View>
          )}
        </SearchableList>
      )}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    center: { textAlign: "center" },
    newButton: { marginVertical: spacing.md },
    chips: { gap: spacing.sm, paddingVertical: spacing.sm },
    chip: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.primaryForeground },
    empty: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl, marginTop: spacing.md },
    emptyTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    card: { gap: 4 },
    cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.sm },
    cardTitle: { flex: 1, fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    when: { fontSize: typography.small, color: colors.foreground, marginTop: 2 },
  }),
);
