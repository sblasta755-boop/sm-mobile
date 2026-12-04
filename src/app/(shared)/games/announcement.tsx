import { useEffect, useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { FormSteps, type FormStep } from "@/components/FormSteps";
import { appAlert } from "@/components/Dialog";
import {
  announcementAudienceCount,
  createGameAnnouncement,
  listGames,
  type AnnouncementChannel,
  type AnnouncementKind,
  type GameSummary,
  type ReminderKind,
} from "@/api/client";
import { startsLabel } from "@/domain/games";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const KINDS: { key: AnnouncementKind; label: string }[] = [
  { key: "game_night", label: "Game night" },
  { key: "tournament", label: "Tournament" },
  { key: "result", label: "Result" },
  { key: "general", label: "General" },
];
const CHANNELS: { key: AnnouncementChannel; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "web_push", label: "Phone notification" },
  { key: "wall_screen", label: "Wall screen" },
  { key: "qr_page", label: "Table QR page" },
];
const REMINDERS: { key: ReminderKind; label: string }[] = [
  { key: "1d", label: "1 day before" },
  { key: "1h", label: "1 hour before" },
  { key: "morning", label: "Morning of the day" },
];

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Announce a game night or tournament to players. Pass ?gameId= to announce one game and remind its entrants. */
export default function GameAnnouncementScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter((s) => currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id));
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [games, setGames] = useState<GameSummary[]>([]);
  const [gameId, setGameId] = useState<string | null>(null);
  const [kind, setKind] = useState<AnnouncementKind>("game_night");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [channels, setChannels] = useState<AnnouncementChannel[]>(["email", "wall_screen", "qr_page"]);
  const [reminders, setReminders] = useState<ReminderKind[]>([]);
  const [scope, setScope] = useState<"site" | "all">("site");
  const [laterHours, setLaterHours] = useState<number | null>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !siteId) return;
    setGameId(null);
    listGames(token)
      .then((all) =>
        setGames(all.filter((g) => g.siteId === siteId && ["draft", "registration", "closed"].includes(g.status))),
      )
      .catch(() => setGames([]));
  }, [token, siteId]);

  const sends = channels.includes("email") || channels.includes("web_push");
  useEffect(() => {
    if (!token || !siteId || !sends) {
      setReach(null);
      return;
    }
    announcementAudienceCount(token, { siteId, scope })
      .then((r) => setReach(r.count))
      .catch(() => setReach(null));
  }, [token, siteId, scope, sends]);

  const submit = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await createGameAnnouncement(token, {
        siteId,
        gameId,
        kind,
        title: title.trim(),
        body: body.trim(),
        channels,
        reminders: gameId ? reminders : [],
        audience: { scope },
        publishAt: laterHours ? new Date(Date.now() + laterHours * 3_600_000).toISOString() : null,
      });
      router.replace({ pathname: "/games", params: { tab: "announcements" } } as never);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  const steps: FormStep[] = [
    {
      key: "what",
      title: "What",
      blurb: "Where it happens and what it is about.",
      blocked: siteId ? null : "Choose a site",
      content: (
        <>
        <Text style={styles.muted}>
          Emails and phone notifications only go to players who asked to hear about game nights.
        </Text>
        {sites.length > 1 && (
          <View style={styles.field}>
            <Text style={styles.label}>Site</Text>
            <View style={styles.chips}>{sites.map((s) => chip(s.name, s.id === siteId, () => setSiteId(s.id)))}</View>
          </View>
        )}
        <View style={styles.field}>
          <Text style={styles.label}>Kind</Text>
          <View style={styles.chips}>{KINDS.map((k) => chip(k.label, kind === k.key, () => setKind(k.key)))}</View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>About a game (optional)</Text>
          <View style={styles.chips}>
            {chip("Not about one game", gameId === null, () => setGameId(null))}
            {games.map((g) => chip(`${g.name} · ${startsLabel(g.startsAt)}`, gameId === g.id, () => setGameId(g.id)))}
          </View>
          <Text style={styles.muted}>Placeholders: {"{name} {weekday} {date} {time} {month} {site}"}</Text>
        </View>
        </>
      ),
    },
    {
      key: "message",
      title: "Message",
      blurb: "What players read, and where it shows.",
      blocked: !title.trim() ? "Write a title" : channels.length === 0 ? "Choose at least one place" : null,
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>Title</Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={120} style={styles.input} accessibilityLabel="Title" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Message</Text>
          <TextInput
            value={body}
            onChangeText={setBody}
            maxLength={1000}
            multiline
            style={[styles.input, styles.multi]}
            accessibilityLabel="Message"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Where</Text>
          <View style={styles.chips}>
            {CHANNELS.map((c) => chip(c.label, channels.includes(c.key), () => setChannels((p) => toggle(p, c.key))))}
          </View>
        </View>
        </>
      ),
    },
    {
      key: "reach",
      title: "Audience and timing",
      blurb: "Who is told, any reminders, and when it goes out.",
      blocked: null,
      content: (
        <>
        {sends && (
          <View style={styles.field}>
            <Text style={styles.label}>Who gets the email or notification</Text>
            <View style={styles.chips}>
              {chip("Players at this site", scope === "site", () => setScope("site"))}
              {chip("Every player", scope === "all", () => setScope("all"))}
            </View>
            {reach !== null && (
              <Text style={styles.muted}>
                {reach} {reach === 1 ? "player" : "players"} would receive it.
              </Text>
            )}
          </View>
        )}
        {gameId && (
          <View style={styles.field}>
            <Text style={styles.label}>Remind players who entered</Text>
            <View style={styles.chips}>
              {REMINDERS.map((r) => chip(r.label, reminders.includes(r.key), () => setReminders((p) => toggle(p, r.key))))}
            </View>
          </View>
        )}
        <View style={styles.field}>
          <View style={styles.row}>
            <Text style={[styles.body, styles.grow]}>Send later</Text>
            <Switch value={laterHours !== null} onValueChange={(on) => setLaterHours(on ? 24 : null)} />
          </View>
          {laterHours !== null && (
            <View style={styles.chips}>
              {[1, 6, 24, 72, 168].map((h) =>
                chip(h < 24 ? `In ${h} h` : `In ${h / 24} ${h === 24 ? "day" : "days"}`, laterHours === h, () => setLaterHours(h)),
              )}
            </View>
          )}
        </View>
        </>
      ),
    },
  ];

  return (
    <FormSteps
      title="New announcement"
      backTo="/games"
      steps={steps}
      submitLabel={laterHours ? "Schedule" : "Send now"}
      saving={saving}
      onSubmit={submit}
    />
  );
}


const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    body: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    multi: { minHeight: 90, textAlignVertical: "top" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
