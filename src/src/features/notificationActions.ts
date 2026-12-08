// Buttons on table alerts, which a paired watch shows too ("On my way", "Done", "Attended", "I'm going").
//
// Android only offers buttons on a notification the app draws itself, so the server sends these alerts as data and
// the background task below presents them. A tap posts the signed ticket from the alert: no sign-in is read or
// refreshed, so it works with the app closed without risking the session. Imported early (see pushNotifications.ts)
// so the task is defined before the system asks for it.

import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { API_BASE_URL } from "@/api/client";
import { TABLE_ACTION_SETS, alertIdentifier, isTableAction, readTableAlert, type TableAlertData } from "@/features/tableAlerts";

export const TABLE_CHANNEL_ID = "table-service";
const TASK = "soma-table-alerts";
const SEND_TIMEOUT_MS = 8_000;

export async function setUpTableAlerts(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(TABLE_CHANNEL_ID, {
      name: "Table service",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      enableVibrate: true,
      // Two long buzzes, so a table can be told from other alerts without looking.
      vibrationPattern: [0, 400, 200, 400],
      lightColor: "#21779b",
    });
    for (const [name, actions] of Object.entries(TABLE_ACTION_SETS)) {
      await Notifications.setNotificationCategoryAsync(
        name,
        actions.map((action) => ({ ...action, options: { opensAppToForeground: false } })),
      );
    }
    await Notifications.registerTaskAsync(TASK);
  } catch (error) {
    console.warn("[push] Could not set up table alert buttons", error);
  }
}

async function present(data: TableAlertData, body?: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: alertIdentifier(data),
    content: {
      title: data.alertTitle ?? "Table service",
      body: body ?? data.alertBody ?? "",
      data: { ...data },
      categoryIdentifier: data.actionSet || undefined,
      sound: "default",
    },
    trigger: { channelId: TABLE_CHANNEL_ID },
  });
}

// The same tap can reach both the task and the app's listener; it is sent once.
const handled = new Set<string>();

export async function runTableAction(actionIdentifier: string, payload: unknown): Promise<void> {
  const data = readTableAlert(payload);
  if (!data || !isTableAction(actionIdentifier)) return;
  const key = `${actionIdentifier}:${data.actionTicket}`;
  if (handled.has(key)) return;
  handled.add(key);
  await Notifications.dismissNotificationAsync(alertIdentifier(data)).catch(() => {});

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/table-actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket: data.actionTicket, action: actionIdentifier }),
      signal: abort.signal,
    });
    if (response.status === 404) {
      await present({ ...data, actionSet: "" }, "This button has expired. Open the app.");
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = (await response.json()) as { outcome: string; message: string };
    // Success needs no reply: the alert going away is the answer. Anything else is worth saying.
    if (result.outcome !== "done") await present({ ...data, actionSet: "" }, result.message);
  } catch {
    // Not sent: put the alert back, buttons and all, so it can be tapped again.
    handled.delete(key);
    await present(data, "Not sent. Check your signal and try again.");
  } finally {
    clearTimeout(timer);
  }
}

TaskManager.defineTask(TASK, async ({ data: payload, error }) => {
  if (error || !payload) return;
  const response = payload as { actionIdentifier?: string; notification?: { request?: { content?: { data?: unknown } } } };
  if (response.actionIdentifier) {
    await runTableAction(response.actionIdentifier, response.notification?.request?.content?.data);
    return;
  }
  const alert = readTableAlert(payload);
  // Only the server's data-only message carries alertTitle; present it once, as the real notification.
  if (alert?.alertTitle) await present(alert);
});
