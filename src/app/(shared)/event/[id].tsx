import { useCallback, useState } from "react";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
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
import { badgeLabel, formatInZone, normalizeWall, sameDayNextYear, wallTime } from "@/domain/events";
import { useCanManageEvents, useEventsOn } from "@/features/events";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** One event: its timeline and sites, and the actions its status allows (managers only). */
export default function EventScreen() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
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
  const goLive = () =>
    confirmThen("Go live now?", event.ownSites ? "The event's sites are switched on straight away." : "The event workspace opens straight away.", "Go live", () => goLiveEvent(token, event.id).then(setEvent));
  const close = () =>
    confirmThen("Close this event?", event.ownSites ? "Its sites are switched off. This cannot be undone." : "This cannot be undone.", "Close event", () => closeEvent(token, event.id).then(setEvent), true);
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

  const rows: [string, string][] = [
    ["Build starts", event.buildStart],
    ["Doors open", event.liveStart],
    ["Doors close", event.liveEnd],
    ["Teardown ends", event.teardownEnd],
  ];
  const over = event.status === "closed" || event.status === "archived";

  return (
    <Screen title="Event" backTo="/events">
      <View style={styles.head}>
        <Text style={styles.title}>{event.name}</Text>
        <StatusBadge tone={event.status === "live" ? "success" : event.status === "scheduled" ? "info" : "muted"} label={badgeLabel(event)} />
      </View>
      {!!event.venue && <Text style={styles.muted}>{event.venue}</Text>}

      <Card style={styles.card}>
        {rows.map(([label, iso]) => (
          <View key={label} style={styles.row}>
            <Text style={styles.muted}>{label}</Text>
            <Text style={styles.value}>{formatInZone(iso, event.timezone)}</Text>
          </View>
        ))}
        <View style={styles.row}>
          <Text style={styles.muted}>Time zone</Text>
          <Text style={styles.value}>{event.timezone}</Text>
        </View>
        {event.expectedAttendance != null && (
          <View style={styles.row}>
            <Text style={styles.muted}>Expected</Text>
            <Text style={styles.value}>{event.expectedAttendance.toLocaleString("en-ZA")} people</Text>
          </View>
        )}
      </Card>

      {!!event.description && <Text style={styles.body}>{event.description}</Text>}

      <Text style={styles.label}>Sites{event.ownSites ? " (switched on and off with the event)" : ""}</Text>
      {event.sites.length === 0 ? (
        <Text style={styles.muted}>No sites chosen yet.</Text>
      ) : (
        <View style={styles.chips}>
          {event.sites.map((s) => (
            <View key={s.id} style={styles.chip}>
              <Text style={styles.chipText}>{s.name}</Text>
            </View>
          ))}
        </View>
      )}

      {canManage && !copying && (
        <View style={styles.actions}>
          {event.status === "draft" && (
            <Button disabled={busy} onPress={publish}>
              Publish
            </Button>
          )}
          {event.status === "scheduled" && (
            <Button disabled={busy} onPress={goLive}>
              Go live now
            </Button>
          )}
          {event.status === "live" && (
            <Button variant="destructive" disabled={busy} onPress={close}>
              Close event
            </Button>
          )}
          {event.status === "closed" && (
            <Button disabled={busy} onPress={archive}>
              Archive
            </Button>
          )}
          {!over && (
            <Button variant="outline" disabled={busy} onPress={() => router.push(`/event-new?id=${event.id}` as never)}>
              Edit
            </Button>
          )}
          <Button variant="outline" disabled={busy} onPress={() => setCopying(true)}>
            Copy for next time
          </Button>
          {event.status === "draft" && (
            <Button variant="ghost" disabled={busy} onPress={remove}>
              Delete
            </Button>
          )}
        </View>
      )}

      {canManage && copying && (
        <Card style={styles.card}>
          <Text style={styles.muted}>Makes a draft with the same timeline, venue and sites, moved to a new start. Locations, checklists and rosters are not copied yet.</Text>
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

const styles = themedStyles(() =>
  StyleSheet.create({
    head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.sm },
    title: { flex: 1, fontSize: typography.body + 4, fontWeight: "800", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { fontSize: typography.body, color: colors.foreground, marginVertical: spacing.sm },
    card: { gap: spacing.sm, marginVertical: spacing.md },
    row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
    value: { fontSize: typography.small, fontWeight: "600", color: colors.foreground, flexShrink: 1, textAlign: "right" },
    label: { fontSize: typography.small, fontWeight: "700", color: colors.foreground, marginTop: spacing.sm },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
    chip: { paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipText: { fontSize: typography.small, color: colors.foreground },
    actions: { gap: spacing.sm, marginTop: spacing.lg },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: typography.body, color: colors.foreground, backgroundColor: colors.card },
  }),
);
