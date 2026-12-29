import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  getGuestHistory,
  getReservationAnalytics,
  listWaitlist,
  removeFromWaitlist,
} from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { Field } from "@/components/reservations";
import {
  analyticsTotals,
  bookingDayText,
  peopleText,
  venueToday,
  type GuestHistory,
  type ReservationAnalytics,
  type WaitlistEntry,
} from "@/domain/reservations";
import { money } from "@/features/tableHistory";
import { useSmartClean } from "@/features/store";
import { useTenantBranding } from "@/services/branding";
import { shareTable, type TableFormat } from "@/services/shareTable";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

/** What the venue knows about this guest from earlier bookings. */
export function GuestHistoryPanel({ token, id }: { token: string; id: string }) {
  useThemeVersion();
  const [history, setHistory] = useState<GuestHistory | null>(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    let live = true;
    getGuestHistory(token, id)
      .then((h) => live && setHistory(h))
      .catch((e) => live && setFailed(message(e)));
    return () => {
      live = false;
    };
  }, [token, id]);

  if (failed) return <Text style={styles.error}>{failed}</Text>;
  if (!history) return <Text style={styles.muted}>Loading...</Text>;
  const details = [
    history.lastVisit && `Last on ${bookingDayText(history.lastVisit)}`,
    history.favouriteTable && `usually ${history.favouriteTable}`,
    history.noShows && `${history.noShows} times did not arrive`,
    history.cancellations && `${history.cancellations} cancelled`,
  ].filter(Boolean);
  return (
    <View style={styles.history}>
      <Text style={styles.name}>
        {history.visits
          ? `${history.visits} earlier ${history.visits === 1 ? "visit" : "visits"}`
          : "No earlier visits"}
      </Text>
      {details.length ? <Text style={styles.muted}>{details.join(", ")}</Text> : null}
      {history.usual.length ? (
        <Text style={styles.muted}>
          Orders: {history.usual.map((u) => `${u.name} (${u.quantity})`).join(", ")}
        </Text>
      ) : null}
    </View>
  );
}

export function WaitlistView({ token, siteId }: { token: string; siteId: string }) {
  useThemeVersion();
  const [items, setItems] = useState<WaitlistEntry[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setItems((await listWaitlist(token, siteId)).items);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }, [token, siteId]);
  useEffect(() => {
    void load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const remove = async (entry: WaitlistEntry) => {
    if (busy) return;
    setBusy(entry.id);
    try {
      await removeFromWaitlist(token, entry.id);
      await load();
    } catch (e) {
      appAlert("Could not remove them", message(e));
    } finally {
      setBusy("");
    }
  };

  if (!items) return <Text style={styles.muted}>{error || "Loading..."}</Text>;
  const wanted = search.trim().toLowerCase();
  const shown = items.filter((w) => `${w.name} ${w.phone} ${w.date}`.toLowerCase().includes(wanted));
  return (
    <View style={styles.stack}>
      <Field label="Search name, phone or date" value={search} onChange={setSearch} />
      {shown.length === 0 && <Text style={styles.muted}>Nobody is waiting for a table.</Text>}
      {shown.map((w) => (
        <Card key={w.id}>
          <View style={styles.card}>
            <Text style={styles.name}>
              {w.name}, {peopleText(w.party)}
            </Text>
            <Text style={styles.muted}>
              {bookingDayText(w.date)} at {w.time} · {w.phone}
            </Text>
            <Text style={styles.muted}>
              {w.status === "offered" ? "A table is being held for them" : "Waiting"}
            </Text>
            <Button
              variant="outline"
              disabled={!!busy}
              loading={busy === w.id}
              onPress={() =>
                appAlert(`Remove ${w.name}?`, "They will not be offered a table for this time.", [
                  { text: "Keep", style: "cancel" },
                  { text: "Remove", style: "destructive", onPress: () => void remove(w) },
                ])
              }
            >
              Remove
            </Button>
          </View>
        </Card>
      ))}
    </View>
  );
}

export function AnalyticsView({
  token,
  siteId,
  siteName,
}: {
  token: string;
  siteId: string;
  siteName: string;
}) {
  useThemeVersion();
  const { state } = useSmartClean();
  const branding = useTenantBranding();
  const [from, setFrom] = useState(() => `${venueToday().slice(0, 8)}01`);
  const [to, setTo] = useState(venueToday);
  const [data, setData] = useState<ReservationAnalytics | null>(null);
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    // Wait for both dates to be typed in full.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return;
    let live = true;
    setData(null);
    setFailed("");
    getReservationAnalytics(token, siteId, from, to)
      .then((d) => live && setData(d))
      .catch((e) => live && setFailed(message(e)));
    return () => {
      live = false;
    };
  }, [token, siteId, from, to]);

  const totals = data ? analyticsTotals(data, (n) => money(n)) : [];
  const sections = data
    ? [
        { title: "Busiest times", rows: data.byTime.map((r) => [r.label, r.bookings, r.covers] as const) },
        { title: "Days of the week", rows: data.byDay.map((r) => [r.label, r.bookings, r.covers] as const) },
        { title: "Staff links (booked, counted)", rows: data.links.map((r) => [r.name, r.made, r.counted] as const) },
      ]
    : [];

  const exportAs = async (format: TableFormat) => {
    if (busy) return;
    setBusy(format);
    try {
      await shareTable(format, {
        filename: `bookings-${from}-to-${to}`,
        title: `Booking figures, ${siteName}, ${from} to ${to}`,
        organisation: state.tenant?.name || branding.name,
        color: branding.primaryColor,
        sheetName: "Figures",
        header: ["Section", "Item", "Bookings", "People"],
        rows: [
          ...totals.map(([label, value]) => ["Totals", label, value, ""]),
          ...sections.flatMap((s) => s.rows.map((r) => [s.title, r[0], r[1], r[2]])),
        ],
      });
    } catch {
      appAlert("Could not make the file.");
    } finally {
      setBusy("");
    }
  };

  return (
    <View style={styles.stack}>
      <Field label="From (year-month-day)" value={from} onChange={setFrom} keyboard="numbers-and-punctuation" maxLength={10} />
      <Field label="To (year-month-day)" value={to} onChange={setTo} keyboard="numbers-and-punctuation" maxLength={10} />
      <View style={styles.row}>
        {(["csv", "xlsx", "pdf"] as const).map((f) => (
          <Button
            key={f}
            fullWidth={false}
            variant="outline"
            disabled={!!busy || !data?.totals.bookings}
            loading={busy === f}
            onPress={() => void exportAs(f)}
          >
            {f === "xlsx" ? "Excel" : f.toUpperCase()}
          </Button>
        ))}
      </View>
      {failed ? <Text style={styles.error}>{failed}</Text> : null}
      {!data && !failed && <Text style={styles.muted}>Loading...</Text>}
      {data && (
        <Card>
          {totals.map(([label, value]) => (
            <View key={label} style={styles.line}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={styles.name}>{value}</Text>
            </View>
          ))}
        </Card>
      )}
      {sections.map((s) => (
        <Card key={s.title}>
          <Text style={styles.name}>{s.title}</Text>
          {s.rows.length === 0 && <Text style={styles.muted}>Nothing in this period.</Text>}
          {s.rows.map(([label, a, b]) => (
            <View key={label} style={styles.line}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={styles.name}>
                {a} / {b}
              </Text>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", gap: spacing.sm },
    card: { gap: spacing.xs },
    history: { width: "100%", gap: spacing.xs },
    line: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm, paddingVertical: spacing.xs },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
  }),
);
