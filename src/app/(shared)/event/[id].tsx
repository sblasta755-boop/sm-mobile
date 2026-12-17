import { useCallback, useState } from "react";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import {
  archiveEvent,
  closeEvent,
  cloneEvent,
  deleteEventDraft,
  getEvent,
  goLiveEvent,
  publishEvent,
  type SomaEvent,
} from "@/api/client";
import { badgeLabel, countdown, formatInZone, moduleLabel, normalizeWall, sameDayNextYear, timelineTrack, wallTime, workspaceNote } from "@/domain/events";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** One event: its timeline, its workspace and modules, and the actions its status allows (managers only). */
export default function EventScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, enterEventWorkspace } = useSmartClean();
  const on = useEventsOn();
  const canManage = useCanManageEvents();
  const homePath = useHomePath();
  const token = state.accessToken;
  const [event, setEvent] = useState<SomaEvent | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyName, setCopyName] = useState("");
  const [copyStart, setCopyStart] = useState("");

  const load = useCallback(() => {
    if (!on || !token || !id) return undefined;
    let live = true;
    getEvent(token, id)
      .then((e) => {
        if (!live) return;
        setEvent(e);
        setCopyName((n) => n || `${e.name} (copy)`);
        setCopyStart((s) => s || sameDayNextYear(wallTime(e.liveStart, e.timezone)));
      })
      .catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [on, token, id]);
  useFocusEffect(load);

  if (!on) return <Redirect href={homePath as never} />;
  if (missing) {
    return (
      <Screen title="Event" backTo="/events">
        <Text style={styles.muted}>This event was not found.</Text>
      </Screen>
    );
  }
  if (!event || !token) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />;

  const fail = (error: unknown) => appAlert("That did not work", error instanceof Error ? error.message : "Please try again.");
  // One action at a time: every button stays locked until the server has answered.
  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };
  const confirmThen = (title: string, message: string, confirmText: string, work: () => Promise<unknown>, destructive = false) =>
    appAlert(title, message, [
      { text: "Cancel", style: "cancel" },
      { text: confirmText, style: destructive ? "destructive" : "default", onPress: () => void run(work) },
    ]);

  const publish = () => run(() => publishEvent(token, event.id).then(setEvent));
  // Switches the app into the event's own workspace and lands on its home screen.
  const openWorkspace = () =>
    run(async () => {
      await enterEventWorkspace(event.id);
      router.replace(homePath as never);
    });
  const goLive = () =>
    confirmThen("Go live now?", "The event starts now instead of when build starts.", "Go live", () => goLiveEvent(token, event.id).then(setEvent));
  const close = () =>
    confirmThen("Close this event?", "Its workspace becomes read-only and its staff accounts are switched off. This cannot be undone.", "Close event", () => closeEvent(token, event.id).then(setEvent), true);
  const archive = () => confirmThen("Archive this event?", "It moves out of the past list.", "Archive", () => archiveEvent(token, event.id).then(setEvent));
  const remove = () =>
    confirmThen("Delete this draft?", "This cannot be undone.", "Delete", () => deleteEventDraft(token, event.id).then(() => router.replace("/events" as never)), true);
  const copy = () => {
    const start = normalizeWall(copyStart);
    if (!start) {
      appAlert("Check the date", "Write the start like 2028-03-03 10:00.");
      return Promise.resolve();
    }
    return run(async () => {
      const copied = await cloneEvent(token, event.id, { name: copyName.trim() || undefined, liveStart: start });
      setCopying(false);
      router.replace(`/event/${copied.id}` as never);
    });
  };

  const over = event.status === "closed" || event.status === "archived";
  const canEnter = canManage ? event.hasWorkspace || event.status === "scheduled" || event.status === "live" : event.isMember;
  const canPeople = canManage && (event.status === "scheduled" || event.status === "live");
  const track = timelineTrack(event);
  const live = event.status === "live";
  // The one next step for this status, shown as the main button.
  const next =
    event.status === "draft"
      ? { label: "Publish", onPress: publish, variant: "primary" as const }
      : event.status === "scheduled"
        ? { label: "Go live now", onPress: goLive, variant: "primary" as const }
        : event.status === "live"
          ? { label: "Close event", onPress: close, variant: "destructive" as const }
          : event.status === "closed"
            ? { label: "Archive", onPress: archive, variant: "primary" as const }
            : null;
  // Everything else in one place, like the web app's More menu.
  const more = () =>
    appAlert(event.name, undefined, [
      ...(!over ? [{ text: "Edit details", onPress: () => router.push(`/event-new?id=${event.id}` as never) }] : []),
      { text: "Copy for next time", onPress: () => setCopying(true) },
      ...(event.status === "draft" ? [{ text: "Delete draft", style: "destructive" as const, onPress: remove }] : []),
      { text: "Cancel", style: "cancel" as const },
    ]);

  return (
    <Screen title="Event" backTo="/events">
      <View style={[styles.hero, live ? styles.heroLive : null]}>
        <View style={styles.pillRow}>
          <StatusBadge tone={live ? "success" : event.status === "scheduled" ? "info" : "muted"} label={badgeLabel(event)} />
          <Text style={styles.muted}>{countdown(event)}</Text>
        </View>
        <Text style={styles.title}>{event.name}</Text>
        <View style={styles.metaRow}>
          {!!event.venue && (
            <View style={styles.meta}>
              <Ionicons name="location-outline" size={14} color={colors.mutedForeground} />
              <Text style={styles.muted}>{event.venue}</Text>
            </View>
          )}
          <View style={styles.meta}>
            <Ionicons name="globe-outline" size={14} color={colors.mutedForeground} />
            <Text style={styles.muted}>{event.timezone}</Text>
          </View>
          {event.expectedAttendance != null && (
            <View style={styles.meta}>
              <Ionicons name="people-outline" size={14} color={colors.mutedForeground} />
              <Text style={styles.muted}>{event.expectedAttendance.toLocaleString("en-ZA")} expected</Text>
            </View>
          )}
        </View>
      </View>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Timeline</Text>
        {track.stops.map((stop, n) => {
          const reached = stop.reached && event.status !== "draft";
          const last = n === track.stops.length - 1;
          return (
            <View key={stop.key} style={styles.stop}>
              <View style={styles.rail}>
                <View style={[styles.dot, reached ? styles.dotOn : null]} />
                {!last && <View style={[styles.line, reached && track.stops[n + 1].reached ? styles.lineOn : null]} />}
              </View>
              <View style={styles.stopText}>
                <Text style={styles.muted}>{stop.label}</Text>
                <Text style={styles.value}>{formatInZone(stop.iso, event.timezone)}</Text>
              </View>
            </View>
          );
        })}
      </Card>

      {!!event.description && <Text style={styles.body}>{event.description}</Text>}

      <Card style={styles.card}>
        <View style={styles.wsHead}>
          <View style={styles.wsIcon}>
            <Ionicons name="grid-outline" size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Event workspace</Text>
            <Text style={styles.muted}>{workspaceNote(event)}</Text>
          </View>
        </View>
        {event.modules.length === 0 ? (
          <Text style={styles.muted}>Sites, tasks and clock-in only</Text>
        ) : (
          <View style={styles.chips}>
            {event.modules.map((m) => (
              <View key={m} style={styles.chip}>
                <Ionicons name={MODULE_ICON[m] ?? "grid-outline"} size={13} color={colors.mutedForeground} />
                <Text style={styles.chipText}>{moduleLabel(m)}</Text>
              </View>
            ))}
          </View>
        )}
        {canEnter && (
          <Button disabled={busy} loading={busy} onPress={openWorkspace}>
            {over ? "Open workspace (read-only)" : "Open workspace"}
          </Button>
        )}
        {canPeople && (
          <Button variant="outline" disabled={busy} onPress={() => router.push(`/event-sites?id=${event.id}` as never)}>
            Sites from my organisation
          </Button>
        )}
        {canPeople && (
          <Button variant="outline" disabled={busy} onPress={() => router.push(`/event-people?id=${event.id}` as never)}>
            People from my organisation
          </Button>
        )}
      </Card>

      {canManage && !copying && (
        <View style={styles.actions}>
          {next && (
            <Button variant={next.variant} disabled={busy} onPress={next.onPress}>
              {next.label}
            </Button>
          )}
          <Button variant="outline" disabled={busy} onPress={more}>
            More
          </Button>
        </View>
      )}

      {canManage && copying && (
        <Card style={styles.card}>
          <Text style={styles.muted}>
            {"Makes a draft with the same timeline, venue and modules, moved to a new start. When you publish it, its new workspace gets this event's sites, rooms and tables (same QR codes), menus, checklists and stock items at zero. People, tasks and records are not copied."}
          </Text>
          <Text style={styles.label}>Name</Text>
          <TextInput style={styles.input} value={copyName} maxLength={160} onChangeText={setCopyName} accessibilityLabel="Name" placeholderTextColor={colors.mutedForeground} />
          <Text style={styles.label}>Doors open</Text>
          <TextInput style={styles.input} value={copyStart} onChangeText={setCopyStart} autoCapitalize="none" keyboardType="numbers-and-punctuation" placeholder="2028-03-03 10:00" accessibilityLabel="Doors open" placeholderTextColor={colors.mutedForeground} />
          <Button disabled={busy || !copyStart.trim()} onPress={copy}>
            Make copy
          </Button>
          <Button variant="ghost" disabled={busy} onPress={() => setCopying(false)}>
            Cancel
          </Button>
        </Card>
      )}
    </Screen>
  );
}

