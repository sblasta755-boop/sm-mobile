import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { SearchableList } from "@/components/SearchableList";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { DiscScanner } from "@/components/carwash/DiscScanner";
import { createCarWashJob, listCarWashBays, listCarWashPackages } from "@/api/client";
import { newRequestId, type CarWashBay, type CarWashMe, type CarWashPackage } from "@/domain/carWash";
import { isFieldRole } from "@/features/roles";
import { formatMoney } from "@/domain/payment";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");

/** A new job in two short steps: the car, then what it is having. */
export function NewJobSheet({
  token,
  siteId,
  me,
  selfIsField,
  onClose,
  onCreated,
}: {
  token: string;
  siteId: string;
  me: CarWashMe;
  selfIsField: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  useThemeVersion();
  const { state } = useSmartClean();
  // One id for this sheet, so pressing Create twice makes one job (the server answers a repeat with the first).
  const requestId = useRef(newRequestId());
  const [bays, setBays] = useState<CarWashBay[]>([]);
  const [packages, setPackages] = useState<CarWashPackage[] | null>(null);
  const [plate, setPlate] = useState("");
  const [note, setNote] = useState("");
  const [scanning, setScanning] = useState(false);
  const [damage, setDamage] = useState("");
  const [bayId, setBayId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [step, setStep] = useState(0);

  useEffect(() => {
    listCarWashBays(token, siteId).then(setBays).catch(() => setBays([]));
    listCarWashPackages(token, siteId)
      .then(setPackages)
      .catch((e) => {
        setPackages([]);
        fail("Could not load packages", e);
      });
  }, [token, siteId]);

  const staff = useMemo(
    () => state.users.filter((u) => isFieldRole(u.role) && u.siteIds.includes(siteId)),
    [state.users, siteId],
  );
  const washers = packages?.filter((p) => p.kind === "package" && p.active) ?? [];
  const addons = packages?.filter((p) => p.kind === "addon" && p.active) ?? [];
  const total =
    (washers.find((p) => p.id === packageId)?.priceCents ?? 0) +
    addons.filter((a) => addonIds.includes(a.id)).reduce((sum, a) => sum + a.priceCents, 0);
  const ready = !!packageId && (selfIsField || !!assigneeId) && (!me.config.requirePlate || !!plate.trim());

  const create = async () => {
    try {
      await createCarWashJob(token, {
        siteId,
        bayId: bayId || null,
        plate,
        vehicleNote: note,
        damageNote: damage,
        packageId,
        addonIds,
        assigneeId: selfIsField ? null : assigneeId,
        requestId: requestId.current,
      });
      onCreated();
    } catch (e) {
      fail("Could not create the job", e);
    }
  };

  const blocked =
    step === 0
      ? me.config.requirePlate && !plate.trim()
        ? "Add the number plate"
        : null
      : !packageId
        ? "Choose a package"
        : !selfIsField && !assigneeId
          ? "Choose who washes it"
          : null;

  return (
    <Sheet title="New job" onClose={onClose}>
      <View style={styles.bars} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: 2, now: step + 1 }}>
        <View style={[styles.bar, styles.barOn]} />
        <View style={[styles.bar, step === 1 && styles.barOn]} />
      </View>
      <Text style={styles.muted}>
        Step {step + 1} of 2: {step === 0 ? "The car" : "The wash"}
      </Text>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
        {step === 0 ? (
          <>
            <InputField label="Number plate" value={plate} onChange={setPlate} maxLength={20} />
            {scanning ? (
              <DiscScanner
                onClose={() => setScanning(false)}
                onRead={(disc) => {
                  setPlate(disc.plate);
                  setNote(disc.vehicle);
                  setScanning(false);
                }}
              />
            ) : (
              <Button variant="outline" onPress={() => setScanning(true)} icon={<Ionicons name="scan-outline" size={18} color={colors.primary} />}>
                Scan licence disc
              </Button>
            )}
            <InputField label="Vehicle (colour, make)" value={note} onChange={setNote} maxLength={200} />
            {bays.length > 0 ? (
              <ChoiceField
                label="Bay"
                value={bayId}
                choices={[{ value: "", label: "No bay" }, ...bays.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))]}
                onChange={setBayId}
              />
            ) : null}
            {me.config.askDamageNote ? (
              <InputField label="Damage already on the car" value={damage} onChange={setDamage} maxLength={2000} />
            ) : null}
          </>
        ) : packages === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : washers.length === 0 ? (
          <Text style={styles.muted}>No wash packages yet. Add them in Car wash settings, under Menu.</Text>
        ) : (
          <>
            <SearchableList items={washers} fields={(p) => [p.name]} label="Search washes">
              {(shown) => (
                <View style={styles.stack} accessibilityRole="radiogroup">
                  {shown.map((p) => {
                    const on = packageId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        onPress={() => setPackageId(p.id)}
                        style={[styles.option, on && styles.optionOn]}
                      >
                        <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? colors.primary : colors.border} />
                        <View style={styles.grow}>
                          <Text style={styles.name}>{p.name}</Text>
                          <Text style={styles.muted}>{p.durationMinutes} min</Text>
                        </View>
                        <Text style={styles.name}>{formatMoney(p.priceCents)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </SearchableList>
            {addons.length > 0 ? (
              <View style={styles.stack}>
                <Text style={styles.name}>Extras</Text>
                <SearchableList items={addons} fields={(a) => [a.name]} label="Search extras">
                  {(shown) => (
                    <View style={styles.chips}>
                      {shown.map((a) => {
                        const on = addonIds.includes(a.id);
                        return (
                          <Pressable
                            key={a.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            onPress={() => setAddonIds(on ? addonIds.filter((id) => id !== a.id) : [...addonIds, a.id])}
                            style={[styles.chip, on && styles.chipOn]}
                          >
                            <Text style={[styles.chipText, on && styles.chipTextOn]}>
                              {a.name}, {formatMoney(a.priceCents)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </SearchableList>
              </View>
            ) : null}
            {!selfIsField ? (
              <ChoiceField
                label="Washed by"
                value={assigneeId}
                choices={staff.map((u) => ({ value: u.id, label: u.name }))}
                onChange={setAssigneeId}
              />
            ) : null}
          </>
        )}
      </ScrollView>
      {step === 1 ? (
        <View style={styles.total}>
          <Text style={styles.muted}>Total</Text>
          <Text style={styles.totalValue}>{formatMoney(total)}</Text>
        </View>
      ) : null}
      {blocked ? <Text style={styles.blocked}>{blocked}</Text> : null}
      <View style={styles.row}>
        {step === 1 ? (
          <View style={styles.grow}>
            <Button variant="outline" onPress={() => setStep(0)}>
              Back
            </Button>
          </View>
        ) : null}
        <View style={styles.grow}>
          {step === 0 ? (
            <Button disabled={Boolean(blocked)} onPress={() => setStep(1)}>
              Next
            </Button>
          ) : (
            <Button disabled={!ready} onPress={create}>
              Create job
            </Button>
          )}
        </View>
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    body: { flexShrink: 1 },
    grow: { flex: 1 },
    row: { flexDirection: "row", gap: spacing.sm },
    bars: { flexDirection: "row", gap: spacing.xs },
    bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.muted },
    barOn: { backgroundColor: colors.primary },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    blocked: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
    name: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    option: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
    optionOn: { borderColor: colors.primary, backgroundColor: colors.accent },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    total: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    totalValue: { fontSize: typography.title, fontWeight: "800", color: colors.foreground },
  }),
);
