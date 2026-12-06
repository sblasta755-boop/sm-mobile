// What a waiter's action on a table does when the server refuses it. Mirrors
// smart-property-operations/src/src/lib/smartclean/tableActions.ts - keep the two in step.

/** The server's refusal for table work done while not clocked in ("Clock in before working with tables"). */
export const isNotClockedInError = (error: unknown): boolean =>
  error instanceof Error && /clock in before/i.test(error.message);

export function actionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Try again.";
}

export interface ActionOutcome<T> {
  ok: boolean;
  value?: T;
  message?: string;
  notClockedIn?: boolean;
}

/** Runs `fn` and never throws: a refusal comes back as `{ ok: false, message, notClockedIn }` for the screen to show. */
export async function attempt<T>(fn: () => Promise<T>): Promise<ActionOutcome<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    return { ok: false, message: actionErrorMessage(error), notClockedIn: isNotClockedInError(error) };
  }
}
