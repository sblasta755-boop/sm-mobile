import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { TriviaHost } from "@/components/TriviaHost";
import { VersusOverlay } from "@/components/VersusOverlay";
import { CelebrationOverlay } from "@/components/CelebrationOverlay";
import { PredictionSettings } from "@/components/PredictionSettings";
import { METHOD_LABEL, PAYMENT_STATUS_LABEL, formatMoney } from "@/domain/payment";
import { StatusBadge } from "@/components/StatusBadge";
import { appAlert } from "@/components/Dialog";
import {
  addGameFrame,
  announceGame,
  ApiError,
  cancelGame,
  fillGameQualifiers,
  getGame,
  getGameRights,
  hideGameVersus,
  showGameVersus,
  listGameSeasons,
  previewGameQualifiers,
  removeGameEntrant,
  setEntryPayment,
  setGameRegistration,
  setGameWinner,
  startGame,
  undoGameFrame,
  type TournamentMatch,
  type GameView,
  type QualifierResult,
} from "@/api/client";
import {
  bestOfLabel,
  FORMAT_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  canPick,
  matchesByRound,
  qualificationLabel,
  roundName,
  startsLabel,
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

/** One game: players, registration controls, and for a tournament the bracket where each match winner is recorded; for trivia the host controls. */
export default function GameDetailScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [view, setView] = useState<GameView | null>(null);
  const [canRun, setCanRun] = useState(false);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  // Who the last "Show VS" could not notify, for the host to call out.
  const [missed, setMissed] = useState<string[]>([]);
  const [seasonName, setSeasonName] = useState("");
  const [qualifiers, setQualifiers] = useState<QualifierResult | null>(null);
  const seasonId = view?.seasonId ?? null;

  useEffect(() => {
    if (!token || !seasonId) {
      setSeasonName("");
      return;
    }
    listGameSeasons(token, { includeArchived: true })
      .then((all) =>
        setSeasonName(all.find((x) => x.id === seasonId)?.name ?? ""),
      )
      .catch(() => undefined);
  }, [token, seasonId]);

  const load = useCallback(async () => {
    if (!token || !id) return;
    try {
      setView(await getGame(token, id));
    } catch (e) {
      appAlert(
        "Could not load the game",
        e instanceof Error ? e.message : undefined,
      );
    }
  }, [token, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
      if (token)
        getGameRights(token)
          .then((r) => setCanRun(r.canRun))
          .catch(() => undefined);
    }, [load, token]),
  );

  const live =
    view?.status === "registration" ||
    view?.status === "closed" ||
    view?.status === "running";
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [live, load]);

  const entrants = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (view?.entrants ?? []).filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q),
    );
  }, [view, filter]);

  if (!view || !token) {
    return (
      <Screen title="Game" backTo="/games">
        <Text style={styles.muted}>Loading...</Text>
      </Screen>
    );
  }

  const name = (pid: string | null) =>
    pid ? (view.players[pid]?.name ?? "Player") : "";
  const act = async (fn: () => Promise<GameView>) => {
    setBusy(true);
    try {
      setView(await fn());
    } catch (e) {
      appAlert(
        "Something went wrong",
        e instanceof Error ? e.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };
  const ask = (
    title: string,
    message: string,
    label: string,
    run: () => void,
    destructive = false,
  ) =>
    appAlert(title, message, [
      { text: "Not now", style: "cancel" },
      {
        text: label,
        style: destructive ? "destructive" : "default",
        onPress: run,
      },
    ]);

  const record = (m: TournamentMatch, pid: string, confirm = false) => {
    const send = async () => {
      setBusy(true);
      try {
        setView(
          await setGameWinner(
            token,
            view.id,
            m.round,
            m.position,
            pid,
            confirm,
          ),
        );
      } catch (e) {
        if (e instanceof ApiError && e.detail?.needsConfirm && !confirm) {
          const n = (e.detail.affected as unknown[] | undefined)?.length ?? 0;
          ask(
            "This undoes later results",
            `${n} later ${n === 1 ? "match was" : "matches were"} decided from this result. Changing it clears ${n === 1 ? "it" : "them"} so they can be played again.`,
            "Change and clear",
            () => record(m, pid, true),
            true,
          );
        } else {
          appAlert(
            "Could not record the result",
            e instanceof Error ? e.message : undefined,
          );
        }
      } finally {
        setBusy(false);
      }
    };
    if (confirm) return void send();
    ask(
      m.winner ? "Change the winner?" : "Record the winner?",
      m.winner
        ? `${name(pid)} replaces ${name(m.winner)} as the winner.`
        : `${name(pid)} wins this match.`,
      m.winner ? "Change winner" : "Record winner",
      () => void send(),
    );
  };

  /** Run a series change, asking before it undoes later results (like recording a winner does). */
  const change = (
    send: (confirm: boolean) => Promise<GameView>,
    failed: string,
    confirm = false,
  ) => {
    const run = async () => {
      setBusy(true);
      try {
        setView(await send(confirm));
      } catch (e) {
        if (e instanceof ApiError && e.detail?.needsConfirm && !confirm) {
          const n = (e.detail.affected as unknown[] | undefined)?.length ?? 0;
          ask(
            "This undoes later results",
            `${n} later ${n === 1 ? "match was" : "matches were"} decided from this result. Changing it clears ${n === 1 ? "it" : "them"} so they can be played again.`,
            "Change and clear",
            () => change(send, failed, true),
            true,
          );
        } else {
          appAlert(failed, e instanceof Error ? e.message : undefined);
        }
      } finally {
        setBusy(false);
      }
    };
    void run();
  };

  // Returns the promise so the button stays busy until the server answers.
  const showVersus = async (m: TournamentMatch) => {
    try {
      const next = await showGameVersus(token, view.id, m.round, m.position);
      setView(next);
      // A note on the screen, not a pop-up: the reveal is on top of this one.
      if (next.called) setMissed(next.called.notReached);
    } catch (e) {
      appAlert("Could not show it", e instanceof Error ? e.message : undefined);
    }
  };

  const frame = (m: TournamentMatch, side: "a" | "b") =>
    change(
      (c) => addGameFrame(token, view.id, m.round, m.position, side, c),
      "Could not record the frame",
    );

  const undo = (m: TournamentMatch) =>
    ask(
      "Take back the last frame?",
      m.winner
        ? "The match has been decided. Taking back the last frame reopens it."
        : "The last frame counted in this match is removed.",
      "Take it back",
      () =>
        change(
          (c) => undoGameFrame(token, view.id, m.round, m.position, c),
          "Could not undo the frame",
        ),
    );

  const beforeStart =
    view.status === "draft" ||
    view.status === "registration" ||
    view.status === "closed";
  const isTrivia = view.gameType === "trivia";
  const rounds = matchesByRound(view.matches);

  return (
    <Screen title={view.name} backTo="/games">
      <View style={styles.stack}>
        <Card>
          <View style={styles.row}>
            <Text style={styles.muted}>
              {isTrivia ? "Trivia" : FORMAT_LABEL[view.format]} · {view.siteName}
              {seasonName ? ` · ${seasonName}` : ""}
            </Text>
            <StatusBadge
              tone={STATUS_TONE[view.status]}
              label={STATUS_LABEL[view.status]}
            />
          </View>
          <Text style={styles.muted}>{startsLabel(view.startsAt)}</Text>
          <Text style={styles.muted}>
            {isTrivia
              ? `${view.extra?.total ?? 0} questions`
              : view.tables.map((t) => t.name).join(", ") || "No tables"}
          </Text>
        </Card>

        {view.watchUrl && view.status !== "draft" && view.status !== "cancelled" && (
          <Button
            variant="outline"
            icon={<Ionicons name="share-social-outline" size={18} color={colors.primary} />}
            onPress={() => Share.share({ message: `Watch ${view.name} live: ${view.watchUrl}` })}
          >
            Share watch link
          </Button>
        )}

        {canRun && view.edit?.canEdit && (
          <Button
            variant="outline"
            onPress={() =>
              router.push({ pathname: "/games/edit", params: { id: view.id } } as never)
            }
          >
            Edit game
          </Button>
        )}

        {canRun && beforeStart && (
          <Button
            variant="outline"
            onPress={() =>
              appAlert(
                "Announce this game?",
                "Players who asked to hear about game nights get an email or notification, and it appears on wall screens and table QR pages. Entrants are reminded before it starts.",
                [
                  { text: "Not now", style: "cancel" },
                  {
                    text: "Announce",
                    onPress: () =>
                      void announceGame(token!, view.id)
                        .then(() => appAlert("Announced", "Follow it under Announcements."))
                        .catch((e) => appAlert("Could not announce", e instanceof Error ? e.message : undefined)),
                  },
                ],
              )
            }
          >
            Announce
          </Button>
        )}

        {canRun && (
          <Button
            variant="outline"
            onPress={() =>
              router.push({
                pathname: "/games/template",
                params: { fromGame: view.id },
              } as never)
            }
          >
            Save as template
          </Button>
        )}

        {canRun && (beforeStart || view.status === "running") && (
          <View style={styles.stack}>
            {view.status === "registration" && (
              <Button
                variant="outline"
                disabled={busy}
                onPress={() =>
                  act(() => setGameRegistration(token, view.id, false))
                }
              >
                Close registration
              </Button>
            )}
            {(view.status === "closed" || view.status === "draft") && (
              <Button
                variant="outline"
                disabled={busy}
                onPress={() =>
                  act(() => setGameRegistration(token, view.id, true))
                }
              >
                Open registration
              </Button>
            )}
            {beforeStart && (
              <Button
                disabled={busy || view.entrantCount < (isTrivia ? 1 : 2)}
                icon={
                  <Ionicons
                    name="play"
                    size={18}
                    color={colors.primaryForeground}
                  />
                }
                onPress={() =>
                  ask(
                    isTrivia ? "Start the game?" : "Start the tournament?",
                    isTrivia
                      ? `Registration closes and the questions are locked in for ${view.entrantCount} players.`
                      : `Registration closes and the draw is made at random for ${view.entrantCount} players.`,
                    "Start",
                    () => void act(() => startGame(token, view.id)),
                  )
                }
              >
                {isTrivia ? "Start game" : "Start tournament"}
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={busy}
              onPress={() =>
                ask(
                  "Cancel this game?",
                  "Any tables are released and their QR codes return to normal.",
                  "Cancel game",
                  () => void act(() => cancelGame(token, view.id)),
                  true,
                )
              }
            >
              Cancel game
            </Button>
          </View>
        )}

        {isTrivia && <TriviaHost view={view} canRun={canRun} onView={setView} />}

        {!isTrivia && rounds.length > 0 && (
          <View style={styles.stack}>
            <Text style={styles.heading}>Bracket</Text>
            {missed.length > 0 && (
              <Card>
                <Text style={styles.title}>Call them over</Text>
                <Text style={styles.muted}>No alerts on for {missed.join(" and ")}.</Text>
              </Card>
            )}
            {canRun && view.status === "running" && (
              <Text style={styles.muted}>
                Tap a player to record them as the winner.
              </Text>
            )}
            {rounds.map((round, i) => (
              <View key={i} style={styles.stack}>
                <Text style={styles.round}>
                  {view.format === "single_elim"
                    ? roundName(i + 1, view.rounds)
                    : `Round ${i + 1}`}
                </Text>
                {round.map((m) => (
                  <Card key={`${m.round}.${m.position}`} padded={false}>
                    {[m.a, m.b].map((pid, k) => {
                      const won = pid !== null && m.winner === pid;
                      const series = m.bestOf > 1;
                      const pickable =
                        canRun &&
                        !!pid &&
                        canPick(m) &&
                        (view.status === "running" ||
                          view.status === "completed") &&
                        !(series && m.winner);
                      const label = pid
                        ? name(pid)
                        : m.status === "bye"
                          ? "Bye"
                          : "To be decided";
                      return (
                        <Pressable
                          key={k}
                          disabled={!pickable || busy}
                          accessibilityRole={pickable ? "button" : undefined}
                          accessibilityLabel={
                            pickable
                              ? series
                                ? `${label} wins a frame`
                                : `${label} wins`
                              : undefined
                          }
                          onPress={() =>
                            pid &&
                            (series
                              ? frame(m, k === 0 ? "a" : "b")
                              : record(m, pid))
                          }
                          style={[
                            styles.player,
                            k === 0 && styles.playerDivider,
                            won && styles.playerWon,
                          ]}
                        >
                          <Text
                            style={[
                              styles.title,
                              !pid && styles.muted,
                              won && { fontWeight: "700" },
                            ]}
                            numberOfLines={1}
                          >
                            {label}
                          </Text>
                          <View style={styles.row}>
                            {series && !!pid && (
                              <Text
                                style={[
                                  styles.title,
                                  won && { fontWeight: "700" },
                                ]}
                              >
                                {k === 0 ? m.aScore : m.bScore}
                              </Text>
                            )}
                            {won && (
                              <Ionicons
                                name="trophy"
                                size={16}
                                color={colors.primary}
                              />
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                    {!!m.votes && m.votes.a + m.votes.b > 0 && (
                      <View style={[styles.player, styles.seriesFoot]}>
                        <Text style={styles.muted}>
                          Predictions {m.votes.a} - {m.votes.b}
                        </Text>
                      </View>
                    )}
                    {canRun && view.status === "running" && !!m.a && !!m.b && !m.winner && m.status !== "bye" && (
                      <Button
                        variant="ghost"
                        icon={<Ionicons name="flash" size={16} color={colors.primary} />}
                        onPress={() => showVersus(m)}
                      >
                        Show VS
                      </Button>
                    )}
                    {m.bestOf > 1 && m.status !== "bye" && (
                      <View style={[styles.player, styles.seriesFoot]}>
                        <Text style={styles.muted}>
                          {bestOfLabel(m.bestOf)}
                        </Text>
                        {canRun && (m.series.length > 0 || !!m.winner) && (
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => undo(m)}
                          >
                            <Text style={styles.link}>Undo last frame</Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </Card>
                ))}
              </View>
            ))}
          </View>
        )}

        <CelebrationOverlay card={view.celebration} />
        {canRun && !isTrivia && view.status !== "completed" && view.status !== "cancelled" && (
          <PredictionSettings token={token} view={view} onView={setView} />
        )}
        {!!view.guessers?.length && (
          <Card>
            <Text style={styles.title}>Best guessers</Text>
            {view.guessers.map((g, i) => (
              <View key={g.username} style={styles.row}>
                <Text style={styles.muted}>
                  {i + 1}. {g.name}
                </Text>
                <Text style={styles.muted}>
                  {g.correct} of {g.total}
                </Text>
              </View>
            ))}
          </Card>
        )}
        <VersusOverlay
          card={view.versus}
          onEnd={canRun ? async () => setView(await hideGameVersus(token, view.id)) : undefined}
        />

        {view.standings.length > 0 && view.format === "round_robin" && (
          <View style={styles.stack}>
            <Text style={styles.heading}>Standings</Text>
            {view.standings.map((s) => (
              <Card key={s.playerId}>
                <View style={styles.row}>
                  <Text style={styles.title}>
                    {s.placement}. {name(s.playerId)}
                  </Text>
                  <Text style={styles.muted}>
                    {s.wins}W {s.losses}L
                    {view.matches.some((m) => m.bestOf > 1)
                      ? ` · ${s.framesFor}-${s.framesAgainst} frames`
                      : ""}{" "}
                    · {s.points} pts
                  </Text>
                </View>
              </Card>
            ))}
          </View>
        )}

        {view.config.qualification && (
          <View style={styles.stack}>
            <Text style={styles.heading}>Invited players</Text>
            <Text style={styles.muted}>
              {qualificationLabel(view.config.qualification)}
            </Text>
            {canRun && beforeStart && (
              <View style={styles.row}>
                <Button
                  variant="outline"
                  disabled={busy}
                  onPress={async () => {
                    try {
                      setQualifiers(
                        await previewGameQualifiers(token!, view.id),
                      );
                    } catch (e) {
                      appAlert(
                        "Could not check",
                        e instanceof Error ? e.message : undefined,
                      );
                    }
                  }}
                >
                  Who qualifies
                </Button>
                <Button
                  disabled={busy}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      const out = await fillGameQualifiers(token!, view.id);
                      setQualifiers(out);
                      if (out.game) setView(out.game);
                    } catch (e) {
                      appAlert(
                        "Could not invite",
                        e instanceof Error ? e.message : undefined,
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Invite qualifiers
                </Button>
              </View>
            )}
            {qualifiers && (
              <Card>
                {qualifiers.added.map((r) => (
                  <Text key={`a-${r.playerId}`} style={styles.muted}>
                    {r.name} from {r.fromGameName}, to be invited
                  </Text>
                ))}
                {qualifiers.already.map((r) => (
                  <Text key={`i-${r.playerId}`} style={styles.muted}>
                    {r.name} is in, from {r.fromGameName}
                  </Text>
                ))}
                {qualifiers.removed.map((r) => (
                  <Text key={`r-${r.playerId}`} style={styles.muted}>
                    {r.name} was taken out and stays out
                  </Text>
                ))}
                {qualifiers.full.map((r) => (
                  <Text key={`f-${r.playerId}`} style={styles.muted}>
                    {r.name} qualified, but the game is full
                  </Text>
                ))}
                {qualifiers.added.length +
                  qualifiers.already.length +
                  qualifiers.removed.length +
                  qualifiers.full.length ===
                  0 && (
                  <Text style={styles.muted}>
                    No finished games match the rule yet.
                  </Text>
                )}
              </Card>
            )}
          </View>
        )}

        {view.paymentSummary && (
          <Card>
            <Text style={styles.title}>
              Entry fee {formatMoney(view.paymentSummary.feeMinor, view.paymentSummary.currency)} each
            </Text>
            <Text style={styles.muted}>
              {formatMoney(view.paymentSummary.collectedMinor, view.paymentSummary.currency)} collected ·{" "}
              {view.paymentSummary.paid} paid · {view.paymentSummary.pending} due · {view.paymentSummary.waived} waived
            </Text>
          </Card>
        )}

        {view.paymentSummary && view.refunds && view.refunds.length > 0 && (
          <View style={styles.stack}>
            <Text style={styles.heading}>Refunds</Text>
            <Text style={styles.muted}>
              Give the money back yourself (this system does not move money), then mark it refunded here.
            </Text>
            {view.refunds.map((r) => (
              <Card key={r.playerId}>
                <View style={styles.row}>
                  <View style={styles.grow}>
                    <Text style={styles.title}>{r.name}</Text>
                    <Text style={styles.muted}>
                      {r.status === "refunded"
                        ? `Refunded ${formatMoney(r.refundedMinor ?? 0, view.paymentSummary!.currency)}`
                        : `Owed ${formatMoney(r.paidMinor ?? 0, view.paymentSummary!.currency)}`}
                      {r.method ? ` · paid by ${METHOD_LABEL[r.method]}` : ""}
                    </Text>
                  </View>
                  {canRun && r.status === "refund_due" && (
                    <Button
                      disabled={busy}
                      onPress={() => void act(() => setEntryPayment(token, view.id, r.playerId, { status: "refunded" }))}
                    >
                      Mark refunded
                    </Button>
                  )}
                </View>
              </Card>
            ))}
          </View>
        )}

        <View style={styles.stack}>
          <Text style={styles.heading}>
            Players ({view.entrantCount}
            {view.maxPlayers ? ` of ${view.maxPlayers}` : ""})
          </Text>
          {view.entrants.length > 6 && (
            <TextInput
              value={filter}
              onChangeText={setFilter}
              placeholder="Search players"
              placeholderTextColor={colors.mutedForeground}
              style={styles.search}
              accessibilityLabel="Search players"
            />
          )}
          {entrants.length === 0 ? (
            <Card>
              <Text style={styles.muted}>
                {view.entrantCount === 0
                  ? "Nobody has registered yet. Players scan the QR code on a tournament table."
                  : "No player matches that search."}
              </Text>
            </Card>
          ) : (
            entrants.map((p) => (
              <Card key={p.id}>
                <View style={styles.row}>
                  <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                    {p.seed ? `#${p.seed}  ` : ""}
                    {p.name}{" "}
                    <Text style={styles.muted}>
                      {p.isGuest ? "Guest" : `@${p.username}`}
                      {p.qualifiedFromGameId ? " · qualified" : ""}
                    </Text>
                  </Text>
                  {canRun && beforeStart && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${p.name}`}
                      hitSlop={10}
                      onPress={() =>
                        ask(
                          "Remove this player?",
                          `${p.name} will be taken off the entry list.`,
                          "Remove",
                          () =>
                            void act(() =>
                              removeGameEntrant(token, view.id, p.id),
                            ),
                          true,
                        )
                      }
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={colors.destructive}
                      />
                    </Pressable>
                  )}
                </View>
                {p.payment && p.payment.status !== "none" && (
                  <View style={styles.row}>
                    <Text style={[styles.muted, styles.grow]}>
                      {PAYMENT_STATUS_LABEL[p.payment.status]}
                      {p.payment.method ? ` · ${METHOD_LABEL[p.payment.method]}` : ""}
                    </Text>
                    {canRun && p.payment.status === "pending" && (
                      <>
                        <Button
                          disabled={busy}
                          onPress={() =>
                            void act(() => setEntryPayment(token, view.id, p.id, { status: "paid" }))
                          }
                        >
                          Mark paid
                        </Button>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onPress={() =>
                            void act(() => setEntryPayment(token, view.id, p.id, { status: "waived" }))
                          }
                        >
                          Waive
                        </Button>
                      </>
                    )}
                    {canRun && p.payment.status !== "pending" && (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onPress={() =>
                          void act(() => setEntryPayment(token, view.id, p.id, { status: "pending" }))
                        }
                      >
                        Undo
                      </Button>
                    )}
                  </View>
                )}
              </Card>
            ))
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    grow: { flex: 1 },
    heading: {
      fontSize: typography.body,
      color: colors.foreground,
      fontWeight: "700",
    },
    round: {
      fontSize: typography.small,
      color: colors.mutedForeground,
      textTransform: "uppercase",
      fontWeight: "700",
    },
    title: {
      fontSize: typography.body,
      color: colors.foreground,
      flexShrink: 1,
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    player: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      minHeight: 44,
    },
    playerDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
    playerWon: { backgroundColor: colors.secondary },
    seriesFoot: {
      borderTopWidth: 1,
      borderTopColor: colors.border,
      minHeight: 36,
      paddingVertical: spacing.sm,
    },
    link: {
      fontSize: typography.small,
      color: colors.primary,
      textDecorationLine: "underline",
    },
    search: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
  }),
);
