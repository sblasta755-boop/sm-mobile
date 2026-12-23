import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { getSiteStatus, markSiteBack } from "@/api/client";
import { outBannerText, type SiteOut } from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const REFRESH_MS = 20000;

/** Shown while the owner is out on a delivery: when they should be back, and an "I am back" button that ends it
 * early. Asks about each site it is given and refreshes with the board. */
export function OutBanner({ token, sites }: { token: string; sites: { id: string; name: string }[] }) {
  useThemeVersion();
  const [rows, setRows] = useState<{ site: { id: string; name: string }; out: SiteOut }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const key = sites.map((s) => s.id).join(",");

  const load = useCallback(() => {
    void Promise.all(
      sites.slice(0, 10).map((site) =>
        getSiteStatus(token, site.id)
          .then((r) => (r.out ? { site, out: r.out } : null))
          .catch(() => null),
      ),
    ).then((all) => setRows(all.filter((r): r is NonNullable<typeof r> => r !== null)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, key]);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const back = async (siteId: string) => {
    if (busy) return;
    setBusy(siteId);
    try {
      await markSiteBack(token, siteId);
      load();
    } catch (e) {
      appAlert("Could not update", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (rows.length === 0) return null;
  return (
    <View style={styles.stack}>
      {rows.map(({ site, out }) => (
        <View key={site.id} style={styles.card} accessibilityRole="alert">
          <Text style={styles.text}>{outBannerText(out, sites.length > 1 ? site.name : "")}</Text>
          <Button loading={busy === site.id} disabled={busy !== null} onPress={() => void back(site.id)}>
            I am back
          </Button>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.warning, backgroundColor: colors.card },
    text: { fontSize: typography.body, color: colors.foreground },
  }),
);
