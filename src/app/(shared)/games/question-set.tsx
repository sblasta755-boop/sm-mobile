import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { FormSteps, type FormStep } from "@/components/FormSteps";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { QuestionEditor } from "@/components/QuestionEditor";
import {
  createQuestionSet,
  listQuestionSets,
  parseTriviaCsv,
  updateQuestionSet,
  type QuestionSet,
  type TriviaQuestionInput,
} from "@/api/client";
import { firstProblem } from "@/domain/trivia";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Create a question set, or with ?id= edit one. Questions can also be pasted in as CSV. */
export default function QuestionSetScreen() {
  useThemeVersion();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { state, currentUser } = useSmartClean();
  const token = state.accessToken;
  const sites = state.sites.filter((s) => currentUser?.role === "org_admin" || currentUser?.siteIds.includes(s.id));
  const [existing, setExisting] = useState<QuestionSet | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [siteId, setSiteId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<TriviaQuestionInput[]>([]);
  const [csv, setCsv] = useState("");
  const [showCsv, setShowCsv] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !id) return;
    listQuestionSets(token, { includeArchived: true })
      .then((all) => {
        const s = all.find((x) => x.id === id);
        if (!s) return;
        setExisting(s);
        setName(s.name);
        setCategory(s.category);
        setQuestions(s.questions);
      })
      .catch((e) => appAlert("Could not load the set", e instanceof Error ? e.message : undefined));
  }, [token, id]);

  const addCsv = async () => {
    if (!token) return;
    try {
      const out = await parseTriviaCsv(token, csv);
      setQuestions((q) => [...q, ...out.questions]);
      setCsv("");
      setShowCsv(false);
    } catch (e) {
      appAlert("Could not read that", e instanceof Error ? e.message : undefined);
    }
  };

  const save = async () => {
    if (!token) return;
    const problem = firstProblem(questions);
    if (problem) return appAlert("Check the questions", problem);
    setSaving(true);
    try {
      if (existing) await updateQuestionSet(token, existing.id, { name: name.trim(), category, questions });
      else await createQuestionSet(token, { name: name.trim(), category, siteId, questions });
      router.replace({ pathname: "/games", params: { tab: "questions" } } as never);
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const steps: FormStep[] = [
    {
      key: "details",
      title: "Details",
      blurb: "Name the set and say where it can be used.",
      blocked: name.trim() ? null : "Give the set a name",
      content: (
        <>
        <View style={styles.field}>
          <Text style={styles.label}>Name</Text>
          <TextInput value={name} onChangeText={setName} maxLength={120} style={styles.input} accessibilityLabel="Name" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Category (optional)</Text>
          <TextInput value={category} onChangeText={setCategory} maxLength={60} style={styles.input} accessibilityLabel="Category" />
        </View>
        {!existing && (
          <View style={styles.field}>
            <Text style={styles.label}>For</Text>
            <View style={styles.chips}>
              {[{ id: null, name: "Every site" }, ...sites].map((s) => (
                <Pressable
                  key={s.id ?? "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: siteId === s.id }}
                  onPress={() => setSiteId(s.id)}
                  style={[styles.chip, siteId === s.id && styles.chipOn]}
                >
                  <Text style={[styles.chipText, siteId === s.id && styles.chipTextOn]}>{s.name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        </>
      ),
    },
    {
      key: "questions",
      title: "Questions",
      blurb: "Write, paste or import the questions.",
      blocked: questions.length === 0 ? "Add at least one question" : null,
      content: (
        <>
        <QuestionEditor value={questions} onChange={setQuestions} />
        <Button variant="outline" onPress={() => setShowCsv((v) => !v)}>
          Paste CSV
        </Button>
        {showCsv && (
          <View style={styles.field}>
            <Text style={styles.muted}>
              First row: question, a, b, c, d, correct, and optionally points and time. Correct is a letter, a number or the answer text.
            </Text>
            <TextInput
              value={csv}
              onChangeText={setCsv}
              multiline
              style={[styles.input, styles.multi]}
              accessibilityLabel="CSV"
              placeholder={"question,a,b,c,correct\nCapital of France?,Paris,Rome,Oslo,A"}
              placeholderTextColor={colors.mutedForeground}
            />
            <Button disabled={!csv.trim()} onPress={addCsv}>
              Add questions
            </Button>
          </View>
        )}
        </>
      ),
    },
  ];

  return (
    <FormSteps
      title={existing ? "Edit question set" : "New question set"}
      backTo="/games"
      steps={steps}
      submitLabel="Save set"
      saving={saving}
      onSubmit={save}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    field: { gap: spacing.sm },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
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
    multi: { minHeight: 120, textAlignVertical: "top" },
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
