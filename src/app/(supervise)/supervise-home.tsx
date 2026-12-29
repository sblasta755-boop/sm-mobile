import { useMemo } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Screen } from "@/components/Screen";
import { ActiveFiltersBar } from "@/components/ActiveFiltersBar";
import { useTaskFilters } from "@/features/taskFilters";
import { focusTasks } from "@/domain/todayFocus";
import { homeTaskView } from "@/domain/homeTasks";
import { useNow } from "@/features/useNow";
import { Card } from "@/components/Card";
import { Button } from "@/components/Button";
import { useMyProgress } from "@/components/ProgressCard";
import { useUpcomingBooking } from "@/components/UpcomingBookingCard";
import { OrderShortcuts } from "@/components/TakeawayLink";
import { TodayCard } from "@/components/TodayCard";
import { useLeaveOn } from "@/features/leave";
import { useNoticeboardOn, useNoticesUnread } from "@/features/noticeboard";
import { useEventsOn } from "@/features/events";
import { useGamesOn } from "@/features/games";
import { useMaintenanceOn } from "@/features/maintenance";
import { useScheduleOn } from "@/features/schedule";
import { ActionTiles } from "@/components/ActionTiles";
import { useHomeSummary } from "@/features/useHomeSummary";
import { StatusBadge } from "@/components/StatusBadge";
import { TaskRow } from "@/components/TaskRow";
import { useSmartClean } from "@/features/store";
import { isMyTask } from "@/domain/taskWorkflows";
import { useCanOpenStock } from "@/features/stock";
import { useHasCapability, useHasModule, useModules } from "@/features/modules";
import { toneForTask, humanStatus } from "@/domain/status";
import { taskDestination } from "@/domain/inspections";
import { hexAlpha } from "@/domain/calendarGrid";
import { colors, radius, spacing, typography, themedStyles, useThemeVersion } from "@/theme";
import { OnboardingShortcuts } from "@/components/OnboardingShortcuts";
import { CardDecoration } from "@/components/CardDecoration";

/**
 * A supervisor's day: what is waiting to be inspected, and what they
 * have raised that is still open.
 *
 * Built around work SUBMITTED BY OTHERS, not work assigned to this
 * person - which is the whole difference from the cleaner's home screen
 * they used to land on. A supervisor is never a task's assignee, so
 * every "my tasks" list was empty for them.
 */
