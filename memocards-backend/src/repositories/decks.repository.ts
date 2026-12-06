import type { Database } from "../database.js";
import { NotFoundError } from "../errors.js";
import { cardEligibleSql, reviewGroupSql } from "../review-groups.js";

export interface CreateDeckInput {
  name: string;
  description?: string | null;
  sideLabels: string[];
}

export interface UpdateDeckInput {
  name: string;
  description?: string | null;
  requestRetention: number;
}

interface DeckRow {
  id: string;
  name: string;
  description: string | null;
  request_retention: number;
  created_at: string;
  updated_at: string;
  total_cards: string;
  due_cards: string;
  last_review: string | null;
  review_types: unknown;
}

interface DeckDetailRow {
  id: string;
  name: string;
  description: string | null;
  request_retention: number;
  created_at: string;
  updated_at: string;
  total_cards: string;
  side_templates: unknown;
  tags: unknown;
}

interface DeckStatsReviewTypeRow {
  id: string;
  name: string;
}

interface DeckReviewStatsRow {
  review_type_id: string;
  total_cards: string;
  total_reviews: string;
  last_review_date: string | null;
  new_count: string;
  learning_count: string;
  known_count: string;
  group_new: string;
  group_now: string;
  group_in1h: string;
  group_in24h: string;
  group_tomorrow: string;
  group_in_week: string;
  group_later: string;
}

interface DeckReviewHistoryRow {
  review_type_id: string;
  day: string;
  again: string;
  hard: string;
  good: string;
  easy: string;
}

export class DecksRepository {
  constructor(private readonly database: Database) {}

  /** Single authorization rule for everything that lives in a deck. */
  async canAccess(deckId: string, userId: string) {
    const result = await this.database.query(
      `select 1 from decks where id = $1::uuid and user_id = $2::uuid`,
      [deckId, userId]
    );
    return result.rowCount === 1;
  }

