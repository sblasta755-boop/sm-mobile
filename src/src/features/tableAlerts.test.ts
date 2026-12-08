import { alertIdentifier, isTableAction, readTableAlert } from "./tableAlerts";

const data = { actionSet: "table_request", actionTicket: "t", sessionId: "ts_1", requestKind: "bill" };

test("reads a table alert from a notification or from the background payload", () => {
  expect(readTableAlert(data)).toEqual(data);
  expect(readTableAlert({ data: { dataString: JSON.stringify(data) } })).toEqual(data);
  expect(readTableAlert({ data: { body: JSON.stringify(data) } })).toEqual(data);
});

test("ignores other notifications", () => {
  expect(readTableAlert({ category: "Tasks", relatedId: "x" })).toBeNull();
  expect(readTableAlert({ data: { dataString: "not json" } })).toBeNull();
  expect(readTableAlert({ actionSet: "something_new", actionTicket: "t" })).toBeNull();
});

test("a repeat about the same table and subject replaces the alert", () => {
  expect(alertIdentifier(data)).toBe("table:ts_1:bill");
  expect(isTableAction("on_my_way")).toBe(true);
  expect(isTableAction("expo.modules.notifications.actions.DEFAULT")).toBe(false);
});
