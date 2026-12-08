import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { PickerRow, PickerSheet } from "@/components/PickerSheet";
import { Screen } from "@/components/Screen";
import { ChoiceField, IconButton, useLabelAccess } from "@/components/labels/common";
import { Chip, DateField, InputField } from "@/components/labels/fields";
import { dayKey } from "@/domain/calendarGrid";
import { fuzzyFilter } from "@/domain/fuzzySearch";
import { listLabelProducts, listLabelTemplates, previewLabel, printLabel } from "@/api/client";
import {
  clampCopies,
  describeUseBy,
  newRequestId,
  quickDates,
  type LabelDraft,
  type LabelPreview,
  type LabelProduct,
  type LabelTemplate,
} from "@/domain/labels";
import {
  loadPrinterSettings,
  printLabelImage,
  savePrinterSettings,
  shareLabelPdf,
  usbAvailable,
  type PrinterSettings,
} from "@/services/printing";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const TYPED = "__typed";
const SHOWN_PRODUCTS = 8;

export default function PrintLabelScreen() {
  useThemeVersion();
  const { token, sites, editor } = useLabelAccess();
  const [chosenSite, setChosenSite] = useState<string | null>(null);
  const siteId = sites.some((s) => s.id === chosenSite) ? chosenSite : (sites[0]?.id ?? null);

  const [templates, setTemplates] = useState<LabelTemplate[] | null>(null);
  const [products, setProducts] = useState<LabelProduct[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [productName, setProductName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [copies, setCopies] = useState(1);
  const [picking, setPicking] = useState(false);
  const [preview, setPreview] = useState<LabelPreview | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [printer, setPrinter] = useState<PrinterSettings | null>(null);
  // Kept until a print succeeds, so a retry is recorded once.
  const requestId = useRef(newRequestId());

  useEffect(() => {
    loadPrinterSettings().then(setPrinter);
  }, []);

  // On focus, so a product or template added on another screen is there on return.
  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      Promise.all([listLabelTemplates(token, siteId), listLabelProducts(token, siteId)])
        .then(([t, p]) => {
          setTemplates(t);
          setProducts(p);
          setTemplateId((current) => (t.some((x) => x.id === current) ? current : (t[0]?.id ?? "")));
          setProductId((current) => (p.some((x) => x.id === current) ? current : null));
        })
        .catch((e) => {
          setTemplates([]);
          setError(e instanceof Error ? e.message : "Check your connection and try again.");
        });
    }, [token, siteId]),
  );

  const template = templates?.find((t) => t.id === templateId);
  const draft = useMemo<LabelDraft>(
    () => ({ templateId, siteId, productId, productName, values }),
    [templateId, siteId, productId, productName, values],
  );

  useEffect(() => {
    if (!token || !draft.templateId) return;
    let stale = false;
    setDrawing(true);
    const timer = setTimeout(() => {
      previewLabel(token, draft)
        .then((out) => {
          if (stale) return;
          setPreview(out);
          setError("");
        })
        .catch((e) => !stale && setError(e instanceof Error ? e.message : "Could not draw the label"))
        .finally(() => !stale && setDrawing(false));
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [token, draft]);

  /** A different product starts the details afresh; null also clears a typed name. */
  const chooseProduct = (id: string | null) => {
    setProductId(id);
    setProductName("");
    setValues({});
  };
  const chooseTemplate = (id: string) => {
    setTemplateId(id);
    setValues({});
  };

  const changePrinter = (change: Partial<PrinterSettings>) => {
    if (!printer) return;
    const next = { ...printer, ...change };
    setPrinter(next);
    savePrinterSettings(next).catch(() => undefined);
  };

  const send = async (how: "print" | "pdf") => {
    if (!token || !printer) return;
    try {
      const label = await printLabel(token, { ...draft, copies, requestId: requestId.current });
      if (how === "pdf") await shareLabelPdf(label, copies);
      else await printLabelImage(label, copies, printer);
      requestId.current = newRequestId();
    } catch (e) {
      appAlert("Could not print", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const product = products.find((p) => p.id === productId);
  const matches = fuzzyFilter(products, productName, (p) => [p.name]);
  const rows = template?.fields.filter((f) => f.type !== "product") ?? [];
  const today = dayKey(new Date());
  const valueOf = (id: string) => values[id] ?? preview?.values[id] ?? "";
  const prepField = rows.find((f) => f.type === "date" && f.rule === "today");
  const prepDate = prepField ? valueOf(prepField.id) : today;
  const changed = Boolean(productId || productName || Object.keys(values).length);
  const links = [
    { path: "/labels/history", label: "History", icon: "time-outline" as const },
    ...(editor
      ? [
          { path: "/labels/products", label: "Products", icon: "cube-outline" as const },
          { path: "/labels/templates", label: "Templates", icon: "albums-outline" as const },
        ]
      : []),
  ];

  return (
    <Screen
      title="Print labels"
      footer={
        <View style={styles.footer}>
          <View style={styles.copies}>
            <IconButton icon="remove-circle-outline" label="Fewer copies" onPress={() => setCopies((c) => clampCopies(c - 1))} />
            <Text style={styles.copiesText}>
              {copies} {copies === 1 ? "copy" : "copies"}
            </Text>
            <IconButton icon="add-circle-outline" label="More copies" onPress={() => setCopies((c) => clampCopies(c + 1))} />
          </View>
          <Button
            disabled={!template || !printer}
            onPress={() => send("print")}
            icon={<Ionicons name="print-outline" size={18} color={colors.primaryForeground} />}
          >
            {copies === 1 ? "Print label" : `Print ${copies} labels`}
          </Button>
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={styles.links}>
          {links.map((link) => (
            <Pressable
              key={link.path}
              accessibilityRole="button"
              style={styles.link}
              onPress={() => router.push(link.path as never)}
            >
              <Ionicons name={link.icon} size={20} color={colors.primary} />
              <Text style={styles.linkText}>{link.label}</Text>
            </Pressable>
          ))}
        </View>

        {templates === null ? <ActivityIndicator color={colors.primary} /> : null}

        {sites.length > 1 ? (
          <ChoiceField
            label="Site"
            value={siteId ?? ""}
            choices={sites.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => {
              setChosenSite(v);
              setValues({});
            }}
          />
        ) : null}

        <View style={styles.preview}>
          {preview ? (
            <Image
              accessibilityLabel="Label preview"
              source={{ uri: preview.image }}
              style={[styles.image, { aspectRatio: preview.widthMm / preview.heightMm }]}
              resizeMode="contain"
            />
          ) : null}
          {preview ? (
            <Text style={styles.muted}>
              {preview.widthMm} x {preview.heightMm} mm
            </Text>
          ) : null}
          {drawing ? <ActivityIndicator style={styles.drawing} color={colors.primary} /> : null}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {templates && templates.length > 1 ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Label</Text>
            {templates.length <= 6 ? (
              <View style={styles.chips}>
                {templates.map((t) => (
                  <Chip key={t.id} label={t.name} selected={t.id === templateId} onPress={() => chooseTemplate(t.id)} />
                ))}
              </View>
            ) : (
              <ChoiceField
                label="Template"
                value={templateId}
                choices={templates.map((t) => ({ value: t.id, label: t.name }))}
                onChange={chooseTemplate}
              />
            )}
          </View>
        ) : null}

        {template?.fields.some((f) => f.type === "product") ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Product</Text>
            {product ? (
              <PickerRow
                label={describeUseBy(product)}
                icon="pricetag-outline"
                value={product.name}
                placeholder="Choose a saved product"
                onPress={() => setPicking(true)}
              />
            ) : (
              <>
                <InputField label="Product name" value={productName} onChange={setProductName} placeholder="Search or type a name" />
                <View style={styles.chips}>
                  {matches.slice(0, SHOWN_PRODUCTS).map((p) => (
                    <Chip key={p.id} label={p.name} selected={false} onPress={() => chooseProduct(p.id)} />
                  ))}
                </View>
                {matches.length > SHOWN_PRODUCTS ? (
                  <Button variant="ghost" onPress={() => setPicking(true)}>
                    {`All ${products.length} products`}
                  </Button>
                ) : null}
                {products.length === 0 ? <Text style={styles.muted}>Saved products fill in the use-by date for you.</Text> : null}
              </>
            )}
          </View>
        ) : null}

        {rows.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <Text style={styles.heading}>Details</Text>
              {changed ? (
                <Pressable accessibilityRole="button" onPress={() => chooseProduct(null)} hitSlop={10}>
                  <Text style={styles.linkText}>Start over</Text>
                </Pressable>
              ) : null}
            </View>
            {rows.map((field) => {
              const value = valueOf(field.id);
              const set = (next: string) => setValues((v) => ({ ...v, [field.id]: next }));
              return field.type === "date" ? (
                <DateField
                  key={field.id}
                  label={field.label}
                  value={value}
                  onChange={set}
                  quick={quickDates(field.rule, today, prepDate)}
                  note={
                    field.rule === "use_by" && product?.useByDays != null && !(field.id in values) && value
                      ? "Filled in for you"
                      : undefined
                  }
                />
              ) : (
                <InputField key={field.id} label={field.label} value={value} onChange={set} />
              );
            })}
          </View>
        ) : null}

        {printer ? (
          <View style={styles.stack}>
            {usbAvailable() ? (
              <ChoiceField
                label="Printer"
                value={printer.kind}
                choices={[
                  { value: "usb", label: "Brother printer on USB" },
                  { value: "system", label: "Another printer on this phone" },
                ]}
                onChange={(v) => changePrinter({ kind: v === "usb" ? "usb" : "system" })}
              />
            ) : (
              <Text style={styles.muted}>Printing goes through your phone&apos;s print screen.</Text>
            )}
            {printer.kind === "usb" ? (
              <View style={styles.switchRow}>
                <Text style={styles.muted}>Black and red roll is loaded</Text>
                <Switch value={printer.redRoll} onValueChange={(redRoll) => changePrinter({ redRoll })} />
              </View>
            ) : null}
            <Button variant="ghost" disabled={!template} onPress={() => send("pdf")}>
              Share as PDF
            </Button>
          </View>
        ) : null}
      </View>

      <PickerSheet
        visible={picking}
        title="Choose a product"
        searchPlaceholder="Search products"
        noun="products"
        emptyHint="No product matches."
        selected={productId ?? TYPED}
        items={[
          { key: TYPED, label: "Type a name instead" },
          ...products.map((p) => ({ key: p.id, label: p.name, sub: describeUseBy(p) })),
        ]}
        onPick={(key) => {
          chooseProduct(key === TYPED ? null : key);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    links: { flexDirection: "row", gap: spacing.sm },
    link: {
      flex: 1,
      minHeight: 56,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    linkText: { fontSize: typography.small, fontWeight: "600", color: colors.primary },
    card: {
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    heading: { fontSize: typography.body, fontWeight: "700", color: colors.foreground },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
    preview: {
      minHeight: 160,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.muted,
    },
    image: { width: "100%", maxWidth: 320, backgroundColor: "#ffffff" },
    drawing: { position: "absolute", top: spacing.sm, right: spacing.sm },
    error: { fontSize: typography.small, color: colors.destructive },
    muted: { fontSize: typography.small, color: colors.mutedForeground },
    switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    footer: { gap: spacing.sm },
    copies: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.md },
    copiesText: { minWidth: 90, textAlign: "center", fontSize: typography.body, fontWeight: "700", color: colors.foreground },
  }),
);
