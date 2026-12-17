import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Button } from "@/components/Button";
import { parseLicenceDisc, type DiscDetails } from "@/domain/licenceDisc";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** Reads a vehicle licence disc with the camera. */
export function DiscScanner({ onRead, onClose }: { onRead: (details: DiscDetails) => void; onClose: () => void }) {
  useThemeVersion();
  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState<string | null>(null);
  // The camera reports the same barcode many times a second.
  const done = useRef(false);

  const read = (text: string) => {
    if (done.current) return;
    const details = parseLicenceDisc(text);
    if (!details) return setError("That barcode is not a vehicle licence disc.");
    done.current = true;
    onRead(details);
  };

  return (
    <View style={styles.box}>
      {permission?.granted ? (
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["pdf417"] }}
          onBarcodeScanned={(result) => read(result.data)}
        />
      ) : (
        <Button variant="outline" onPress={() => requestPermission()}>
          Allow camera
        </Button>
      )}
      <Text style={styles.muted}>Point the camera at the barcode on the licence disc.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button variant="ghost" onPress={onClose}>
        Stop scanning
      </Button>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    box: { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.sm },
    camera: { height: 200, borderRadius: radius.md, overflow: "hidden" },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    error: { fontSize: typography.small, color: colors.destructive },
  }),
);
