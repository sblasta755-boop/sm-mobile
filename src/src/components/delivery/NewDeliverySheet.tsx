import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { ChoiceField } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { createDelivery, findSavedAddresses, listDeliveryRiders, quoteDeliveryFee } from "@/api/client";
import { AddressSearchField } from "@/components/delivery/AddressSearchField";
import {
  centsToInput,
  newRequestId,
  pinSummary,
  toCents,
  type DeliveryConfig,
  type DeliveryQuote,
  type DeliveryRider,
  type SavedAddressHit,
  riderLabel,
} from "@/domain/delivery";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const fail = (title: string, e: unknown) => appAlert(title, e instanceof Error ? e.message : "Please try again.");
const STEPS = ["Pick up", "Deliver to", "Rider"];

/** A manual delivery in three short steps: where from, where to, and who takes it. */
export function NewDeliverySheet({
  token,
  config,
  sites,
  siteId: initialSite,
  onClose,
  onCreated,
}: {
  token: string;
  config: DeliveryConfig;
  sites: { id: string; name: string }[];
  siteId: string | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  useThemeVersion();
  // One id for this sheet, so pressing Create twice makes one delivery (the server answers a repeat with the first).
  const requestId = useRef(newRequestId());
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [siteId, setSiteId] = useState(initialSite ?? sites[0]?.id ?? "");
  const [reference, setReference] = useState("");
  const [items, setItems] = useState("");
  const [pickupName, setPickupName] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [pickupContact, setPickupContact] = useState("");
  const [dropName, setDropName] = useState("");
  const [dropAddress, setDropAddress] = useState("");
  const [dropContact, setDropContact] = useState("");
  const [dropNotes, setDropNotes] = useState("");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [saved, setSaved] = useState<SavedAddressHit[]>([]);
  const [savedQuery, setSavedQuery] = useState("");
  const [fee, setFee] = useState("");
  const [cash, setCash] = useState("");
  const [note, setNote] = useState("");
  const [riderId, setRiderId] = useState("");
  const [riders, setRiders] = useState<DeliveryRider[]>([]);

  useEffect(() => {
    listDeliveryRiders(token, siteId || null).then(setRiders).catch(() => setRiders([]));
  }, [token, siteId]);

  // What the site's fee rule suggests. With a confirmed pin the server measures the distance, so a banded rule can
  // price it and an address outside the area is flagged. Without a pin a flat fee still fills in at once.
  const [suggested, setSuggested] = useState<{ cents: number; reason: string } | null>(null);
  const feeTouched = useRef(false);
  useEffect(() => {
    if (!siteId) return;
    let live = true;
    setSuggested(null);
    setQuote(null);
    quoteDeliveryFee(token, siteId, pin ? { dropoff: pin } : {})
      .then((q) => {
        if (!live || !q.configured) return;
        setQuote(q);
        if (q.feeCents <= 0) return;
        setSuggested({ cents: q.feeCents, reason: q.reason });
        if (!feeTouched.current) setFee(centsToInput(q.feeCents));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [token, siteId, pin]);

  // Find a client's saved address by name, phone or label (a dispatcher read, audited on the server).
  useEffect(() => {
    const text = savedQuery.trim();
    if (text.length < 2) {
      setSaved([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      findSavedAddresses(token, text)
        .then((r) => live && setSaved(r))
        .catch(() => live && setSaved([]));
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [token, savedQuery]);

  const fillFromSaved = (hit: SavedAddressHit) => {
    setDropName(hit.clientName);
    setDropContact(hit.clientPhone);
    setDropAddress(hit.address);
    setDropNotes(hit.notes);
    setPin({ lat: hit.latitude, lng: hit.longitude });
    setSaved([]);
    setSavedQuery("");
  };

  const blocked = step === 1 && dropAddress.trim().length < 3 ? "Add the address to deliver to" : null;
  const last = step === STEPS.length - 1;

  const create = async (confirmedOutside = false) => {
    if (saving) return;
    if (quote?.outsideArea && !confirmedOutside) {
      appAlert("Outside the delivery area", "This address is outside where this site delivers. Create the delivery anyway?", [
        { text: "Go back", style: "cancel" },
        { text: "Create it", onPress: () => void create(true) },
      ]);
      return;
    }
    setSaving(true);
    try {
      await createDelivery(token, {
        siteId: siteId || null,
        reference,
        itemsSummary: items,
        note,
        pickupName,
        pickupAddress,
        pickupContact,
        dropoffName: dropName,
        dropoffAddress: dropAddress,
        dropoffContact: dropContact,
        dropoffNotes: dropNotes,
        feeCents: toCents(fee),
        cashDueCents: toCents(cash),
        suggestedFeeCents: suggested?.cents,
        dropoffLat: pin?.lat,
        dropoffLng: pin?.lng,
        riderId: riderId || null,
        requestId: requestId.current,
      });
      onCreated();
    } catch (e) {
      fail("Could not create the delivery", e);
      setSaving(false);
    }
  };

  return (
    <Sheet title="New delivery" onClose={() => !saving && onClose()}>
      <View style={styles.bars} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={[styles.bar, i <= step && styles.barOn]} />
        ))}
      </View>
      <Text style={styles.muted}>
        Step {step + 1} of {STEPS.length}: {STEPS[step]}
      </Text>
      <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
        {step === 0 ? (
          <>
            {sites.length > 1 ? (
              <ChoiceField label="Site" value={siteId} choices={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={setSiteId} />
            ) : null}
            <InputField label="Reference (order number)" value={reference} onChange={setReference} maxLength={60} />
            <InputField label="What is being delivered" value={items} onChange={setItems} maxLength={300} />
            <InputField label="Collect from" value={pickupName} onChange={setPickupName} maxLength={120} />
            <AddressSearchField
              token={token}
              label="Pick-up address"
              placeholder="Search for the pick-up place"
              value={pickupAddress}
              onChange={setPickupAddress}
              point={null}
              onPick={(hit) => setPickupAddress(hit.displayName)}
            />
            <InputField label="Pick-up phone" value={pickupContact} onChange={setPickupContact} keyboard="phone-pad" maxLength={60} />
          </>
        ) : null}
        {step === 1 ? (
          <>
            <InputField label="Customer name" value={dropName} onChange={setDropName} maxLength={120} />
            <InputField label="Find a saved client or address" value={savedQuery} onChange={setSavedQuery} placeholder="Name, phone or place" maxLength={60} />
            {saved.map((hit) => (
              <Button key={hit.id} variant="outline" onPress={() => fillFromSaved(hit)}>
                {`${hit.clientName}: ${hit.label ? `${hit.label}, ` : ""}${hit.address}`}
              </Button>
            ))}
            <AddressSearchField
              token={token}
              value={dropAddress}
              onChange={setDropAddress}
              point={pin}
              onPick={(hit) => {
                setDropAddress(hit.displayName);
                setPin({ lat: hit.latitude, lng: hit.longitude });
              }}
            />
            {pinSummary(quote) ? <Text style={styles.muted}>{pinSummary(quote)}</Text> : null}
            <InputField label="Customer phone" value={dropContact} onChange={setDropContact} keyboard="phone-pad" maxLength={60} />
            <InputField label="Gate code, floor, where to leave it" value={dropNotes} onChange={setDropNotes} maxLength={300} />
            <InputField
              label="Delivery fee (R)"
              value={fee}
              onChange={(v) => {
                feeTouched.current = true;
                setFee(v);
              }}
              keyboard="decimal-pad"
              maxLength={12}
            />
            {suggested ? <Text style={styles.muted}>{`From the site's fee rule: ${suggested.reason}. You can change it.`}</Text> : null}
            {config.cashAllowed ? (
              <InputField label="Cash to collect at the door (R)" value={cash} onChange={setCash} keyboard="decimal-pad" maxLength={12} />
            ) : null}
          </>
        ) : null}
        {step === 2 ? (
          <>
            <ChoiceField
              label="Give it to a rider now"
              value={riderId}
              choices={[
                { value: "", label: "Choose later" },
                ...riders.map((r) => ({ value: r.id, label: riderLabel(r) })),
              ]}
              onChange={setRiderId}
            />
            {riders.length === 0 ? <Text style={styles.muted}>No riders yet. Choose the roles that ride in Settings.</Text> : null}
            <InputField label="Note for the rider" value={note} onChange={setNote} maxLength={500} />
          </>
        ) : null}
      </ScrollView>
      {blocked ? <Text style={styles.muted}>{blocked}</Text> : null}
      <View style={styles.actions}>
        {step > 0 ? (
          <Button variant="outline" fullWidth={false} style={styles.grow} disabled={saving} onPress={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {last ? (
          <Button fullWidth={false} style={styles.grow} loading={saving} disabled={saving} onPress={() => void create()}>
            Create delivery
          </Button>
        ) : (
          <Button fullWidth={false} style={styles.grow} disabled={!!blocked} onPress={() => setStep(step + 1)}>
            Next
          </Button>
        )}
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bars: { flexDirection: "row", gap: 4 },
    bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.muted },
    barOn: { backgroundColor: colors.primary },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    body: { maxHeight: 420 },
    stack: { gap: spacing.md, paddingVertical: spacing.sm },
    actions: { flexDirection: "row", gap: spacing.sm },
    grow: { flex: 1 },
  }),
);