const MODULE_ICON: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  incidents: "warning-outline",
  noticeboard: "megaphone-outline",
  scheduling: "calendar-outline",
  wayfinding: "navigate-outline",
  wall_screens: "tv-outline",
  checklist_templates: "list-outline",
  inspections: "clipboard-outline",
  stock: "cube-outline",
  assets: "albums-outline",
  maintenance: "construct-outline",
  task_workflows: "git-branch-outline",
};

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.muted, marginBottom: spacing.sm },
    heroLive: { backgroundColor: colors.successSoft },
    pillRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
    title: { fontSize: typography.body + 8, fontWeight: "800", color: colors.foreground },
    metaRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    meta: { flexDirection: "row", alignItems: "center", gap: 4 },
    sectionTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    stop: { flexDirection: "row", gap: spacing.md },
    rail: { width: 14, alignItems: "center" },
    dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card, marginTop: 4 },
    dotOn: { borderColor: colors.primary, backgroundColor: colors.primary },
    line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2, minHeight: 22 },
    lineOn: { backgroundColor: colors.primary },
    stopText: { flex: 1, paddingBottom: spacing.md, gap: 2 },
    wsHead: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
    wsIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.successSoft },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { fontSize: typography.body, color: colors.foreground, marginVertical: spacing.sm },
    card: { gap: spacing.sm, marginVertical: spacing.md },
    row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
    value: { fontSize: typography.body, fontWeight: "600", color: colors.foreground },
    label: { fontSize: typography.small, fontWeight: "700", color: colors.foreground, marginTop: spacing.sm },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
    chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
    chipText: { fontSize: typography.small, color: colors.foreground },
    actions: { gap: spacing.sm, marginTop: spacing.lg },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
  }),
);
