import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { getSiteDeliverySettings } from "@/api/client";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** One line under the tabs when today is a special day for the site: where the stall is and the hours, or that it is
 * not delivering. Nothing when today follows the usual week. */
export function TodayLine({ token, sites }: { token: string; sites: { id: string; name: string }[] }) {
  useThemeVersion();
  const [lines, setLines] = useState<string[]>([]);
  const key = sites.map((s) => s.id).join(",");
  useEffect(() => {
    let live = true;
    void Promise.all(
      sites.slice(0, 10).map((s) =>
        getSiteDeliverySettings(token, s.id)
          .then((r) => (r.today.special && r.today.line ? (sites.length > 1 ? `${s.name}: ` : "") + r.today.line : null))
          .catch(() => null),
      ),
    ).then((all) => live && setLines(all.filter((l): l is string => l !== null)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, key]);
  if (lines.length === 0) return null;
  return (
    <View style={styles.card} accessibilityRole="alert">
      {lines.map((l) => (
        <Text key={l} style={styles.text}>
          {l}
        </Text>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    text: { fontSize: typography.body, color: colors.foreground },
  }),
);
