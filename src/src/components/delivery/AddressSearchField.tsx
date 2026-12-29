import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { InputField } from "@/components/labels/fields";
import { reverseDeliveryAddress, searchDeliveryAddresses } from "@/api/client";
import { coordinatesText, mapsUrl, type AddressHit } from "@/domain/delivery";
import { getCurrentCoords } from "@/services/geolocation";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

// Tuned against the geocoding provider's budget (about one lookup a second for everyone), not for snappiness.
const DEBOUNCE_MS = 800;
const MIN_QUERY_LENGTH = 5;

/** Type an address, pick the right match, or use the phone's own position. There is no map on the phone, so the
 * chosen point is shown as coordinates with an Open in Maps link to check it. */
export function AddressSearchField({
  token,
  value,
  onChange,
  onPick,
  point,
  label = "Address",
  placeholder = "Start typing the address",
}: {
  token: string;
  value: string;
  onChange: (text: string) => void;
  onPick: (hit: AddressHit) => void;
  point: { lat: number; lng: number } | null;
  label?: string;
  placeholder?: string;
}) {
  useThemeVersion();
  const [results, setResults] = useState<AddressHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  // A slow earlier answer must not land after a newer one.
  const latest = useRef(0);
  const justPicked = useRef(false);

  useEffect(() => {
    if (justPicked.current) {
      justPicked.current = false;
      return;
    }
    const query = value.trim();
    if (query.length < MIN_QUERY_LENGTH || !/[a-z]/i.test(query)) {
      setResults([]);
      setLoading(false);
      return;
    }
    const id = ++latest.current;
    setLoading(true);
    const timer = setTimeout(() => {
      searchDeliveryAddresses(token, query)
        .then((r) => latest.current === id && setResults(r))
        .catch(() => latest.current === id && setResults([]))
        .finally(() => latest.current === id && setLoading(false));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [token, value]);

  const pick = (hit: AddressHit) => {
    justPicked.current = true;
    setResults([]);
    onPick(hit);
  };

  const locateMe = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const coords = await getCurrentCoords();
      if (!coords) {
        appAlert("Could not get your location", "Check that location access is allowed for this app.");
        return;
      }
      const hit = await reverseDeliveryAddress(token, coords.latitude, coords.longitude);
      pick(hit ?? { latitude: coords.latitude, longitude: coords.longitude, displayName: value });
    } catch (e) {
      appAlert("Could not use your location", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={styles.stack}>
      <InputField label={label} value={value} onChange={onChange} maxLength={300} placeholder={placeholder} />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {results.length > 0 ? (
        <View style={styles.list}>
          {results.map((r, i) => (
            <Pressable key={`${r.latitude},${r.longitude},${i}`} accessibilityRole="button" style={styles.hit} onPress={() => pick(r)}>
              <Text style={styles.hitText}>{r.displayName}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Button variant="outline" loading={locating} disabled={locating} onPress={() => void locateMe()}>
        Use my location
      </Button>
      {point ? (
        <View style={styles.stack}>
          <Text style={styles.muted}>Pin: {coordinatesText(point.lat, point.lng)}</Text>
          <Button variant="outline" onPress={() => void Linking.openURL(mapsUrl(point.lat, point.lng))}>
            Open in Maps
          </Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    list: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, maxHeight: 200, overflow: "hidden", backgroundColor: colors.card },
    hit: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    hitText: { fontSize: typography.small, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
  }),
);
