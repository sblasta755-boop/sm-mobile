import AsyncStorage from "@react-native-async-storage/async-storage";

// Saving the app's state on the phone between launches, so that reading it back can never stop
// the app from starting.

// Android cannot read back a stored value over about 2 MB ("Row too big to fit into
// CursorWindow"), and the launch read then fails every time. Kept well under, in
// characters, since text that is not plain ASCII takes more than one byte each.
export const PERSIST_MAX_CHARS = 1_000_000;

// Dropped first, in this order, when the saved state is too big. All of it comes back
// from the server on the next sync; tasks, attendance, sites and users are kept longest
// because the field screens need them offline.
const DROP_ORDER = [
  "notifications",
  "stock",
  "assets",
  "qrCodes",
  "turnovers",
  "incidents",
  "inspections",
  "correctiveActions",
  "locations",
] as const;

interface Persistable {
  currentUserId?: string | null;
  tasks?: { assigneeId?: string | null }[];
  users?: { id: string }[];
  [key: string]: unknown;
}

/** The state to save on the phone, as text, kept small enough to be read back. */
export function serialiseForStorage(persistable: Persistable, maxChars = PERSIST_MAX_CHARS): string {
  let json = JSON.stringify(persistable);
  if (json.length <= maxChars) return json;
  const trimmed: Persistable = { ...persistable };
  for (const key of DROP_ORDER) {
    delete trimmed[key];
    json = JSON.stringify(trimmed);
    if (json.length <= maxChars) return json;
  }
  // Still too big: keep only the signed-in person's own tasks.
  trimmed.tasks = (trimmed.tasks ?? []).filter((task) => task.assigneeId === trimmed.currentUserId);
  json = JSON.stringify(trimmed);
  if (json.length <= maxChars) return json;
  // Last resort: just who is signed in. Everything else comes back on the next sync.
  const { currentUserId, tenant, subscription, mustChangePassword, hasSeenWelcome } = trimmed;
  return JSON.stringify({
    currentUserId,
    tenant,
    subscription,
    mustChangePassword,
    hasSeenWelcome,
    users: (trimmed.users ?? []).filter((user) => user.id === currentUserId),
  });
}

/** The state saved on the phone under `key`, or null when there is none or it cannot be read. */
export async function readPersistedState<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (error) {
    // Too big to read back, or damaged. It never gets better on its own, so remove it:
    // the server sends everything again once the session is restored.
    console.warn("[store] saved state could not be read, removing it", error);
    await AsyncStorage.removeItem(key).catch(() => {});
    return null;
  }
}
