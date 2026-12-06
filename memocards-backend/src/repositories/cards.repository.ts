import type { Database, Queryable } from "../database.js";
import { BadRequestError, NotFoundError } from "../errors.js";
import { cardSidesJsonSql, cardTagsJsonSql } from "../review-groups.js";

export interface CardSideInput {
  position: number;
  label?: string;
  content: string;
}

interface CardDetailRow {
  id: string;
  created_at: string;
  updated_at: string;
  sides: unknown;
  tags: unknown;
  review_count: string;
  last_review: string | null;
  recent_ratings: unknown;
  review_states: unknown;
}

/**
 * Cards and their tags. Every method takes the deck the caller was granted access to
 * and only touches rows belonging to it.
 */
export class CardsRepository {
  constructor(private readonly database: Database) {}

  async createCard(deckId: string, input: { sides: CardSideInput[]; tagIds: string[] }) {
    return this.database.transaction(async (client) => {
      await assertSidePositionsExist(client, deckId, input.sides);
      const tagIds = [...new Set(input.tagIds)];
      await assertTagsBelongToDeck(client, deckId, tagIds);

      const cardResult = await client.query<{ id: string }>(
        `insert into cards (deck_id) values ($1::uuid) returning id`,
        [deckId]
      );
      const cardId = cardResult.rows[0].id;

      await upsertSides(client, cardId, input.sides);

      if (tagIds.length > 0) {
        await client.query(
          `
          insert into card_tags (card_id, tag_id)
          select $1::uuid, tag_id
          from unnest($2::uuid[]) as tag_id
          on conflict (card_id, tag_id) do nothing
          `,
          [cardId, tagIds]
        );
      }

      return { id: cardId };
    });
  }

  async updateCard(deckId: string, cardId: string, sides: CardSideInput[]) {
    await this.database.transaction(async (client) => {
      const cardResult = await client.query<{ id: string }>(
        `
        update cards
        set updated_at = now()
        where id = $1::uuid and deck_id = $2::uuid
        returning id
        `,
        [cardId, deckId]
      );

      if (!cardResult.rows[0]) {
        throw new NotFoundError("Card not found");
      }

      await assertSidePositionsExist(client, deckId, sides);
      await upsertSides(client, cardId, sides);
    });

    return { id: cardId };
  }

  async deleteCard(deckId: string, cardId: string) {
    const result = await this.database.query<{ id: string }>(
      `
      delete from cards
      where id = $1::uuid and deck_id = $2::uuid
      returning id
      `,
      [cardId, deckId]
    );

    if (!result.rows[0]) {
      throw new NotFoundError("Card not found");
    }

    return { id: cardId };
  }

  async addTag(deckId: string, cardId: string, tagId: string) {
    const result = await this.database.query(
      `
      insert into card_tags (card_id, tag_id)
      select c.id, t.id
      from cards c
      join tags t on t.deck_id = c.deck_id
      where c.id = $1::uuid
        and t.id = $2::uuid
        and c.deck_id = $3::uuid
      on conflict (card_id, tag_id) do nothing
      returning card_id
      `,
      [cardId, tagId, deckId]
    );

    if (result.rowCount === 0) {
      // Either it was already tagged (conflict) or the card/tag is not in this deck.
      await this.assertCardAndTagInDeck(deckId, cardId, tagId);
    }

    return { cardId, tagId };
  }

  async removeTag(deckId: string, cardId: string, tagId: string) {
    await this.assertCardAndTagInDeck(deckId, cardId, tagId);
    await this.database.query(
      `delete from card_tags where card_id = $1::uuid and tag_id = $2::uuid`,
      [cardId, tagId]
    );

    return { cardId, tagId };
  }

