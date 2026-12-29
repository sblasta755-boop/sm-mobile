import { dayWindows, groupFollowUps, nameList, type StaffGroup } from "./staffGroups";
import type { DraftEntry } from "./rosterDraft";

const groups: StaffGroup[] = [
  {
    id: "g",
    siteId: "s",
    name: "",
    members: [
      { id: "a", name: "Ann" },
      { id: "b", name: "Ben" },
    ],
  },
];
const people = [
  { id: "a", name: "Ann" },
  { id: "b", name: "Ben", onLeaveDates: ["2027-01-05"] },
];
const hours = { shiftIds: [], startTime: "07:00", endTime: "15:00" };
const add = (date: string): DraftEntry => ({
  kind: "add",
  userId: "a",
  userName: "Ann",
  date,
  hours,
  instructions: "",
  label: "07:00-15:00",
});
const booked = {
  id: "bk",
  userId: "b",
  userName: "Ben",
  date: "2027-01-04",
  status: "booked",
  shiftIds: [],
  shiftNames: [],
  startTime: "07:00",
  endTime: "15:00",
  instructions: "",
};
const run = (entry: DraftEntry | null, date: string, extra = {}) =>
  groupFollowUps({
    items: [{ userId: "a", date, entry }],
    draft: {},
    groups,
    people,
    bookings: [booked],
    ...extra,
  });

describe("groupFollowUps", () => {
  it("adds the partner on the same day and hours", () => {
    const out = run(add("2027-01-06"), "2027-01-06");
    expect(out.adds).toEqual([
      {
        userId: "b",
        date: "2027-01-06",
        entry: { ...add("2027-01-06"), userId: "b", userName: "Ben" },
      },
    ]);
    expect(out.others).toEqual([]);
  });

  it("leaves out a partner on leave or already booked", () => {
    expect(run(add("2027-01-05"), "2027-01-05")).toEqual({
      adds: [],
      others: [],
      away: [{ userName: "Ben", date: "2027-01-05" }],
    });
    expect(run(add("2027-01-04"), "2027-01-04").adds).toEqual([]);
  });

  it("only offers to remove the partner", () => {
    const cancel: DraftEntry = {
      kind: "cancel",
      bookingId: "mine",
      userId: "a",
      userName: "Ann",
      date: "2027-01-04",
      label: "All day",
    };
    const out = run(cancel, "2027-01-04");
    expect(out.adds).toEqual([]);
    expect(out.others[0].entry).toMatchObject({ kind: "cancel", bookingId: "bk", userName: "Ben" });
  });

  it("offers to take back the partner's pending add too", () => {
    const draft = { "a|2027-01-06": add("2027-01-06"), "b|2027-01-06": add("2027-01-06") };
    expect(run(null, "2027-01-06", { draft }).others).toEqual([
      { userId: "b", date: "2027-01-06", entry: null },
    ]);
  });

  it("does nothing when both were chosen", () => {
    const items = ["a", "b"].map((userId) => ({
      userId,
      date: "2027-01-06",
      entry: add("2027-01-06"),
    }));
    expect(run(null, "2027-01-06", { items })).toEqual({ adds: [], others: [], away: [] });
  });
});

describe("helpers", () => {
  it("splits a long spread of days", () => {
    expect(dayWindows(["2027-05-01", "2027-01-01", "2027-02-01"])).toEqual([
      { start: "2027-01-01", end: "2027-02-01" },
      { start: "2027-05-01", end: "2027-05-01" },
    ]);
  });
  it("joins names", () => {
    expect(nameList(["Ann", "Ben", "Ann", "Cat"])).toBe("Ann, Ben and Cat");
  });
});
