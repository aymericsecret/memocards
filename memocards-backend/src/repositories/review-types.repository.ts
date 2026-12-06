import type { Database, Queryable } from "../database.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import { cardEligibleSql, reviewGroupSql } from "../review-groups.js";

interface ReviewTypeRow {
  id: string;
  name: string;
  deck_id: string;
  front_side_position: number;
  back_side_position: number | null;
  request_retention: number;
  tag_id: string | null;
  created_at: string;
  is_favorite: boolean;
  total_cards: string;
  due_count: string;
  new_count: string;
  now_count: string;
  in1h_count: string;
  in24h_count: string;
  tomorrow_count: string;
  in_week_count: string;
  later_count: string;
}

interface ReviewTypeDetailRow {
  id: string;
  name: string;
  deck_id: string;
  front_side_position: number;
  back_side_position: number | null;
  request_retention: number;
  tag_id: string | null;
  is_favorite: boolean;
}

export interface CreateReviewTypeInput {
  backSidePosition?: number | null;
  frontSidePosition: number;
  name: string;
  tagId?: string | null;
}

export interface UpdateReviewTypeInput {
  backSidePosition?: number | null;
  name?: string;
  requestRetention?: number;
  tagId?: string | null;
}

/** Review types of a deck. Every method is scoped to the given deck. */
export class ReviewTypesRepository {
  constructor(private readonly database: Database) {}

