import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { getFeedbackSummary, listStaffIssues, listStaffRatings, reopenIssue, resolveIssue } from "@/api/client";
import { EmptyState } from "@/components/delivery/parts";
import {
  RESPONSIBLE_LABEL,
  averageText,
  since,
  type FeedbackSummary,
  type Responsible,
  type StaffIssue,
  type StaffRating,
} from "@/domain/delivery";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const REFRESH_MS = 30000;
type Show = "open" | "resolved";
const SHOW: { value: Show; label: string }[] = [
  { value: "open", label: "Waiting for an answer" },
  { value: "resolved", label: "Answered" },
];
const OWNERS = (Object.keys(RESPONSIBLE_LABEL) as Responsible[]).map((k) => ({ value: k, label: RESPONSIBLE_LABEL[k] }));
const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

function starsText(n: number | null): string {
  return n === null ? "" : `${n} of 5 stars`;
}

/** The Feedback tab: reports waiting for an answer first, then the averages and recent ratings with comments. For
 * dispatchers and managers only: a rider never sees a comment or who wrote it. */
export function DeliveryFeedback({ token, siteId }: { token: string; siteId: string | null }) {
  useThemeVersion();
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [issues, setIssues] = useState<StaffIssue[] | null>(null);
  const [ratings, setRatings] = useState<StaffRating[] | null>(null);
  const [show, setShow] = useState<Show>("open");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [resolving, setResolving] = useState<StaffIssue | null>(null);
  const [done, setDone] = useState("");
  const [owner, setOwner] = useState("");

  const load = useCallback(() => {
    const q = search.trim();
    getFeedbackSummary(token, siteId).then(setSummary).catch((e) => fail("Could not load feedback", e));
    listStaffIssues(token, { status: show, q, siteId }).then(setIssues).catch((e) => (setIssues([]), fail("Could not load reports", e)));
    listStaffRatings(token, { q, siteId }).then(setRatings).catch(() => setRatings([]));
  }, [token, siteId, show, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const open = (i: StaffIssue) => {
    setDone("");
    setOwner(i.defaultOwner === "either" ? "" : i.defaultOwner);
    setResolving(i);
  };

  // One press at a time: the buttons lock until the server answers.
  const save = async () => {
    if (!resolving || busy) return;
    if (!done.trim()) return appAlert("What was done", "Write what was done.");
    if (!owner) return appAlert("Who was responsible", "Choose who was responsible.");
    setBusy(resolving.id);
    try {
      await resolveIssue(token, resolving.id, { resolution: done.trim(), responsible: owner });
      setResolving(null);
      load();
    } catch (e) {
      fail("Could not save this", e);
    } finally {
      setBusy(null);
    }
  };

  const reopen = async (i: StaffIssue) => {
    if (busy) return;
    setBusy(i.id);
    try {
      await reopenIssue(token, i.id);
      load();
    } catch (e) {
      fail("Could not reopen this", e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.stack}>
      {summary ? (
        <View style={styles.card}>
          <Text style={styles.title}>Last {summary.days} days</Text>
          <Text style={styles.line}>Delivery: {averageText(summary.delivery.average, summary.delivery.count)}</Text>
          <Text style={styles.line}>Orders: {averageText(summary.order.average, summary.order.count)}</Text>
          <Text style={styles.line}>Waiting for an answer: {summary.openIssues}</Text>
        </View>
      ) : null}
      {summary && summary.needsALook.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>Worth a conversation</Text>
          <Text style={styles.sub}>
            Delivery average below {summary.below} with at least {summary.minimum} ratings. A slow kitchen shows in the order stars, not here.
          </Text>
          {summary.needsALook.map((r) => (
            <Text key={r.riderId} style={styles.line}>
              {r.riderName || "A rider"}: {averageText(r.average, r.count)}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={17} color={colors.mutedForeground} />
        <TextInput
          style={styles.search}
          accessibilityLabel="Search feedback"
          placeholder="Search a report, a comment or an order"
          placeholderTextColor={colors.mutedForeground}
          maxLength={60}
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <ChoiceField
        label="Reports"
        value={show}
        choices={SHOW}
        onChange={(v) => {
          setIssues(null);
          setShow(v as Show);
        }}
      />
      {issues === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : issues.length === 0 ? (
        <EmptyState title={show === "open" ? "Nothing waiting" : "No answered reports"} text="Reports from customers show up here, and you get a notification." />
      ) : (
        issues.map((i) => (
          <View key={i.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.title, styles.grow]}>
                {i.label} - {i.orderNumber ? `Order ${i.orderNumber}` : i.reference || "Delivery"}
              </Text>
              <Text style={styles.sub}>{since(i.createdAt)}</Text>
            </View>
            {i.note ? <Text style={styles.line}>{i.note}</Text> : null}
            <Text style={styles.sub}>
              {i.riderName ? `Rider: ${i.riderName}. ` : ""}Usually the {i.defaultOwner === "either" ? "kitchen or the road" : i.defaultOwner}.
            </Text>
            {i.status === "resolved" ? (
              <>
                <Text style={styles.line}>
                  {i.resolution} ({i.responsible ? RESPONSIBLE_LABEL[i.responsible] : ""})
                </Text>
                <Button variant="outline" loading={busy === i.id} disabled={busy !== null} onPress={() => void reopen(i)}>
                  Reopen
                </Button>
              </>
            ) : (
              <Button disabled={busy !== null} onPress={() => open(i)}>
                Answer
              </Button>
            )}
          </View>
        ))
      )}
      <Text style={styles.title}>Recent ratings</Text>
      {ratings === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : ratings.length === 0 ? (
        <EmptyState title="No ratings yet" text="Customers can rate a delivery for a week after it arrives." />
      ) : (
        ratings.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.title, styles.grow]}>
                {r.orderNumber ? `Order ${r.orderNumber}` : r.reference || "Delivery"}
                {r.riderName ? ` - ${r.riderName}` : ""}
              </Text>
              <Text style={styles.sub}>{since(r.createdAt)}</Text>
            </View>
            {r.orderStars !== null ? <Text style={styles.line}>Order: {starsText(r.orderStars)}</Text> : null}
            {r.deliveryStars !== null ? <Text style={styles.line}>Delivery: {starsText(r.deliveryStars)}</Text> : null}
            {r.comment ? <Text style={styles.sub}>{r.comment}</Text> : null}
          </View>
        ))
      )}
      {resolving ? (
        <Sheet title={resolving.label} onClose={() => busy === null && setResolving(null)}>
          <Text style={styles.sub}>What you write here is shown to the customer. It does not move any money.</Text>
          <InputField label="What was done" value={done} onChange={setDone} maxLength={300} />
          <ChoiceField label="Who was responsible" value={owner} choices={OWNERS} onChange={setOwner} />
          <Button loading={busy === resolving.id} disabled={busy !== null} onPress={() => void save()}>
            Save the answer
          </Button>
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    grow: { flex: 1 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    searchBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.card },
    search: { flex: 1, paddingVertical: spacing.sm, fontSize: typography.body, color: colors.foreground },
    card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    line: { fontSize: typography.body, color: colors.foreground },
  }),
);
