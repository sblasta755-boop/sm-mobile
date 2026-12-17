import { useState } from "react";
import { Pressable, StyleSheet, Text, View, ScrollView, TextInput } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import * as XLSX from "xlsx";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { appAlert } from "@/components/Dialog";
import { MonthTiles } from "@/components/MonthCalendar";
import { SelectField } from "@/components/SelectField";
import { getAttendanceTimesheet, getClosedDays } from "@/api/client";
import {
  REGISTER_MODES,
  loadRegisterData,
  periodLabel,
  rangeProblem,
  registerPeople,
  showOptions,
  registerCsv,
  registerFileName,
  registerHtml,
  registerRange,
  registerTables,
  shadeRoleRows,
  sheetRows,
  shiftDay,
  shiftMonth,
  type RegisterInput,
  type RegisterMode,
  type RegisterShow,
} from "@/domain/attendanceRegister";
import { dayKey, monthTitle, parseDayKey } from "@/domain/calendarGrid";
import { isFieldRole, roleLabel } from "@/features/roles";
import { useSmartClean } from "@/features/store";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";

const ALL = "All sites";

type Output = "print" | "pdf" | "xlsx" | "csv";

const FILES = [
  { value: "pdf", label: "PDF", icon: "document-text-outline" },
  { value: "xlsx", label: "Excel", icon: "grid-outline" },
  { value: "csv", label: "CSV", icon: "list-outline" },
] as const;

// A4 landscape explicitly: the print engines default to portrait Letter.
const PAGE = { width: 842, height: 595 };

/** Writes the register as a file and opens the share sheet, to save or send it. */
async function shareRegister(output: Exclude<Output, "print">, input: RegisterInput) {
  const uri = `${FileSystem.cacheDirectory}${registerFileName(input.range)}.${output}`;
  let mimeType = "text/csv";
  let UTI = "public.comma-separated-values-text";
  if (output === "pdf") {
    const printed = await Print.printToFileAsync({ html: registerHtml(input), ...PAGE });
    await FileSystem.deleteAsync(uri, { idempotent: true });
    await FileSystem.moveAsync({ from: printed.uri, to: uri });
    mimeType = "application/pdf";
    UTI = "com.adobe.pdf";
  } else if (output === "xlsx") {
    const doc = registerTables(input);
    const book = XLSX.utils.book_new();
    for (const table of doc.tables) {
      const sheet = XLSX.utils.aoa_to_sheet(sheetRows(doc, table));
      sheet["!cols"] = table.head.map((h, i) => ({ wch: i === 0 && h !== "#" ? 24 : table.grid ? 7 : 16 }));
      XLSX.utils.book_append_sheet(book, sheet, table.name);
    }
    const file = XLSX.write(book, { bookType: "xlsx", type: "array" });
    const base64 = shadeRoleRows(XLSX.CFB, file, doc, "base64") as string;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
    mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    UTI = "org.openxmlformats.spreadsheetml.sheet";
  } else {
    await FileSystem.writeAsStringAsync(uri, registerCsv(input), { encoding: FileSystem.EncodingType.UTF8 });
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType, UTI, dialogTitle: "Attendance register" });
  else appAlert("Register ready", "Sharing isn't available on this device.");
}

/**
 * The attendance register for a day, week, month, year or date range: printed, or shared as a PDF, Excel or CSV
 * file. The web app's twin is components/smartclean/PrintRegisterButton.tsx.
 */
