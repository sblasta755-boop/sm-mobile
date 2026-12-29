import { useEffect, useState } from "react";
import { Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { getReservationSettings, listReservationRequests, quoteReservation } from "@/api/client";
import { appAlert } from "@/components/Dialog";
import { FormSteps } from "@/components/FormSteps";
import { Field } from "@/components/reservations";
import { Screen } from "@/components/Screen";
import type { Reservation } from "@/domain/reservations";
import { useSmartClean } from "@/features/store";
import { colors, typography, useThemeVersion } from "@/theme";

const AMOUNTS = [
  ["hireFeeCents", "Hire fee"],
  ["minSpendCents", "Minimum spend"],
  ["depositCents", "Deposit"],
] as const;

/** Price a venue request. Sending it holds the space until the quote runs out. */
export default function ReservationQuoteScreen() {
  useThemeVersion();
  const params = useLocalSearchParams<{ siteId: string; id: string }>();
  const { state } = useSmartClean();
  const token = state.accessToken;
  const [booking, setBooking] = useState<Reservation | null>(null);
  const [error, setError] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    const siteId = String(params.siteId ?? "");
    Promise.all([listReservationRequests(token, siteId), getReservationSettings(token, siteId)])
      .then(([list, settings]) => {
        const found = list.items.find((b) => b.id === params.id);
        if (!found) throw new Error("This request is no longer waiting.");
        // Starts from the last quote, else the space's usual prices.
        const from = found.quote ?? settings.config.venueSpaces.find((s) => s.key === found.space);
        setAmounts(Object.fromEntries(AMOUNTS.map(([k]) => [k, from?.[k] ? String(from[k] / 100) : ""])));
        setNote(found.quote?.message ?? "");
        setBooking(found);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the request"));
  }, [token, params.siteId, params.id]);

  if (!booking) {
    return (
      <Screen title="Quote" backTo="/reservations">
        <Text style={{ fontSize: typography.small, color: colors.mutedForeground }}>{error || "Loading..."}</Text>
      </Screen>
    );
  }

  const cents = (key: string) => Math.round(Number((amounts[key] || "0").replace(",", ".")) * 100);
  const bad = AMOUNTS.some(([k]) => !Number.isFinite(cents(k)) || cents(k) < 0);

  const submit = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      await quoteReservation(token, booking.id, {
        hireFeeCents: cents("hireFeeCents"),
        minSpendCents: cents("minSpendCents"),
        depositCents: cents("depositCents"),
        message: note,
      });
      router.back();
    } catch (e) {
      appAlert("Could not send the quote", e instanceof Error ? e.message : undefined);
      setSaving(false);
    }
  };

  return (
    <FormSteps
      title={`Quote for ${booking.name}`}
      backTo="/reservations"
      submitLabel="Send quote"
      saving={saving}
      onSubmit={submit}
      steps={[
        {
          key: "quote",
          title: "Quote",
          blurb: `${booking.spaceName}, ${booking.date}, ${booking.time} to ${booking.endTime}`,
          blocked: bad ? "Check the amounts" : null,
          content: (
            <>
              {AMOUNTS.map(([key, label]) => (
                <Field
                  key={key}
                  label={`${label} (leave empty for none)`}
                  value={amounts[key] ?? ""}
                  onChange={(v) => setAmounts((a) => ({ ...a, [key]: v }))}
                  keyboard="numbers-and-punctuation"
                  maxLength={10}
                />
              ))}
              <Field label="Message to the guest (optional)" value={note} onChange={setNote} multiline maxLength={500} />
            </>
          ),
        },
      ]}
    />
  );
}
