import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { QuestionEditor } from "@/components/QuestionEditor";
import {
  importTriviaSet,
  listQuestionSets,
  saveTriviaSet,
  setTriviaQuestions,
  triviaHost,
  type GameView,
  type QuestionSet,
  type TriviaExtra,
  type TriviaQuestionInput,
} from "@/api/client";
import { HOST_STEP_LABEL, firstProblem, nextHostStep } from "@/domain/trivia";
import { useSmartClean } from "@/features/store";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const toInput = (extra: TriviaExtra): TriviaQuestionInput[] =>
  extra.questions.map((q) => ({
    text: q.text,
    options: q.options,
    correctIndex: q.correctIndex ?? 0,
    points: q.points,
    timeLimitS: q.timeLimitS,
  }));

/** The host's side of a trivia game: write or import the questions, then run it question by question. */
export function TriviaHost({ view, canRun, onView }: { view: GameView; canRun: boolean; onView: (v: GameView) => void }) {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const extra = view.extra;
  const before = ["draft", "registration", "closed"].includes(view.status);
  const [draft, setDraft] = useState<TriviaQuestionInput[]>(extra ? toInput(extra) : []);
  const [dirty, setDirty] = useState(false);
  const [sets, setSets] = useState<QuestionSet[]>([]);
  const [busy, setBusy] = useState(false);

  const saved = extra?.questions.length ?? 0;
  useEffect(() => {
    if (!dirty && extra) setDraft(toInput(extra));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, view.status]);

  useEffect(() => {
    if (!token || !canRun || !before) return;
    listQuestionSets(token, { siteId: view.siteId })
      .then(setSets)
      .catch(() => setSets([]));
  }, [token, canRun, before, view.siteId]);

  if (!extra || !token) return null;

  const run = async (fn: () => Promise<GameView>) => {
    setBusy(true);
    try {
      onView(await fn());
    } catch (e) {
      appAlert("Something went wrong", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const problem = firstProblem(draft);
    if (problem) {
      appAlert("Check the questions", problem);
      return;
    }
    void run(async () => {
      const next = await setTriviaQuestions(token, view.id, draft);
      setDirty(false);
      return next;
    });
  };

  const importSet = (set: QuestionSet, replace: boolean) =>
    void run(async () => {
      const next = await importTriviaSet(token, view.id, set.id, replace);
      setDirty(false);
      setDraft(next.extra ? toInput(next.extra) : []);
      return next;
    });

  const askImport = (set: QuestionSet) => {
    if (draft.length === 0) return importSet(set, true);
    appAlert(`Import "${set.name}"?`, `Add its ${set.count} questions to your ${draft.length}, or replace yours?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Add", onPress: () => importSet(set, false) },
      { text: "Replace", style: "destructive", onPress: () => importSet(set, true) },
    ]);
  };

  const saveAsSet = () =>
    void saveTriviaSet(token, view.id, { name: view.name, siteOnly: true })
      .then(() => appAlert("Saved", "Find it under Questions."))
      .catch((e) => appAlert("Could not save", e instanceof Error ? e.message : undefined));

  const step = nextHostStep(extra);
  const cur = extra.current;
  const doStep = () => {
    if (step !== "finish") return void run(() => triviaHost(token, view.id, step));
    appAlert("Finish the game?", "Scores are final and go onto the leaderboard.", [
      { text: "Not now", style: "cancel" },
      { text: "Finish", onPress: () => void run(() => triviaHost(token, view.id, "finish")) },
    ]);
  };

  return (
    <View style={styles.stack}>
      {before && (
        <View style={styles.stack}>
          <Text style={styles.heading}>Questions ({draft.length})</Text>
          {canRun && sets.length > 0 && (
            <View style={styles.chips}>
              {sets.map((s) => (
                <Button key={s.id} variant="outline" onPress={() => askImport(s)}>
                  {`Import ${s.name} (${s.count})`}
                </Button>
              ))}
            </View>
          )}
          <QuestionEditor
            value={draft}
            disabled={!canRun}
            onChange={(next) => {
              setDraft(next);
              setDirty(true);
            }}
          />
          {canRun && (
            <View style={styles.stack}>
              <Button disabled={busy || !dirty} loading={busy} onPress={save}>
                Save questions
              </Button>
              {draft.length > 0 && !dirty && (
                <Button variant="outline" onPress={saveAsSet}>
                  Save as a question set
                </Button>
              )}
              {dirty && <Text style={styles.muted}>Unsaved changes</Text>}
            </View>
          )}
        </View>
      )}

      {view.status === "running" && (
        <View style={styles.stack}>
          {cur ? (
            <Card>
              <Text style={styles.muted}>
                Question {cur.position} of {extra.total} ·{" "}
                {cur.status === "open" ? "answers open" : cur.status === "closed" ? "answers closed" : "answer shown"} ·{" "}
                {cur.answered} of {view.entrantCount} answered
                {cur.status === "open" && cur.secondsLeft !== null ? ` · ${Math.ceil(cur.secondsLeft)}s left` : ""}
              </Text>
              <Text style={styles.question}>{cur.text}</Text>
              {cur.options.map((o, i) => (
                <View key={i} style={styles.option}>
                  <Text style={[styles.optionText, cur.correctIndex === i && cur.status === "revealed" && styles.right]}>
                    {"ABCDEF"[i]}. {o}
                    {cur.correctIndex === i && cur.status === "revealed" ? "  (correct)" : ""}
                  </Text>
                  <Text style={styles.muted}>{cur.counts?.[i] ?? 0}</Text>
                </View>
              ))}
            </Card>
          ) : (
            <Card>
              <Text style={styles.muted}>The game is running. Ask the first question when everyone is ready.</Text>
            </Card>
          )}
          {canRun && (
            <Button disabled={busy} loading={busy} onPress={doStep}>
              {HOST_STEP_LABEL[step]}
            </Button>
          )}
        </View>
      )}

      {(view.status === "running" || view.status === "completed") && (
        <View style={styles.stack}>
          <Text style={styles.heading}>Scores</Text>
          {extra.scoreboard.length === 0 ? (
            <Text style={styles.muted}>No scores yet.</Text>
          ) : (
            extra.scoreboard.map((r) => (
              <Card key={r.playerId}>
                <View style={styles.row}>
                  <Text style={styles.place}>{r.placement}</Text>
                  <Text style={[styles.title, styles.grow]} numberOfLines={1}>
                    {r.name} <Text style={styles.muted}>@{r.username}</Text>
                  </Text>
                  <Text style={styles.title}>{r.score}</Text>
                </View>
                <Text style={styles.muted}>
                  {r.correct}/{r.answered} right
                </Text>
              </Card>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    chips: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    heading: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    title: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    question: { fontSize: 20, fontWeight: "700", color: colors.foreground, marginVertical: spacing.sm },
    option: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
    optionText: { fontSize: typography.body, color: colors.foreground, flex: 1 },
    right: { color: colors.primary, fontWeight: "700" },
    place: { width: 28, fontWeight: "800", color: colors.primary },
  }),
);
