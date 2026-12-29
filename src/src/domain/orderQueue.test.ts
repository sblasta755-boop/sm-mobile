import { flushQueue, STALE_TEXT, type Queued, type QueueStore } from "./orderQueue";

function store(...entries: Queued[]) {
  let items = entries;
  const api: QueueStore = {
    read: () => items,
    remove: (id) => {
      items = items.filter((q) => q.id !== id);
    },
    change: (id, patch) => {
      items = items.map((q) => (q.id === id ? { ...q, ...patch } : q));
    },
  };
  return api;
}
const entry = (id: string, createdAt = new Date().toISOString()): Queued => ({ id, userId: "u1", label: id, path: "/x", body: {}, createdAt });

describe("orders waiting to be sent", () => {
  it("waits while offline, keeps a refusal and sends the rest", async () => {
    const queue = store(entry("a"), entry("b"));
    expect(await flushQueue(queue, "u1", () => Promise.reject(new TypeError("Network request failed")))).toBe(0);
    expect(queue.read()).toHaveLength(2);
    const send = jest.fn().mockRejectedValueOnce(Object.assign(new Error("Sold out"), { status: 409 })).mockResolvedValue({});
    expect(await flushQueue(queue, "u1", send)).toBe(1);
    expect(queue.read().map((q) => q.error)).toEqual(["Sold out"]);
  });

  it("does not send something old by itself", async () => {
    const queue = store(entry("a", new Date(Date.now() - 3_600_000).toISOString()));
    const send = jest.fn();
    await flushQueue(queue, "u1", send);
    expect(send).not.toHaveBeenCalled();
    expect(queue.read()[0].error).toBe(STALE_TEXT);
  });
});