export function PrintRegister() {
  useThemeVersion();
  const { state, currentUser } = useSmartClean();
  const today = dayKey(new Date());
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<RegisterMode>("day");
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [picking, setPicking] = useState<"from" | "to">("from");
  const [shown, setShown] = useState(today);
  const [siteName, setSiteName] = useState(ALL);
  const [busy, setBusy] = useState<Output | null>(null);
  const [pickedRoles, setPickedRoles] = useState<string[]>([]);
  const [roleQuery, setRoleQuery] = useState("");
  const [show, setShow] = useState<RegisterShow>("all");

  if (!open) {
    return (
      <Button
        variant="outline"
        icon={<Ionicons name="print-outline" size={18} color={colors.primary} />}
        onPress={() => setOpen(true)}
      >
        Print or download register
      </Button>
    );
  }

  const scoped = currentUser?.siteIds ?? [];
  const sites = scoped.length ? state.sites.filter((s) => scoped.includes(s.id)) : state.sites;
  const site = sites.find((s) => s.name === siteName);
  const staff = state.users
    .filter((u) => isFieldRole(u.role) || u.role === "supervisor")
    .filter((u) => u.siteIds.some((id) => (site ? id === site.id : sites.some((s) => s.id === id))));
  const range = registerRange(mode, date, from, to);
  const roleNames = [...new Set(staff.map((u) => roleLabel(state.staffRoles, u.role)))].sort();
  // A role picked at another site may not exist at this one.
  const roles = pickedRoles.filter((r) => roleNames.includes(r));
  const chosen = roles.length ? staff.filter((u) => roles.includes(roleLabel(state.staffRoles, u.role))) : staff;
  const problem = rangeProblem(range, today);

  const step = (by: number) =>
    setDate((d) =>
      mode === "day" ? shiftDay(d, by) : mode === "week" ? shiftDay(d, by * 7) : shiftMonth(d, mode === "year" ? by * 12 : by),
    );

  const produce = async (output: Output) => {
    const token = state.accessToken;
    if (!token || busy || problem) return;
    setBusy(output);
    try {
      const data = await loadRegisterData(range, {
        timesheet: (start, end) => getAttendanceTimesheet(token, start, end, site?.id),
        closed: (start, end) => getClosedDays(token, start, end, site?.id),
      });
      const input = {
        range,
        today,
        data,
        people: staff.map((u) => ({
          id: u.id,
          name: u.name,
          role: roleLabel(state.staffRoles, u.role),
          site: u.siteIds
            .map((id) => state.sites.find((s) => s.id === id)?.name)
            .filter(Boolean)
            .join(", "),
          siteIds: u.siteIds,
          createdAt: u.createdAt,
        })),
        organisation: state.tenant?.name ?? "",
        siteLabel: site?.name ?? ALL,
        preparedBy: currentUser?.name ?? "",
        roles,
        show,
      };
      if (!registerPeople(input).length) {
        appAlert("Nobody to list", "Nobody matches those filters for this period.");
        return;
      }
      if (output === "print") {
        await Print.printAsync({ html: registerHtml(input), ...PAGE, orientation: Print.Orientation.landscape });
      } else await shareRegister(output, input);
    } catch (e) {
      // Closing the iOS print screen without printing also lands here; that is not a failure.
      const message = e instanceof Error ? e.message : "Please try again.";
      if (!/did not complete|cancel/i.test(message)) appAlert("Could not create the register", message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Attendance register</Text>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} hitSlop={8}>
          <Ionicons name="close" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {REGISTER_MODES.map((m) => (
          <Chip key={m.value} label={m.label} on={mode === m.value} onPress={() => setMode(m.value)} />
        ))}
      </View>

      {mode === "range" ? (
        <>
          <View style={styles.chips}>
            <Chip label={`From ${from}`} on={picking === "from"} onPress={() => { setPicking("from"); setShown(from); }} />
            <Chip label={`To ${to}`} on={picking === "to"} onPress={() => { setPicking("to"); setShown(to); }} />
          </View>
          <Nav label={monthTitle(parseDayKey(shown))} onStep={(by) => setShown((d) => shiftMonth(d, by))} />
          <MonthTiles
            month={parseDayKey(shown)}
            today={today}
            selected={picking === "from" ? from : to}
            tile={(day) => (day > today ? { tone: "muted", disabled: true } : {})}
            onSelect={(day) => {
              if (picking === "from") {
                setFrom(day);
                setPicking("to");
              } else setTo(day);
            }}
          />
        </>
      ) : (
        <Nav
          label={mode === "month" ? monthTitle(parseDayKey(date)) : mode === "year" ? date.slice(0, 4) : periodLabel(range)}
          onStep={step}
        />
      )}

      {sites.length > 1 && (
        <SelectField label="Site" value={site?.name ?? ALL} options={[ALL, ...sites.map((s) => s.name)]} onChange={setSiteName} searchable />
      )}

      {roleNames.length > 1 && (
        <>
          <Text style={styles.muted}>Role</Text>
          {roleNames.length > 8 && (
            <TextInput
              accessibilityLabel="Search roles"
              placeholder="Search roles"
              placeholderTextColor={colors.mutedForeground}
              value={roleQuery}
              onChangeText={setRoleQuery}
              style={styles.search}
            />
          )}
          <ScrollView style={styles.roles} contentContainerStyle={styles.chips} nestedScrollEnabled>
            <Chip label="All roles" on={!roles.length} onPress={() => setPickedRoles([])} />
            {roleNames
              .filter((r) => r.toLowerCase().includes(roleQuery.trim().toLowerCase()))
              .map((r) => (
                <Chip
                  key={r}
                  label={r}
                  on={roles.includes(r)}
                  onPress={() => setPickedRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r])}
                />
              ))}
          </ScrollView>
        </>
      )}

      <Text style={styles.muted}>Who to list</Text>
      <View style={styles.chips}>
        {showOptions(range).map((o) => (
          <Chip key={o.value} label={o.label} on={show === o.value} onPress={() => setShow(o.value)} />
        ))}
      </View>

      <Text style={problem ? styles.warn : styles.muted}>
        {problem ?? `${periodLabel(range)} · ${chosen.length} ${chosen.length === 1 ? "person" : "people"}`}
      </Text>
      <Button
        icon={<Ionicons name="print-outline" size={18} color={colors.primaryForeground} />}
        disabled={!!busy || !!problem || !chosen.length}
        loading={busy === "print"}
        onPress={() => void produce("print")}
      >
        Print
      </Button>
      {FILES.map((file) => (
        <Button
          key={file.value}
          variant="outline"
          icon={<Ionicons name={file.icon} size={18} color={colors.primary} />}
          disabled={!!busy || !!problem || !chosen.length}
          loading={busy === file.value}
          onPress={() => void produce(file.value)}
        >
          {file.label}
        </Button>
      ))}
    </Card>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Nav({ label, onStep }: { label: string; onStep: (by: number) => void }) {
  return (
    <View style={styles.nav}>
      <Pressable accessibilityLabel="Earlier" onPress={() => onStep(-1)} style={styles.step}>
        <Ionicons name="chevron-back" size={18} color={colors.foreground} />
      </Pressable>
      <Text style={styles.navText}>{label}</Text>
      <Pressable accessibilityLabel="Later" onPress={() => onStep(1)} style={styles.step}>
        <Ionicons name="chevron-forward" size={18} color={colors.foreground} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { gap: spacing.sm },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    title: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.round, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { fontSize: typography.small, fontWeight: "600", color: colors.mutedForeground },
    chipTextOn: { color: colors.primaryForeground },
    nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
    navText: { flex: 1, textAlign: "center", fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    step: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
    roles: { maxHeight: 130 },
    search: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, color: colors.foreground },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    warn: { fontSize: typography.small, color: colors.destructive },
  }),
);
