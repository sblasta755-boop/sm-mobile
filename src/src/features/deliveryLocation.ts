import * as Battery from "expo-battery";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { sendLocation } from "@/api/client";
import { usableToken } from "@/features/presence";

// A rider's position while a delivery is on the road. It is sent in small batches and anything that cannot be sent
// is dropped, never queued: a point from ten minutes ago is of no use to a customer. The server decides whether a
// point is wanted (consent, a job on the road) and says so; the phone stops as soon as it is told nothing is wanted.
//
// ASSUMED, to be proved on real devices: with only "while using the app" permission, a foreground service started
// while the app is open keeps delivering positions with the screen off. If the OS refuses, the foreground watcher
// below still shares while the app is open, and the customer simply sees an older point.

const TASK_DELIVERY = "soma-delivery-location";
const NORMAL_MS = 10_000;
const LOW_BATTERY_MS = 30_000;
const LOW_BATTERY = 0.2;

let foreground: Location.LocationSubscription | null = null;
let buffer: { lat: number; lng: number; accuracy: number | null; at: string }[] = [];
let sending = false;

async function flush(): Promise<boolean> {
  if (sending || buffer.length === 0) return true;
  sending = true;
  const batch = buffer.splice(0, 20);
  try {
    const token = await usableToken();
    if (!token) return true;
    return (await sendLocation(token, batch)).sharing;
  } catch {
    return true; // dropped on purpose
  } finally {
    sending = false;
  }
}

function collect(locations: Location.LocationObject[]) {
  for (const l of locations) {
    buffer.push({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null, at: new Date(l.timestamp).toISOString() });
  }
  if (buffer.length > 40) buffer.splice(0, buffer.length - 40);
}

TaskManager.defineTask(TASK_DELIVERY, async ({ data, error }) => {
  if (error || !data) return;
  collect((data as { locations?: Location.LocationObject[] }).locations ?? []);
  if (!(await flush())) await stopDeliverySharing();
});

async function intervalMs(): Promise<number> {
  try {
    return (await Battery.getBatteryLevelAsync()) < LOW_BATTERY ? LOW_BATTERY_MS : NORMAL_MS;
  } catch {
    return NORMAL_MS;
  }
}

export async function stopDeliverySharing(): Promise<void> {
  foreground?.remove();
  foreground = null;
  buffer = [];
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK_DELIVERY)) await Location.stopLocationUpdatesAsync(TASK_DELIVERY);
  } catch {
    /* nothing running */
  }
}

/** Starts sharing for a job on the road. Asks only for "while using the app"; background is used only if the person
 * already allowed it for something else. Returns false when the phone would not share at all. */
export async function startDeliverySharing(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== "granted") return false;
  await stopDeliverySharing();
  const every = await intervalMs();
  try {
    await Location.startLocationUpdatesAsync(TASK_DELIVERY, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: every,
      distanceInterval: 25,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "Sharing your location for a delivery",
        notificationBody: "Šoma360 shares where you are until the delivery is done. Open the app to stop.",
      },
    });
    return true;
  } catch {
    // The phone would not run it in the background: share while the app is open.
    try {
      foreground = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: every, distanceInterval: 25 }, (l) => {
        collect([l]);
        void flush().then((ok) => {
          if (!ok) void stopDeliverySharing();
        });
      });
      return true;
    } catch {
      return false;
    }
  }
}

/** One coarse position while a rider is available and chose to share it. App open only, once a minute. */
export async function shareAvailableOnce(): Promise<boolean> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== "granted") return false;
    collect([await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low })]);
    return await flush();
  } catch {
    return true;
  }
}
