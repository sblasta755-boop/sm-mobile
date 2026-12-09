import { useEffect, useState } from "react";
import { ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { getGameBanner, fileUrl, setGameBanner, uploadImage, type BannerConfig } from "@/api/client";
import {
  BANNER_PRESETS,
  bannerDraftProblem,
  bannerFromDraft,
  draftFromBanner,
  emptyBannerDraft,
  imageShade,
  prefersLightText,
  type BannerChoice,
  type BannerDraft,
} from "@/domain/banner";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const CHOICES: { key: BannerChoice; label: string; hint: string }[] = [
  { key: "default", label: "Organisation default", hint: "Same banner as your other games" },
  { key: "theme", label: "Theme colours", hint: "Your brand colours" },
  { key: "color", label: "One colour", hint: "Pick any colour" },
  { key: "image", label: "Image", hint: "A picture for this game" },
];

/**
 * The banner behind a game's page: follow the organisation's, the theme colours, one colour, or a picture.
 * ``scope`` "org" is the organisation's own default, so it has no "follow the organisation" choice.
 */
export function BannerFields({
  value,
  onChange,
  scope,
  preview,
}: {
  value: BannerDraft;
  onChange: (next: BannerDraft) => void;
  scope: "game" | "org";
  preview?: string;
}) {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [busy, setBusy] = useState(false);
  const [orgBanner, setOrgBanner] = useState<BannerConfig | null>(null);
  const set = (part: Partial<BannerDraft>) => onChange({ ...value, ...part });
  const choices = scope === "org" ? CHOICES.filter((c) => c.key !== "default") : CHOICES;
  const choice = scope === "org" && value.choice === "default" ? "theme" : value.choice;

  useEffect(() => {
    if (scope !== "game" || !token) return;
    getGameBanner(token).then((r) => setOrgBanner(r.banner)).catch(() => undefined);
  }, [scope, token]);

  const pick = async () => {
    if (!token || busy) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      const image = await uploadImage(token, asset.uri, asset.fileName ?? "banner.jpg", asset.mimeType ?? "image/jpeg");
      set({ choice: "image", image });
    } catch (e) {
      appAlert("Could not upload the image", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const shown = choice === "default" ? orgBanner : bannerFromDraft({ ...value, choice });
  const custom = shown && shown.mode !== "theme" ? shown : null;
  const light = custom?.mode === "color" && custom.color ? prefersLightText(custom.color) : true;
  const textColor = custom ? (light ? "#ffffff" : "#111827") : colors.primaryForeground;
  const sample = (
    <View style={styles.previewInner}>
      <Text style={[styles.previewKicker, { color: textColor }]}>Tournament</Text>
      <Text style={[styles.previewTitle, { color: textColor }]}>{preview || "Your game name"}</Text>
    </View>
  );

  return (
    <View style={styles.stack}>
      {custom?.mode === "image" && custom.image ? (
        <ImageBackground
          source={{ uri: fileUrl(custom.image) }}
          style={styles.preview}
          imageStyle={{ borderRadius: radius.xl }}
          accessibilityLabel="Banner preview"
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: imageShade(custom.darken ?? 35), borderRadius: radius.xl }]} />
          {sample}
        </ImageBackground>
      ) : (
        <View
          style={[styles.preview, { backgroundColor: custom?.mode === "color" && custom.color ? custom.color : colors.primary }]}
          accessibilityLabel="Banner preview"
        >
          {sample}
        </View>
      )}

      <View style={styles.stack}>
        {choices.map((c) => (
          <Pressable
            key={c.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: choice === c.key }}
            onPress={() => set({ choice: c.key })}
            style={[styles.choice, choice === c.key && styles.choiceOn]}
          >
            <Text style={styles.title}>{c.label}</Text>
            <Text style={styles.muted}>{c.hint}</Text>
          </Pressable>
        ))}
      </View>

      {choice === "color" && (
        <View style={styles.box}>
          <Text style={styles.label}>Colour</Text>
          <View style={styles.swatches}>
            {BANNER_PRESETS.map((hex) => (
              <Pressable
                key={hex}
                accessibilityRole="button"
                accessibilityLabel={`Use ${hex}`}
                onPress={() => set({ color: hex })}
                style={[styles.swatch, { backgroundColor: hex }, value.color.toLowerCase() === hex && styles.swatchOn]}
              />
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use the brand colour"
              onPress={() => set({ color: colors.primary })}
              style={[styles.swatch, { backgroundColor: colors.primary }]}
            />
          </View>
          <TextInput
            value={value.color}
            onChangeText={(color) => set({ color })}
            maxLength={7}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Colour code"
            style={styles.input}
          />
        </View>
      )}

      {choice === "image" && (
        <View style={styles.box}>
          <Button variant="outline" disabled={busy} onPress={() => void pick()}>
            {busy ? "Uploading..." : value.image ? "Change image" : "Upload an image"}
          </Button>
          <Text style={styles.label}>Darken the picture ({value.darken}%)</Text>
          <View style={styles.swatches}>
            {[0, 20, 35, 50, 65].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="button"
                onPress={() => set({ darken: n })}
                style={[styles.chip, value.darken === n && styles.chipOn]}
              >
                <Text style={[styles.chipText, value.darken === n && styles.chipTextOn]}>{n}%</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>A darker picture keeps the white text easy to read.</Text>
        </View>
      )}
    </View>
  );
}

/** The organisation's default banner: every game page uses it unless that game sets its own. */
export function BannerSettings() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [draft, setDraft] = useState<BannerDraft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    getGameBanner(token)
      .then((r) => setDraft(r.banner ? draftFromBanner(r.banner) : { ...emptyBannerDraft(), choice: "theme" }))
      .catch((e) => appAlert("Could not load the banner", e instanceof Error ? e.message : undefined));
  }, [token]);

  if (!draft) return <Text style={styles.muted}>Loading...</Text>;
  const problem = bannerDraftProblem(draft);
  const save = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await setGameBanner(token, bannerFromDraft(draft));
      appAlert("Banner saved");
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={styles.stack}>
      <Text style={styles.muted}>
        The banner at the top of every game page, the table QR page and the player area. A game can set its own.
      </Text>
      <BannerFields value={draft} onChange={setDraft} scope="org" />
      {problem ? <Text style={styles.muted}>{problem}</Text> : null}
      <Button disabled={saving || Boolean(problem)} onPress={() => void save()}>
        {saving ? "Saving..." : "Save banner"}
      </Button>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    preview: { borderRadius: radius.xl, overflow: "hidden", minHeight: 110, justifyContent: "flex-end" },
    previewInner: { padding: spacing.lg, gap: 2 },
    previewKicker: { fontSize: typography.small, fontWeight: "600", opacity: 0.9 },
    previewTitle: { fontSize: typography.title, fontWeight: "800" },
    choice: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.card, padding: spacing.md },
    choiceOn: { borderColor: colors.primary, backgroundColor: colors.card },
    box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
    title: { fontSize: typography.body, color: colors.foreground, fontWeight: "700" },
    label: { fontSize: typography.small, color: colors.mutedForeground, fontWeight: "700" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    swatches: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: "transparent" },
    swatchOn: { borderColor: colors.foreground },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      color: colors.foreground,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      width: 140,
    },
    chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.body, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
