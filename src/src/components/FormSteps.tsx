import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { clampStep } from "@/domain/formSteps";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

export interface FormStep {
  key: string;
  title: string;
  /** One line under the step's name saying what it is for. */
  blurb?: string;
  /** Why the person cannot go on yet (shown above Next), or empty when they can. */
  blocked?: string | null;
  content: ReactNode;
}

/**
 * A long form as a few short steps on one screen: a progress bar, the current step, and Back / Next with the real
 * action on the last step. A step whose `blocked` is set cannot be passed. All field state stays in the caller, so
 * going back never loses what was typed. Back on the first step leaves the form (to `backTo`).
 */
export function FormSteps({
  title,
  backTo,
  steps,
  submitLabel,
  saving = false,
  onSubmit,
}: {
  title: string;
  backTo: string;
  steps: FormStep[];
  submitLabel: string;
  saving?: boolean;
  onSubmit: () => void;
}) {
  useThemeVersion();
  const [index, setIndex] = useState(0);
  const at = clampStep(index, steps.length);
  const step = steps[at];
  const last = at === steps.length - 1;
  const blocked = step.blocked || null;

  return (
    <Screen
      title={title}
      backTo={backTo}
      footer={
        <View style={styles.footer}>
          {blocked ? <Text style={styles.blocked}>{blocked}</Text> : null}
          <View style={styles.row}>
            {at > 0 && (
              <View style={styles.grow}>
                <Button variant="outline" onPress={() => setIndex(clampStep(at - 1, steps.length))}>
                  Back
                </Button>
              </View>
            )}
            <View style={styles.grow}>
              {last ? (
                <Button disabled={Boolean(blocked) || saving} loading={saving} onPress={onSubmit}>
                  {submitLabel}
                </Button>
              ) : (
                <Button disabled={Boolean(blocked)} onPress={() => setIndex(clampStep(at + 1, steps.length))}>
                  Next
                </Button>
              )}
            </View>
          </View>
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={styles.bars} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: steps.length, now: at + 1 }}>
          {steps.map((s, i) => (
            <View key={s.key} style={[styles.bar, i <= at && styles.barOn]} />
          ))}
        </View>
        <View style={styles.head}>
          <Text style={styles.muted}>
            Step {at + 1} of {steps.length}
          </Text>
          <Text style={styles.title}>{step.title}</Text>
          {step.blurb ? <Text style={styles.muted}>{step.blurb}</Text> : null}
        </View>
        <View style={styles.stack}>{step.content}</View>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.lg },
    bars: { flexDirection: "row", gap: spacing.xs },
    bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.muted },
    barOn: { backgroundColor: colors.primary },
    head: { gap: 2 },
    title: { fontSize: typography.body + 2, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    footer: { gap: spacing.sm },
    blocked: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
    row: { flexDirection: "row", gap: spacing.sm },
    grow: { flex: 1 },
  }),
);