  async listDecks(userId: string) {
    const result = await this.database.query<DeckRow>(
      `
      with user_decks as (
        select *
        from decks
        where user_id = $1::uuid
      ),
      review_type_cards_scoped as (
        select
          rt.id as review_type_id,
          c.id as card_id,
          rtc.id as rtc_id,
          rtc.due,
          ${reviewGroupSql("rtc")} as review_group
        from user_decks d
        join review_types rt on rt.deck_id = d.id
        join cards c
          on c.deck_id = rt.deck_id
         and ${cardEligibleSql("rt", "c")}
        left join review_type_cards rtc
          on rtc.review_type_id = rt.id
         and rtc.card_id = c.id
      ),
      review_types_with_counts as (
        select
          rt.id,
          rt.deck_id,
          rt.name,
          rt.front_side_position,
          rt.back_side_position,
          rt.request_retention,
          rt.tag_id,
          rt.is_favorite,
          rt.created_at,
          count(scoped.card_id) as total_cards,
          count(scoped.card_id) filter (
            where scoped.rtc_id is null or scoped.due <= now()
          ) as due_count,
          count(scoped.card_id) filter (where scoped.review_group = 'new') as new_count,
          count(scoped.card_id) filter (where scoped.review_group = 'now') as now_count,
          count(scoped.card_id) filter (where scoped.review_group = 'in1h') as in1h_count,
          count(scoped.card_id) filter (where scoped.review_group = 'in24h') as in24h_count,
          count(scoped.card_id) filter (where scoped.review_group = 'tomorrow') as tomorrow_count,
          count(scoped.card_id) filter (where scoped.review_group = 'inWeek') as in_week_count,
          count(scoped.card_id) filter (where scoped.review_group = 'later') as later_count
        from user_decks d
        join review_types rt on rt.deck_id = d.id
        left join review_type_cards_scoped scoped on scoped.review_type_id = rt.id
        group by rt.id
      ),
      deck_card_stats as (
        select
          d.id as deck_id,
          count(c.id) as total_cards,
          (
            select max(rtc.last_review)
            from review_types favorite_rt
            join review_type_cards rtc on rtc.review_type_id = favorite_rt.id
            where favorite_rt.deck_id = d.id
              and favorite_rt.is_favorite
          ) as last_review
        from user_decks d
        left join cards c on c.deck_id = d.id
        group by d.id
      )
      select
        d.id,
        d.name,
        d.description,
        d.request_retention,
        d.created_at,
        d.updated_at,
        stats.total_cards,
        coalesce(
          (
            select favorite_counts.due_count
            from review_types_with_counts favorite_counts
            where favorite_counts.deck_id = d.id
              and favorite_counts.is_favorite
          ),
          0
        ) as due_cards,
        stats.last_review,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', rt_counts.id,
                'name', rt_counts.name,
                'deckId', rt_counts.deck_id,
                'frontSidePosition', rt_counts.front_side_position,
                'backSidePosition', rt_counts.back_side_position,
                'requestRetention', rt_counts.request_retention,
                'tagId', rt_counts.tag_id,
                'isFavorite', rt_counts.is_favorite,
                'dueCount', rt_counts.due_count,
                'totalCards', rt_counts.total_cards,
                'groups', jsonb_build_object(
                  'new', rt_counts.new_count,
                  'now', rt_counts.now_count,
                  'in1h', rt_counts.in1h_count,
                  'in24h', rt_counts.in24h_count,
                  'tomorrow', rt_counts.tomorrow_count,
                  'inWeek', rt_counts.in_week_count,
                  'later', rt_counts.later_count
                )
              )
              order by rt_counts.created_at
            )
            from review_types_with_counts rt_counts
            where rt_counts.deck_id = d.id
          ),
          '[]'::jsonb
        ) as review_types
      from user_decks d
      join deck_card_stats stats on stats.deck_id = d.id
      order by greatest(d.updated_at, coalesce(stats.last_review, d.updated_at)) desc
      `,
      [userId]
    );

    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      requestRetention: row.request_retention,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      stats: {
        totalCards: Number(row.total_cards),
        dueCards: Number(row.due_cards),
        lastReview: row.last_review
      },
      reviewTypes: row.review_types
    }));
  }

  async getDeck(deckId: string) {
    const result = await this.database.query<DeckDetailRow>(
      `
      select
        d.id,
        d.name,
        d.description,
        d.request_retention,
        d.created_at,
        d.updated_at,
        (select count(*) from cards c where c.deck_id = d.id) as total_cards,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', dst.id,
                'label', dst.label,
                'position', dst.position
              )
              order by dst.position
            )
            from deck_side_templates dst
            where dst.deck_id = d.id
          ),
          '[]'::jsonb
        ) as side_templates,
        coalesce(
          (
            select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
            from tags t
            where t.deck_id = d.id
          ),
          '[]'::jsonb
        ) as tags
      from decks d
      where d.id = $1::uuid
      `,
      [deckId]
    );

    const row = result.rows[0];
    if (!row) throw new NotFoundError("Deck not found");

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      requestRetention: row.request_retention,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      totalCards: Number(row.total_cards),
      sideTemplates: row.side_templates,
      tags: row.tags
    };
  }

  async getDeckStats(deckId: string) {
    const [reviewTypesResult, statsResult, historyResult] = await Promise.all([
      this.database.query<DeckStatsReviewTypeRow>(
        `
        select id, name
        from review_types
        where deck_id = $1::uuid
        order by created_at asc
        `,
        [deckId]
      ),
      this.database.query<DeckReviewStatsRow>(
        `
        with scoped as (
          select
            rt.id as review_type_id,
            c.id as card_id,
            rtc.id as rtc_id,
            coalesce(rtc.learning_status, 'new'::learning_status)::text as learning_status,
            rtc.last_review,
            ${reviewGroupSql("rtc")} as review_group
          from review_types rt
          join cards c
            on c.deck_id = rt.deck_id
           and ${cardEligibleSql("rt", "c")}
          left join review_type_cards rtc
            on rtc.review_type_id = rt.id
           and rtc.card_id = c.id
          where rt.deck_id = $1::uuid
        ),
        reviews as (
          select rl.review_type_id, count(*) as total_reviews
          from review_logs rl
          join review_types rt on rt.id = rl.review_type_id
          where rt.deck_id = $1::uuid
          group by rl.review_type_id
        )
        select
          scoped.review_type_id,
          count(scoped.card_id) as total_cards,
          coalesce(max(reviews.total_reviews), 0) as total_reviews,
          max(scoped.last_review) as last_review_date,
          count(scoped.card_id) filter (where scoped.rtc_id is null) as new_count,
          count(scoped.card_id) filter (where scoped.rtc_id is not null and scoped.learning_status = 'learning') as learning_count,
          count(scoped.card_id) filter (where scoped.learning_status = 'known') as known_count,
          count(scoped.card_id) filter (where scoped.review_group = 'new') as group_new,
          count(scoped.card_id) filter (where scoped.review_group = 'now') as group_now,
          count(scoped.card_id) filter (where scoped.review_group = 'in1h') as group_in1h,
          count(scoped.card_id) filter (where scoped.review_group = 'in24h') as group_in24h,
          count(scoped.card_id) filter (where scoped.review_group = 'tomorrow') as group_tomorrow,
          count(scoped.card_id) filter (where scoped.review_group = 'inWeek') as group_in_week,
          count(scoped.card_id) filter (where scoped.review_group = 'later') as group_later
        from scoped
        left join reviews on reviews.review_type_id = scoped.review_type_id
        group by scoped.review_type_id
        `,
        [deckId]
      ),
      this.database.query<DeckReviewHistoryRow>(
        `
        select
          rl.review_type_id,
          to_char(date_trunc('day', rl.reviewed_at), 'YYYY-MM-DD') as day,
          count(*) filter (where rl.rating = 1) as again,
          count(*) filter (where rl.rating = 2) as hard,
          count(*) filter (where rl.rating = 3) as good,
          count(*) filter (where rl.rating = 4) as easy
        from review_logs rl
        join review_types rt on rt.id = rl.review_type_id
        where rt.deck_id = $1::uuid
        group by rl.review_type_id, date_trunc('day', rl.reviewed_at)
        order by day asc
        `,
        [deckId]
      )
    ]);

    const statsByReviewType = Object.fromEntries(
      statsResult.rows.map((row) => [
        row.review_type_id,
        {
          totalCards: Number(row.total_cards),
          totalReviews: Number(row.total_reviews),
          lastReviewDate: row.last_review_date,
          newCount: Number(row.new_count),
          learningCount: Number(row.learning_count),
          knownCount: Number(row.known_count),
          groups: {
            new: Number(row.group_new),
            now: Number(row.group_now),
            in1h: Number(row.group_in1h),
            in24h: Number(row.group_in24h),
            tomorrow: Number(row.group_tomorrow),
            inWeek: Number(row.group_in_week),
            later: Number(row.group_later)
          }
        }
      ])
    );

    const historyByReviewType: Record<string, unknown[]> = {};
    for (const row of historyResult.rows) {
      historyByReviewType[row.review_type_id] ??= [];
      historyByReviewType[row.review_type_id].push({
        date: row.day,
        again: Number(row.again),
        hard: Number(row.hard),
        good: Number(row.good),
        easy: Number(row.easy)
      });
    }

    return {
      reviewTypes: reviewTypesResult.rows.map((row) => ({ id: row.id, name: row.name })),
      statsByReviewType,
      historyByReviewType
    };
  }

  async createDeck(userId: string, input: CreateDeckInput) {
    const sideLabels = input.sideLabels.map((label) => label.trim()).filter(Boolean);

    const deckId = await this.database.transaction(async (client) => {
      const deckResult = await client.query<{ id: string }>(
        `
        insert into decks (user_id, name, description)
        values ($1::uuid, $2::text, $3::text)
        returning id
        `,
        [userId, input.name.trim(), input.description?.trim() || null]
      );
      const createdDeckId = deckResult.rows[0].id;

      await client.query(
        `
        insert into deck_side_templates (deck_id, label, position)
        select $1::uuid, label, (ordinality - 1)::int
        from unnest($2::text[]) with ordinality as side(label, ordinality)
        `,
        [createdDeckId, sideLabels]
      );

      await client.query(
        `
        insert into review_types (deck_id, name, front_side_position, is_favorite)
        values ($1::uuid, $2::text, 0, true)
        `,
        [createdDeckId, sideLabels[0] ?? "Recto"]
      );

      return createdDeckId;
    });

    return this.getDeck(deckId);
  }

  async updateDeck(deckId: string, input: UpdateDeckInput) {
    await this.database.query(
      `
      update decks
      set name = $2::text,
          description = $3::text,
          request_retention = $4::double precision
      where id = $1::uuid
      `,
      [deckId, input.name.trim(), input.description?.trim() || null, input.requestRetention]
    );

    return this.getDeck(deckId);
  }

  /**
   * Replaces the side labels. Removed trailing sides are deleted from every card, and
   * review types pointing to a removed side are moved back to valid sides.
   */
  async updateDeckSideTemplates(deckId: string, labels: string[]) {
    const sideLabels = labels.map((label) => label.trim()).filter(Boolean);
    const sideCount = sideLabels.length;

    await this.database.transaction(async (client) => {
      await client.query(`select id from decks where id = $1::uuid for update`, [deckId]);

      await client.query(
        `delete from deck_side_templates where deck_id = $1::uuid and position >= $2::int`,
        [deckId, sideCount]
      );

      await client.query(
        `
        delete from card_sides cs
        using cards c
        where cs.card_id = c.id
          and c.deck_id = $1::uuid
          and cs.position >= $2::int
        `,
        [deckId, sideCount]
      );

      await client.query(
        `
        insert into deck_side_templates (deck_id, label, position)
        select $1::uuid, label, (ordinality - 1)::int
        from unnest($2::text[]) with ordinality as side(label, ordinality)
        on conflict (deck_id, position) do update
        set label = excluded.label
        `,
        [deckId, sideLabels]
      );

      await client.query(
        `
        update card_sides cs
        set label = side.label
        from cards c,
          unnest($2::text[]) with ordinality as side(label, ordinality)
        where cs.card_id = c.id
          and c.deck_id = $1::uuid
          and cs.position = side.ordinality - 1
          and cs.label is distinct from side.label
        `,
        [deckId, sideLabels]
      );

      await client.query(
        `
        update review_types
        set front_side_position = case
              when front_side_position >= $2::int then 0
              else front_side_position
            end,
            back_side_position = case
              when back_side_position >= $2::int then null
              -- the front falls back to side 0: don't show the same side on both faces
              when front_side_position >= $2::int and back_side_position = 0 then null
              else back_side_position
            end
        where deck_id = $1::uuid
          and (front_side_position >= $2::int or back_side_position >= $2::int)
        `,
        [deckId, sideCount]
      );

      await client.query(`update decks set updated_at = now() where id = $1::uuid`, [deckId]);
    });

    return this.getDeck(deckId);
  }

  async deleteDeck(deckId: string) {
    await this.database.query(`delete from decks where id = $1::uuid`, [deckId]);
    return { id: deckId };
  }
}
