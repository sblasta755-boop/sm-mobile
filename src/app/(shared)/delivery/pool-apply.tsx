import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { FormSteps } from "@/components/FormSteps";
import { appAlert } from "@/components/Dialog";
import { Checkbox } from "@/components/Checkbox";
import { ChoiceField } from "@/components/labels/common";
import { InputField } from "@/components/labels/fields";
import {
  APPLICATION_STEPS,
  DOCUMENT_LIST,
  EMPTY_APPLICATION,
  PAYOUT_TEXT,
  POOL_AREAS,
  TERMS_PLACEHOLDER,
  VEHICLE_LABEL,
  applicationProblem,
  pool,
  type PoolApplicationDraft,
  type VehicleKind,
} from "@/domain/pool";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

/** A rider's application to the Soma rider pool, in short steps. SCREENS ONLY: it uploads no document, asks for no
 * identity number and no bank details, and submitting ends in "not available yet". */
export default function PoolApplyScreen() {
  useThemeVersion();
  const [d, setD] = useState<PoolApplicationDraft>(EMPTY_APPLICATION);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<PoolApplicationDraft>) => setD({ ...d, ...patch });
  const problem = (k: (typeof APPLICATION_STEPS)[number]) => applicationProblem(k, d);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const r = await pool.apply(d);
      appAlert("Soma rider pool", r.message, [{ text: "OK", onPress: () => router.back() }]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSteps
      title="Join the Soma rider pool"
      backTo="/delivery"
      submitLabel="Send my application"
      saving={saving}
      onSubmit={() => void submit()}
      steps={[
        {
          key: "about",
          title: "About you",
          blocked: problem("about"),
          content: (
            <>
              <InputField label="Your name" value={d.displayName} onChange={(displayName) => set({ displayName })} maxLength={80} />
              <InputField label="Phone" value={d.phone} onChange={(phone) => set({ phone })} keyboard="phone-pad" maxLength={20} />
            </>
          ),
        },
        {
          key: "vehicle",
          title: "How you ride",
          blocked: problem("vehicle"),
          content: (
            <>
              <ChoiceField
                label="How you ride"
                value={d.vehicle}
                choices={(Object.keys(VEHICLE_LABEL) as VehicleKind[]).map((k) => ({ value: k, label: VEHICLE_LABEL[k] }))}
                onChange={(v) => set({ vehicle: v as VehicleKind })}
              />
              {d.vehicle && d.vehicle !== "bicycle" ? (
                <InputField label="Number plate" value={d.plate} onChange={(plate) => set({ plate: plate.toUpperCase() })} maxLength={12} />
              ) : null}
            </>
          ),
        },
        {
          key: "areas",
          title: "Where and when",
          blocked: problem("areas"),
          content: (
            <>
              {POOL_AREAS.map((a) => (
                <View key={a} style={styles.row}>
                  <Checkbox checked={d.areas.includes(a)} onChange={(on) => set({ areas: on ? [...d.areas, a] : d.areas.filter((x) => x !== a) })} />
                  <Text style={styles.line}>{a}</Text>
                </View>
              ))}
              <InputField label="When you usually ride (optional)" value={d.hours} onChange={(hours) => set({ hours })} maxLength={80} />
            </>
          ),
        },
        {
          key: "documents",
          title: "Documents",
          blurb: "Nothing is uploaded now.",
          content: (
            <>
              {DOCUMENT_LIST.map((x) => (
                <Text key={x} style={styles.sub}>
                  {"\u2022 "}
                  {x}
                </Text>
              ))}
            </>
          ),
        },
        {
          key: "payouts",
          title: "Payouts",
          blurb: "No bank details are asked for here.",
          content: <Text style={styles.sub}>{PAYOUT_TEXT}</Text>,
        },
        {
          key: "terms",
          title: "Terms",
          blocked: problem("terms"),
          content: (
            <>
              <Text style={styles.box}>{TERMS_PLACEHOLDER}</Text>
              <View style={styles.row}>
                <Checkbox checked={d.agreed} onChange={(agreed) => set({ agreed })} />
                <Text style={styles.line}>I have read the terms</Text>
              </View>
            </>
          ),
        },
        {
          key: "review",
          title: "Review",
          content: (
            <>
              <Text style={styles.line}>Name: {d.displayName}</Text>
              <Text style={styles.line}>Phone: {d.phone}</Text>
              <Text style={styles.line}>
                Rides: {d.vehicle ? VEHICLE_LABEL[d.vehicle] : ""}
                {d.plate ? `, ${d.plate}` : ""}
              </Text>
              <Text style={styles.line}>Areas: {d.areas.join(", ")}</Text>
            </>
          ),
        },
      ]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    line: { fontSize: typography.body, color: colors.foreground },
    sub: { fontSize: typography.small, color: colors.mutedForeground },
    box: { fontSize: typography.small, color: colors.mutedForeground, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  }),
);
