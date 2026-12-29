import { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SvgXml } from "react-native-svg";
import { getMyBookingLinks, getMyBookingQrSvg } from "@/api/client";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Screen } from "@/components/Screen";
import type { LinkFigures, MyBookingLinks } from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import {
  colors,
  radius,
  spacing,
  typography,
  themedStyles,
  useThemeVersion,
} from "@/theme";

/** A person's own booking link and QR. The web app's version is BookingLinkScreen.tsx. */
export default function BookingLinkScreen() {
  useThemeVersion();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [data, setData] = useState<MyBookingLinks | null>(null);
  const [failed, setFailed] = useState("");
  const [chosen, setChosen] = useState("");
  const [qr, setQr] = useState<{ siteId: string; svg: string } | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    setFailed("");
    getMyBookingLinks(token)
      .then(setData)
      .catch((e) =>
        setFailed(e instanceof Error ? e.message : "Could not load your link"),
      );
  }, [token]);
  useEffect(load, [load]);

  const open = data?.links.filter((l) => l.url) ?? [];
  const link = open.find((l) => l.siteId === chosen) ?? open[0];
  const siteId = link?.siteId;

  useEffect(() => {
    if (!token || !siteId) return;
    let live = true;
    getMyBookingQrSvg(token, siteId)
      .then((svg) => live && setQr({ siteId, svg }))
      .catch(() => live && setQr({ siteId, svg: "" }));
    return () => {
      live = false;
    };
  }, [token, siteId]);

  return (
    <Screen title="My booking link">
      <View style={styles.stack}>
        {failed ? (
          <>
            <Text style={styles.error}>{failed}</Text>
            <Button variant="outline" onPress={load}>
              Try again
            </Button>
          </>
        ) : !data ? (
          <Text style={styles.muted}>Loading...</Text>
        ) : !link ? (
          <Text style={styles.muted}>
            Online booking is not switched on for your site yet. Ask a manager
            to switch it on in the booking settings.
          </Text>
        ) : (
          <Card>
            <View style={styles.stack}>
              {open.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chips}
                >
                  {open.map((l) => (
                    <Pressable
                      key={l.siteId}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: l.siteId === link.siteId,
                      }}
                      onPress={() => setChosen(l.siteId)}
                      style={[
                        styles.chip,
                        l.siteId === link.siteId && styles.chipOn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          l.siteId === link.siteId && styles.chipTextOn,
                        ]}
                      >
                        {l.siteName}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              <Text style={styles.body}>
                Guests who book {link.siteName} through your link or QR code are
                counted as yours
                {data.pointsEach !== null
                  ? `, and you earn ${data.pointsEach} points when they arrive`
                  : ""}
                .
                {data.venuePointsEach !== null
                  ? ` A function booked through it earns ${data.venuePointsEach} points once it takes place.`
                  : ""}
              </Text>
              {qr && qr.siteId === link.siteId && qr.svg ? (
                <View
                  style={styles.qr}
                  accessibilityLabel="Your booking QR code"
                >
                  <SvgXml xml={qr.svg} width={220} height={220} />
                </View>
              ) : (
                <Text style={styles.muted}>
                  {qr && qr.siteId === link.siteId
                    ? "The QR code could not be loaded."
                    : "Loading the QR code..."}
                </Text>
              )}
              <Text style={styles.muted} selectable>
                {link.url}
              </Text>
              <Button
                onPress={() =>
                  void Share.share({
                    message: `Book a table at ${link.siteName}: ${link.url}`,
                  })
                }
              >
                Share link
              </Button>
            </View>
          </Card>
        )}
        {data && (
          <>
            <Figures title="This month" figures={data.month} />
            <Figures title="The last 12 months" figures={data.total} />
          </>
        )}
      </View>
    </Screen>
  );
}

function Figures({ title, figures }: { title: string; figures: LinkFigures }) {
  const cells: [string, number][] = [
    ["Booked", figures.made],
    ["Arrived", figures.arrived],
    ["Counted", figures.counted],
  ];
  if (figures.points !== null) cells.push(["Points", figures.points]);
  return (
    <Card>
      <Text style={styles.heading}>{title}</Text>
      <View style={styles.row}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.cell}>
            <Text style={styles.value}>{value}</Text>
            <Text style={styles.muted}>{label}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    row: { flexDirection: "row", gap: spacing.sm },
    cell: { flex: 1, alignItems: "center" },
    value: {
      fontSize: typography.title,
      fontWeight: "700",
      color: colors.foreground,
    },
    heading: {
      fontSize: typography.body,
      fontWeight: "700",
      color: colors.foreground,
      marginBottom: spacing.sm,
    },
    body: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
    // Always white behind the code, so it scans in dark mode too.
    qr: {
      alignSelf: "center",
      backgroundColor: "#ffffff",
      padding: spacing.md,
      borderRadius: radius.md,
    },
    chips: { gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
  }),
);
