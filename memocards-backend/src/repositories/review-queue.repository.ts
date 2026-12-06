import type { Database } from "../database.js";
import {
  cardEligibleSql,
  cardSidesJsonSql,
  cardTagsJsonSql,
  reviewGroupSql,
  type ReviewGroupKey
} from "../review-groups.js";

export interface GetDueReviewCardsParams {
  excludeCardIds?: string[] | null;
  groups?: ReviewGroupKey[] | null;
  limit: number;
  offset: number;
  snapshotAt: string;
}

interface DueReviewCardRow {
  card_id: string;
  review_type_card_id: string | null;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  due: string;
  last_review: string | null;
  learning_status: string;
  recent_ratings: number[];
  total_count: string;
  sides: unknown;
  tags: unknown;
}

/** Cards to review for a review type, as of a fixed session snapshot time. */
export class ReviewQueueRepository {
  constructor(private readonly database: Database) {}

  async getDueCards(deckId: string, reviewTypeId: string, params: GetDueReviewCardsParams) {
    const result = await this.database.query<DueReviewCardRow>(
      `
      with review_type as (
        select id, deck_id, tag_id, front_side_position, back_side_position
        from review_types
        where id = $1::uuid
          and deck_id = $7::uuid
      ),
      eligible as (
        select
          c.id as card_id,
          rtc.id as review_type_card_id,
          coalesce(rtc.stability, 0)::double precision as stability,
          coalesce(rtc.difficulty, 0)::double precision as difficulty,
          coalesce(rtc.elapsed_days, 0)::int as elapsed_days,
          coalesce(rtc.scheduled_days, 0)::int as scheduled_days,
          coalesce(rtc.reps, 0)::int as reps,
          coalesce(rtc.lapses, 0)::int as lapses,
          coalesce(rtc.state, 0)::int as state,
          coalesce(rtc.due, $5::timestamptz) as due,
          rtc.last_review,
          coalesce(rtc.learning_status, 'new'::learning_status)::text as learning_status,
          coalesce(rtc.recent_ratings, '{}'::smallint[])::smallint[] as recent_ratings,
          ${reviewGroupSql("rtc", "$5::timestamptz")} as review_group
        from review_type rt
        join cards c on c.deck_id = rt.deck_id
        left join review_type_cards rtc
          on rtc.review_type_id = rt.id
         and rtc.card_id = c.id
        where ${cardEligibleSql("rt", "c")}
          and ($6::uuid[] is null or c.id <> all($6::uuid[]))
      ),
      filtered as (
        select *
        from eligible
        where (
          ($2::text[] is null and (review_type_card_id is null or due <= $5::timestamptz))
          or ($2::text[] is not null and review_group = any($2::text[]))
        )
      ),
      counted as (
        select *, count(*) over() as total_count
        from filtered
      )
      select
        c.card_id,
        c.review_type_card_id,
        c.stability,
        c.difficulty,
        c.elapsed_days,
        c.scheduled_days,
        c.reps,
        c.lapses,
        c.state,
        c.due,
        c.last_review,
        c.learning_status,
        c.recent_ratings,
        c.total_count,
        ${cardSidesJsonSql("c.card_id")} as sides,
        ${cardTagsJsonSql("c.card_id")} as tags
      from counted c
      order by (c.review_type_card_id is null) desc, c.due asc, c.card_id asc
      limit $3::int offset $4::int
      `,
      [
        reviewTypeId,
        params.groups?.length ? params.groups : null,
        params.limit,
        params.offset,
        params.snapshotAt,
        params.excludeCardIds?.length ? params.excludeCardIds : null,
        deckId
      ]
    );

    return {
      cards: result.rows.map((row) => ({
        cardId: row.card_id,
        reviewTypeCardId: row.review_type_card_id,
        stability: row.stability,
        difficulty: row.difficulty,
        elapsedDays: row.elapsed_days,
        scheduledDays: row.scheduled_days,
        reps: row.reps,
        lapses: row.lapses,
        state: row.state,
        due: row.due,
        lastReview: row.last_review,
        learningStatus: row.learning_status,
        recentRatings: row.recent_ratings,
        sides: row.sides,
        tags: row.tags
      })),
      totalCount: Number(result.rows[0]?.total_count ?? 0)
    };
  }
}
