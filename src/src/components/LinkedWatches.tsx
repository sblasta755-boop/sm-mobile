import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { linkWatch, listWatches, removeWatch, type LinkedWatch } from "@/api/client";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** Link a Wear OS watch by typing the code it shows, and remove ones no longer used. Hidden where the
 * organisation does not use table service (the server refuses the list). */
export function LinkedWatches({ token }: { token: string }) {
  useThemeVersion();
  const [watches, setWatches] = useState<LinkedWatch[] | null>(null);
  const [code, setCode] = useState("");

  const load = useCallback(async () => {
    await listWatches(token).then(setWatches).catch(() => setWatches(null));
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (watches === null) return null;

  const link = async () => {
    const result = await linkWatch(token, code);
    setCode("");
    appAlert("Watch linked", `${result.name} will show your tables in a moment.`, undefined, "success");
    await load();
  };

  const remove = (watch: LinkedWatch) =>
    appAlert("Remove this watch?", `${watch.name} will stop showing your tables.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          void removeWatch(token, watch.id)
            .then(load)
            .catch((error) => appAlert("Could not remove", error instanceof Error ? error.message : "Please try again.")),
      },
    ]);

  return (
    <>
      <Text style={styles.section}>Smart watch</Text>
      <Card style={styles.card}>
        <Text style={styles.hint}>
          Table alerts also show on a watch paired with this phone. Quiet hours and pause silence the watch too. For the
          Soma360 watch app, open it and type its code here.
        </Text>
        {watches.map((watch) => (
          <View key={watch.id} style={styles.row}>
            <Text style={styles.name}>{watch.name}</Text>
            <Button fullWidth={false} variant="ghost" onPress={() => remove(watch)}>
              Remove
            </Button>
          </View>
        ))}
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            placeholder="6-digit code"
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Watch code"
          />
          <Button fullWidth={false} disabled={code.length !== 6} onPress={link}>
            Link
          </Button>
        </View>
      </Card>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  section: { fontSize: typography.small, fontWeight: "700", color: colors.mutedForeground, marginTop: spacing.md, marginBottom: spacing.xs },
  card: { gap: spacing.sm },
  hint: { fontSize: typography.small, color: colors.mutedForeground },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  name: { flex: 1, fontSize: typography.body, fontWeight: "600", color: colors.foreground },
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.foreground,
    fontSize: typography.body,
  },
}));
