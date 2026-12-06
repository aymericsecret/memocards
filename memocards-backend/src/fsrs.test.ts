import { describe, expect, it } from "vitest";
import { appendRecentRating, computeLearningStatus, Rating, State } from "./fsrs.js";

describe("computeLearningStatus", () => {
  it("is known in Review state without recent struggle", () => {
    expect(computeLearningStatus(State.Review, [Rating.Good, Rating.Easy])).toBe("known");
  });

  it.each([Rating.Again, Rating.Hard])("is learning after a recent rating %i", (rating) => {
    expect(computeLearningStatus(State.Review, [Rating.Good, rating, Rating.Good])).toBe(
      "learning"
    );
  });

  it.each([State.New, State.Learning, State.Relearning])("is learning in state %i", (state) => {
    expect(computeLearningStatus(state, [Rating.Easy])).toBe("learning");
  });
});

describe("appendRecentRating", () => {
  it("keeps only the last 3 ratings", () => {
    expect(appendRecentRating([1, 2, 3], 4)).toEqual([2, 3, 4]);
    expect(appendRecentRating([], 3)).toEqual([3]);
  });
});
