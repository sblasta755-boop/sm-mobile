import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as XLSX from "xlsx";
import { cashAction, getCash } from "@/api/client";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { useManagesCash } from "@/components/TakeawayLink";
import {
  differenceText,
  movementName,
  MOVEMENTS,
  reportCsvText,
  reportFileName,
  reportHtml,
  reportRows,
  reportSections,
  type CashState,
  type DayReport,
  type Drawer,
} from "@/features/cash";
import { money, toMinor } from "@/features/checkout";
import { newClientToken } from "@/features/staffCart";
import { useSmartClean } from "@/features/store";
import { useTenantBranding } from "@/services/branding";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

type FormState =
  | { type: "open"; clientToken: string; amount: string; terminalId: string }
  | { type: "move"; clientToken: string; drawer: Drawer; kind: string; amount: string; reason: string }
  | { type: "count"; drawer: Drawer; amount: string; note: string };

type Format = "pdf" | "xlsx" | "csv";

/** Writes the report as a file and opens the share sheet, to save or send it. */
async function shareReport(format: Format, report: DayReport, organisation: string, color: string) {
  const uri = `${FileSystem.cacheDirectory}${reportFileName(report)}.${format}`;
  let mimeType = "text/csv";
  let UTI = "public.comma-separated-values-text";
  if (format === "pdf") {
    const printed = await Print.printToFileAsync({ html: reportHtml(report, organisation, color), width: 595, height: 842 });
    await FileSystem.deleteAsync(uri, { idempotent: true });
    await FileSystem.moveAsync({ from: printed.uri, to: uri });
    mimeType = "application/pdf";
    UTI = "com.adobe.pdf";
  } else if (format === "xlsx") {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      [`${report.title}, ${report.siteName}`],
      [organisation],
      [`${new Date(report.from).toLocaleString()} to ${new Date(report.to).toLocaleString()}`],
      [],
      ...reportRows(report),
    ]);
    sheet["!cols"] = [{ wch: 24 }, { wch: 36 }, { wch: 10 }, { wch: 14 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(book, sheet, "Report");
    const base64 = XLSX.write(book, { bookType: "xlsx", type: "base64" }) as string;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
    mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    UTI = "org.openxmlformats.spreadsheetml.sheet";
  } else {
    await FileSystem.writeAsStringAsync(uri, reportCsvText(report), { encoding: FileSystem.EncodingType.UTF8 });
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType, UTI, dialogTitle: report.title });
  else appAlert("Report ready", "Sharing isn't available on this device.");
}

/** A manager's cash-up: drawers, the X report and closing the day. The web app has the same screen
 * (components/pos/Cash.tsx). */
