// Mirrors the web client's lib/smartclean/trivia.ts; keep both in step.
import type { TriviaExtra, TriviaQuestionInput } from "@/api/client";

export const blankQuestion = (): TriviaQuestionInput => ({
  text: "",
  options: ["", ""],
  correctIndex: 0,
  points: 100,
  timeLimitS: 20,
});

/** A list with the item at ``from`` moved to ``to`` (unchanged when either is out of range). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length || from === to) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Whether a question is complete enough to save: text, at least two filled choices, a valid right answer. */
export function questionProblem(q: TriviaQuestionInput): string | null {
  if (!q.text.trim()) return "write the question";
  if (q.options.length < 2 || q.options.some((o) => !o.trim())) return "fill in every choice";
  if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length)
    return "two choices are the same";
  if (q.correctIndex < 0 || q.correctIndex >= q.options.length) return "mark the right choice";
  return null;
}

/** The first problem in a list, labelled with its question number, or null when all can be saved. */
export function firstProblem(list: TriviaQuestionInput[]): string | null {
  for (let i = 0; i < list.length; i += 1) {
    const p = questionProblem(list[i]);
    if (p) return `Question ${i + 1}: ${p}`;
  }
  return null;
}

/** The host's next step for a trivia game that is running, as the button to offer. */
export function nextHostStep(extra: TriviaExtra): "next" | "close" | "reveal" | "finish" {
  const cur = extra.current;
  if (!cur) return "next";
  if (cur.status === "open") return "close";
  if (cur.status === "closed") return "reveal";
  return cur.position >= extra.total ? "finish" : "next";
}

export const HOST_STEP_LABEL: Record<ReturnType<typeof nextHostStep>, string> = {
  next: "Ask next question",
  close: "Stop answers",
  reveal: "Show the answer",
  finish: "Finish the game",
};

export const TRIVIA_COLORS = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2"];
