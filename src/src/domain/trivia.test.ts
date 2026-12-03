import { blankQuestion, firstProblem, moveItem, nextHostStep, questionProblem } from "./trivia";
import type { TriviaCurrent, TriviaExtra } from "@/api/client";

const extra = (current: Partial<TriviaCurrent> | null, total = 2): TriviaExtra => ({
  total,
  speedBonus: true,
  current: current
    ? ({
        id: "q",
        position: 1,
        text: "t",
        options: ["a", "b"],
        points: 100,
        timeLimitS: 20,
        status: "open",
        secondsLeft: 10,
        answered: 0,
        counts: null,
        ...current,
      } as TriviaCurrent)
    : null,
  questions: [],
  scoreboard: [],
  finished: false,
});

describe("trivia helpers", () => {
  it("moves items and ignores impossible moves", () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    const list = [1, 2];
    expect(moveItem(list, 0, 5)).toBe(list);
    expect(moveItem(list, 1, 1)).toBe(list);
  });

  it("finds the first unsaveable question", () => {
    expect(questionProblem(blankQuestion())).toBe("write the question");
    const ok = { ...blankQuestion(), text: "Q", options: ["a", "b"] };
    expect(questionProblem(ok)).toBeNull();
    expect(questionProblem({ ...ok, options: ["a", "A"] })).toBe("two choices are the same");
    expect(questionProblem({ ...ok, correctIndex: 5 })).toBe("mark the right choice");
    expect(firstProblem([ok, { ...ok, options: ["a", ""] }])).toBe(
      "Question 2: fill in every choice",
    );
    expect(firstProblem([ok])).toBeNull();
  });

  it("walks the host through a question", () => {
    expect(nextHostStep(extra(null))).toBe("next");
    expect(nextHostStep(extra({ status: "open" }))).toBe("close");
    expect(nextHostStep(extra({ status: "closed" }))).toBe("reveal");
    expect(nextHostStep(extra({ status: "revealed", position: 1 }))).toBe("next");
    expect(nextHostStep(extra({ status: "revealed", position: 2 }))).toBe("finish");
  });
});
