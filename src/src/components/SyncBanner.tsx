import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSmartClean } from "@/features/store";
import { removeMutation, updateMutation, useOutbox } from "@/features/outbox";
import { isRetryableRejection, removePhoto, retryPhoto, useEvidenceQueue } from "@/features/evidenceQueue";
import { drainQueue, useAuthBlocked } from "@/features/evidenceUploader";
import { appAlert } from "@/components/Dialog";
import { KIND_LABEL } from "@/domain/syncStatus";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/**
 * What is waiting to reach the server, and anything it refused. Shown on every
 * screen: offline work is only trustworthy if the person can see it is saved
 * and, if something was not accepted, can see which one and why.
 */
export function SyncBanner() {
  useThemeVersion();
  const { state, currentUser, signOut } = useSmartClean();
  const authBlocked = useAuthBlocked();
  const outbox = useOutbox();
  const photos = useEvidenceQueue();
  const mine = (userId: string) => userId === currentUser?.id;

  const waiting =
    outbox.filter((m) => mine(m.userId) && m.status !== "rejected").length +
    photos.filter((p) => mine(p.userId) && p.status !== "rejected").length;
  const refusedChanges = outbox.filter((m) => mine(m.userId) && m.status === "rejected");
  const refusedPhotos = photos.filter((p) => mine(p.userId) && p.status === "rejected");
  const offline = state.connectivity === "offline";
  // Identical refusals (same kind and reason) share one row, so one Dismiss clears them all.
  const groups: { key: string; items: typeof refusedChanges }[] = [];
  for (const m of refusedChanges) {
    const key = `${m.kind}|${m.error ?? ""}`;
    const g = groups.find((x) => x.key === key);
    if (g) g.items.push(m);
    else groups.push({ key, items: [m] });
  }

  if (waiting === 0 && refusedChanges.length === 0 && refusedPhotos.length === 0 && !offline) return null;

  return (
    <View>
      {waiting === 0 && offline && (
        <View style={[styles.bar, styles.barOffline]}>
          <Ionicons name="cloud-offline-outline" size={16} color={colors.foreground} />
          <Text style={styles.text}>
            Offline. You can keep working: ticks, notes, photos, incident reports and submissions are saved on this
            phone and sent when you reconnect.
          </Text>
        </View>
      )}
      {waiting > 0 && authBlocked && !offline && (
        <View style={[styles.bar, styles.barRefused]}>
          <Ionicons name="lock-closed-outline" size={16} color={colors.destructive} />
          <Text style={styles.text}>
            Your session expired. {waiting} saved change{waiting === 1 ? " is" : "s are"} safe on this phone. Sign in
            again to send {waiting === 1 ? "it" : "them"}.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => void signOut()}>
            <Text style={styles.action}>Sign in</Text>
          </Pressable>
        </View>
      )}
      {waiting > 0 && !(authBlocked && !offline) && (
        <Pressable
          accessibilityRole="button"
          onPress={() => void drainQueue()}
          style={[styles.bar, offline ? styles.barOffline : styles.barSending]}
        >
          <Ionicons name={offline ? "cloud-offline-outline" : "sync-outline"} size={16} color={colors.foreground} />
          <Text style={styles.text}>
            {offline
              ? `Offline. ${waiting} change${waiting === 1 ? "" : "s"} saved on this phone, sent when you reconnect.`
              : `Sending ${waiting} saved change${waiting === 1 ? "" : "s"}...`}
          </Text>
        </Pressable>
      )}
      {groups.map((g) => (
        <View key={g.key} style={[styles.bar, styles.barRefused]}>
          <Ionicons name="alert-circle" size={16} color={colors.destructive} />
          <Text style={styles.text}>
            {g.items.length > 1 ? `${g.items.length} changes not accepted` : "Not accepted"} (
            {KIND_LABEL[g.items[0].kind] ?? g.items[0].kind}):{" "}
            {(g.items[0].error ?? "the server refused it").replace(/\.+$/, "")}. This work was not recorded.
          </Text>
          {g.items.every((m) => m.retryable !== false) && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void Promise.all(
                  g.items.map((m) => updateMutation(m.id, { status: "pending", error: undefined })),
                ).then(() => drainQueue());
              }}
            >
              <Text style={styles.action}>Retry</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              appAlert(
                g.items.length > 1 ? "Discard these changes?" : "Discard this change?",
                "It was saved on this phone but the server did not accept it. Discarding it means the work is lost.",
                [
                  { text: "Keep" },
                  {
                    text: "Discard",
                    style: "destructive",
                    onPress: () => void Promise.all(g.items.map((m) => removeMutation(m.id))),
                  },
                ],
              )
            }
          >
            <Text style={styles.action}>{g.items.length > 1 ? "Dismiss all" : "Dismiss"}</Text>
          </Pressable>
        </View>
      ))}
      {refusedPhotos.map((p) => (
        <View key={p.id} style={[styles.bar, styles.barRefused]}>
          <Ionicons name="alert-circle" size={16} color={colors.destructive} />
          <Text style={styles.text}>Photo not accepted: {p.error ?? "the server refused it"}</Text>
          {isRetryableRejection(p.error) && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void retryPhoto(p.id).then(() => drainQueue());
              }}
            >
              <Text style={styles.action}>Retry</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              appAlert("Delete this photo?", "It will be removed from this phone and you will need to retake it.", [
                { text: "Keep" },
                { text: "Delete", style: "destructive", onPress: () => void removePhoto(p.id) },
              ])
            }
          >
            <Text style={styles.action}>Dismiss</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    barOffline: { backgroundColor: colors.warningSoft },
    barSending: { backgroundColor: colors.infoSoft },
    barRefused: { backgroundColor: colors.destructiveSoft },
    text: { flex: 1, fontSize: typography.small, color: colors.foreground },
    action: { fontSize: typography.small, fontWeight: "700", color: colors.primary },
  }),
);
