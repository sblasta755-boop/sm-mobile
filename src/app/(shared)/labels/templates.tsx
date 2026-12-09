import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Button } from "@/components/Button";
import { appAlert } from "@/components/Dialog";
import { Screen } from "@/components/Screen";
import { SearchableList } from "@/components/SearchableList";
import { IconButton, Row, useLabelAccess } from "@/components/labels/common";
import { deleteLabelTemplate, listLabelTemplates } from "@/api/client";
import type { LabelTemplate } from "@/domain/labels";
import { colors, spacing, themedStyles, useThemeVersion } from "@/theme";

export default function LabelTemplatesScreen() {
  useThemeVersion();
  const { token, sites, tenantWide } = useLabelAccess();
  const [templates, setTemplates] = useState<LabelTemplate[] | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    listLabelTemplates(token)
      .then(setTemplates)
      .catch((e) => {
        setTemplates([]);
        appAlert("Could not load templates", e instanceof Error ? e.message : "Please try again.");
      });
  }, [token]);
  useFocusEffect(load);

  const open = (params: string) => router.push(`/labels/template-edit${params}` as never);

  const remove = (template: LabelTemplate) =>
    appAlert("Delete this template?", template.name, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          if (!token) return;
          deleteLabelTemplate(token, template.id)
            .then(load)
            .catch((e) => appAlert("Could not delete", e instanceof Error ? e.message : "Please try again."));
        },
      },
    ]);

  const siteName = (id: string | null) => (id === null ? "All sites" : (sites.find((s) => s.id === id)?.name ?? "Another site"));

  return (
    <Screen title="Label templates" backTo="/labels">
      <View style={styles.stack}>
        <Button onPress={() => open("")}>New template</Button>
        {templates === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <SearchableList items={templates} fields={(t) => [t.name]} label="Search templates">
            {(shown) => (
              <View style={styles.stack}>
                {shown.map((t) => (
                  <Row key={t.id} title={t.name} sub={`${t.widthMm} x ${t.heightMm} mm, ${t.builtIn ? "built in" : siteName(t.siteId)}`}>
                    <IconButton icon="copy-outline" label={`Copy ${t.name}`} onPress={() => open(`?from=${t.id}&copy=1`)} />
                    {!t.builtIn && (tenantWide || t.siteId !== null) ? (
                      <>
                        <IconButton icon="create-outline" label={`Edit ${t.name}`} onPress={() => open(`?from=${t.id}`)} />
                        <IconButton icon="trash-outline" label={`Delete ${t.name}`} onPress={() => remove(t)} />
                      </>
                    ) : null}
                  </Row>
                ))}
              </View>
            )}
          </SearchableList>
        )}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({ stack: { gap: spacing.md } }));
