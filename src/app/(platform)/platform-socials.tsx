import { useCallback, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { useSmartClean } from "@/features/store";
import { getSocialLinks, setSocialLinks } from "@/api/client";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Keys mirror NETWORKS in the backend's services/social_links.py. */
const NETWORKS = [
  { key: "facebook", label: "Facebook", icon: "logo-facebook", example: "facebook.com/yourpage" },
  { key: "instagram", label: "Instagram", icon: "logo-instagram", example: "instagram.com/yourname" },
  { key: "linkedin", label: "LinkedIn", icon: "logo-linkedin", example: "linkedin.com/company/yourname" },
  { key: "x", label: "X", icon: "logo-x", example: "x.com/yourname" },
  { key: "tiktok", label: "TikTok", icon: "logo-tiktok", example: "tiktok.com/@yourname" },
  { key: "youtube", label: "YouTube", icon: "logo-youtube", example: "youtube.com/@yourname" },
  { key: "whatsapp", label: "WhatsApp", icon: "logo-whatsapp", example: "wa.me/27820000000" },
] as const;

/** The social media links shown on the public landing pages. */
export default function PlatformSocials() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { state } = useSmartClean();
  const [links, setLinks] = useState<Record<string, string> | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setLinks((await getSocialLinks()).links);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save() {
    if (!state.accessToken || !links) return;
    try {
      setLinks((await setSocialLinks(state.accessToken, links)).links);
      appAlert("Saved", "The landing page now shows these links.");
    } catch (error) {
      appAlert("Could not save the links", error instanceof Error ? error.message : "Try again.");
    }
  }

  return (
    <Screen
      title="Social media"
      backTo="/platform-dashboard"
      footer={
        links ? (
          <View style={styles.footer}>
            <Button onPress={save}>Save links</Button>
          </View>
        ) : undefined
      }
    >
      <View style={styles.body}>
        <Text style={styles.muted}>
          These appear in the footer of the landing page. Leave a box empty to hide that network.
        </Text>

        {failed && !links ? (
          <>
            <Text style={styles.error}>Could not load the links.</Text>
            <Button variant="outline" onPress={load}>
              Try again
            </Button>
          </>
        ) : links === null ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : (
          NETWORKS.map((network) => (
            <View key={network.key} style={styles.row}>
              <View style={styles.tile}>
                <Ionicons name={network.icon} size={20} color={colors.primary} />
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>{network.label}</Text>
                <TextInput
                  value={links[network.key] ?? ""}
                  onChangeText={(value) => setLinks((current) => ({ ...current, [network.key]: value }))}
                  placeholder={network.example}
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  maxLength={300}
                  accessibilityLabel={`${network.label} link`}
                  style={styles.input}
                />
              </View>
            </View>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    body: { gap: spacing.md },
    footer: { padding: spacing.md },
    muted: { color: colors.mutedForeground, fontSize: typography.body },
    error: { color: colors.destructive, fontSize: typography.body },
    row: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
    tile: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    field: { flex: 1, gap: spacing.xs },
    label: { color: colors.foreground, fontSize: typography.tiny, fontWeight: "700" },
    input: {
      minHeight: 44,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: spacing.md,
      color: colors.foreground,
      fontSize: typography.body,
    },
  }),
);