  async listByDeck(deckId: string) {
    const result = await this.database.query<ReviewTypeRow>(
      `
      with review_types_with_cards as (
        select
          rt.*,
          c.id as card_id,
          rtc.id as rtc_id,
          rtc.due,
          ${reviewGroupSql("rtc")} as review_group
        from review_types rt
        left join cards c
          on c.deck_id = rt.deck_id
         and ${cardEligibleSql("rt", "c")}
        left join review_type_cards rtc
          on rtc.review_type_id = rt.id
         and rtc.card_id = c.id
        where rt.deck_id = $1::uuid
      )
      select
        id,
        name,
        deck_id,
        front_side_position,
        back_side_position,
        request_retention,
        tag_id,
        created_at,
        is_favorite,
        count(card_id) as total_cards,
        count(card_id) filter (where rtc_id is null or due <= now()) as due_count,
        count(card_id) filter (where review_group = 'new') as new_count,
        count(card_id) filter (where review_group = 'now') as now_count,
        count(card_id) filter (where review_group = 'in1h') as in1h_count,
        count(card_id) filter (where review_group = 'in24h') as in24h_count,
        count(card_id) filter (where review_group = 'tomorrow') as tomorrow_count,
        count(card_id) filter (where review_group = 'inWeek') as in_week_count,
        count(card_id) filter (where review_group = 'later') as later_count
      from review_types_with_cards
      group by
        id,
        name,
        deck_id,
        front_side_position,
        back_side_position,
        request_retention,
        tag_id,
        created_at,
        is_favorite
      order by created_at asc
      `,
      [deckId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      deckId: row.deck_id,
      frontSidePosition: row.front_side_position,
      backSidePosition: row.back_side_position,
      requestRetention: row.request_retention,
      tagId: row.tag_id,
      isFavorite: row.is_favorite,
      dueCount: Number(row.due_count),
      totalCards: Number(row.total_cards),
      groups: {
        new: Number(row.new_count),
        now: Number(row.now_count),
        in1h: Number(row.in1h_count),
        in24h: Number(row.in24h_count),
        tomorrow: Number(row.tomorrow_count),
        inWeek: Number(row.in_week_count),
        later: Number(row.later_count)
      }
    }));
  }

  async getById(deckId: string, reviewTypeId: string) {
    const result = await this.database.query<ReviewTypeDetailRow>(
      `
      select
        rt.id,
        rt.name,
        rt.deck_id,
        rt.front_side_position,
        rt.back_side_position,
        rt.request_retention,
        rt.tag_id,
        rt.is_favorite
      from review_types rt
      where rt.id = $1::uuid and rt.deck_id = $2::uuid
      `,
      [reviewTypeId, deckId]
    );

    const row = result.rows[0];
    if (!row) throw new NotFoundError("Review type not found");

    return {
      id: row.id,
      name: row.name,
      deckId: row.deck_id,
      frontSidePosition: row.front_side_position,
      backSidePosition: row.back_side_position,
      requestRetention: row.request_retention,
      tagId: row.tag_id,
      isFavorite: row.is_favorite
    };
  }

  async create(deckId: string, input: CreateReviewTypeInput) {
    await assertValidReferences(this.database, deckId, {
      positions: [input.frontSidePosition, input.backSidePosition ?? null],
      tagId: input.tagId ?? null
    });

    const result = await this.database.query<{ id: string }>(
      `
      insert into review_types (deck_id, name, front_side_position, back_side_position, tag_id)
      values ($1::uuid, $2::text, $3::int, $4::int, $5::uuid)
      returning id
      `,
      [
        deckId,
        input.name.trim(),
        input.frontSidePosition,
        input.backSidePosition ?? null,
        input.tagId ?? null
      ]
    );

    return { id: result.rows[0].id };
  }

  async update(deckId: string, reviewTypeId: string, input: UpdateReviewTypeInput) {
    await assertValidReferences(this.database, deckId, {
      positions: [input.backSidePosition ?? null],
      tagId: input.tagId ?? null
    });

    const result = await this.database.query(
      `
      update review_types
      set
        name = coalesce($3::text, name),
        request_retention = coalesce($4::double precision, request_retention),
        tag_id = case when $6::boolean then $5::uuid else tag_id end,
        back_side_position = case when $8::boolean then $7::int else back_side_position end
      where id = $1::uuid and deck_id = $2::uuid
      `,
      [
        reviewTypeId,
        deckId,
        input.name?.trim() || null,
        input.requestRetention ?? null,
        input.tagId ?? null,
        input.tagId !== undefined,
        input.backSidePosition ?? null,
        input.backSidePosition !== undefined
      ]
    );

    if (result.rowCount === 0) throw new NotFoundError("Review type not found");
    return { id: reviewTypeId };
  }

  async delete(deckId: string, reviewTypeId: string) {
    const result = await this.database.query(
      `delete from review_types where id = $1::uuid and deck_id = $2::uuid`,
      [reviewTypeId, deckId]
    );

    if (result.rowCount === 0) throw new NotFoundError("Review type not found");
    return { id: reviewTypeId };
  }

  async setFavorite(deckId: string, reviewTypeId: string) {
    await this.database.transaction(async (client) => {
      const reviewType = await client.query(
        `
        select id
        from review_types
        where id = $1::uuid and deck_id = $2::uuid
        for update
        `,
        [reviewTypeId, deckId]
      );

      if (reviewType.rowCount === 0) throw new NotFoundError("Review type not found");

      await client.query(
        `update review_types set is_favorite = false where deck_id = $1::uuid and is_favorite`,
        [deckId]
      );
      await client.query(`update review_types set is_favorite = true where id = $1::uuid`, [
        reviewTypeId
      ]);
    });

    return { id: reviewTypeId };
  }

  async resetProgress(deckId: string, reviewTypeId: string) {
    await this.getById(deckId, reviewTypeId);

    await this.database.transaction(async (client) => {
      await client.query(`delete from review_logs where review_type_id = $1::uuid`, [
        reviewTypeId
      ]);
      await client.query(`delete from review_type_cards where review_type_id = $1::uuid`, [
        reviewTypeId
      ]);
    });

    return { id: reviewTypeId };
  }
}

/** The tag must belong to the deck and the side positions must exist in it. */
async function assertValidReferences(
  client: Queryable,
  deckId: string,
  refs: { positions: Array<number | null>; tagId: string | null }
) {
  const positions = refs.positions.filter((position): position is number => position !== null);

  const result = await client.query<{ tag_ok: boolean; positions_ok: boolean }>(
    `
    select
      ($2::uuid is null or exists (
        select 1 from tags where id = $2::uuid and deck_id = $1::uuid
      )) as tag_ok,
      (
        select count(*) from deck_side_templates
        where deck_id = $1::uuid and position = any($3::int[])
      ) = cardinality(array(select distinct unnest($3::int[]))) as positions_ok
    `,
    [deckId, refs.tagId, positions]
  );

  if (!result.rows[0].tag_ok) throw new NotFoundError("Tag not found");
  if (!result.rows[0].positions_ok) {
    throw new BadRequestError("Unknown side position for this deck");
  }
}
