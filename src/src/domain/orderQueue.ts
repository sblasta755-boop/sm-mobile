// Orders taken while the phone has no connection. Mirrors smart-property-operations/src/src/lib/smartclean/
// orderQueue.ts: keep the two in step. Each carries the client token it was made with, so sending it again changes
// nothing. This is the pure part; features/orderQueue.ts stores and sends.

export type Queued = {
  id: string;
  userId: string;
  label: string;
  path: string;
  body: Record<string, unknown>;
  createdAt: string;
  /** The server refused it, or it waited too long: the person decides. */
  error?: string;
  /** The person chose to send it although it is old. */
  sendAnyway?: boolean;
};

/** Older than this and food should not just turn up in the kitchen. */
export const STALE_MS = 30 * 60_000;
export const STALE_TEXT = "Waited too long. Check with the kitchen before sending it.";

export interface QueueStore {
  read: () => Queued[];
  remove: (id: string) => void;
  change: (id: string, patch: Partial<Queued>) => void;
}

/** True for a failure to reach the server at all, as opposed to the server answering with an error. */
export const isUnreachable = (error: unknown) =>
  error instanceof TypeError || (error instanceof Error && error.name === "AbortError");

/** Worth another try with nothing changed. */
export function tryLater(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return isUnreachable(error) || (status !== undefined && (status >= 500 || status === 401 || status === 408 || status === 429));
}

export async function flushQueue(
  store: QueueStore,
  userId: string,
  send: (path: string, body: Record<string, unknown>) => Promise<unknown>,
  now = () => Date.now(),
): Promise<number> {
  let sent = 0;
  for (const entry of store.read().filter((q) => q.userId === userId && !q.error)) {
    if (!entry.sendAnyway && now() - Date.parse(entry.createdAt) > STALE_MS) {
      store.change(entry.id, { error: STALE_TEXT });
      continue;
    }
    try {
      await send(entry.path, entry.body);
      store.remove(entry.id);
      sent += 1;
    } catch (error) {
      if (tryLater(error)) break;
      store.change(entry.id, { error: error instanceof Error ? error.message : "Not accepted." });
    }
  }
  return sent;
}
