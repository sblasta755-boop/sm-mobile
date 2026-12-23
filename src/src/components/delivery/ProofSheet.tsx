import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { InputField, Sheet } from "@/components/labels/fields";
import { PhotoCapture } from "@/components/PhotoCapture";
import { setDeliveryStatus } from "@/api/client";
import { toCents, type Delivery, type DeliveryConfig } from "@/domain/delivery";
import { formatMoney } from "@/domain/payment";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** The rider's last step: the code the customer gives (or a photo), the cash collected and any tip. Locks until the
 * server answers, and the server refuses a wrong code, so nothing is marked delivered by a stray tap. */
export function ProofSheet({
  token,
  delivery,
  config,
  onClose,
  onDone,
}: {
  token: string;
  delivery: Delivery;
  config: DeliveryConfig;
  onClose: () => void;
  onDone: () => void;
}) {
  useThemeVersion();
  const [code, setCode] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [cash, setCash] = useState(delivery.cashDueCents ? String(delivery.cashDueCents / 100) : "");
  const [tip, setTip] = useState("");
  const [busy, setBusy] = useState(false);
  const wantsCode = config.proofMode !== "photo";
  const wantsPhoto = config.proofMode !== "code";
  const proofOk = config.proofMode === "code" ? code.length > 0 : config.proofMode === "photo" ? photos.length > 0 : photos.length > 0 || code.length > 0;
  const ready = proofOk && (!delivery.cashDueCents || cash.trim() !== "");

  const submit = async () => {
    if (busy || !ready) return;
    setBusy(true);
    try {
      await setDeliveryStatus(token, delivery.id, {
        status: "delivered",
        code: code || undefined,
        photoUrl: photos[0] || undefined,
        cashCollectedCents: delivery.cashDueCents ? toCents(cash) : undefined,
        tipCents: tip.trim() ? toCents(tip) : undefined,
      });
      onDone();
    } catch (e) {
      fail("Could not mark it delivered", e);
      setBusy(false);
    }
  };

  return (
    <Sheet title="Hand it over" onClose={() => !busy && onClose()}>
      <Text style={styles.muted}>{delivery.dropoff.name || delivery.dropoff.address}</Text>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
        {wantsCode ? (
          <View style={styles.field}>
            <Text style={styles.label}>Code from the customer</Text>
            <TextInput
              style={styles.code}
              accessibilityLabel="Code from the customer"
              keyboardType="number-pad"
              maxLength={4}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, ""))}
            />
          </View>
        ) : null}
        {wantsPhoto ? (
          <View style={styles.field}>
            <Text style={styles.label}>{config.proofMode === "either" ? "Or a photo of the handover" : "Photo of the handover"}</Text>
            <PhotoCapture token={token} files={photos} onChange={setPhotos} label="Take a photo" max={1} />
          </View>
        ) : null}
        {delivery.cashDueCents > 0 ? (
          <InputField label={`Cash collected (R), owed ${formatMoney(delivery.cashDueCents)}`} value={cash} onChange={setCash} keyboard="decimal-pad" maxLength={12} />
        ) : null}
        <InputField label="Tip (R), if they gave one" value={tip} onChange={setTip} keyboard="decimal-pad" maxLength={12} />
      </ScrollView>
      <Button loading={busy} disabled={!ready || busy} onPress={() => void submit()}>
        Mark delivered
      </Button>
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { maxHeight: 420 },
    stack: { gap: spacing.md, paddingVertical: spacing.sm },
    field: { gap: spacing.xs },
    label: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    code: { height: 60, textAlign: "center", fontSize: 28, fontWeight: "800", letterSpacing: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, color: colors.foreground },
  }),
);
