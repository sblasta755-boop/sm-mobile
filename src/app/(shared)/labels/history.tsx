import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { IconButton, Row, useLabelAccess } from "@/components/labels/common";
import { InputField } from "@/components/labels/fields";
import { getLabelPrint, listLabelPrints } from "@/api/client";
import type { LabelPrintRecord } from "@/domain/labels";
import { loadPrinterSettings, printLabelImage } from "@/services/printing";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

export default function LabelHistoryScreen() {
  useThemeVersion();
  const { token } = useLabelAccess();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<LabelPrintRecord[] | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let stale = false;
    const timer = setTimeout(() => {
      listLabelPrints(token, search)
        .then((out) => !stale && setRows(out))
        .catch((e) => {
          if (stale) return;
          setRows([]);
          appAlert("Could not load the history", e instanceof Error ? e.message : "Please try again.");
        });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [token, search]);

  const again = async (id: string) => {
    if (!token || printing) return;
    setPrinting(id);
    try {
      await printLabelImage(await getLabelPrint(token, id), 1, await loadPrinterSettings());
    } catch (e) {
      appAlert("Could not print", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setPrinting(null);
    }
  };

  return (
    <Screen title="Printed labels" backTo="/labels">
      <View style={styles.stack}>
        <InputField label="Search" value={search} onChange={setSearch} placeholder="Product or person" />
        {rows === null ? <ActivityIndicator color={colors.primary} /> : null}
        {rows?.length === 0 ? <Text style={styles.muted}>No labels found.</Text> : null}
        {rows?.map((row) => (
          <Row
            key={row.id}
            title={row.productName || row.templateName}
            sub={`${row.printedByName}, ${new Date(row.createdAt).toLocaleString("en-ZA")}, ${row.copies} ${row.copies === 1 ? "copy" : "copies"}`}
          >
            {printing === row.id ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <IconButton icon="print-outline" label="Print one" disabled={printing !== null} onPress={() => again(row.id)} />
            )}
          </Row>
        ))}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.sm },
    muted: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
  }),
);
