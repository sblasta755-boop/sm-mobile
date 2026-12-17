import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { EditWindowSettings } from "@/components/EditWindowSettings";
import { HouseRulesSettings } from "@/components/HouseRulesSettings";
import { BannerSettings } from "@/components/BannerFields";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { GameLeaderboard } from "@/components/GameLeaderboard";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import {
  deleteGameTemplate,
  duplicateGameTemplate,
  getGameLeaderboard,
  getGameRights,
  cancelGameAnnouncement,
  listGameAnnouncements,
  listGamePlayers,
  listGameSeries,
  listQuestionSets,
  updateQuestionSet,
  updateGameSeries,
  listGameSeasons,
  listGameTemplates,
  listGames,
  updateGameSeason,
  updateGameTemplate,
  type GameLeaderboardEntry,
  type GameAnnouncement,
  type GameSeason,
  type GameSeries,
  type QuestionSet,
  type StaffPlayer,
  type GameSummary,
  type GameTemplate,
} from "@/api/client";
import {
  FORMAT_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  seasonRange,
  seriesRuleLabel,
  startsLabel,
  templateSummary,
} from "@/domain/games";
import { useHomePath } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import {
  colors,
  radius,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

type Tab = "list" | "templates" | "seasons" | "questions" | "announcements" | "series" | "banner" | "rules" | "players" | "leaderboard";
const TAB_LABEL: Record<Tab, string> = {
  list: "Games",
  templates: "Templates",
  seasons: "Seasons",
  questions: "Questions",
  announcements: "Announcements",
  series: "Recurring",
  banner: "Banner",
  rules: "House rules",
  players: "Players",
  leaderboard: "Leaderboard",
};

const TAB_ICON: Record<Tab, React.ComponentProps<typeof Ionicons>["name"]> = {
  list: "trophy-outline",
  templates: "albums-outline",
  seasons: "calendar-outline",
  questions: "help-circle-outline",
  announcements: "megaphone-outline",
  series: "repeat-outline",
  banner: "color-palette-outline",
  rules: "list-outline",
  players: "people-outline",
  leaderboard: "podium-outline",
};

/** Pool-table games: the list, the leaderboard, and (for people allowed to run them) a way to start one. */
export default function GamesScreen() {
  useThemeVersion();
  const homePath = useHomePath();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    tabParam === "seasons" || tabParam === "announcements" || tabParam === "series" || tabParam === "questions"
      ? tabParam
      : "list",
  );
  const [items, setItems] = useState<GameSummary[] | null>(null);
  const [board, setBoard] = useState<GameLeaderboardEntry[] | null>(null);
  const [canRun, setCanRun] = useState(false);
  const [query, setQuery] = useState("");
  const [templates, setTemplates] = useState<GameTemplate[] | null>(null);
  const [archived, setArchived] = useState(false);
  const [seasons, setSeasons] = useState<GameSeason[] | null>(null);
  const [announcements, setAnnouncements] = useState<GameAnnouncement[] | null>(null);
  const [series, setSeries] = useState<GameSeries[] | null>(null);
  const [qsets, setQsets] = useState<QuestionSet[] | null>(null);
  const [players, setPlayers] = useState<StaffPlayer[] | null>(null);
  const [playerTotal, setPlayerTotal] = useState(0);
  const [playerQuery, setPlayerQuery] = useState("");

  const loadAnnouncements = useCallback(async () => {
    if (!token || !canRun) return;
    try {
      setAnnouncements(await listGameAnnouncements(token));
    } catch (e) {
      setAnnouncements([]);
      appAlert("Could not load announcements", e instanceof Error ? e.message : undefined);
    }
  }, [token, canRun]);

  const loadSeries = useCallback(async () => {
    if (!token || !canRun) return;
    try {
      setSeries(await listGameSeries(token));
    } catch (e) {
      setSeries([]);
      appAlert("Could not load recurring games", e instanceof Error ? e.message : undefined);
    }
  }, [token, canRun]);

  const loadQsets = useCallback(async () => {
    if (!token || !canRun) return;
    try {
      setQsets(await listQuestionSets(token, { includeArchived: archived }));
    } catch (e) {
      setQsets([]);
      appAlert("Could not load question sets", e instanceof Error ? e.message : undefined);
    }
  }, [token, canRun, archived]);

  useFocusEffect(
    useCallback(() => {
      void loadAnnouncements();
      void loadSeries();
      void loadQsets();
    }, [loadAnnouncements, loadSeries, loadQsets]),
  );

  // Players are searched on the server (there can be thousands), after a short pause in typing.
  useEffect(() => {
    if (!token || tab !== "players" || !canRun) return;
    const id = setTimeout(() => {
      listGamePlayers(token, { q: playerQuery.trim() || undefined, limit: 30 })
        .then((r) => {
          setPlayers(r.players);
          setPlayerTotal(r.total);
        })
        .catch((e) => {
          setPlayers([]);
          appAlert("Could not load players", e instanceof Error ? e.message : undefined);
        });
    }, 300);
    return () => clearTimeout(id);
  }, [token, tab, canRun, playerQuery]);

  const loadSeasons = useCallback(async () => {
    if (!token) return;
    try {
      setSeasons(await listGameSeasons(token, { includeArchived: archived }));
    } catch (e) {
      setSeasons([]);
      appAlert(
        "Could not load seasons",
        e instanceof Error ? e.message : undefined,
      );
    }
  }, [token, archived]);

  const loadTemplates = useCallback(async () => {
    if (!token) return;
    try {
      setTemplates(
        await listGameTemplates(token, { includeArchived: archived }),
      );
    } catch (e) {
      setTemplates([]);
      appAlert(
        "Could not load templates",
        e instanceof Error ? e.message : undefined,
      );
    }
  }, [token, archived]);

  const actOnTemplate = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await loadTemplates();
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    }
  };

  useFocusEffect(
    useCallback(() => {
      void loadTemplates();
      void loadSeasons();
    }, [loadTemplates, loadSeasons]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      let live = true;
      Promise.all([
        listGames(token),
        getGameRights(token),
        getGameLeaderboard(token, "all"),
      ])
        .then(([list, rights, lb]) => {
          if (!live) return;
          setItems(list);
          setCanRun(rights.canRun);
          setBoard(lb.entries);
        })
        .catch((e) => {
          if (live) setItems([]);
          appAlert(
            "Could not load games",
            e instanceof Error ? e.message : undefined,
          );
        });
      return () => {
        live = false;
      };
    }, [token]),
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [items, query]);

  const shownTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (templates ?? []).filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q),
    );
  }, [templates, query]);

  const shownAnnouncements = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (announcements ?? []).filter((a) => !q || a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q));
  }, [announcements, query]);

  const shownQsets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (qsets ?? []).filter((s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q));
  }, [qsets, query]);

  const shownSeasons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (seasons ?? []).filter(
      (s) => !q || s.name.toLowerCase().includes(q),
    );
  }, [seasons, query]);

  return (
    <Screen title="Games" backTo={homePath}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={styles.tabsScroll}>
        {(["list", "templates", "seasons", "questions", "announcements", "series", "banner", "rules", "players", "leaderboard"] as const)
          .filter((t) => !["players", "announcements", "series", "questions", "banner", "rules"].includes(t) || canRun)
          .map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              onPress={() => setTab(t)}
              style={[styles.tab, tab === t && styles.tabOn]}
            >
              <Ionicons
                name={TAB_ICON[t]}
                size={16}
                color={tab === t ? colors.primaryForeground : colors.mutedForeground}
              />
              <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{TAB_LABEL[t]}</Text>
            </Pressable>
          ))}
      </ScrollView>

      {tab === "list" ? (
        <View style={styles.stack}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search games"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search games"
          />
          {canRun && (
            <Button
              icon={
                <Ionicons
                  name="add"
                  size={18}
                  color={colors.primaryForeground}
                />
              }
              onPress={() => router.push("/games/new" as never)}
            >
              New game
            </Button>
          )}
          {items === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : shown.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {items.length === 0
                  ? "No games yet."
                  : "No game matches that search."}
              </Text>
            </Card>
          ) : (
            shown.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                onPress={() => router.push(`/games/${t.id}` as never)}
              >
                <Card>
                  <View style={styles.row}>
                    <Text style={styles.title} numberOfLines={1}>
                      {t.name}
                    </Text>
                    <StatusBadge
                      tone={STATUS_TONE[t.status]}
                      label={STATUS_LABEL[t.status]}
                    />
                  </View>
                  <Text style={styles.muted}>
                    {FORMAT_LABEL[t.format]} · {t.tableCount}{" "}
                    {t.tableCount === 1 ? "table" : "tables"} · {t.entrantCount}
                    {t.maxPlayers ? ` of ${t.maxPlayers}` : ""} players
                  </Text>
                  <Text style={styles.muted}>{startsLabel(t.startsAt)}</Text>
                </Card>
              </Pressable>
            ))
          )}
        </View>
      ) : tab === "questions" ? (
        <View style={styles.stack}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search question sets"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search question sets"
          />
          <View style={styles.row}>
            <Text style={[styles.muted, styles.grow]}>Show archived</Text>
            <Switch value={archived} onValueChange={setArchived} />
          </View>
          <Button
            icon={<Ionicons name="add" size={18} color={colors.primaryForeground} />}
            onPress={() => router.push("/games/question-set" as never)}
          >
            New question set
          </Button>
          {qsets === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : shownQsets.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {qsets.length === 0
                  ? "No question sets yet. Save a game's questions as a set, or build one here."
                  : "No question set matches that search."}
              </Text>
            </Card>
          ) : (
            shownQsets.map((qs) => (
              <Card key={qs.id}>
                <View style={styles.row}>
                  <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                    {qs.name}
                  </Text>
                  <Text style={styles.muted}>{qs.siteId ? "One site" : "Whole organisation"}</Text>
                </View>
                <Text style={styles.muted}>
                  {qs.count} {qs.count === 1 ? "question" : "questions"}
                  {qs.category ? ` · ${qs.category}` : ""}
                  {qs.archived ? " · Archived" : ""}
                </Text>
                <View style={styles.actions}>
                  <Button
                    variant="outline"
                    onPress={() => router.push({ pathname: "/games/question-set", params: { id: qs.id } } as never)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    onPress={() =>
                      void updateQuestionSet(token!, qs.id, { archived: !qs.archived })
                        .then(loadQsets)
                        .catch((e) => appAlert("Could not save", e instanceof Error ? e.message : undefined))
                    }
                  >
                    {qs.archived ? "Restore" : "Archive"}
                  </Button>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : tab === "announcements" ? (
        <View style={styles.stack}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search announcements"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search announcements"
          />
          <Button
            icon={<Ionicons name="add" size={18} color={colors.primaryForeground} />}
            onPress={() => router.push("/games/announcement" as never)}
          >
            New announcement
          </Button>
          {announcements === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : shownAnnouncements.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {announcements.length === 0 ? "Nothing announced yet." : "No announcement matches that search."}
              </Text>
            </Card>
          ) : (
            shownAnnouncements.map((a) => (
              <Card key={a.id}>
                <View style={styles.row}>
                  <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                    {a.title}
                  </Text>
                  <Text style={styles.muted}>
                    {a.status === "sent" ? "Sent" : a.status === "cancelled" ? "Cancelled" : "Scheduled"}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {startsLabel(a.publishAt)}
                  {a.gameName ? ` · ${a.gameName}` : ""}
                  {a.status === "sent" && (a.stats.emailed || a.stats.pushed)
                    ? ` · ${a.stats.emailed ?? 0} emailed, ${a.stats.pushed ?? 0} notified`
                    : ""}
                </Text>
                {a.body ? <Text style={styles.muted}>{a.body}</Text> : null}
                {a.status !== "cancelled" && (
                  <View style={styles.actions}>
                    <Button
                      variant="outline"
                      onPress={() =>
                        appAlert(
                          `Cancel "${a.title}"?`,
                          "It leaves wall screens and QR pages and no more reminders go out. Emails already sent cannot be recalled.",
                          [
                            { text: "Not now", style: "cancel" },
                            {
                              text: "Cancel announcement",
                              style: "destructive",
                              onPress: () =>
                                void cancelGameAnnouncement(token!, a.id)
                                  .then(loadAnnouncements)
                                  .catch((e) => appAlert("Could not cancel", e instanceof Error ? e.message : undefined)),
                            },
                          ],
                        )
                      }
                    >
                      Cancel
                    </Button>
                  </View>
                )}
              </Card>
            ))
          )}
        </View>
      ) : tab === "rules" ? (
        <View style={styles.stack}>
          <EditWindowSettings canRun={canRun} />
          <HouseRulesSettings />
        </View>
      ) : tab === "banner" ? (
        <BannerSettings />
      ) : tab === "series" ? (
        <View style={styles.stack}>
          <Button
            icon={<Ionicons name="add" size={18} color={colors.primaryForeground} />}
            onPress={() => router.push("/games/series" as never)}
          >
            New recurring game
          </Button>
          {series === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : series.length === 0 ? (
            <Card>
              <Text style={styles.muted}>No recurring games. Set one up and each game is created for you.</Text>
            </Card>
          ) : (
            series.map((s) => (
              <Card key={s.id}>
                <View style={styles.row}>
                  <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  {!s.active && <Text style={styles.muted}>Paused</Text>}
                </View>
                <Text style={styles.muted}>{seriesRuleLabel(s.rule)}</Text>
                <Text style={styles.muted}>
                  Created {s.rule.leadDays} days ahead{s.announce ? ", announced" : ""}.
                  {s.lastDate ? ` Last made for ${s.lastDate}.` : ""}
                </Text>
                <View style={styles.actions}>
                  <Button
                    variant="outline"
                    onPress={() =>
                      void updateGameSeries(token!, s.id, { active: !s.active })
                        .then(loadSeries)
                        .catch((e) => appAlert("Could not save", e instanceof Error ? e.message : undefined))
                    }
                  >
                    {s.active ? "Pause" : "Resume"}
                  </Button>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : tab === "players" ? (
        <View style={styles.stack}>
          <TextInput
            value={playerQuery}
            onChangeText={setPlayerQuery}
            placeholder="Search by name, username or email"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search players"
          />
          {players === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : players.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {playerQuery.trim() ? "No player matches that search." : "Nobody has registered yet."}
              </Text>
            </Card>
          ) : (
            <>
              {players.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/games/player", params: { id: p.id } } as never)}
                >
                  <Card>
                    <View style={styles.row}>
                      <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                        {p.displayName} <Text style={styles.muted}>@{p.username}</Text>
                      </Text>
                      {p.status === "blocked" && <Text style={styles.muted}>Blocked</Text>}
                    </View>
                    <Text style={styles.muted}>{p.isGuest ? "Guest" : p.email}</Text>
                  </Card>
                </Pressable>
              ))}
              {players.length < playerTotal && (
                <Text style={styles.muted}>
                  Showing {players.length} of {playerTotal}. Search to narrow the list.
                </Text>
              )}
            </>
          )}
        </View>
      ) : tab === "seasons" ? (
        <View style={styles.stack}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search seasons"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search seasons"
          />
          <View style={styles.row}>
            <Text style={[styles.muted, styles.grow]}>Show archived</Text>
            <Switch value={archived} onValueChange={setArchived} />
          </View>
          {canRun && (
            <Button
              icon={
                <Ionicons
                  name="add"
                  size={18}
                  color={colors.primaryForeground}
                />
              }
              onPress={() => router.push("/games/season" as never)}
            >
              New season
            </Button>
          )}
          {seasons === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : shownSeasons.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {seasons.length === 0
                  ? "No seasons yet. A season groups games and ranks players across them."
                  : "No season matches that search."}
              </Text>
            </Card>
          ) : (
            shownSeasons.map((s) => (
              <Card key={s.id}>
                <View style={styles.row}>
                  <Text style={styles.title} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={styles.muted}>
                    {s.current ? "Current · " : ""}
                    {s.siteId ? "One site" : "Whole organisation"}
                    {s.archived ? " · Archived" : ""}
                  </Text>
                </View>
                <Text style={styles.muted}>
                  {seasonRange(s.startsAt, s.endsAt)}
                </Text>
                <View style={styles.actions}>
                  <Button
                    onPress={() =>
                      router.push({
                        pathname: "/games/season-board",
                        params: { id: s.id },
                      } as never)
                    }
                  >
                    Leaderboard
                  </Button>
                  {canRun && (
                    <>
                      <Button
                        variant="outline"
                        onPress={() =>
                          router.push({
                            pathname: "/games/season",
                            params: { id: s.id },
                          } as never)
                        }
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        onPress={async () => {
                          try {
                            await updateGameSeason(token!, s.id, {
                              archived: !s.archived,
                            });
                            await loadSeasons();
                          } catch (e) {
                            appAlert(
                              "Could not save",
                              e instanceof Error ? e.message : undefined,
                            );
                          }
                        }}
                      >
                        {s.archived ? "Restore" : "Archive"}
                      </Button>
                    </>
                  )}
                </View>
              </Card>
            ))
          )}
        </View>
      ) : tab === "templates" ? (
        <View style={styles.stack}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search templates"
            placeholderTextColor={colors.mutedForeground}
            style={styles.search}
            accessibilityLabel="Search templates"
          />
          <View style={styles.row}>
            <Text style={[styles.muted, styles.grow]}>Show archived</Text>
            <Switch value={archived} onValueChange={setArchived} />
          </View>
          {canRun && (
            <Button
              icon={
                <Ionicons
                  name="add"
                  size={18}
                  color={colors.primaryForeground}
                />
              }
              onPress={() => router.push("/games/template" as never)}
            >
              New template
            </Button>
          )}
          {templates === null ? (
            <Text style={styles.muted}>Loading...</Text>
          ) : shownTemplates.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {templates.length === 0
                  ? "No templates yet."
                  : "No template matches that search."}
              </Text>
            </Card>
          ) : (
            shownTemplates.map((t) => (
              <Card key={t.id}>
                <View style={styles.row}>
                  <Text style={styles.title} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={styles.muted}>
                    {t.builtin
                      ? "Built-in"
                      : t.siteId
                        ? "One site"
                        : "Whole organisation"}
                    {t.archived ? " · Archived" : ""}
                  </Text>
                </View>
                <Text style={styles.muted}>{templateSummary(t)}</Text>
                {t.description ? (
                  <Text style={styles.muted}>{t.description}</Text>
                ) : null}
                {canRun && (
                  <View style={styles.actions}>
                    {!t.archived && (
                      <Button
                        onPress={() =>
                          router.push({
                            pathname: "/games/new",
                            params: { template: t.id },
                          } as never)
                        }
                      >
                        Use
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onPress={() =>
                        void actOnTemplate(() =>
                          duplicateGameTemplate(token!, t.id),
                        )
                      }
                    >
                      Duplicate
                    </Button>
                    {!t.builtin && (
                      <>
                        <Button
                          variant="outline"
                          onPress={() =>
                            router.push({
                              pathname: "/games/template",
                              params: { id: t.id },
                            } as never)
                          }
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          onPress={() =>
                            void actOnTemplate(() =>
                              updateGameTemplate(token!, t.id, {
                                archived: !t.archived,
                              }),
                            )
                          }
                        >
                          {t.archived ? "Restore" : "Archive"}
                        </Button>
                        <Button
                          variant="ghost"
                          onPress={() =>
                            appAlert(
                              `Delete "${t.name}"?`,
                              "Games already made from it are not affected.",
                              [
                                { text: "Not now", style: "cancel" },
                                {
                                  text: "Delete",
                                  style: "destructive",
                                  onPress: () =>
                                    void actOnTemplate(() =>
                                      deleteGameTemplate(token!, t.id),
                                    ),
                                },
                              ],
                            )
                          }
                        >
                          Delete
                        </Button>
                      </>
                    )}
                  </View>
                )}
              </Card>
            ))
          )}
        </View>
      ) : (
        <View style={styles.stack}>
          {board === null ? <Text style={styles.muted}>Loading...</Text> : <GameLeaderboard entries={board} />}
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    tabsScroll: { flexGrow: 0, marginBottom: spacing.md },
    tabs: { flexDirection: "row", gap: spacing.sm, paddingRight: spacing.md },
    tab: {
      flexDirection: "row",
      gap: 6,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      alignItems: "center",
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    tabText: { fontSize: typography.body, color: colors.foreground },
    tabTextOn: { color: colors.primaryForeground },
    search: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    grow: { flex: 1 },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    title: {
      fontSize: typography.body,
      color: colors.foreground,
      fontWeight: "600",
      flexShrink: 1,
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    rank: {
      fontSize: typography.body,
      color: colors.mutedForeground,
      width: 28,
      fontWeight: "700",
    },
    points: {
      fontSize: typography.body,
      color: colors.foreground,
      fontWeight: "700",
    },
  }),
);
