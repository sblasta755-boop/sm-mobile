/** The step to land on after Next or Back: never outside the list. Mirrors the web client's FormSteps. */
export function clampStep(index: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index));
}