export default function SuperviseHome() {
  useThemeVersion(); // re-render with the new colours when the theme changes
  const { state, currentUser } = useSmartClean();
  // The Tables tile: how many tables are open and need someone (the same figures as the managers' "Tables now"
  // card), opening the floor where each can be closed.
  const tablesOn = Boolean(state.tenant?.tableServiceEnabled);
  const tables = useHomeSummary(tablesOn ? ["tables_now"] : []).state.data.tables;
  const canOpenStock = useCanOpenStock();
  const wayfindingOn = useHasModule("wayfinding");
  const labelsOn = useHasModule("labels");
  const carWashOn = useModules().has("car_wash");
  const reservationsOn = useModules().has("reservations");
  const deliveryOn = useModules().has("delivery");
  const hasAttendance = useHasModule("attendance");
  const canScanClock = useHasCapability("qr_attendance");
  const hasQr = useHasCapability("qr_codes");
  const hasInspections = useHasModule("inspections");
  const hasCorrectiveActions = useHasModule("corrective_actions");
  const hasHourlyCompliance = useHasModule("hourly_compliance");
  // Opt-in module: only once bootstrap says it is on. Supervisors verify orders like the staff when needed.
  const verificationOn = useModules().has("verification");

  const site = state.sites.find((s) => currentUser?.siteIds.includes(s.id));
  const clocked = currentUser ? state.attendance[currentUser.id]?.clockedInAt : undefined;

  // Tasks handed in and waiting on a decision. The backend has already
  // scoped these to this supervisor's sites (is_site_scoped), so no
  // client-side site filter is needed or wanted.
  const awaitingReview = useMemo(
    () =>
      state.tasks.filter((task) =>
        ["submitted", "awaiting_inspection"].includes(task.status),
      ),
    [state.tasks],
  );

  // Tasks a manager gave THIS person to do (a "supervisor task"), as opposed
  // to work submitted by others waiting on their review.
  // Only what can be acted on now, most pressing first: work under way, then
  // what is overdue, then what is due or starting soon. Finished work and tasks
  // for later stay off it (the full list is under "View all").
  const now = useNow();
  const myTasks = useMemo(
    () => focusTasks(state.tasks.filter((task) => isMyTask(task, currentUser?.id)), now),
    [state.tasks, currentUser, now],
  );

  // The filters set on the task lists apply here too, until they are changed.
  const [taskFilters] = useTaskFilters();
  const taskView = useMemo(() => homeTaskView(myTasks, taskFilters), [myTasks, taskFilters]);
  const shownTasks = taskView.list;

  const reworkOut = useMemo(
    () => state.tasks.filter((task) => task.status === "rework_required"),
    [state.tasks],
  );

  // "Assigned to me", not "raised by me": CorrectiveAction carries an
  // assigneeId but no raiser - who raised one is only recorded as a name
  // inside `timeline`, which is display text rather than an id to match
  // on. Filtering on it would mean string-matching a human name.
  const myOpenActions = useMemo(
    () =>
      state.correctiveActions.filter(
        (action) => action.status !== "closed" && action.assigneeId === currentUser?.id,
      ),
    [state.correctiveActions, currentUser],
  );

  const scheduleOn = useScheduleOn();
  const leaveOn = useLeaveOn();
  const noticeboardOn = useNoticeboardOn();
  const eventsOn = useEventsOn();
  const gamesOn = useGamesOn();
  const gamificationOn = useHasModule("gamification");
  const noticesUnread = useNoticesUnread(noticeboardOn);
  const maintenanceOn = useMaintenanceOn();
  const nextBooking = useUpcomingBooking();
  const progress = useMyProgress();
  const noSites = (currentUser?.siteIds?.length ?? 0) === 0;

  return (
    <Screen title="Today">
      <OrderShortcuts />
      <TodayCard showTasks={false} next={nextBooking} progress={progress} />
      <OnboardingShortcuts />
      {!noSites && hasAttendance && canScanClock && hasQr && (
        <Card padded={false} style={styles.shiftCard}>
          <View style={styles.shiftOverlay}>
            <CardDecoration />
            <View style={styles.shiftTopRow}>
              <View style={styles.shiftInfo}>
                <Text style={styles.shiftEyebrow}>Today&apos;s shift</Text>
                {site?.name && (
                  <View style={styles.shiftMetaRow}>
                    <Ionicons name="location" size={11} color={hexAlpha(colors.shiftForeground, 0.8)} />
                    <Text style={styles.shiftMeta}>{site.name}</Text>
                  </View>
                )}
              </View>
              <StatusBadge tone={clocked ? "success" : "neutral"} label={clocked ? "Clocked in" : "Not clocked in"} />
            </View>

            {!clocked ? (
              <Button icon={<Ionicons name="scan" size={18} color={colors.primaryForeground} />} onPress={() => router.push("/supervise-scan")}>
                Scan site QR to clock in
              </Button>
            ) : (
              <View style={styles.clockedActions}>
                <View style={styles.clockedPill}>
                  <Text style={styles.clockedText}>
                    Clocked in at{" "}
                    {new Date(clocked).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
                  </Text>
                </View>
                <Button
                  variant="outline"
                  icon={<Ionicons name="log-out-outline" size={18} color={colors.foreground} />}
                  onPress={() => router.push("/supervise-scan")}
                >
                  Scan site QR to clock out
                </Button>
              </View>
            )}
          </View>
        </Card>
      )}

      {noSites && (
        <Card style={styles.warningCard}>
          <Ionicons name="information-circle" size={20} color={colors.warningForeground} />
          <View style={styles.flex}>
            <Text style={styles.warningTitle}>No sites assigned yet</Text>
            <Text style={styles.warningText}>
              You&apos;re not linked to a site yet, so there&apos;s nothing to inspect
              here. Ask your manager to assign you one.
            </Text>
          </View>
        </Card>
      )}

      <View style={styles.tiles}>
        <Card style={styles.tile}>
          <Text style={styles.tileLabel}>Awaiting review</Text>
          <Text style={styles.tileValue}>{awaitingReview.length}</Text>
        </Card>
        <Card style={styles.tile}>
          <Text style={styles.tileLabel}>Sent for rework</Text>
          <Text style={styles.tileValue}>{reworkOut.length}</Text>
        </Card>
      </View>

      <ActionTiles
        items={[
          { key: "board", label: "Task board", icon: <Ionicons name="albums-outline" size={20} color={colors.primary} />, onPress: () => router.push("/kanban"), pinned: true },
          ...(tablesOn
            ? [
                {
                  key: "tables",
                  label: "Tables",
                  icon: <Ionicons name="restaurant-outline" size={20} color={colors.primary} />,
                  onPress: () => router.push("/tables-floor" as never),
                  pinned: true,
                  badge: tables?.open || undefined,
                  hint: tables?.atRisk ? `${tables.atRisk} at risk` : tables?.open ? "open now" : "none open",
                },
              ]
            : []),
          { key: "report", label: "Reports", icon: <Ionicons name="document-text-outline" size={20} color={colors.primary} />, onPress: () => router.push("/my-reports" as never) },
          ...(verificationOn
            ? [{ key: "verification", label: "Verify an order", hint: "Photos and scans", icon: <Ionicons name="scan-outline" size={20} color={colors.primary} />, onPress: () => router.push("/verification" as never) }]
            : []),
          { key: "overtime", label: "Overtime", icon: <Ionicons name="time-outline" size={20} color={colors.primary} />, onPress: () => router.push("/overtime" as never) },
          ...(scheduleOn
            ? [{ key: "schedule", label: "My schedule", icon: <Ionicons name="calendar-outline" size={20} color={colors.primary} />, onPress: () => router.push("/schedule" as never) }]
            : []),
          ...(progress
            ? [{ key: "progress", label: "My progress", icon: <Ionicons name="trophy-outline" size={20} color={colors.primary} />, onPress: () => router.push("/progress" as never) }]
            : []),
          ...(gamificationOn
            ? [{ key: "leaderboard", label: "Leaderboard", icon: <Ionicons name="trophy-outline" size={20} color={colors.primary} />, onPress: () => router.push("/leaderboard" as never) }]
            : []),
          ...(gamesOn
            ? [{ key: "games", label: "Games", icon: <Ionicons name="trophy-outline" size={20} color={colors.primary} />, onPress: () => router.push("/games" as never) }]
            : []),
          ...(noticeboardOn
            ? [{ key: "noticeboard", label: "Noticeboard", icon: <Ionicons name="megaphone-outline" size={20} color={colors.primary} />, onPress: () => router.push("/noticeboard" as never), badge: noticesUnread || undefined }]
            : []),
          ...(eventsOn
            ? [{ key: "events", label: "Events", icon: <Ionicons name="flag-outline" size={20} color={colors.primary} />, onPress: () => router.push("/events" as never) }]
            : []),
          ...(leaveOn
            ? [{ key: "leave", label: "Leave", icon: <Ionicons name="airplane-outline" size={20} color={colors.primary} />, onPress: () => router.push("/leave" as never) }]
            : []),
          ...(maintenanceOn
            ? [{ key: "maintenance", label: "Maintenance", icon: <Ionicons name="construct-outline" size={20} color={colors.primary} />, onPress: () => router.push("/maintenance" as never) }]
            : []),
          ...(labelsOn
            ? [{ key: "labels", label: "Print labels", icon: <Ionicons name="pricetag-outline" size={20} color={colors.primary} />, onPress: () => router.push("/labels" as never) }]
            : []),
          ...(reservationsOn
            ? [
                { key: "reservations", label: "Reservations", icon: <Ionicons name="calendar-number-outline" size={20} color={colors.primary} />, onPress: () => router.push("/reservations" as never) },
                { key: "booking-link", label: "My booking link", icon: <Ionicons name="share-social-outline" size={20} color={colors.primary} />, onPress: () => router.push("/booking-link" as never) },
              ]
            : []),
          ...(carWashOn
            ? [{ key: "car-wash", label: "Car wash", icon: <Ionicons name="car-outline" size={20} color={colors.primary} />, onPress: () => router.push("/car-wash" as never) }]
            : []),
          ...(deliveryOn
            ? [{ key: "delivery", label: "Deliveries", icon: <Ionicons name="bicycle-outline" size={20} color={colors.primary} />, onPress: () => router.push("/delivery" as never) }]
            : []),
          ...(canOpenStock
            ? [{ key: "stock", label: "Stock", icon: <Ionicons name="cube-outline" size={20} color={colors.primary} />, onPress: () => router.push("/stock" as never) }]
            : []),
          ...(wayfindingOn
            ? [
                { key: "signs", label: "Wayfinding signs", icon: <Ionicons name="compass-outline" size={20} color={colors.primary} />, onPress: () => router.push("/install-beacon" as never) },
                { key: "walk", label: "Walk a path", icon: <Ionicons name="walk-outline" size={20} color={colors.primary} />, onPress: () => router.push("/patrol-walk" as never) },
              ]
            : []),
        ]}
      />

      <ActiveFiltersBar hiddenCount={taskView.hiddenCount} relaxed={taskView.relaxed} />

      {myTasks.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Do now</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/my-tasks")}>
              <Text style={styles.link}>View all</Text>
            </Pressable>
          </View>
          {shownTasks.length === 0 && <Text style={styles.muted}>No tasks match your filters.</Text>}
          {shownTasks.slice(0, 3).map((task) => (
            <TaskRow key={task.id} task={task} onPress={() => router.push(`/tasks/${task.id}`)} />
          ))}
        </>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Waiting on you</Text>
        {hasInspections && awaitingReview.length > 0 && (
          <Pressable onPress={() => router.push("/supervise-inspections")}>
            <Text style={styles.link}>View all</Text>
          </Pressable>
        )}
      </View>

      {awaitingReview.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="checkmark-done" size={24} color={colors.success} />
          <Text style={styles.muted}>Nothing waiting to be inspected.</Text>
        </Card>
      ) : (
        awaitingReview.slice(0, 5).map((task) => (
          <Pressable key={task.id} onPress={() => router.push(taskDestination(task, currentUser, state.inspections) as never)}>
            <Card style={styles.taskCard}>
              <View style={styles.taskIcon}>
                <Ionicons name="clipboard-outline" size={18} color={colors.primary} />
              </View>
              <View style={styles.taskInfo}>
                <Text style={styles.taskTitle} numberOfLines={1}>
                  {task.title}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {task.locationName}
                </Text>
              </View>
              <StatusBadge tone={toneForTask(task.status)} label={humanStatus(task.status)} />
            </Card>
          </Pressable>
        ))
      )}

      {hasCorrectiveActions && myOpenActions.length > 0 && (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Your open actions</Text>
            <Pressable onPress={() => router.push("/supervise-actions")}>
              <Text style={styles.link}>View all</Text>
            </Pressable>
          </View>
          {myOpenActions.slice(0, 3).map((action) => (
            <Pressable
              key={action.id}
              onPress={() => router.push(`/corrective-actions/${action.id}`)}
            >
              <Card style={styles.actionCard}>
                <Ionicons name="alert-circle" size={18} color={colors.warningForeground} />
                <View style={styles.taskInfo}>
                  <Text style={styles.taskTitle} numberOfLines={1}>
                    {action.reason}
                  </Text>
                  <Text style={styles.muted}>
                    Due{" "}
                    {new Date(action.deadline).toLocaleDateString("en-ZA", {
                      day: "numeric",
                      month: "short",
                    })}
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={16} color={colors.foreground} />
              </Card>
            </Pressable>
          ))}
        </>
      )}

      {hasHourlyCompliance && (
        <Pressable onPress={() => router.push("/hourly-compliance")}>
          <Card style={styles.hourlyCard}>
            <Ionicons name="shield-checkmark" size={20} color={colors.primary} />
            <View style={styles.taskInfo}>
              <Text style={styles.taskTitle}>Hourly compliance</Text>
              <Text style={styles.muted}>Review today&apos;s rounds</Text>
            </View>
            <Ionicons name="arrow-forward" size={16} color={colors.foreground} />
          </Card>
        </Pressable>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  flex: { flex: 1 },
  shiftCard: {
    marginBottom: spacing.lg,
  },
  shiftOverlay: {
    overflow: "hidden",
    backgroundColor: colors.shiftBackground,
    padding: spacing.lg,
    gap: spacing.md,
  },
  shiftTopRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  shiftInfo: {
    flex: 1,
    minWidth: 0,
  },
  shiftEyebrow: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: hexAlpha(colors.shiftForeground, 0.75),
  },
  shiftMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  shiftMeta: {
    fontSize: typography.tiny,
    color: hexAlpha(colors.shiftForeground, 0.8),
  },
  clockedActions: {
    gap: spacing.sm,
  },
  clockedPill: {
    borderRadius: radius.lg,
    backgroundColor: hexAlpha(colors.shiftForeground, 0.15),
    borderWidth: 1,
    borderColor: hexAlpha(colors.shiftForeground, 0.2),
    padding: spacing.md,
  },
  clockedText: {
    fontSize: typography.small,
    fontWeight: "600",
    color: colors.shiftForeground,
  },
  tiles: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  tile: {
    flex: 1,
    gap: spacing.xs,
  },
  tileLabel: {
    fontSize: typography.tiny,
    color: colors.mutedForeground,
    fontWeight: "600",
  },
  tileValue: {
    fontSize: typography.title,
    fontWeight: "800",
    color: colors.foreground,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.h2,
    fontWeight: "700",
    color: colors.foreground,
  },
  link: {
    fontSize: typography.small,
    fontWeight: "600",
    color: colors.primary,
  },
  taskCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  taskIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    backgroundColor: hexAlpha(colors.primary, 0.12),
    alignItems: "center",
    justifyContent: "center",
  },
  taskInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  taskTitle: {
    fontSize: typography.body,
    fontWeight: "600",
    color: colors.foreground,
  },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderColor: "#efd384",
  },
  hourlyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
    borderColor: colors.primary,
  },
  emptyCard: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  muted: {
    fontSize: typography.small,
    color: colors.mutedForeground,
  },
  warningCard: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.md,
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
  },
  warningTitle: {
    fontSize: typography.body,
    fontWeight: "700",
    color: colors.warningForeground,
  },
  warningText: {
    fontSize: typography.small,
    color: colors.warningForeground,
    lineHeight: 19,
  },
}));