  async getCardDetail(deckId: string, cardId: string) {
    const result = await this.database.query<CardDetailRow>(
      `
      select
        c.id,
        c.created_at,
        c.updated_at,
        ${cardSidesJsonSql("c.id")} as sides,
        ${cardTagsJsonSql("c.id")} as tags,
        (
          select count(*)
          from review_logs rl
          where rl.card_id = c.id
        ) as review_count,
        (
          select max(rl.reviewed_at)
          from review_logs rl
          where rl.card_id = c.id
        ) as last_review,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'rating', recent.rating,
                'reviewedAt', recent.reviewed_at
              )
              order by recent.reviewed_at desc
            )
            from (
              select rating, reviewed_at
              from review_logs rl
              where rl.card_id = c.id
              order by reviewed_at desc
              limit 10
            ) recent
          ),
          '[]'::jsonb
        ) as recent_ratings,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'reviewTypeId', rtc.review_type_id,
                'reviewTypeName', rt.name,
                'state', rtc.state,
                'stability', rtc.stability,
                'difficulty', rtc.difficulty,
                'due', rtc.due,
                'reps', rtc.reps,
                'lapses', rtc.lapses,
                'lastReview', rtc.last_review,
                'learningStatus', rtc.learning_status
              )
              order by rt.created_at
            )
            from review_type_cards rtc
            join review_types rt on rt.id = rtc.review_type_id
            where rtc.card_id = c.id
          ),
          '[]'::jsonb
        ) as review_states
      from cards c
      where c.id = $1::uuid and c.deck_id = $2::uuid
      `,
      [cardId, deckId]
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError("Card not found");
    }

    return {
      id: row.id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      sides: row.sides,
      tags: row.tags,
      reviewCount: Number(row.review_count),
      lastReview: row.last_review,
      recentRatings: row.recent_ratings,
      reviewStates: row.review_states
    };
  }

  private async assertCardAndTagInDeck(deckId: string, cardId: string, tagId: string) {
    const result = await this.database.query<{ card: boolean; tag: boolean }>(
      `
      select
        exists (select 1 from cards where id = $1::uuid and deck_id = $3::uuid) as card,
        exists (select 1 from tags where id = $2::uuid and deck_id = $3::uuid) as tag
      `,
      [cardId, tagId, deckId]
    );
    const { card, tag } = result.rows[0];

    if (!card) throw new NotFoundError("Card not found");
    if (!tag) throw new NotFoundError("Tag not found");
  }
}

async function upsertSides(client: Queryable, cardId: string, sides: CardSideInput[]) {
  if (sides.length === 0) return;

  await client.query(
    `
    insert into card_sides (card_id, position, label, content)
    select $1::uuid, side.position, side.label, side.content
    from unnest($2::int[], $3::text[], $4::text[]) as side(position, label, content)
    on conflict (card_id, position) do update
    set content = excluded.content,
        label = excluded.label
    `,
    [
      cardId,
      sides.map((side) => side.position),
      sides.map((side) => side.label ?? `Side ${side.position + 1}`),
      sides.map((side) => side.content)
    ]
  );
}

async function assertSidePositionsExist(
  client: Queryable,
  deckId: string,
  sides: CardSideInput[]
) {
  const positions = [...new Set(sides.map((side) => side.position))];
  if (positions.length !== sides.length) {
    throw new BadRequestError("Duplicate side position");
  }

  const result = await client.query<{ count: string }>(
    `
    select count(*) as count
    from deck_side_templates
    where deck_id = $1::uuid and position = any($2::int[])
    `,
    [deckId, positions]
  );

  if (Number(result.rows[0].count) !== positions.length) {
    throw new BadRequestError("Unknown side position for this deck");
  }
}

async function assertTagsBelongToDeck(client: Queryable, deckId: string, tagIds: string[]) {
  if (tagIds.length === 0) return;

  const result = await client.query<{ count: string }>(
    `
    select count(*) as count
    from tags
    where deck_id = $1::uuid and id = any($2::uuid[])
    `,
    [deckId, tagIds]
  );

  if (Number(result.rows[0].count) !== tagIds.length) {
    throw new NotFoundError("Tag not found");
  }
}
