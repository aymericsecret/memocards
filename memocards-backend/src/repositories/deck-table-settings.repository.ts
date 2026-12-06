import type { Database } from "../database.js";

export interface TableColumnSetting {
  width?: number;
  hidden?: boolean;
}

/** Keyed by column: `side:<position>`, `tags` or `lastReview`. */
export type TableColumnSettings = Record<string, TableColumnSetting>;

/** Per-user layout of a deck's cards table. Callers have already checked deck access. */
export class DeckTableSettingsRepository {
  constructor(private readonly database: Database) {}

  async get(deckId: string, userId: string): Promise<TableColumnSettings> {
    const result = await this.database.query<{ columns: TableColumnSettings }>(
      `
      select columns
      from deck_table_settings
      where deck_id = $1::uuid and user_id = $2::uuid
      `,
      [deckId, userId]
    );

    return result.rows[0]?.columns ?? {};
  }

  async save(
    deckId: string,
    userId: string,
    columns: TableColumnSettings
  ): Promise<TableColumnSettings> {
    const result = await this.database.query<{ columns: TableColumnSettings }>(
      `
      insert into deck_table_settings (user_id, deck_id, columns)
      values ($2::uuid, $1::uuid, $3::jsonb)
      on conflict (user_id, deck_id)
      do update set columns = excluded.columns
      returning columns
      `,
      [deckId, userId, JSON.stringify(columns)]
    );

    return result.rows[0].columns;
  }
}
