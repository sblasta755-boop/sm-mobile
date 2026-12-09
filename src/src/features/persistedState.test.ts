import AsyncStorage from "@react-native-async-storage/async-storage";
import { readPersistedState, serialiseForStorage } from "./persistedState";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use import
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const KEY = "test.state";

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("reading the saved state at launch", () => {
  it("returns what was saved", async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ currentUserId: "u1" }));
    await expect(readPersistedState(KEY)).resolves.toEqual({ currentUserId: "u1" });
  });

  it("returns null when nothing was saved", async () => {
    await expect(readPersistedState(KEY)).resolves.toBeNull();
  });

  it("returns null and removes a damaged value instead of throwing", async () => {
    await AsyncStorage.setItem(KEY, "{not json");
    await expect(readPersistedState(KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  });

  it("returns null and removes the value when the read itself fails (row too big)", async () => {
    await AsyncStorage.setItem(KEY, "{}");
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("Row too big to fit into CursorWindow"));
    await expect(readPersistedState(KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  });
});

describe("saving the state", () => {
  const big = (n: number) => "x".repeat(n);

  it("saves everything when it is small", () => {
    const state = { currentUserId: "u1", notifications: [{ id: "n" }], tasks: [] };
    expect(JSON.parse(serialiseForStorage(state, 1000))).toEqual(state);
  });

  it("drops notifications first and keeps tasks when it is too big", () => {
    const state = { currentUserId: "u1", notifications: [{ text: big(500) }], tasks: [{ id: "t", assigneeId: "u2" }] };
    const saved = JSON.parse(serialiseForStorage(state, 200));
    expect(saved.notifications).toBeUndefined();
    expect(saved.tasks).toEqual([{ id: "t", assigneeId: "u2" }]);
  });

  it("keeps only the person's own tasks when the task list alone is too big", () => {
    const state = {
      currentUserId: "u1",
      tasks: [
        { id: "mine", assigneeId: "u1" },
        { id: "theirs", assigneeId: "u2", note: big(500) },
      ],
    };
    const saved = JSON.parse(serialiseForStorage(state, 200));
    expect(saved.tasks).toEqual([{ id: "mine", assigneeId: "u1" }]);
  });

  it("never goes over the limit, keeping who is signed in", () => {
    const state = {
      currentUserId: "u1",
      users: [{ id: "u1" }, { id: "u2", bio: big(500) }],
      tasks: [{ id: "mine", assigneeId: "u1", note: big(500) }],
    };
    const json = serialiseForStorage(state, 200);
    expect(json.length).toBeLessThanOrEqual(200);
    expect(JSON.parse(json)).toMatchObject({ currentUserId: "u1", users: [{ id: "u1" }] });
  });
});
