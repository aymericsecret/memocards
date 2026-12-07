import { Container, Service } from "typedi";
import { Database } from "../database.js";

export interface TableColumnSetting {
  width?: number;
  hidden?: boolean;
}

/** Keyed by column: `side:<position>`, `tags` or `lastReview`. */
export type TableColumnSettings = Record<string, TableColumnSetting>;

@Service()
export class DeckTableSettingsRepository {
  private readonly database: Database;

  constructor() {
    this.database = Container.get(Database);
  }

  /** Returns null when the deck doesn't exist or doesn't belong to the user. */
  async get(deckId: string, userId: string): Promise<TableColumnSettings | null> {
    const result = await this.database.query<{ columns: TableColumnSettings | null }>(
      `
      select s.columns
      from decks d
      left join deck_table_settings s
        on s.deck_id = d.id
       and s.user_id = $2::uuid
      where d.id = $1::uuid
        and d.user_id = $2::uuid
      `,
      [deckId, userId]
    );

    const row = result.rows[0];
    if (!row) return null;
    return row.columns ?? {};
  }

  /** Returns null when the deck doesn't exist or doesn't belong to the user. */
  async save(
    deckId: string,
    userId: string,
    columns: TableColumnSettings
  ): Promise<TableColumnSettings | null> {
    const result = await this.database.query<{ columns: TableColumnSettings }>(
      `
      insert into deck_table_settings (user_id, deck_id, columns)
      select $2::uuid, d.id, $3::jsonb
      from decks d
      where d.id = $1::uuid
        and d.user_id = $2::uuid
      on conflict (user_id, deck_id)
      do update set columns = excluded.columns
      returning columns
      `,
      [deckId, userId, JSON.stringify(columns)]
    );

    return result.rows[0]?.columns ?? null;
  }
}
