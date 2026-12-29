import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getReservationFloor } from "@/api/client";
import { FloorPlanSvg } from "@/components/FloorPlanSvg";
import { Field } from "@/components/reservations";
import {
  FLOOR_STATE,
  peopleText,
  venueTimeNow,
  venueToday,
  type FloorTableState,
  type Reservation,
  type ReservationFloor,
} from "@/domain/reservations";
import type { Location } from "@/types/smartclean";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const COLOUR: Record<FloorTableState, string> = {
  free: "#22c55e",
  reserved: "#f59e0b",
  seated: "#a78bfa",
  unavailable: "#cbd5e1",
};

/** The tables at one moment: free, reserved or seated. The web app's version is reservations/FloorView.tsx. */
export function ReservationFloorView({
  token,
  siteId,
  day,
  version,
  card,
}: {
  token: string;
  siteId: string;
  day: string;
  /** Changes when a booking was acted on, so the plan is read again. */
  version: unknown;
  card: (booking: Reservation) => ReactNode;
}) {
  useThemeVersion();
  const [time, setTime] = useState(() => (day === venueToday() ? venueTimeNow() : "18:00"));
  const [data, setData] = useState<ReservationFloor | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [floor, setFloor] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    getReservationFloor(token, siteId, day, time)
      .then((next) => {
        setData(next);
        setError("");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the floor"));
  }, [token, siteId, day, time]);

  useEffect(load, [load, version]);

  const byId = new Map(data?.tables.map((t) => [t.id, t]));
  const names = [...new Set((data?.rooms ?? []).map((r) => r.floor))];
  const shown = floor !== null && names.includes(floor) ? floor : (names[0] ?? "");
  const image = data?.floors.find((f) => f.name === shown)?.planImage;
  const rooms = (data?.rooms ?? [])
    .filter((r) => r.floor === shown)
    .map((r) => {
      const table = byId.get(r.id);
      return {
        location: { ...r, siteId } as unknown as Location,
        colour: table ? COLOUR[table.state] : colors.mutedForeground,
        caption: table ? FLOOR_STATE[table.state] : undefined,
      };
    });
  const table = selected ? byId.get(selected) : undefined;

  return (
    <View style={styles.stack}>
      <Field label="At (HH:MM)" value={time} onChange={setTime} keyboard="numbers-and-punctuation" maxLength={5} />
      {error ? <Text style={styles.muted}>{error}</Text> : null}
      {!data && !error && <Text style={styles.muted}>Loading...</Text>}
      {names.length > 1 && (
        <View style={styles.wrap}>
          {names.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: name === shown }}
              onPress={() => setFloor(name)}
              style={[styles.chip, name === shown && styles.on]}
            >
              <Text style={styles.text}>{name || "Main floor"}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {rooms.length > 0 && (
        <FloorPlanSvg
          planImage={image ? { ...image, uploadedAt: "" } : undefined}
          rooms={rooms}
          colourMode="status"
          selectedId={selected}
          onSelect={setSelected}
        />
      )}
      <View style={styles.wrap}>
        {data?.tables.map((t) => (
          <Pressable
            key={t.id}
            accessibilityRole="button"
            accessibilityState={{ selected: t.id === selected }}
            onPress={() => setSelected(t.id)}
            style={[styles.tile, { borderLeftColor: COLOUR[t.state] }, t.id === selected && styles.on]}
          >
            <Text style={styles.text} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={styles.muted} numberOfLines={1}>
              {t.booking ? `${t.booking.time} ${t.booking.name}` : FLOOR_STATE[t.state]}
            </Text>
          </Pressable>
        ))}
      </View>
      {table &&
        (table.booking ? (
          card(table.booking)
        ) : (
          <Text style={styles.muted}>
            {table.name}, {peopleText(table.seats)}: {FLOOR_STATE[table.state].toLowerCase()}
          </Text>
        ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm },
    on: { borderColor: colors.primary },
    tile: {
      width: "48%",
      borderWidth: 1,
      borderLeftWidth: 5,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.sm,
    },
    text: { fontSize: typography.body, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
