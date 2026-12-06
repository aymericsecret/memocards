import {
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade
} from "ts-fsrs";

export { Rating, State };

export interface DbFsrsCard {
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: number;
  due: string | Date;
  lastReview: string | Date | null;
}

export function cardFromDb(row: DbFsrsCard): Card {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsedDays,
    scheduled_days: row.scheduledDays,
    learning_steps: 0,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.lastReview ? new Date(row.lastReview) : undefined
  };
}

export function reviewCard(
  card: Card,
  rating: Rating,
  now: Date,
  requestRetention: number
) {
  return schedulerFor(requestRetention).next(card, now, rating as Grade);
}

const schedulers = new Map<number, ReturnType<typeof fsrs>>();

function schedulerFor(requestRetention: number) {
  let scheduler = schedulers.get(requestRetention);
  if (!scheduler) {
    scheduler = fsrs(
      generatorParameters({
        enable_fuzz: true,
        request_retention: requestRetention
      })
    );
    schedulers.set(requestRetention, scheduler);
  }
  return scheduler;
}

export type LearningStatus = "learning" | "known";

/** Number of latest ratings kept to decide whether a card is known. */
export const RECENT_RATINGS_LIMIT = 3;

/**
 * A card is "known" once FSRS has it in the Review state and none of the
 * last ratings was Again (1) or Hard (2).
 */
export function computeLearningStatus(state: State, recentRatings: number[]): LearningStatus {
  const hasRecentStruggle = recentRatings.some(
    (rating) => rating === Rating.Again || rating === Rating.Hard
  );
  return state === State.Review && !hasRecentStruggle ? "known" : "learning";
}

export function appendRecentRating(recentRatings: number[], rating: number) {
  return [...recentRatings, rating].slice(-RECENT_RATINGS_LIMIT);
}

export function cardToDb(card: Card) {
  return {
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as number,
    due: card.due.toISOString(),
    lastReview: card.last_review ? card.last_review.toISOString() : null
  };
}
