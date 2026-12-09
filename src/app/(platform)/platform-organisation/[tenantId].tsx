import { useCallback, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import { PlatformSiteNavigator } from "@/components/PlatformSiteNavigator";
import { getCurrentCoords } from "@/services/geolocation";
import { useSmartClean } from "@/features/store";
import {
  fetchOnboardingQrSvg,
  getOnboardingStatus,
  deletePlatformOrganisation,
  downloadOrganisationArchive,
  getPlatformOrganisation,
  listPlatformSites,
  reopenOnboardingCode,
  revealOnboardingCode,
  revokeOnboardingCode,
  setPlatformOrganisationState,
  type OnboardingGrant,
  type PlatformOrganisation,
  type PlatformSite,
} from "@/api/client";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";
import type { StatusTone } from "@/theme";
import { appAlert } from "@/components/Dialog";
import * as Sharing from "expo-sharing";

const STATUS_TONE: Record<string, StatusTone> = {
  trialing: "info",
  active: "success",
  past_due: "warning",
  suspended: "destructive",
  cancelled: "destructive",
};

/** Plain-language state of the onboarding handshake, for an operator who
 * did not necessarily issue the code themselves. */
function grantSummary(grant: OnboardingGrant): { tone: StatusTone; label: string; detail: string } {
  switch (grant.status) {
    case "pending":
      return grant.isLive
        ? { tone: "info", label: "Code live", detail: "Waiting for them to scan." }
        : {
            tone: "muted",
            label: "Not shown yet",
            detail: "The code becomes scannable when you show it.",
          };
    case "scanned":
      return {
        tone: "warning",
        label: "Waiting on you",
        detail: "Someone scanned it. Decide in the Approvals tab.",
      };
    case "approved":
      return grant.collectedAt
        ? { tone: "success", label: "Onboarded", detail: "They're in and have set a password." }
        : { tone: "info", label: "Approved", detail: "Waiting for their device to pick it up." };
    case "rejected":
      return {
        tone: "destructive",
        label: "Rejected",
        detail: grant.rejectedReason ?? "Issue a new code to try again.",
      };
    case "revoked":
      return { tone: "muted", label: "Withdrawn", detail: "Issue a new code to try again." };
    default:
      return { tone: "neutral", label: grant.status, detail: "" };
  }
}

export default function PlatformOrganisationDetail() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { tenantId } = useLocalSearchParams<{ tenantId: string }>();
  const { state } = useSmartClean();
  const [organisation, setOrganisation] = useState<PlatformOrganisation | null>(null);
  const [grant, setGrant] = useState<OnboardingGrant | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sites, setSites] = useState<PlatformSite[]>([]);
  const [sitesLoading, setSitesLoading] = useState(true);
  // Which site (if any) the full-screen live navigator is currently
  // driving to - null means the Sites section's own buttons show
  // instead of the navigator overlay. See PlatformSiteNavigator.
  const [navigatingSite, setNavigatingSite] = useState<PlatformSite | null>(null);
  const [openingDirections, setOpeningDirections] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!state.accessToken || !tenantId) return;
    setError(null);
    try {
      const [org, onboarding] = await Promise.all([
        getPlatformOrganisation(state.accessToken, tenantId),
        getOnboardingStatus(state.accessToken, tenantId),
      ]);
      setOrganisation(org);
      setGrant(onboarding.grant);
      // Drop any previously rendered image when the code is no longer
      // live, so a spent code can't linger on screen looking scannable.
      if (!onboarding.grant?.isLive) setQrSvg(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the organisation");
    } finally {
      setLoading(false);
    }
  }, [state.accessToken, tenantId]);

  useEffect(() => {
    if (!state.accessToken) return;
    let cancelled = false;
    setSitesLoading(true);
    // Global endpoint (every organisation's sites in one list) - the
    // same one the web console's Sites tab uses - filtered down to this
    // tenant client-side. No per-tenant route exists server-side; see
    // PlatformController.list_all_sites.
    listPlatformSites(state.accessToken)
      .then((all) => {
        if (!cancelled) setSites(all.filter((s) => s.tenantId === tenantId));
      })
      .catch(() => {
        // Best-effort - the rest of the screen (subscription, onboarding)
        // is still useful without the Sites section.
      })
      .finally(() => {
        if (!cancelled) setSitesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [state.accessToken, tenantId]);

  async function openDirections(site: PlatformSite) {
    setOpeningDirections(site.id);
    try {
      const coords = await getCurrentCoords();
      const destination = `${site.latitude},${site.longitude}`;
      const url = coords
        ? `https://www.google.com/maps/dir/?api=1&origin=${coords.latitude},${coords.longitude}&destination=${destination}&travelmode=driving`
        : `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
      await Linking.openURL(url);
    } catch {
      appAlert("Couldn't open maps", "Please try again.");
    } finally {
      setOpeningDirections(null);
    }
  }

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      appAlert(failure, err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function showCode() {
    if (!state.accessToken || !tenantId) return;
    await run(async () => {
      await revealOnboardingCode(state.accessToken!, tenantId);
      setQrSvg(await fetchOnboardingQrSvg(state.accessToken!, tenantId));
    }, "Could not show the code");
  }

  const [reasonOpen, setReasonOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteName, setDeleteName] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [reason, setReason] = useState("");
  const status = organisation?.subscription?.status ?? "none";
  const neverExpires = !!organisation?.subscription && !organisation.subscription.currentPeriodEnd;
  const suspended = status === "suspended" || status === "cancelled";

  if (loading) {
    return (
      <Screen title="Organisation">
        <Text style={styles.muted}>Loading…</Text>
      </Screen>
    );
  }

  return (
    <Screen title="Organisation" backTo="/platform-organisations">
      {error && (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
        </Card>
      )}

      {/* Same parts as the Overview and the Organisations list: a header card, two figure cards, a details card. */}
      <View style={styles.oCard}>
        <View style={styles.oTop}>
          <View style={styles.oAvatar}>
            <Text style={styles.oAvatarText}>{(organisation?.name ?? "?").slice(0, 2).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.oName} numberOfLines={1}>
              {organisation?.name ?? "-"}
            </Text>
            {organisation?.createdAt ? (
              <Text style={styles.oSub}>
                Created {new Date(organisation.createdAt).toLocaleDateString("en-ZA", { day: "2-digit", month: "short", year: "numeric" })}
              </Text>
            ) : null}
          </View>
          <StatusBadge tone={STATUS_TONE[status] ?? "neutral"} label={status.replace(/_/g, " ")} />
        </View>
      </View>

      <View style={styles.oPair}>
        <View style={[styles.oCard, styles.oHalf]}>
          <View style={styles.oLabel}>
            <Ionicons name="people-outline" size={16} color={colors.mutedForeground} />
            <Text style={styles.oLabelText}>Seats used</Text>
          </View>
          <Text style={styles.oBig}>
            {organisation?.userCount ?? 0}
            <Text style={styles.oUnit}>
              {"  / "}
              {organisation?.subscription?.seats ? organisation.subscription.seats : "unlimited"}
            </Text>
          </Text>
          <View style={styles.oTrack}>
            <View
              style={[
                styles.oFill,
                {
                  width: `${
                    organisation?.subscription?.seats
                      ? Math.min(100, ((organisation.userCount ?? 0) / organisation.subscription.seats) * 100)
                      : 6
                  }%`,
                },
              ]}
            />
          </View>
        </View>
        <View style={[styles.oCard, styles.oHalf]}>
          <View style={styles.oLabel}>
            <Ionicons name="card-outline" size={16} color={colors.mutedForeground} />
            <Text style={styles.oLabelText}>Plan</Text>
          </View>
          <Text style={[styles.oBig, { fontSize: 24, marginTop: spacing.md }]} numberOfLines={1}>
            {organisation?.subscription?.tierLabel ?? organisation?.subscription?.tier ?? "None"}
          </Text>
          <Text style={styles.oSub}>
            {organisation?.subscription?.trialEndsAt && status === "trialing"
              ? `Trial ends ${new Date(organisation.subscription.trialEndsAt).toLocaleDateString("en-ZA", { day: "2-digit", month: "short" })}`
              : organisation?.subscription?.currentPeriodEnd
                ? `Renews ${new Date(organisation.subscription.currentPeriodEnd).toLocaleDateString("en-ZA", { day: "2-digit", month: "short" })}`
                : "Open-ended: never expires"}
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Users"
        onPress={() => router.push({ pathname: "/platform-org-users/[tenantId]", params: { tenantId: tenantId! } })}
        style={[styles.oCard, styles.usersCard]}
      >
        <View style={styles.usersIcon}>
          <Ionicons name="people-outline" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.oName}>Users</Text>
          <Text style={styles.oSub}>
            {organisation?.userCount ?? 0} {(organisation?.userCount ?? 0) === 1 ? "user" : "users"} · see everyone and manage them
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} />
      </Pressable>

      <View style={[styles.oCard, { paddingVertical: spacing.xs }]}>
        <Row label="Billing email" value={organisation?.subscription?.billingEmail ?? "-"} />
      </View>

      {grant && (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Onboarding</Text>
          {(() => {
            const summary = grantSummary(grant);
            return (
              <>
                <View style={styles.headerRow}>
                  <StatusBadge tone={summary.tone} label={summary.label} />
                  <Text style={styles.muted}>Attempt {grant.attempt}</Text>
                </View>
                <Text style={styles.muted}>{summary.detail}</Text>
              </>
            );
          })()}

          {qrSvg && grant.isLive && (
            <View style={styles.qrWrap}>
              <SvgXml xml={qrSvg} width="100%" height={240} />
              <Text style={styles.matchLabel}>They should say</Text>
              <Text style={styles.matchWord}>{grant.matchWord ?? "-"}</Text>
            </View>
          )}

          <View style={styles.actions}>
            {grant.status === "pending" && (
              <Button loading={busy} onPress={() => showCode()} style={styles.action}>
                {grant.isLive ? "Show again" : "Show the code"}
              </Button>
            )}
            {grant.status !== "approved" && (
              <Button
                variant="outline"
                loading={busy}
                onPress={() =>
                  void run(
                    () => reopenOnboardingCode(state.accessToken!, tenantId!),
                    "Could not reissue",
                  )
                }
                style={styles.action}
              >
                Issue a new code
              </Button>
            )}
            {grant.status === "pending" && grant.isLive && (
              <Button
                variant="ghost"
                loading={busy}
                onPress={() =>
                  void run(
                    () => revokeOnboardingCode(state.accessToken!, tenantId!),
                    "Could not withdraw",
                  )
                }
              >
                Withdraw
              </Button>
            )}
          </View>
        </Card>
      )}

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Sites</Text>
        {sitesLoading ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : sites.length === 0 ? (
          <Text style={styles.muted}>
            No sites with a set location yet - add a geofence to a site for it to appear here.
          </Text>
        ) : (
          <View style={styles.siteList}>
            {sites.map((site) => (
              <View key={site.id} style={styles.siteRow}>
                <View style={styles.siteInfo}>
                  <Text style={styles.siteName} numberOfLines={1}>
                    {site.name}
                  </Text>
                  {site.address ? (
                    <Text style={styles.muted} numberOfLines={1}>
                      {site.address}
                    </Text>
                  ) : null}
                  {!site.active && <StatusBadge tone="destructive" label="Inactive" />}
                </View>
                <View style={styles.siteActions}>
                  <Pressable
                    style={styles.siteIconButton}
                    onPress={() => openDirections(site)}
                    disabled={openingDirections === site.id}
                    accessibilityLabel={`Get directions to ${site.name}`}
                  >
                    <Ionicons
                      name="navigate-outline"
                      size={18}
                      color={openingDirections === site.id ? colors.mutedForeground : colors.foreground}
                    />
                  </Pressable>
                  <Pressable
                    style={[styles.siteIconButton, styles.siteIconButtonPrimary]}
                    onPress={() => setNavigatingSite(site)}
                    accessibilityLabel={`Start navigation to ${site.name}`}
                  >
                    <Ionicons name="play" size={16} color={colors.primaryForeground} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
        {sites.length > 0 && (
          <Text style={styles.siteLegend}>
            <Ionicons name="navigate-outline" size={11} /> opens your phone&apos;s maps app ·{" "}
            <Ionicons name="play" size={11} /> starts live navigation in Šoma360
          </Text>
        )}
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.muted}>
          {suspended
            ? "Everyone at this organisation is signed out and blocked, and nothing runs in the background for it."
            : "Suspending signs everyone out and stops everything running for this organisation. Its data is kept. Reversible at any time."}
        </Text>
        {neverExpires && (
          <Text style={[styles.muted, { color: colors.warning }]}>
            Open-ended subscription: it has no end date and never expires on its own. Set an end date in the web console if that is not intended.
          </Text>
        )}
        {suspended && organisation?.subscription?.statusReason ? (
          <Text style={styles.muted}>Reason: {organisation.subscription.statusReason}</Text>
        ) : null}
        <Button
          variant={suspended ? "primary" : "outline"}
          loading={busy}
          onPress={() => {
            if (!suspended) {
              setReason("");
              setReasonOpen(true);
              return;
            }
            appAlert(
              `Reactivate ${organisation?.name ?? "this organisation"}?`,
              "Everyone can sign in again and background work resumes.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Reactivate",
                  onPress: () =>
                    void run(
                      () => setPlatformOrganisationState(state.accessToken!, tenantId!, "reactivate"),
                      "Could not reactivate",
                    ),
                },
              ],
            );
          }}
        >
          {suspended ? "Reactivate" : "Suspend"}
        </Button>
        <Button
          variant="destructive"
          onPress={() => {
            setDeleteName("");
            setDeleteReason("");
            setDeleteOpen(true);
          }}
        >
          Delete organisation
        </Button>
        <Button
          variant="outline"
          loading={busy}
          onPress={() => {
            void (async () => {
              setBusy(true);
              try {
                const uri = await downloadOrganisationArchive(
                  state.accessToken!,
                  tenantId!,
                  `${organisation?.slug ?? "organisation"}-export.zip`,
                );
                await Sharing.shareAsync(uri, { mimeType: "application/zip", dialogTitle: "Export organisation" });
              } catch (err) {
                appAlert("Could not export", err instanceof Error ? err.message : "Please try again.");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          Export organisation
        </Button>
        <Text style={styles.muted}>
          The export holds personal data and password hashes. Keep the file safe and delete it after importing.
        </Text>
      </Card>

      <Modal visible={reasonOpen} transparent animationType="fade" onRequestClose={() => setReasonOpen(false)}>
        <View style={styles.reasonBackdrop}>
          <View style={styles.reasonCard}>
            <Text style={styles.sectionTitle}>Suspend {organisation?.name ?? "organisation"}?</Text>
            <Text style={styles.muted}>
              Everyone is signed out and blocked, and nothing runs in the background. Its data is kept. Give a reason:
              it is kept in the audit trail and shown to the organisation's admins.
            </Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="For example: invoice 1043 unpaid after two reminders"
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={500}
              style={styles.reasonInput}
              accessibilityLabel="Reason for suspending"
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button variant="outline" onPress={() => setReasonOpen(false)}>
                  Cancel
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  variant="primary"
                  disabled={reason.trim().length < 3}
                  loading={busy}
                  onPress={() => {
                    setReasonOpen(false);
                    void run(
                      () => setPlatformOrganisationState(state.accessToken!, tenantId!, "suspend", reason),
                      "Could not suspend",
                    );
                  }}
                >
                  Suspend
                </Button>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={() => setDeleteOpen(false)}>
        <View style={styles.reasonBackdrop}>
          <View style={styles.reasonCard}>
            <Text style={styles.sectionTitle}>Delete {organisation?.name ?? "organisation"}?</Text>
            <Text style={styles.muted}>
              Everyone is signed out and removed, their emails can be used again, and the organisation disappears from
              every list, report and screen. Nothing in the app can bring it back. To pause it instead, use Suspend.
            </Text>
            <TextInput
              value={deleteName}
              onChangeText={setDeleteName}
              placeholder={`Type "${organisation?.name ?? ""}" to confirm`}
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.reasonInput}
              accessibilityLabel="Type the organisation's name to confirm"
            />
            <TextInput
              value={deleteReason}
              onChangeText={setDeleteReason}
              placeholder="Reason (optional)"
              placeholderTextColor={colors.mutedForeground}
              multiline
              maxLength={500}
              style={styles.reasonInput}
              accessibilityLabel="Reason for deleting"
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Button variant="outline" onPress={() => setDeleteOpen(false)}>
                  Cancel
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  variant="destructive"
                  disabled={
                    !organisation || deleteName.trim().toLowerCase() !== organisation.name.trim().toLowerCase()
                  }
                  loading={busy}
                  onPress={() => {
                    setDeleteOpen(false);
                    // Not run(): that reloads the organisation afterwards, which no longer exists.
                    void (async () => {
                      setBusy(true);
                      try {
                        await deletePlatformOrganisation(state.accessToken!, tenantId!, deleteName, deleteReason);
                        router.replace("/platform-organisations");
                      } catch (err) {
                        appAlert("Could not delete the organisation", err instanceof Error ? err.message : "Please try again.");
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                >
                  Delete
                </Button>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={navigatingSite != null}
        animationType="slide"
        onRequestClose={() => setNavigatingSite(null)}
      >
        {navigatingSite && (
          <PlatformSiteNavigator site={navigatingSite} onClose={() => setNavigatingSite(null)} />
        )}
      </Modal>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  reasonBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: spacing.lg },
  reasonCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  reasonInput: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    color: colors.foreground,
    textAlignVertical: "top",
  },
  oCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl + 6,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.sm + 2,
  },
  oTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  oAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center" },
  oAvatarText: { fontSize: typography.body, fontWeight: "700", color: colors.mutedForeground },
  oName: { fontSize: typography.h1, fontWeight: "600", color: colors.foreground },
  oSub: { fontSize: typography.small, color: colors.mutedForeground, marginTop: 2 },
  usersCard: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  usersIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  oPair: { flexDirection: "row", gap: spacing.sm + 2 },
  oHalf: { flex: 1 },
  oLabel: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  oLabelText: { fontSize: typography.small + 1, color: colors.mutedForeground },
  oBig: { fontSize: 36, fontWeight: "300", color: colors.foreground, marginTop: spacing.sm },
  oUnit: { fontSize: typography.body, fontWeight: "400", color: colors.mutedForeground },
  oTrack: { height: 5, borderRadius: 3, backgroundColor: colors.secondary, marginTop: spacing.md, overflow: "hidden" },
  oFill: { height: 5, borderRadius: 3, backgroundColor: colors.primary },
  siteList: {
    gap: spacing.sm,
  },
  siteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  siteInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  siteName: {
    fontSize: typography.body,
    fontWeight: "600",
    color: colors.foreground,
  },
  siteActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  siteIconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accent,
  },
  siteIconButtonPrimary: {
    backgroundColor: colors.primary,
  },
  siteLegend: {
    marginTop: spacing.xs,
    fontSize: typography.tiny,
    color: colors.mutedForeground,
  },
  section: {
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.h2,
    fontWeight: "700",
    color: colors.foreground,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tier: {
    fontSize: typography.small,
    fontWeight: "700",
    color: colors.foreground,
    textTransform: "capitalize",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowValue: {
    fontSize: typography.body,
    fontWeight: "600",
    color: colors.foreground,
  },
  qrWrap: {
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  matchLabel: {
    fontSize: typography.tiny,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: colors.mutedForeground,
  },
  matchWord: {
    fontSize: typography.h1,
    fontWeight: "800",
    color: colors.primary,
  },
  actions: {
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  muted: {
    fontSize: typography.small,
    color: colors.mutedForeground,
    lineHeight: 19,
  },
  errorCard: {
    backgroundColor: colors.destructiveSoft,
    borderColor: colors.destructive,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.destructive,
    fontSize: typography.small,
    fontWeight: "600",
  },
}));