export default function CashScreen() {
  useThemeVersion();
  const insets = useSafeAreaInsets();
  const { state, currentUser } = useSmartClean();
  const allowed = useManagesCash();
  const branding = useTenantBranding();
  const token = state.accessToken;
  const mine = currentUser?.siteIds ?? [];
  const sites = state.sites.filter((s) => mine.length === 0 || mine.includes(s.id));
  const [chosen, setChosen] = useState("");
  const siteId = chosen || sites[0]?.id;
  const [cash, setCash] = useState<CashState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [report, setReport] = useState<DayReport | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  // Kept until the day is closed, so pressing again after a lost connection cannot close it twice.
  const dayToken = useRef<string | null>(null);
  // The site on screen, so a slow answer for another one is dropped.
  const wanted = useRef(siteId);
  wanted.current = siteId;

  const load = useCallback(async () => {
    if (!token || !siteId || !allowed) return;
    try {
      const next = await getCash(token, siteId);
      if (wanted.current !== siteId) return;
      setCash(next);
      setFailed(null);
    } catch (e) {
      if (wanted.current === siteId) setFailed(e instanceof Error ? e.message : "Could not load the cash drawers.");
    }
  }, [token, siteId, allowed]);

  useEffect(() => {
    setCash(null);
    dayToken.current = null;
    void load();
  }, [load]);

  const once = async (work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      appAlert("Could not do that", e instanceof Error ? e.message : "Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const send = (action: string, body: Record<string, unknown>, done?: () => void) =>
    once(async () => {
      const { report: shown, closedDrawer, ...next } = await cashAction(token!, siteId!, action, body);
      setCash(next);
      setForm(null);
      if (shown) setReport(shown);
      if (closedDrawer) {
        appAlert(
          differenceText(closedDrawer.differenceMinor ?? 0, next.currency),
          `${closedDrawer.name}: expected ${money(closedDrawer.expectedMinor ?? 0, next.currency)}, counted ${money(closedDrawer.countedMinor ?? 0, next.currency)}.`,
        );
      }
      done?.();
    });

  if (!allowed || !token) {
    return (
      <Screen title="Cash up">
        <Text style={styles.empty}>Cash up is not available to you.</Text>
      </Screen>
    );
  }

  const closeDay = () =>
    appAlert("Close the day?", "This makes the Z report for everything since the last one. It cannot be changed or undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Close the day",
        onPress: () => {
          dayToken.current ??= newClientToken();
          void send("day-close", { clientToken: dayToken.current }, () => {
            dayToken.current = null;
          });
        },
      },
    ]);

  const chip = (key: string, label: string, on: boolean, press: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={press} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
  const input = (label: string, value: string, change: (next: string) => void, decimal = false) => (
    <TextInput style={styles.input} accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.mutedForeground} keyboardType={decimal ? "decimal-pad" : "default"} maxLength={decimal ? 12 : 200} value={value} onChangeText={change} />
  );
  const sheet = (title: string, close: () => void, children: ReactNode) => (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1 }} accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: spacing.md + insets.bottom }]}>
          <Text style={styles.title}>{title}</Text>
          <ScrollView contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <Button variant="ghost" onPress={close}>
            Close
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  const amount = form ? toMinor(form.amount) : null;
  const days = cash?.days.filter((d) => `z ${d.number} ${new Date(d.to).toLocaleString()}`.toLowerCase().includes(query.toLowerCase())) ?? [];

  return (
    <Screen title="Cash up">
      {sites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {sites.map((s) => chip(s.id, s.name, s.id === siteId, () => setChosen(s.id)))}
        </ScrollView>
      ) : null}
      {!cash ? (
        failed ? <Text style={styles.empty}>{failed}</Text> : <ActivityIndicator color={colors.primary} />
      ) : (
        <View style={styles.stack}>
          <Button disabled={busy} onPress={() => setForm({ type: "open", clientToken: newClientToken(), amount: "", terminalId: "" })}>
            Open a drawer
          </Button>
          <Button variant="outline" loading={busy} onPress={() => void send("x-report", {})}>
            X report
          </Button>
          <Button variant="outline" disabled={busy} onPress={closeDay}>
            Close the day
          </Button>
          {cash.drawers.length === 0 ? <Text style={styles.empty}>No drawer is open. Cash taken now is not counted into any drawer.</Text> : null}
          {cash.drawers.map((d) => (
            <View key={d.id} style={styles.card}>
              <Text style={styles.title}>{d.name}</Text>
              <Text style={styles.hint}>
                Float {money(d.floatMinor, cash.currency)}. Opened {new Date(d.openedAt).toLocaleString()}
                {d.openedBy ? ` by ${d.openedBy}` : ""}
              </Text>
              {d.movements.map((m) => (
                <Text key={m.id} style={styles.body}>
                  {movementName(m.kind)} {money(m.amountMinor, cash.currency)}: {m.reason}
                </Text>
              ))}
              <Button variant="outline" disabled={busy} onPress={() => setForm({ type: "move", clientToken: newClientToken(), drawer: d, kind: "paid_out", amount: "", reason: "" })}>
                Cash in or out
              </Button>
              <Button disabled={busy} onPress={() => setForm({ type: "count", drawer: d, amount: "", note: "" })}>
                Count and close
              </Button>
            </View>
          ))}

          {cash.closed.length > 0 ? <Text style={styles.title}>Closed drawers</Text> : null}
          {cash.closed.map((d) => (
            <View key={d.id} style={styles.line}>
              <Text style={[styles.body, { flex: 1 }]}>
                {d.name}, {d.closedAt ? new Date(d.closedAt).toLocaleString() : ""}
              </Text>
              <Text style={styles.body}>{d.differenceMinor != null ? differenceText(d.differenceMinor, cash.currency) : ""}</Text>
            </View>
          ))}

          <Text style={styles.title}>Z reports</Text>
          {cash.days.length === 0 ? (
            <Text style={styles.empty}>No day has been closed yet.</Text>
          ) : (
            <>
              {input("Search number or date", query, setQuery)}
              {days.map((d) => (
                <Pressable key={d.id} accessibilityRole="button" disabled={busy} onPress={() => void send("day", { dayId: d.id })} style={styles.dayRow}>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Z{d.number}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.body}>{new Date(d.to).toLocaleDateString()}</Text>
                    <Text style={styles.hint}>Closed {new Date(d.to).toLocaleTimeString()}</Text>
                  </View>
                  {d.totalMinor != null ? <Text style={styles.title}>{money(d.totalMinor, cash.currency)}</Text> : null}
                </Pressable>
              ))}
              {days.length === 0 ? <Text style={styles.empty}>No reports match.</Text> : null}
            </>
          )}
        </View>
      )}

      {form?.type === "open" && cash
        ? sheet("Open a drawer", () => setForm(null), (
            <>
              {cash.tills.length > 0 ? (
                <View style={styles.wrap}>
                  {[{ id: "", name: "Main drawer" }, ...cash.tills].map((t) => chip(t.id || "main", t.name, form.terminalId === t.id, () => setForm({ ...form, terminalId: t.id })))}
                </View>
              ) : null}
              <Text style={styles.hint}>Count the cash that starts in the drawer.</Text>
              {input("Opening float", form.amount, (next) => setForm({ ...form, amount: next }), true)}
              <Button loading={busy} disabled={amount == null} onPress={() => void send("open", { clientToken: form.clientToken, floatMinor: amount, terminalId: form.terminalId || null })}>
                Open
              </Button>
            </>
          ))
        : null}
      {form?.type === "move"
        ? sheet(`Cash in or out: ${form.drawer.name}`, () => setForm(null), (
            <>
              <View style={styles.wrap}>{MOVEMENTS.map(([key, label]) => chip(key, label, form.kind === key, () => setForm({ ...form, kind: key })))}</View>
              {input("Amount", form.amount, (next) => setForm({ ...form, amount: next }), true)}
              {input("Reason", form.reason, (reason) => setForm({ ...form, reason }))}
              <Button
                loading={busy}
                disabled={!amount || !form.reason.trim()}
                onPress={() => void send("movement", { clientToken: form.clientToken, shiftId: form.drawer.id, kind: form.kind, amountMinor: amount, reason: form.reason.trim() })}
              >
                Record
              </Button>
            </>
          ))
        : null}
      {form?.type === "count"
        ? sheet(`Count and close: ${form.drawer.name}`, () => setForm(null), (
            <>
              <Text style={styles.hint}>Count all the cash in the drawer, float included. The difference shows after you close it.</Text>
              {input("Cash counted", form.amount, (next) => setForm({ ...form, amount: next }), true)}
              {input("Note (optional)", form.note, (note) => setForm({ ...form, note }))}
              <Button loading={busy} disabled={amount == null} onPress={() => void send("close", { shiftId: form.drawer.id, countedMinor: amount, note: form.note.trim() || null })}>
                Close drawer
              </Button>
            </>
          ))
        : null}

      {report
        ? sheet(report.title, () => setReport(null), (
            <>
              <Text style={styles.hint}>
                {report.siteName}. {new Date(report.from).toLocaleString()} to {new Date(report.to).toLocaleString()}
                {report.closedBy ? `. Closed by ${report.closedBy}` : ""}
              </Text>
              <View style={styles.wrap}>
                {(
                  [
                    ["csv", "CSV"],
                    ["xlsx", "Excel"],
                    ["pdf", "PDF"],
                  ] as const
                ).map(([format, label]) =>
                  chip(format, label, false, () => void once(() => shareReport(format, report, state.tenant?.name || branding.name, branding.primaryColor))),
                )}
              </View>
              {["Total billed", "Takings after tips and refunds", "Bills closed"]
                .flatMap((label) => report.summary.filter((r) => r.label === label))
                .map((r) => (
                  <View key={r.label} style={styles.stat}>
                    <Text style={styles.hint}>{r.label}</Text>
                    <Text style={styles.statValue}>{r.amountMinor != null ? money(r.amountMinor, report.currency) : (r.qty ?? "")}</Text>
                  </View>
                ))}
              {reportSections(report).map((s) => (
                <View key={s.title} style={styles.section}>
                  <Text style={styles.title}>{s.title}</Text>
                  {s.rows.map((r, i) => (
                    <View key={i} style={styles.line}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.body}>
                          {r.qty != null && r.amountMinor != null ? `${r.qty} x ` : ""}
                          {r.label}
                        </Text>
                        {r.note ? <Text style={styles.hint}>{r.note}</Text> : null}
                      </View>
                      <Text style={styles.body}>{r.amountMinor != null ? money(r.amountMinor, report.currency) : (r.qty ?? "")}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </>
          ))
        : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chips: { gap: spacing.sm, paddingBottom: spacing.sm },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.foreground },
    chipTextOn: { color: colors.primaryForeground },
    input: { minHeight: 44, borderWidth: 1, borderColor: colors.input, borderRadius: radius.xl, paddingHorizontal: spacing.md, fontSize: typography.body, color: colors.foreground },
    empty: { fontSize: typography.body, color: colors.mutedForeground, textAlign: "center", padding: spacing.md },
    card: { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.card },
    line: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
    section: { gap: 2, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl },
    stat: { padding: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary },
    statValue: { fontSize: typography.body + 8, fontWeight: "800", color: colors.foreground },
    dayRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.card },
    badge: { minWidth: 44, height: 44, paddingHorizontal: spacing.sm, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
    badgeText: { fontWeight: "800", color: colors.primary },
    title: { fontSize: typography.body, fontWeight: "800", color: colors.foreground },
    body: { fontSize: typography.small, color: colors.foreground },
    hint: { fontSize: typography.small, color: colors.mutedForeground },
    backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
    sheet: { maxHeight: "90%", backgroundColor: colors.card, borderTopLeftRadius: radius.xl + 10, borderTopRightRadius: radius.xl + 10, padding: spacing.lg, gap: spacing.sm },
    stack: { gap: spacing.sm },
  }),
);
