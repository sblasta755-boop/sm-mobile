import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { FormSteps } from "@/components/FormSteps";
import { Screen } from "@/components/Screen";
import { ChoiceField, IconButton, useLabelAccess } from "@/components/labels/common";
import { InputField } from "@/components/labels/fields";
import { listLabelTemplates, saveLabelTemplate } from "@/api/client";
import {
  FONT_OPTIONS,
  MAX_ROWS,
  RULE_OPTIONS,
  SIZE_OPTIONS,
  TYPE_OPTIONS,
  newRequestId,
  type LabelDateRule,
  type LabelField,
  type LabelFieldType,
  type LabelFont,
  type LabelTemplateInput,
  type LabelTextSize,
} from "@/domain/labels";
import { colors, radius, spacing, themedStyles, typography, useThemeVersion } from "@/theme";

const ALL = "__all";
const blankRow = (): LabelField => ({ id: newRequestId(), label: "", type: "text", rule: "blank" });

export default function LabelTemplateEditScreen() {
  useThemeVersion();
  const { from, copy } = useLocalSearchParams<{ from?: string; copy?: string }>();
  const { token, sites, tenantWide } = useLabelAccess();
  const defaultSite = tenantWide ? null : (sites[0]?.id ?? null);
  const [input, setInput] = useState<LabelTemplateInput | null>(
    from
      ? null
      : {
          name: "",
          siteId: defaultSite,
          widthMm: 62,
          heightMm: 62,
          font: "sans",
          textSize: "medium",
          fields: [blankRow()],
          showOrgLogo: true,
          showSomaLogo: true,
        },
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token || !from) return;
    listLabelTemplates(token)
      .then((all) => {
        const source = all.find((t) => t.id === from);
        if (!source) throw new Error("That template is no longer there.");
        const { id: _id, builtIn: _builtIn, ...rest } = source;
        setInput(copy ? { ...rest, name: `${source.name} copy`, siteId: defaultSite } : rest);
      })
      .catch((e) => {
        appAlert("Could not open the template", e instanceof Error ? e.message : "Please try again.");
        router.back();
      });
    // Loaded once when the screen opens; later changes are the person's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, from, copy]);

  if (!input) {
    return (
      <Screen title="Template" backTo="/labels/templates">
        <ActivityIndicator color={colors.primary} />
      </Screen>
    );
  }

  const patch = (change: Partial<LabelTemplateInput>) => setInput((v) => v && { ...v, ...change });
  const patchRow = (index: number, change: Partial<LabelField>) =>
    patch({ fields: input.fields.map((f, i) => (i === index ? { ...f, ...change } : f)) });
  const moveRow = (index: number, by: number) => {
    const fields = [...input.fields];
    const [row] = fields.splice(index, 1);
    fields.splice(index + by, 0, row);
    patch({ fields });
  };

  const save = async () => {
    if (!token || saving) return;
    setSaving(true);
    try {
      await saveLabelTemplate(token, input, copy ? undefined : from);
      router.back();
    } catch (e) {
      appAlert("Could not save", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const sizeOk = input.widthMm >= 25 && input.widthMm <= 110 && input.heightMm >= 20 && input.heightMm <= 200;
  const number = (text: string) => Number(text.replace(/\D/g, "") || 0);

  return (
    <FormSteps
      title={from && !copy ? "Edit template" : "New template"}
      backTo="/labels/templates"
      submitLabel="Save"
      saving={saving}
      onSubmit={save}
      steps={[
        {
          key: "basics",
          title: "Name and size",
          blocked: !input.name.trim() ? "Give it a name" : !sizeOk ? "Check the size" : null,
          content: (
            <View style={styles.stack}>
              <InputField label="Name" value={input.name} maxLength={120} onChange={(name) => patch({ name })} />
              <InputField
                label="Width (mm, 25 to 110)"
                keyboard="number-pad"
                maxLength={3}
                value={input.widthMm ? String(input.widthMm) : ""}
                onChange={(t) => patch({ widthMm: number(t) })}
              />
              <InputField
                label="Height (mm, 20 to 200)"
                keyboard="number-pad"
                maxLength={3}
                value={input.heightMm ? String(input.heightMm) : ""}
                onChange={(t) => patch({ heightMm: number(t) })}
              />
              <ChoiceField
                label="Site"
                value={input.siteId ?? ALL}
                choices={[
                  ...(tenantWide ? [{ value: ALL, label: "All sites" }] : []),
                  ...sites.map((s) => ({ value: s.id, label: s.name })),
                ]}
                onChange={(v) => patch({ siteId: v === ALL ? null : v })}
              />
            </View>
          ),
        },
        {
          key: "rows",
          title: "Rows",
          blocked: input.fields.some((f) => !f.label.trim()) ? "Name every row" : null,
          content: (
            <View style={styles.stack}>
              {input.fields.map((field, index) => (
                <View key={field.id} style={styles.card}>
                  <InputField
                    label={`Row ${index + 1} name`}
                    maxLength={40}
                    value={field.label}
                    onChange={(label) => patchRow(index, { label })}
                  />
                  <ChoiceField
                    label="Type"
                    value={field.type}
                    choices={TYPE_OPTIONS}
                    onChange={(v) => patchRow(index, { type: v as LabelFieldType, rule: "blank" })}
                  />
                  {field.type === "date" ? (
                    <ChoiceField
                      label="Filled in with"
                      value={field.rule}
                      choices={RULE_OPTIONS}
                      onChange={(v) => patchRow(index, { rule: v as LabelDateRule })}
                    />
                  ) : null}
                  <View style={styles.actions}>
                    <IconButton icon="arrow-up" label="Move up" disabled={index === 0} onPress={() => moveRow(index, -1)} />
                    <IconButton
                      icon="arrow-down"
                      label="Move down"
                      disabled={index === input.fields.length - 1}
                      onPress={() => moveRow(index, 1)}
                    />
                    <IconButton
                      icon="trash-outline"
                      label="Remove row"
                      disabled={input.fields.length === 1}
                      onPress={() => patch({ fields: input.fields.filter((_, i) => i !== index) })}
                    />
                  </View>
                </View>
              ))}
              <Button
                variant="outline"
                disabled={input.fields.length >= MAX_ROWS}
                onPress={() => patch({ fields: [...input.fields, blankRow()] })}
              >
                Add row
              </Button>
            </View>
          ),
        },
        {
          key: "look",
          title: "Font and logos",
          content: (
            <View style={styles.stack}>
              <ChoiceField label="Font" value={input.font} choices={FONT_OPTIONS} onChange={(v) => patch({ font: v as LabelFont })} />
              <ChoiceField
                label="Text size"
                value={input.textSize}
                choices={SIZE_OPTIONS}
                onChange={(v) => patch({ textSize: v as LabelTextSize })}
              />
              <View style={styles.switchRow}>
                <Text style={styles.text}>Site or organisation logo</Text>
                <Switch value={input.showOrgLogo} onValueChange={(showOrgLogo) => patch({ showOrgLogo })} />
              </View>
              <View style={styles.switchRow}>
                <Text style={styles.text}>Šoma360 logo</Text>
                <Switch value={input.showSomaLogo} onValueChange={(showSomaLogo) => patch({ showSomaLogo })} />
              </View>
            </View>
          ),
        },
      ]}
    />
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    stack: { gap: spacing.md },
    card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
    actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
    switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    text: { fontSize: typography.body, color: colors.foreground },
  }),
);
