import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path } from "react-native-svg";
import { STATUS_LABEL, type CarWashStatus } from "@/domain/carWash";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

export const payLabel = (method: string | null) => (method === "eft" ? "EFT" : method === "cash" ? "Cash" : "Card");

/** A side view of a car, the same drawing as on the web. */
export function CarArt({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size / 2} viewBox="0 0 120 60">
      <Path
        fill={color}
        d="M10 42c-3 0-4-2-4-5v-6c0-3 2-5 6-6l14-3 13-11c3-2 6-3 10-3h24c4 0 8 2 11 4l12 11 12 3c4 1 6 3 6 7v5c0 3-2 4-5 4h-7a11 11 0 0 0-22 0H43a11 11 0 0 0-22 0H10Z"
      />
      <Circle cx={32} cy={43} r={8} fill={color} />
      <Circle cx={91} cy={43} r={8} fill={color} />
    </Svg>
  );
}

/** The number plate, drawn like one so it can be picked out at a glance. */
export function Plate({ plate, small }: { plate: string; small?: boolean }) {
  useThemeVersion();
  return (
    <View style={[styles.plate, small && styles.plateSmall]}>
      <Text style={[styles.plateText, small && styles.plateTextSmall]} numberOfLines={1}>
        {plate || "NO PLATE"}
      </Text>
    </View>
  );
}

export const statusColor = (status: CarWashStatus) =>
  status === "queued" ? "#f59e0b" : status === "washing" ? "#0ea5e9" : status === "done" ? "#10b981" : colors.mutedForeground;

export function StatusPill({ status }: { status: CarWashStatus }) {
  useThemeVersion();
  const tone = statusColor(status);
  return (
    <View style={[styles.pill, { borderColor: tone }]}>
      <Text style={[styles.pillText, { color: tone }]}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

const STEPS: CarWashStatus[] = ["queued", "washing", "done", "collected"];

/** Where the car is, from waiting to handed over, with each stage named. */
export function StepTrack({ status }: { status: CarWashStatus }) {
  useThemeVersion();
  const at = STEPS.indexOf(status);
  return (
    <View style={styles.track} accessible accessibilityLabel={`Progress: ${STATUS_LABEL[status]}`}>
      {STEPS.map((step, i) => (
        // Earlier steps stack above later ones, so the next step's line runs under this dot.
        <View key={step} style={[styles.step, { zIndex: STEPS.length - i }]}>
          {i > 0 ? <View style={[styles.line, i <= at && styles.lineOn]} /> : null}
          <View style={[styles.dot, i <= at && styles.dotOn, i < at && styles.dotPast]}>
            {i < at ? <Ionicons name="checkmark" size={12} color={colors.primaryForeground} /> : null}
            {i === at ? <View style={styles.core} /> : null}
          </View>
          <Text style={[styles.stepText, i === at && styles.stepTextOn]}>{STATUS_LABEL[step]}</Text>
        </View>
      ))}
    </View>
  );
}

/** The banner at the top of a tab: one big figure, a line under it, and what to do next. */
export function Hero({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  useThemeVersion();
  return (
    <View style={styles.hero}>
      <LinearGradient
        colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.28)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.heroArt} pointerEvents="none">
        <CarArt size={160} color="rgba(255,255,255,0.18)" />
      </View>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={styles.heroValue}>{value}</Text>
      {children}
    </View>
  );
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  useThemeVersion();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyArt}>
        <CarArt size={56} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <View style={styles.stars} accessible accessibilityLabel={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons key={n} name={n <= value ? "star" : "star-outline"} size={13} color={n <= value ? "#f59e0b" : colors.mutedForeground} />
      ))}
    </View>
  );
}

export function FilterChip({ label, count, on, onPress }: { label: string; count: number; on: boolean; onPress: () => void }) {
  useThemeVersion();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>
        {label} {count}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    plate: { alignSelf: "flex-start", maxWidth: "100%", backgroundColor: "#fcd34d", borderWidth: 2, borderColor: "#0f172a", borderRadius: 7, paddingHorizontal: 10, paddingVertical: 3 },
    plateSmall: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5 },
    plateText: { color: "#0f172a", fontSize: typography.body, fontWeight: "800", letterSpacing: 2 },
    plateTextSmall: { fontSize: typography.small },
    pill: { borderWidth: 1, borderRadius: radius.round, paddingHorizontal: 10, paddingVertical: 3 },
    pillText: { fontSize: typography.tiny, fontWeight: "700" },
    track: { flexDirection: "row" },
    step: { flex: 1, alignItems: "center", gap: 4 },
    // Runs from the middle of the step before to the middle of this one, under both dots.
    line: { position: "absolute", top: 9, right: "50%", width: "100%", height: 2, backgroundColor: colors.muted },
    lineOn: { backgroundColor: colors.primary },
    dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.muted, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
    dotOn: { borderColor: colors.primary },
    dotPast: { backgroundColor: colors.primary },
    core: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
    stepText: { fontSize: typography.tiny, color: colors.mutedForeground },
    stepTextOn: { color: colors.foreground, fontWeight: "700" },
    hero: { overflow: "hidden", borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.primary },
    heroArt: { position: "absolute", right: -14, top: 8 },
    heroLabel: { fontSize: typography.tiny, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.primaryForeground, opacity: 0.85 },
    heroValue: { fontSize: 34, fontWeight: "800", color: colors.primaryForeground },
    empty: { alignItems: "center", gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border },
    emptyArt: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
    emptyTitle: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    emptyText: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
    stars: { flexDirection: "row", gap: 2 },
    chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: radius.round, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
