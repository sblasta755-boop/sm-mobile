import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { SearchableList } from "@/components/SearchableList";
import { ChoiceField, IconButton, Row, useLabelAccess } from "@/components/labels/common";
import { InputField, Sheet } from "@/components/labels/fields";
import { deleteLabelProduct, listLabelProducts, saveLabelProduct } from "@/api/client";
import { describeUseBy, type LabelProduct, type LabelProductInput } from "@/domain/labels";
import { colors, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const ALL = "__all";

export default function LabelProductsScreen() {
  useThemeVersion();
  const { token, sites, tenantWide } = useLabelAccess();
  const [products, setProducts] = useState<LabelProduct[] | null>(null);
  const [editing, setEditing] = useState<{ id?: string; input: LabelProductInput } | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    listLabelProducts(token)
      .then(setProducts)
      .catch((e) => {
        setProducts([]);
        appAlert("Could not load products", e instanceof Error ? e.message : "Please try again.");
      });
  }, [token]);
  useEffect(load, [load]);

  const save = async () => {
    if (!token || !editing) return;
    await saveLabelProduct(token, editing.input, editing.id);
    setEditing(null);
    load();
  };

  const remove = (product: LabelProduct) =>
    appAlert("Delete this product?", product.name, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          if (!token) return;
          deleteLabelProduct(token, product.id)
            .then(load)
            .catch((e) => appAlert("Could not delete", e instanceof Error ? e.message : "Please try again."));
        },
      },
    ]);

  const patch = (change: Partial<LabelProductInput>) => setEditing((e) => e && { ...e, input: { ...e.input, ...change } });
  const siteName = (id: string | null) => (id === null ? "All sites" : (sites.find((s) => s.id === id)?.name ?? "Another site"));

  return (
    <Screen title="Label products" backTo="/labels">
      <View style={styles.stack}>
        <Button
          onPress={() =>
            setEditing({
              input: { name: "", siteId: tenantWide ? null : (sites[0]?.id ?? null), useByDays: 3, useByFrom: "prep" },
            })
          }
        >
          Add product
        </Button>
        {products === null ? <ActivityIndicator color={colors.primary} /> : null}
        {products?.length === 0 ? (
          <Text style={styles.muted}>No products yet. Add the things you label often so their use-by date is worked out.</Text>
        ) : null}
        {products && products.length > 0 ? (
          <SearchableList items={products} fields={(p) => [p.name]} label="Search products">
            {(shown) => (
              <View style={styles.stack}>
                {shown.map((p) => (
                  <Row key={p.id} title={p.name} sub={`${describeUseBy(p)}, ${siteName(p.siteId)}`}>
                    {tenantWide || p.siteId !== null ? (
                      <>
                        <IconButton icon="create-outline" label={`Edit ${p.name}`} onPress={() => setEditing({ id: p.id, input: p })} />
                        <IconButton icon="trash-outline" label={`Delete ${p.name}`} onPress={() => remove(p)} />
                      </>
                    ) : null}
                  </Row>
                ))}
              </View>
            )}
          </SearchableList>
        ) : null}
      </View>

      {editing ? (
        <Sheet title={editing.id ? "Edit product" : "New product"} onClose={() => setEditing(null)}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.stack}>
            <InputField label="Name" value={editing.input.name} onChange={(name) => patch({ name })} />
            <InputField
              label="Keeps for (days)"
              placeholder="No use-by date"
              keyboard="number-pad"
              maxLength={4}
              value={editing.input.useByDays === null ? "" : String(editing.input.useByDays)}
              onChange={(text) => {
                const digits = text.replace(/\D/g, "");
                patch({ useByDays: digits ? Math.min(3650, Number(digits)) : null });
              }}
            />
            <ChoiceField
              label="Counted from"
              value={editing.input.useByFrom}
              choices={[
                { value: "prep", label: "Prep date" },
                { value: "defrost", label: "Defrost date" },
              ]}
              onChange={(v) => patch({ useByFrom: v === "defrost" ? "defrost" : "prep" })}
            />
            <ChoiceField
              label="Site"
              value={editing.input.siteId ?? ALL}
              choices={[
                ...(tenantWide ? [{ value: ALL, label: "All sites" }] : []),
                ...sites.map((s) => ({ value: s.id, label: s.name })),
              ]}
              onChange={(v) => patch({ siteId: v === ALL ? null : v })}
            />
          </ScrollView>
          <Button disabled={!editing.input.name.trim()} onPress={save}>
            Save
          </Button>
        </Sheet>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    muted: { fontSize: typography.small, color: colors.mutedForeground, textAlign: "center" },
  }),
);
