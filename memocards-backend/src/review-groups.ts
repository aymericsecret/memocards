/**
 * Review groups bucket cards by how soon they are due for a review type.
 * The SQL helpers below are the single definition used by every query
 * (decks list, deck stats, review types, review queue, card search).
 * They only interpolate trusted table aliases, never user input.
 */
export const reviewGroupKeys = [
  "new",
  "now",
  "in1h",
  "in24h",
  "tomorrow",
  "inWeek",
  "later"
] as const;

export type ReviewGroupKey = (typeof reviewGroupKeys)[number];

/** SQL expression giving the review group of review_type_cards row `rtc` at time `now`. */
export function reviewGroupSql(rtc: string, now = "now()") {
  return `
    case
      when ${rtc}.id is null then 'new'
      when ${rtc}.due <= ${now} then 'now'
      when ${rtc}.due <= ${now} + interval '1 hour' then 'in1h'
      when ${rtc}.due <= ${now} + interval '24 hours' then 'in24h'
      when ${rtc}.due <= ${now} + interval '48 hours' then 'tomorrow'
      when ${rtc}.due <= ${now} + interval '7 days' then 'inWeek'
      else 'later'
    end`;
}

/**
 * SQL condition: card `c` is reviewable with review type `rt`
 * (has the review type tag if any, and non-empty front/back sides).
 */
export function cardEligibleSql(rt: string, c: string) {
  return `(
    (
      ${rt}.tag_id is null
      or exists (
        select 1
        from card_tags eligible_tag
        where eligible_tag.card_id = ${c}.id
          and eligible_tag.tag_id = ${rt}.tag_id
      )
    )
    and exists (
      select 1
      from card_sides eligible_front
      where eligible_front.card_id = ${c}.id
        and eligible_front.position = ${rt}.front_side_position
        and btrim(eligible_front.content) <> ''
    )
    and (
      ${rt}.back_side_position is null
      or exists (
        select 1
        from card_sides eligible_back
        where eligible_back.card_id = ${c}.id
          and eligible_back.position = ${rt}.back_side_position
          and btrim(eligible_back.content) <> ''
      )
    )
  )`;
}

/** Correlated subquery: the card's sides as a JSON array ordered by position. */
export function cardSidesJsonSql(cardId: string) {
  return `coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', cs.id,
          'label', cs.label,
          'content', cs.content,
          'position', cs.position
        )
        order by cs.position
      )
      from card_sides cs
      where cs.card_id = ${cardId}
    ),
    '[]'::jsonb
  )`;
}

/** Correlated subquery: the card's tags as a JSON array ordered by name. */
export function cardTagsJsonSql(cardId: string) {
  return `coalesce(
    (
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
      from card_tags ct
      join tags t on t.id = ct.tag_id
      where ct.card_id = ${cardId}
    ),
    '[]'::jsonb
  )`;
}
