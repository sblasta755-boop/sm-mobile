import { useCallback, useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { router } from "expo-router";
import { markNotificationRead, registerPushToken, unregisterPushToken } from "@/api/client";
import { useSmartClean } from "@/features/store";
import { isFieldRole } from "@/features/roles";
import { runTableAction, setUpTableAlerts } from "@/features/notificationActions";
import { isTableAction } from "@/features/tableAlerts";

// What this build can do with a push, so the server only sends data-only table alerts to builds that draw them.
const PUSH_CAPABILITIES = Platform.OS === "android" ? ["table_actions"] : [];

// Foreground behavior: still show the banner/sound even while the app is
// open, matching how the backend already treats a push as "a nudge to open
// the app sooner" rather than something that should stay silent just
// because the app happens to be in front already.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // A data-only table alert has no title: the background task draws the visible one.
    const visible = Boolean(notification.request.content.title);
    return {
      shouldShowBanner: visible,
      shouldShowList: visible,
      shouldPlaySound: visible,
      shouldSetBadge: false,
    };
  },
});

// Android 8+ delivers every notification through a channel, and a channel's
// importance is fixed at creation time - a push that arrives before any
// channel exists lands on an implicitly-created "Miscellaneous" one at
// default importance, which means no heads-up banner and no sound even
// though delivery technically succeeded. FCMv1 routes to the channel named
// by the expo-notifications plugin's `defaultChannel` in app.json, so this
// id must stay in sync with that value.
export const ANDROID_CHANNEL_ID = "default";

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: "Task and shift alerts",
      // HIGH, not DEFAULT: these are work assignments a cleaner is expected
      // to act on during a shift, so they warrant a heads-up banner rather
      // than a silent tray entry.
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: "#21779b",
      sound: "default",
      enableVibrate: true,
    });
  } catch (error) {
    // Never fatal - a missing channel degrades presentation, not delivery.
    console.warn("[push] Failed to create Android notification channel", error);
  }
}

async function getExpoPushToken(): Promise<string | null> {
  // Push tokens only exist on a real device - the simulator/emulator has
  // no APNs/FCM registration to hand back, and expo-notifications throws
  // if asked anyway. Warn rather than throw: this is expected on a
  // simulator, but silence here was previously indistinguishable from a
  // genuinely broken push setup.
  if (!Device.isDevice) {
    console.warn("[push] Not a physical device - push tokens are unavailable");
    return null;
  }

  // Before the permission prompt, so the channel's importance is already
  // fixed by the time the first notification can arrive.
  await ensureAndroidChannel();
  await setUpTableAlerts();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") {
    console.warn("[push] Notification permission not granted, status=%s", finalStatus);
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.warn("[push] No EAS projectId in expoConfig.extra.eas - cannot fetch a push token");
    return null;
  }

  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    console.log("[push] Expo push token acquired:", data);
    return data;
  } catch (error) {
    // The usual cause on a standalone Android build is missing FCM V1
    // credentials on the EAS project - the build succeeds and permissions
    // are granted, but there is no Firebase sender to register against.
    // See https://docs.expo.dev/push-notifications/fcm-credentials/
    console.warn("[push] getExpoPushTokenAsync failed", error);
    return null;
  }
}

/**
 * Registers this device's Expo push token with the backend whenever a user
 * is signed in, and unregisters it on sign-out - mirrored by
 * app.controllers.push.PushTokenController on the server. Mount once, at
 * the root (inside SmartCleanProvider so useSmartClean works) - see
 * app/_layout.tsx.
 */
// Coming back to the app refetches, but not more than this often.
const FOREGROUND_REFRESH_MIN_MS = 15_000;

