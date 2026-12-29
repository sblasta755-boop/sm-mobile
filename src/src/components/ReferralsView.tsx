import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { getReferralReport, strikeReferral } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { Field } from "@/components/reservations";
import { TextPrompt } from "@/components/TextPrompt";
import {
  bookingDayText,
  peopleText,
  REFERRAL_HEADER,
  referralRows,
  venueToday,
  type ReferralReport,
  type ReferredBooking,
} from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import { useTenantBranding } from "@/services/branding";
import { shareTable, type TableFormat } from "@/services/shareTable";
import {
  colors,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";
/** Managers: what came through each person's link. The web app's version is ReferralsView.tsx. */
export function ReferralsView({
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
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ReferralReport | null>(null);
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState("");
  const [striking, setStriking] = useState<ReferredBooking | null>(null);

  const load = useCallback(async () => {
    // Wait for both dates to be typed in full.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to))
      return;
    try {
      setData(await getReferralReport(token, siteId, from, to));
      setFailed("");
    } catch (e) {
      setData(null);
      setFailed(message(e));
    }
  }, [token, siteId, from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  const wanted = search.trim().toLowerCase();
  const bookings =
    data?.bookings.filter(
      (b) =>
        !wanted ||
        [b.referrerName, b.name, b.phone, b.reference].some((t) =>
          t.toLowerCase().includes(wanted),
        ),
    ) ?? [];

  const strike = async (reason: string) => {
    const booking = striking;
    setStriking(null);
    if (!booking || busy) return;
    setBusy(booking.id);
    try {
      await strikeReferral(token, booking.id, reason.slice(0, 200));
      await load();
    } catch (e) {
      appAlert("Could not strike it off", message(e));
    } finally {
      setBusy("");
    }
  };

  const exportAs = async (format: TableFormat) => {
    if (busy) return;
    setBusy(format);
    try {
      await shareTable(format, {
        filename: `booking-links-${from}-to-${to}`,
        title: `Bookings through staff links, ${siteName}, ${from} to ${to}`,
        organisation: state.tenant?.name || branding.name,
        color: branding.primaryColor,
        sheetName: "Staff links",
        header: REFERRAL_HEADER,
        rows: referralRows(bookings),
      });
    } catch {
      appAlert("Could not make the file.");
    } finally {
      setBusy("");
    }
  };

  return (
    <View style={styles.stack}>
      <Field
        label="From (year-month-day)"
        value={from}
        onChange={setFrom}
        keyboard="numbers-and-punctuation"
        maxLength={10}
      />
      <Field
        label="To (year-month-day)"
        value={to}
        onChange={setTo}
        keyboard="numbers-and-punctuation"
        maxLength={10}
      />
      <Field
        label="Search staff, guest, phone or reference"
        value={search}
        onChange={setSearch}
      />
      <View style={styles.row}>
        {(["csv", "xlsx", "pdf"] as const).map((f) => (
          <Button
            key={f}
            fullWidth={false}
            variant="outline"
            disabled={!!busy || bookings.length === 0}
            loading={busy === f}
            onPress={() => void exportAs(f)}
          >
            {f === "xlsx" ? "Excel" : f.toUpperCase()}
          </Button>
        ))}
      </View>
      {failed ? <Text style={styles.error}>{failed}</Text> : null}
      {!data && !failed && <Text style={styles.muted}>Loading...</Text>}
      {data?.bookings.length === 0 && (
        <Text style={styles.muted}>
          No bookings came through a staff link in this period.
        </Text>
      )}
      {!!data?.people.length && (
        <Card>
          {data.people.map((p) => (
            <Text
              key={p.userId}
              style={styles.body}
              accessibilityRole="button"
              onPress={() => setSearch(search === p.name ? "" : p.name)}
            >
              {p.name}: {p.made} booked, {p.arrived} arrived, {p.counted}{" "}
              counted
            </Text>
          ))}
        </Card>
      )}
      {bookings.map((b) => (
        <Card key={b.id}>
          <View style={styles.card}>
            <Text style={styles.name}>
              {b.name}, {peopleText(b.party)}
            </Text>
            <Text style={styles.muted}>
              {bookingDayText(b.date)} at {b.time}, through {b.referrerName}
              {b.repeatGuest ? ". Repeat guest" : ""}
            </Text>
            <Text style={styles.muted}>
              {b.counted ? "Counted" : b.note}
              {b.struckReason ? `: ${b.struckReason}` : ""}
            </Text>
            {!b.struck && (
              <Button
                variant="outline"
                disabled={!!busy}
                loading={busy === b.id}
                onPress={() => setStriking(b)}
              >
                Strike off
              </Button>
            )}
          </View>
        </Card>
      ))}
      <TextPrompt
        visible={!!striking}
        title={striking ? `Strike off ${striking.name}?` : ""}
        label={
          striking
            ? `Reason. It will no longer count for ${striking.referrerName}, and this cannot be undone.`
            : ""
        }
        confirmLabel="Strike off"
        onCancel={() => setStriking(null)}
        onSubmit={(text) => void strike(text)}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", gap: spacing.sm },
    card: { gap: spacing.xs },
    name: {
      fontSize: typography.body,
      fontWeight: "700",
      color: colors.foreground,
    },
    body: {
      fontSize: typography.small,
      color: colors.foreground,
      paddingVertical: spacing.xs,
    },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
  }),
);
