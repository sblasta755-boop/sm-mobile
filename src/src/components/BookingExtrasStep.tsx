import { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { getBookingPosterSvg } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Field } from "@/components/reservations";
import { bookingDayText, venueToday, type ReservationSettings } from "@/domain/reservations";
import { colors, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

/** Closed days and promotion. The web app's version is BookingExtrasStep.tsx. */
export function BookingExtrasStep({
  token,
  settings,
  blockedDates,
  onBlockedDates,
}: {
  token: string;
  settings: ReservationSettings;
  blockedDates: string[];
  onBlockedDates: (dates: string[]) => void;
}) {
  useThemeVersion();
  const [day, setDay] = useState("");
  const [busy, setBusy] = useState(false);
  const today = venueToday();
  const blocked = blockedDates.filter((d) => d >= today);

  const block = (value: string) => {
    const real =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
    if (!real || value < today) {
      appAlert("Enter a date from today on", "Use year-month-day, such as 2027-01-31.");
      return;
    }
    if (!blocked.includes(value)) onBlockedDates([...blocked, value].sort());
    setDay("");
  };

  const poster = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = `${FileSystem.cacheDirectory}book-a-table.svg`;
      await FileSystem.writeAsStringAsync(uri, await getBookingPosterSvg(token, settings.siteId));
      if (await Sharing.isAvailableAsync())
        await Sharing.shareAsync(uri, { mimeType: "image/svg+xml", dialogTitle: "Booking poster" });
      else appAlert("Poster ready", "Sharing isn't available on this device.");
    } catch (e) {
      appAlert("Could not make the poster", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.stack}>
      <Field
        label="Close a day to online booking (year-month-day)"
        value={day}
        onChange={setDay}
        keyboard="numbers-and-punctuation"
        maxLength={10}
      />
      <Button variant="outline" disabled={!day} onPress={() => block(day)}>
        Close this day
      </Button>
      <Button variant="outline" disabled={blocked.includes(today)} onPress={() => block(today)}>
        Pause today
      </Button>
      {blocked.map((d) => (
        <View key={d} style={styles.row}>
          <Text style={styles.text}>
            {bookingDayText(d)} {d.slice(0, 4)}
          </Text>
          <Button fullWidth={false} variant="outline" onPress={() => onBlockedDates(blocked.filter((x) => x !== d))}>
            Open
          </Button>
        </View>
      ))}
      <Text style={styles.muted}>Staff can still add bookings on these days. Save to apply.</Text>
      {settings.onlineEnabled && settings.buttonHtml ? (
        <>
          <Button variant="outline" loading={busy} disabled={busy} onPress={() => void poster()}>
            Share the QR poster
          </Button>
          <Button variant="outline" onPress={() => void Share.share({ message: settings.buttonHtml! })}>
            Share the website button code
          </Button>
        </>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    text: { flex: 1, fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
