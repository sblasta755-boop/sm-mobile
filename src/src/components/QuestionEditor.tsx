import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import type { TriviaQuestionInput } from "@/api/client";
import { blankQuestion, moveItem } from "@/domain/trivia";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const LETTERS = "ABCDEF";

/** Edits a list of trivia questions: text, 2 to 6 choices with the right one marked, points and seconds to answer. */
export function QuestionEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: TriviaQuestionInput[];
  onChange: (next: TriviaQuestionInput[]) => void;
  disabled?: boolean;
}) {
  useThemeVersion();
  const patch = (i: number, part: Partial<TriviaQuestionInput>) =>
    onChange(value.map((q, k) => (k === i ? { ...q, ...part } : q)));

  const removeOption = (i: number, o: number) => {
    const q = value[i];
    patch(i, {
      options: q.options.filter((_, k) => k !== o),
      correctIndex: q.correctIndex === o ? 0 : q.correctIndex > o ? q.correctIndex - 1 : q.correctIndex,
    });
  };

  const icon = (name: React.ComponentProps<typeof Ionicons>["name"], label: string, onPress: () => void, off = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} disabled={off} onPress={onPress} style={off ? styles.off : undefined}>
      <Ionicons name={name} size={20} color={colors.mutedForeground} />
    </Pressable>
  );

  return (
    <View style={styles.stack}>
      {value.length === 0 && (
        <Card>
          <Text style={styles.muted}>No questions yet. Add one below.</Text>
        </Card>
      )}
      {value.map((q, i) => (
        <Card key={i}>
          <View style={styles.row}>
            <View style={styles.num}>
              <Text style={styles.numText}>{i + 1}</Text>
            </View>
            <TextInput
              value={q.text}
              onChangeText={(text) => patch(i, { text })}
              editable={!disabled}
              multiline
              maxLength={300}
              placeholder="Question"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.input, styles.grow]}
              accessibilityLabel={`Question ${i + 1}`}
            />
          </View>
          {q.options.map((o, k) => (
            <View key={k} style={styles.row}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: q.correctIndex === k }}
                accessibilityLabel={`Choice ${LETTERS[k]} is correct`}
                disabled={disabled}
                onPress={() => patch(i, { correctIndex: k })}
              >
                <Ionicons
                  name={q.correctIndex === k ? "radio-button-on" : "radio-button-off"}
                  size={22}
                  color={q.correctIndex === k ? colors.primary : colors.mutedForeground}
                />
              </Pressable>
              <Text style={styles.letter}>{LETTERS[k]}</Text>
              <TextInput
                value={o}
                onChangeText={(text) => patch(i, { options: q.options.map((x, j) => (j === k ? text : x)) })}
                editable={!disabled}
                maxLength={120}
                style={[styles.input, styles.grow]}
                accessibilityLabel={`Choice ${LETTERS[k]} of question ${i + 1}`}
              />
              {!disabled && q.options.length > 2 && icon("close-circle-outline", `Remove choice ${LETTERS[k]}`, () => removeOption(i, k))}
            </View>
          ))}
          <View style={styles.row}>
            <View style={styles.small}>
              <Text style={styles.muted}>Points</Text>
              <TextInput
                value={String(q.points)}
                onChangeText={(v) => patch(i, { points: Number(v.replace(/[^0-9]/g, "")) || 0 })}
                keyboardType="number-pad"
                editable={!disabled}
                style={styles.input}
                accessibilityLabel={`Points for question ${i + 1}`}
              />
            </View>
            <View style={styles.small}>
              <Text style={styles.muted}>Seconds</Text>
              <TextInput
                value={String(q.timeLimitS)}
                onChangeText={(v) => patch(i, { timeLimitS: Number(v.replace(/[^0-9]/g, "")) || 5 })}
                keyboardType="number-pad"
                editable={!disabled}
                style={styles.input}
                accessibilityLabel={`Seconds to answer question ${i + 1}`}
              />
            </View>
            <View style={styles.grow} />
            {!disabled && (
              <>
                {q.options.length < 6 && icon("add-circle-outline", "Add a choice", () => patch(i, { options: [...q.options, ""] }))}
                {icon("arrow-up", `Move question ${i + 1} up`, () => onChange(moveItem(value, i, i - 1)), i === 0)}
                {icon("arrow-down", `Move question ${i + 1} down`, () => onChange(moveItem(value, i, i + 1)), i === value.length - 1)}
                {icon("trash-outline", `Remove question ${i + 1}`, () => onChange(value.filter((_, k) => k !== i)))}
              </>
            )}
          </View>
        </Card>
      ))}
      {!disabled && (
        <Button variant="outline" icon={<Ionicons name="add" size={18} color={colors.primary} />} onPress={() => onChange([...value, blankQuestion()])}>
          Add question
        </Button>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
    grow: { flex: 1 },
    off: { opacity: 0.3 },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    letter: { width: 14, fontWeight: "700", color: colors.mutedForeground },
    num: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center" },
    numText: { fontWeight: "700", color: colors.foreground },
    small: { width: 84, gap: 2 },
    input: {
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
