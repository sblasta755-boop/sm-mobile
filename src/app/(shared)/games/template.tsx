import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { EntryFields } from "@/components/EntryFields";
import { BannerFields } from "@/components/BannerFields";
import { bannerDraftProblem, bannerFromDraft, draftFromBanner, emptyBannerDraft, type BannerDraft } from "@/domain/banner";
import { FormSteps, type FormStep } from "@/components/FormSteps";
import { configFromDraft, draftFromConfig, emptyEntryDraft, entryDraftProblem, type EntryDraft } from "@/domain/payment";
import { appAlert } from "@/components/Dialog";
import {
  createGameTemplate,
  getGame,
  getGameTemplate,
  saveGameAsTemplate,
  updateGameTemplate,
  type GameTemplate,
  type TournamentFormat,
} from "@/api/client";
import { MatchLength } from "@/components/MatchLength";
import {
  fromMatchConfig,
  lengthConfig,
  type MatchLengthValue,
} from "@/domain/games";
import { useSmartClean } from "@/features/store";
import {
  colors,
  radius,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

const CHANNELS = [
  { key: "email", label: "Email" },
  { key: "web_push", label: "Phone notification" },
  { key: "wall_screen", label: "Wall screen" },
  { key: "qr_page", label: "Table QR page" },
];
const REMINDERS = [
  { key: "1d", label: "1 day before" },
  { key: "1h", label: "1 hour before" },
  { key: "morning", label: "Morning of the day" },
];
const HELP = "Placeholders: {weekday} {date} {time} {month} {site}";

const toggle = (list: string[], key: string) =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

/**
 * Create or edit a game template. With ?id= it edits that template; with ?fromGame= it keeps an existing
 * game's settings as a template for its site (name and description only); with neither it makes a new one.
 */
export default function GameTemplateScreen() {
  useThemeVersion();
  const { id, fromGame } = useLocalSearchParams<{
    id?: string;
    fromGame?: string;
  }>();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter(
    (s) =>
      currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id),
  );
  const [existing, setExisting] = useState<GameTemplate | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("single_elim");
  const [length, setLength] = useState<MatchLengthValue>({
    bestOf: 1,
    semi: 1,
    final: 1,
  });
  const [pattern, setPattern] = useState("");
  const [maxPlayers, setMaxPlayers] = useState("");
  const [duration, setDuration] = useState("");
  const [closes, setCloses] = useState("");
  const [site, setSite] = useState<string>("org");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [channels, setChannels] = useState<string[]>([]);
  const [reminders, setReminders] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    if (id) {
      getGameTemplate(token, id)
        .then((t) => {
          setExisting(t);
          setName(t.name);
          setDescription(t.description);
          setFormat(t.config.format ?? "single_elim");
          setLength(fromMatchConfig(t.config.match));
          setPattern(t.defaults.namePattern ?? "");
          setMaxPlayers(String(t.defaults.maxPlayers ?? ""));
          setDuration(String(t.defaults.durationMinutes ?? ""));
          setCloses(String(t.defaults.registrationClosesMinutesBefore ?? ""));
          setTitle(t.announcementDefaults.title ?? "");
          setBody(t.announcementDefaults.body ?? "");
          setChannels(t.announcementDefaults.channels ?? []);
          setReminders(t.announcementDefaults.reminders ?? []);
          setEntry(draftFromConfig(t.config));
          setBanner(draftFromBanner(t.config.banner));
        })
        .catch((e) =>
          appAlert(
            "Could not load the template",
            e instanceof Error ? e.message : undefined,
          ),
        );
    } else if (fromGame) {
      getGame(token, fromGame)
        .then((g) => setName(g.name))
        .catch(() => undefined);
    }
  }, [token, id, fromGame]);

  const [entry, setEntry] = useState<EntryDraft>(emptyEntryDraft());
  const [banner, setBanner] = useState<BannerDraft>(emptyBannerDraft());

  const num = (v: string) => (v.trim() ? Number(v) : undefined);

  const submit = async () => {
    if (!token) return;
    setSaving(true);
    try {
      if (fromGame) {
        await saveGameAsTemplate(token, fromGame, {
          name: name.trim(),
          description: description.trim(),
          siteOnly: true,
        });
      } else {
        const defaults = {
          ...(pattern.trim() ? { namePattern: pattern.trim() } : {}),
          ...(num(maxPlayers) ? { maxPlayers: num(maxPlayers) } : {}),
          ...(num(duration) ? { durationMinutes: num(duration) } : {}),
          ...(num(closes) !== undefined
            ? { registrationClosesMinutesBefore: num(closes) }
            : {}),
          ...(existing?.defaults.locationIds
            ? { locationIds: existing.defaults.locationIds }
            : {}),
        };
        const announcementDefaults = {
          ...(title.trim() ? { title: title.trim() } : {}),
          ...(body.trim() ? { body: body.trim() } : {}),
          channels,
          reminders,
        };
        if (existing) {
          await updateGameTemplate(token, existing.id, {
            name: name.trim(),
            description: description.trim(),
            config: {
              format,
              ...lengthConfig(length, format === "round_robin"),
              ...configFromDraft(entry),
              banner: bannerFromDraft(banner),
            },
            defaults,
            announcementDefaults,
          });
        } else {
          await createGameTemplate(token, {
            gameType: "tournament",
            name: name.trim(),
            description: description.trim(),
            config: {
              format,
              ...lengthConfig(length, format === "round_robin"),
              ...configFromDraft(entry),
              banner: bannerFromDraft(banner),
            },
            defaults,
            announcementDefaults,
            siteId: site === "org" ? null : site,
          });
        }
      }
      router.back();
    } catch (e) {
      appAlert(
        "Could not save the template",
        e instanceof Error ? e.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
  const field = (
    label: string,
    value: string,
    set: (v: string) => void,
    extra: object = {},
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        style={styles.input}
        accessibilityLabel={label}
        {...extra}
      />
    </View>
  );

  const steps: FormStep[] = [
    {
      key: "basics",
      title: "Basics",
      blurb: fromGame ? "Name the template." : "Name it and choose the kind of game and where it can be used.",
      blocked: name.trim() ? null : "Give the template a name",
      content: (
        <>
        <Text style={styles.muted}>
          A template only fills in a new game. Changing it later does not change
          games already made.
        </Text>
        {field("Template name", name, setName, { maxLength: 120 })}
        {field("Description (optional)", description, setDescription, {
          maxLength: 500,
        })}
          {fromGame ? (
          <Text style={styles.muted}>
            Keeps the game&apos;s settings and tables for its site, not its
            players or results.
          </Text>
          ) : (
            <>
            <View style={styles.field}>
              <Text style={styles.label}>Format</Text>
              <View style={styles.chips}>
                {chip("Knockout", format === "single_elim", () =>
                  setFormat("single_elim"),
                )}
                {chip("Round robin", format === "round_robin", () =>
                  setFormat("round_robin"),
                )}
              </View>
            </View>
            {!existing && (
              <View style={styles.field}>
                <Text style={styles.label}>Available at</Text>
                <View style={styles.chips}>
                  {chip("Whole organisation", site === "org", () =>
                    setSite("org"),
                  )}
                  {sites.map((s) =>
                    chip(`${s.name} only`, site === s.id, () => setSite(s.id)),
                  )}
                </View>
              </View>
            )}
            </>
          )}
        </>
      ),
    },
    ...(fromGame
      ? []
      : [
          {
            key: "rules",
            title: "Match rules and limits",
            blurb: "How long matches are, the game's name and size. All optional.",
            blocked: null,
            content: (
              <>
            <MatchLength
              value={length}
              onChange={setLength}
              knockout={format === "single_elim"}
            />
            {field("Game name pattern", pattern, setPattern, {
              maxLength: 120,
              placeholder: "{weekday} knockout, {date}",
            })}
            <Text style={styles.muted}>{HELP}</Text>
            {field(
              "Player limit",
              maxPlayers,
              (v: string) => setMaxPlayers(v.replace(/[^0-9]/g, "")),
              { keyboardType: "number-pad" },
            )}
            {field(
              "Length (minutes)",
              duration,
              (v: string) => setDuration(v.replace(/[^0-9]/g, "")),
              { keyboardType: "number-pad" },
            )}
            {field(
              "Registration closes (minutes before)",
              closes,
              (v: string) => setCloses(v.replace(/[^0-9]/g, "")),
              {
                keyboardType: "number-pad",
              },
            )}

              </>
            ),
          },
          {
            key: "entry",
            title: "Entry and registration",
            blurb: "An optional entry fee, and what players must give to enter. Optional.",
            blocked: entryDraftProblem(entry),
            content: <EntryFields value={entry} onChange={setEntry} />,
          },
          {
            key: "banner",
            title: "Banner",
            blurb: "The look of game pages made from this template. Optional.",
            blocked: bannerDraftProblem(banner),
            content: <BannerFields value={banner} onChange={setBanner} scope="game" preview={name} />,
          },
          {
            key: "announce",
            title: "Announcement",
            blurb: "Wording and reminders used when a game made from this is announced. Optional.",
            blocked: null,
            content: (
              <>
            <Text style={styles.heading}>Announcement</Text>
            {field("Title", title, setTitle, { maxLength: 160 })}
            {field("Message", body, setBody, {
              multiline: true,
              maxLength: 4000,
            })}
            <Text style={styles.muted}>{HELP}</Text>
            <View style={styles.field}>
              <Text style={styles.label}>Send through</Text>
              <View style={styles.chips}>
                {CHANNELS.map((c) =>
                  chip(c.label, channels.includes(c.key), () =>
                    setChannels((p) => toggle(p, c.key)),
                  ),
                )}
              </View>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Remind</Text>
              <View style={styles.chips}>
                {REMINDERS.map((r) =>
                  chip(r.label, reminders.includes(r.key), () =>
                    setReminders((p) => toggle(p, r.key)),
                  ),
                )}
              </View>
            </View>
              </>
            ),
          },
        ]),
  ];

  return (
    <FormSteps
      title={existing ? "Edit template" : fromGame ? "Save as template" : "New template"}
      backTo="/games"
      steps={steps}
      submitLabel="Save template"
      saving={saving}
      onSubmit={submit}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    heading: {
      fontSize: typography.body,
      color: colors.foreground,
      fontWeight: "700",
    },
    label: {
      fontSize: typography.small,
      color: colors.mutedForeground,
      fontWeight: "700",
    },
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
