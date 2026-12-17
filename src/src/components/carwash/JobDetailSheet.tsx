import { useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { appAlert } from "@/components/Dialog";
import { Sheet } from "@/components/labels/fields";
import { fileUrl, getCarWashJob } from "@/api/client";
import { EVENT_LABEL, STATUS_LABEL, type CarWashJobDetail } from "@/domain/carWash";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const when = (at: string | null) => (at ? new Date(at).toLocaleString() : "");

/** Everything about one car's visit: what it had, who did what and when, the checklist and the photos. */
export function JobDetailSheet({ token, jobId, onClose }: { token: string; jobId: string; onClose: () => void }) {
  useThemeVersion();
  const { height } = useWindowDimensions();
  const [job, setJob] = useState<CarWashJobDetail | null>(null);

  useEffect(() => {
    getCarWashJob(token, jobId)
      .then(setJob)
      .catch((e) => {
        appAlert("Could not load the job", e instanceof Error ? e.message : "Please try again.");
        onClose();
      });
    // onClose is a fresh function on every render; loading again because of that would flicker.
  }, [token, jobId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet title={job ? job.plate || "No plate" : "Job details"} onClose={onClose}>
      {!job ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <ScrollView style={{ maxHeight: height * 0.7 }} contentContainerStyle={styles.stack}>
          <Text style={styles.sub}>{[job.siteName, job.bayName, STATUS_LABEL[job.status]].filter(Boolean).join(" · ")}</Text>
          <Fact label="Booked in" value={when(job.createdAt)} />
          <Fact label="Washed by" value={job.washerName ?? "Unknown"} />
          <Fact label="Finished" value={when(job.doneAt) || "Not finished"} />
          <Fact label="Handed over" value={when(job.collectedAt) || "Not handed over"} />
          <Fact label="Vehicle" value={job.vehicleNote || "Not noted"} />
          <Fact label="Damage on arrival" value={job.damageNote || "None noted"} />

          <View style={styles.card}>
            <Text style={styles.title}>{job.packageName}</Text>
            {job.addons.map((a) => (
              <View key={a.id} style={styles.line}>
                <Text style={styles.body}>{a.name}</Text>
                <Text style={styles.body}>{formatMoney(a.priceCents)}</Text>
              </View>
            ))}
            <View style={styles.line}>
              <Text style={styles.title}>Total</Text>
              <Text style={styles.title}>{formatMoney(job.totalCents)}</Text>
            </View>
            <Text style={styles.sub}>
              {job.paid ? `Paid by ${job.paidMethod === "eft" ? "EFT" : job.paidMethod}, ${when(job.paidAt)}` : "Not paid"}
            </Text>
          </View>

          {job.rating !== null ? (
            <View style={styles.card}>
              <Text style={styles.title}>
                {"★".repeat(job.rating)}
                {"☆".repeat(5 - job.rating)}
              </Text>
              <Text style={styles.sub}>{job.ratingComment || "The customer left no comment."}</Text>
            </View>
          ) : null}

          <Text style={styles.title}>Timeline</Text>
          {job.timeline.map((e, i) => (
            <View key={i}>
              <Text style={styles.body}>
                {EVENT_LABEL[e.action] ?? e.action}
                {e.action.startsWith("car_wash_extra") && e.detail ? `: ${e.detail}` : ""}
              </Text>
              <Text style={styles.sub}>
                {when(e.at)}
                {e.by ? ` by ${e.by}` : ""}
              </Text>
            </View>
          ))}

          <Text style={styles.title}>Checklist</Text>
          {job.checklist.length === 0 ? <Text style={styles.sub}>No checklist for this job.</Text> : null}
          {job.checklist.map((i) => (
            <View key={i.id} style={styles.check}>
              <Ionicons
                name={i.done ? "checkmark-circle" : "ellipse-outline"}
                size={18}
                color={i.done ? colors.primary : colors.mutedForeground}
                accessibilityLabel={i.done ? "Done" : "Not done"}
              />
              <Text style={[styles.body, styles.grow]}>{i.label}</Text>
            </View>
          ))}

          <Text style={styles.title}>Photos</Text>
          {job.photos.length === 0 ? <Text style={styles.sub}>No photos were taken.</Text> : null}
          <View style={styles.photos}>
            {job.photos.map((p) => (
              <View key={p.id}>
                <Image source={{ uri: fileUrl(p.filePath) }} style={styles.photo} accessibilityLabel={`${p.kind} photo`} />
                <Text style={styles.sub}>{p.kind}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Sheet>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  useThemeVersion();
  return (
    <View style={styles.line}>
      <Text style={styles.sub}>{label}</Text>
      <Text style={[styles.body, styles.value]}>{value}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm, paddingBottom: spacing.md },
    card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
    line: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
    check: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    grow: { flex: 1 },
    value: { flexShrink: 1, textAlign: "right" },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    body: { fontSize: typography.body, color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    photos: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    photo: { width: 100, height: 100, borderRadius: radius.lg, backgroundColor: colors.border },
  }),
);