export function usePushRegistration() {
  const { state, currentUser, refreshBackendData } = useSmartClean();
  const registeredTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function syncRegistration() {
      if (!currentUser || !state.accessToken) {
        // Signed out - best-effort unregister whatever we last registered
        // so a stale token doesn't keep receiving this user's pushes on a
        // shared/reused device after they've logged out.
        if (registeredTokenRef.current) {
          const token = registeredTokenRef.current;
          registeredTokenRef.current = null;
          unregisterPushToken(state.accessToken ?? "", token).catch(() => {});
        }
        return;
      }

      const token = await getExpoPushToken();
      if (cancelled || !token || token === registeredTokenRef.current) return;

      try {
        await registerPushToken(state.accessToken, token, Device.osName?.toLowerCase() ?? "unknown", PUSH_CAPABILITIES);
        registeredTokenRef.current = token;
        console.log("[push] Token registered with backend");
      } catch (error) {
        // Best-effort - a failed registration just means this device
        // won't get pushes until the next successful sync (app reopen,
        // token refresh); in-app notifications are unaffected.
        console.warn("[push] Backend token registration failed", error);
      }
    }

    syncRegistration();
    return () => {
      cancelled = true;
    };
  }, [currentUser, state.accessToken]);

  // Re-check on app foreground too - covers the case where permission was
  // denied at first prompt and later granted from system Settings while
  // the app was backgrounded, without requiring a full re-login.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && currentUser && state.accessToken && !registeredTokenRef.current) {
        getExpoPushToken().then((token) => {
          if (token) {
            registerPushToken(state.accessToken!, token, Device.osName?.toLowerCase() ?? "unknown", PUSH_CAPABILITIES)
              .then(() => {
                registeredTokenRef.current = token;
                console.log("[push] Token registered with backend on foreground");
              })
              .catch((error) => {
                console.warn("[push] Foreground token registration failed", error);
              });
          }
        });
      }
    });
    return () => sub.remove();
  }, [currentUser, state.accessToken]);

  // A push that arrives while the app is closed or in the background runs no
  // app code, so nothing refetched and the new task or notification only showed
  // after a restart. Refetch whenever the app comes back to the front, and when
  // a notification is tapped (below), at most once every few seconds. The ref
  // keeps the listener pointing at the latest refresh function.
  const roleRef = useRef(currentUser?.role);
  roleRef.current = currentUser?.role;
  const tokenRef = useRef(state.accessToken);
  tokenRef.current = state.accessToken;
  const refreshRef = useRef(refreshBackendData);
  refreshRef.current = refreshBackendData;
  const lastRefreshAt = useRef(0);
  const refreshSoon = useCallback(() => {
    const now = Date.now();
    if (now - lastRefreshAt.current < FOREGROUND_REFRESH_MIN_MS) return;
    lastRefreshAt.current = now;
    void refreshRef.current();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refreshSoon();
    });
    return () => sub.remove();
  }, [refreshSoon]);

  // Tap handling: a push tap should take the user straight to what it's
  // about, not just "open the app" - see routeForNotificationData below
  // for the category -> screen mapping. Registered once; expo-notifications
  // keeps its own listener list so this doesn't need the dependency array
  // dance the effects above do.
  const openedRef = useRef<string | null>(null);
  const openResponse = useCallback(
    (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data as
        | { category?: string; relatedId?: string; notificationId?: string }
        | undefined;
      // A button answers the table without opening anything.
      if (isTableAction(response.actionIdentifier)) {
        void runTableAction(response.actionIdentifier, data).then(refreshSoon);
        return;
      }
      // The tap that started the app is reported twice (listener and "last response"); open it once.
      const key = `${response.notification.request.identifier}:${response.notification.date}`;
      if (openedRef.current === key) return;
      openedRef.current = key;
      // Tapping the alert counts as reading it. Best-effort: the next refresh reconciles it.
      if (data?.notificationId && tokenRef.current) {
        markNotificationRead(tokenRef.current, data.notificationId).catch(() => {});
      }
      refreshSoon();
      navigateForNotificationData(data, roleRef.current);
    },
    [refreshSoon],
  );

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(openResponse);
    return () => sub.remove();
  }, [openResponse]);

  // A tap that opened a closed app can arrive before the listener above exists. Wait for sign-in to be restored,
  // since the screen to open depends on the person's role.
  const signedIn = Boolean(currentUser);
  useEffect(() => {
    if (!signedIn) return;
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response || isTableAction(response.actionIdentifier)) return;
        if (Date.now() - response.notification.date > 60_000) return;
        openResponse(response);
      })
      .catch(() => {});
  }, [signedIn, openResponse]);

  // A push that arrives while the app is already open only ever drove the
  // banner/sound (see setNotificationHandler above) - it never told the
  // store anything changed. The server only sends one of these when a new
  // task, corrective action, etc. actually landed for this user, so it is
  // as good a signal to refetch as any poll and costs nothing extra: no
  // interval, no request unless something real happened. Without this, a
  // task assigned mid-shift stayed invisible until the user force-closed
  // and reopened the app (which is the only other thing that refetches).
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => {
      // A real event just happened, so always refetch (not throttled).
      lastRefreshAt.current = Date.now();
      void refreshRef.current();
    });
    return () => sub.remove();
  }, []);
}

/**
 * Maps a notification's {category, relatedId} (set server-side in app.services.notify.notify's `data` payload, and
 * the `kind`/`relatedId` of a row in the notifications list) to the screen it should open. Falls back to the
 * notifications list for anything without a screen in this app (Incidents has no detail view yet; account and
 * subscription notices have no screen) rather than guessing. Role matters because the field app and the
 * management app have different screens for the same thing.
 */
export function routeForNotification(
  data: { category?: string; relatedId?: string } | undefined,
  role?: string,
): string {
  const category = (data?.category ?? "").toLowerCase().replace(/[\s_-]+/g, "");
  const id = data?.relatedId ? encodeURIComponent(data.relatedId) : null;
  const field = isFieldRole(role);
  const manager = role === "org_admin" || role === "operations_manager" || role === "site_manager";

  switch (category) {
    case "tasks":
    case "task":
    case "rounds":
      return id ? `/tasks/${id}` : "/my-tasks";
    case "correctiveaction":
    case "correctiveactions":
      if (id) return `/corrective-actions/${id}`;
      return field ? "/corrective-actions" : "/notifications";
    case "preporders":
      return "/prep";
    case "orderready":
    case "tableservice":
    case "tablesessions":
      if (!field) return "/notifications";
      return id ? `/tables/${id}` : "/tables";
    case "noticeboard": {
      // The related id is "notice:<id>"; the notice opens.
      const noticeId = data?.relatedId?.startsWith("notice:") ? encodeURIComponent(data.relatedId.slice(7)) : null;
      return noticeId ? `/notice/${noticeId}` : "/noticeboard";
    }
    case "deliveryjobs":
    case "deliveries":
      return "/delivery";
    case "leave":
      return "/leave";
    case "overtime":
      return "/overtime";
    case "maintenance":
      // The job a reminder or update is about, for anyone with maintenance access (the screen checks it).
      return id ? `/maintenance/${id}` : "/maintenance";
    case "schedule":
    case "scheduling":
      return "/schedule";
    case "inventory":
      return "/stock";
    case "quality":
      return "/hourly-compliance";
    case "payroll":
      return id && manager ? `/pay-runs/${id}` : "/pay-runs";
    case "users":
    case "usermanagement":
      return manager ? "/manage-approvals" : "/notifications";
    default:
      return "/notifications";
  }
}

export function navigateForNotificationData(
  data: { category?: string; relatedId?: string } | undefined,
  role?: string,
): void {
  // Typed routes can't see a computed path; every path above is a real screen.
  router.push(routeForNotification(data, role) as never);
}
