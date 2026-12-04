import { useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EntryFields } from "@/components/EntryFields";
import { BannerFields } from "@/components/BannerFields";
import { bannerDraftProblem, bannerFromDraft, draftFromBanner, emptyBannerDraft, type BannerDraft } from "@/domain/banner";
import { FormSteps, type FormStep } from "@/components/FormSteps";
import { configFromDraft, draftFromConfig, emptyEntryDraft, entryDraftProblem, type EntryDraft } from "@/domain/payment";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import {
  createGame,
  getGameTemplate,
  listGameSeasons,
  listGameTemplates,
  listPoolTables,
  type GameSeason,
  type GameTemplate,
  type PoolTableChoice,
  type TournamentFormat,
} from "@/api/client";
import { MatchLength } from "@/components/MatchLength";
import { QualificationFields } from "@/components/QualificationFields";
import {
  START_CHOICES,
  fromMatchConfig,
  fromQualification,
  lengthConfig,
  renderPattern,
  toQualification,
  type MatchLengthValue,
  type QualificationDraft,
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

/** Set up a tournament on a site's pool tables. Start times are offered as simple choices rather than a date picker. */
export default function NewGameScreen() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter(
    (s) =>
      currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id),
  );
  const [name, setName] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("single_elim");
  const [siteId, setSiteId] = useState(sites[0]?.id ?? "");
  const [tables, setTables] = useState<PoolTableChoice[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [startHours, setStartHours] = useState(1);
  const [maxPlayers, setMaxPlayers] = useState("");
  const [open, setOpen] = useState(true);
  const [take, setTake] = useState(false);
  const [saving, setSaving] = useState(false);
  const { template: templateParam } = useLocalSearchParams<{
    template?: string;
  }>();
  const [length, setLength] = useState<MatchLengthValue>({
    bestOf: 1,
    semi: 1,
    final: 1,
  });
  const [template, setTemplate] = useState<GameTemplate | null>(null);
  const [gameType, setGameType] = useState<"tournament" | "trivia">("tournament");
  const [speedBonus, setSpeedBonus] = useState(true);
  const trivia = gameType === "trivia";
  const [entry, setEntry] = useState<EntryDraft>(emptyEntryDraft());
  const [banner, setBanner] = useState<BannerDraft>(emptyBannerDraft());
  const [templates, setTemplates] = useState<GameTemplate[]>([]);
  const [seasons, setSeasons] = useState<GameSeason[]>([]);
  const [seasonId, setSeasonId] = useState<string | null>(null);
  const [qual, setQual] = useState<QualificationDraft | null>(null);
  // Tables a template asks for, picked once the site's tables have loaded.
  const pendingTables = useRef<string[] | null>(null);

  const applyTemplate = (t: GameTemplate | null) => {
    setTemplate(t);
    if (!t) return;
    setGameType(t.gameType === "trivia" ? "trivia" : "tournament");
    setSpeedBonus(t.config.speedBonus !== false);
    setEntry(draftFromConfig(t.config));
    setBanner(draftFromBanner(t.config.banner));
    if (t.config.format) setFormat(t.config.format);
    setLength(fromMatchConfig(t.config.match));
    setQual(fromQualification(t.config.qualification));
    if (t.defaults.maxPlayers) setMaxPlayers(String(t.defaults.maxPlayers));
    if (t.defaults.namePattern) {
      const site = sites.find((s) => s.id === siteId)?.name ?? "";
      setName(
        renderPattern(t.defaults.namePattern, {
          site,
          startsAt: new Date(Date.now() + startHours * 3_600_000),
        }),
      );
    }
    if (t.defaults.locationIds?.length) {
      pendingTables.current = t.defaults.locationIds;
      setPicked(t.defaults.locationIds);
    }
  };

  useEffect(() => {
    if (!token) return;
    listGameTemplates(token)
      .then(setTemplates)
      .catch(() => setTemplates([]));
    if (templateParam) {
      getGameTemplate(token, templateParam)
        .then(applyTemplate)
        .catch((e) =>
          appAlert(
            "Could not load the template",
            e instanceof Error ? e.message : undefined,
          ),
        );
    }
    // Only once per screen; later picks go through the chips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, templateParam]);

  useEffect(() => {
    if (!token || !siteId) return;
    setSeasonId(null);
    listGameSeasons(token, { siteId })
      .then(setSeasons)
      .catch(() => setSeasons([]));
  }, [token, siteId]);

  useEffect(() => {
    if (!token || !siteId) return;
    setTables(null);
    setPicked([]);
    listPoolTables(token, siteId)
      .then((list) => {
        setTables(list);
        const wanted = pendingTables.current;
        if (wanted)
          setPicked(list.filter((t) => wanted.includes(t.id)).map((t) => t.id));
      })
      .catch((e) => {
        setTables([]);
        appAlert(
          "Could not load pool tables",
          e instanceof Error ? e.message : undefined,
        );
      });
  }, [token, siteId]);

  const shown = (tables ?? []).filter(
    (t) =>
      !filter.trim() ||
      t.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const taking = (tables ?? []).filter(
    (t) => picked.includes(t.id) && t.heldBy,
  );
  const submit = async () => {
    if (!token) return;
    setSaving(true);
    try {
      const created = await createGame(token, {
        name: name.trim(),
        templateId: template && !template.builtin ? template.id : null,
        gameType,
        ...(trivia ? {} : { format }),
        seasonId,
        config: trivia
          ? { speedBonus, ...configFromDraft(entry), banner: bannerFromDraft(banner) }
          : {
              // null clears a fee or requirement a template carried.
              ...configFromDraft(entry),
              banner: bannerFromDraft(banner),
              ...lengthConfig(length, format === "round_robin"),
              // null removes a rule the template carried; nothing is sent when there never was one.
              ...(qual
                ? { qualification: toQualification(qual) }
                : template?.config.qualification
                  ? { qualification: null }
                  : {}),
            },
        siteId,
        locationIds: trivia ? [] : picked,
        startsAt: new Date(Date.now() + startHours * 3_600_000).toISOString(),
        maxPlayers: maxPlayers ? Number(maxPlayers) : null,
        openRegistration: open,
        takeTables: take,
      });
      router.replace(`/games/${created.id}` as never);
    } catch (e) {
      appAlert(
        "Could not create the game",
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

  const steps: FormStep[] = [
    {
      key: "what",
      title: "The game",
      blurb: "What kind of game, what to call it and where.",
      blocked:
        (name.trim() || template?.defaults.namePattern) && siteId
          ? null
          : "Give it a name and choose a site",
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>Kind of game</Text>
          <View style={styles.chips}>
            {chip("Pool tournament", !trivia, () => {
              setGameType("tournament");
              if (template && template.gameType === "trivia") setTemplate(null);
            })}
            {chip("Trivia", trivia, () => {
              setGameType("trivia");
              if (template && template.gameType !== "trivia") setTemplate(null);
            })}
          </View>
        </View>

        {templates.length > 0 && (
          <View style={styles.field}>
            <Text style={styles.label}>Start from</Text>
            <View style={styles.chips}>
              {chip("Nothing", template === null, () => applyTemplate(null))}
              {templates
                .filter((t) => (t.gameType === "trivia") === trivia)
                .map((t) =>
                chip(t.name, template?.id === t.id, () => applyTemplate(t)),
              )}
            </View>
          </View>
        )}
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={120}
            style={styles.input}
            accessibilityLabel="Name"
          />
        </View>

        {!trivia && (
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
        )}

        {sites.length > 1 && (
          <View style={styles.field}>
            <Text style={styles.label}>Site</Text>
            <View style={styles.chips}>
              {sites.map((s) =>
                chip(s.name, s.id === siteId, () => setSiteId(s.id)),
              )}
            </View>
          </View>
        )}

        {seasons.length > 0 && (
          <View style={styles.field}>
            <Text style={styles.label}>Season</Text>
            <View style={styles.chips}>
              {chip("Not in a season", seasonId === null, () =>
                setSeasonId(null),
              )}
              {seasons.map((s) =>
                chip(s.name, seasonId === s.id, () => setSeasonId(s.id)),
              )}
            </View>
          </View>
        )}

        </>
      ),
    },
    {
      key: "rules",
      title: trivia ? "Scoring" : "Rules",
      blurb: trivia ? "How answers are scored." : "How matches are played and who can enter.",
      blocked: null,
      content: (
        <>
        {trivia && (
          <View style={styles.row}>
            <Text style={[styles.body, styles.grow]}>Faster right answers score more</Text>
            <Switch value={speedBonus} onValueChange={setSpeedBonus} />
          </View>
        )}

        {!trivia && (
          <MatchLength
            value={length}
            onChange={setLength}
            knockout={format === "single_elim"}
          />
        )}

        {!trivia && <QualificationFields value={qual} onChange={setQual} />}

        </>
      ),
    },
    ...(trivia
      ? []
      : [
          {
            key: "tables",
            title: "Pool tables",
            blurb: "Players register from the QR code on each chosen table.",
            blocked:
              picked.length === 0
                ? "Choose at least one table"
                : taking.length > 0 && !take
                  ? "Confirm moving the tables"
                  : null,
            content: (
              <>
        {!trivia && (
        <View style={styles.field}>
          <Text style={styles.label}>Pool tables</Text>
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder="Search tables"
            placeholderTextColor={colors.mutedForeground}
            style={styles.input}
            accessibilityLabel="Search pool tables"
          />
          {tables === null ? (
            <Text style={styles.muted}>Loading tables...</Text>
          ) : shown.length === 0 ? (
            <Text style={styles.muted}>
              {tables.length === 0
                ? "This site has no pool tables."
                : "No table matches."}
            </Text>
          ) : (
            shown.map((t) => {
              const on = picked.includes(t.id);
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() =>
                    setPicked((p) =>
                      on ? p.filter((x) => x !== t.id) : [...p, t.id],
                    )
                  }
                >
                  <Card>
                    <View style={styles.row}>
                      <Ionicons
                        name={on ? "checkbox" : "square-outline"}
                        size={22}
                        color={on ? colors.primary : colors.mutedForeground}
                      />
                      <Text style={[styles.body, styles.grow]}>{t.name}</Text>
                      {!t.hasQr && <Text style={styles.muted}>No QR code</Text>}
                      {t.heldBy && (
                        <Text style={styles.muted}>In {t.heldBy.name}</Text>
                      )}
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
          {taking.length > 0 && (
            <View style={styles.row}>
              <Switch value={take} onValueChange={setTake} />
              <Text style={[styles.muted, styles.grow]}>
                Move {taking.map((t) => t.name).join(", ")} out of{" "}
                {taking.length === 1 ? "its" : "their"} current tournament into
                this one.
              </Text>
            </View>
          )}
        </View>

        )}

              </>
            ),
          },
        ]),
    {
      key: "entry",
      title: "Entry and registration",
      blurb: "An optional entry fee, and what players must give to enter.",
      blocked: entryDraftProblem(entry),
      content: <EntryFields value={entry} onChange={setEntry} />,
    },
    {
      key: "banner",
      title: "Banner",
      blurb: "The look of this game's page. Optional.",
      blocked: bannerDraftProblem(banner),
      content: <BannerFields value={banner} onChange={setBanner} scope="game" preview={name} />,
    },
    {
      key: "when",
      title: "When and who",
      blurb: "Start time, size and whether registration opens now.",
      blocked: null,
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>Starts</Text>
          <View style={styles.chips}>
            {START_CHOICES.map((c) =>
              chip(c.label, c.hours === startHours, () =>
                setStartHours(c.hours),
              ),
            )}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Player limit (optional)</Text>
          <TextInput
            value={maxPlayers}
            onChangeText={(v) => setMaxPlayers(v.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            style={styles.input}
            accessibilityLabel="Player limit"
          />
        </View>

        <View style={styles.row}>
          <Text style={[styles.body, styles.grow]}>Open registration now</Text>
          <Switch value={open} onValueChange={setOpen} />
        </View>
        </>
      ),
    },
  ];

  return (
    <FormSteps
      title="New game"
      backTo="/games"
      steps={steps}
      submitLabel="Create game"
      saving={saving}
      onSubmit={submit}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    label: {
      fontSize: typography.small,
      color: colors.mutedForeground,
      fontWeight: "700",
    },
    body: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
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
