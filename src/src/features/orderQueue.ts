import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { sendQueuedOrder } from "@/api/client";
import { flushQueue, type Queued, type QueueStore } from "@/domain/orderQueue";

const KEY = "soma.orders.v1";
const SAVED = "soma.saved.v1:";

let items: Queued[] = [];
let loading: Promise<void> | null = null;
let sending = false;
const listeners = new Set<() => void>();

function save(next: Queued[]) {
  items = next;
  listeners.forEach((l) => l());
  // Kept in memory if the write fails; the next change tries again.
  void AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => undefined);
}

export function loadOrders(): Promise<void> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const stored = raw ? (JSON.parse(raw) as Queued[]) : [];
      items = [...stored.filter((q) => !items.some((i) => i.id === q.id)), ...items];
      listeners.forEach((l) => l());
    })
    .catch(() => undefined);
  return loading;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => items;
export const useOrders = () => useSyncExternalStore(subscribe, read, read);

const store: QueueStore = {
  read,
  remove: (id) => save(items.filter((q) => q.id !== id)),
  change: (id, patch) => save(items.map((q) => (q.id === id ? { ...q, ...patch } : q))),
};
export const discardOrder = store.remove;
export const retryOrder = (id: string) => store.change(id, { error: undefined, sendAnyway: true });

export async function enqueueOrder(entry: Omit<Queued, "createdAt">) {
  await loadOrders();
  if (items.some((q) => q.id === entry.id)) return;
  save([...items, { ...entry, createdAt: new Date().toISOString() }]);
}

export async function sendOrders(token: string, userId: string): Promise<number> {
  await loadOrders();
  if (sending) return 0;
  sending = true;
  try {
    return await flushQueue(store, userId, (path, body) => sendQueuedOrder(token, path, body));
  } finally {
    sending = false;
  }
}

/** The last menu seen, so an order can still be taken with no connection. */
export async function menuOrSaved<T>(key: string, load: () => Promise<T>, unreachable: (error: unknown) => boolean): Promise<T> {
  try {
    const next = await load();
    void AsyncStorage.setItem(SAVED + key, JSON.stringify(next)).catch(() => undefined);
    return next;
  } catch (error) {
    const last = unreachable(error) ? await AsyncStorage.getItem(SAVED + key).catch(() => null) : null;
    if (last) return JSON.parse(last) as T;
    throw error;
  }
}
