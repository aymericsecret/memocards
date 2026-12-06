import type { Database } from "../database.js";
import { ConflictError, NotFoundError } from "../errors.js";

interface TagRow {
  id: string;
  name: string;
}

/** Deck tags. Names are stored lowercased and are unique per deck. */
export class TagsRepository {
  constructor(private readonly database: Database) {}

  /** Creates the tag, or returns the existing one with the same name. */
  async create(deckId: string, name: string) {
    const result = await this.database.query<TagRow>(
      `
      insert into tags (deck_id, name)
      values ($1::uuid, lower($2::text))
      on conflict (deck_id, (lower(name))) do update
      set name = excluded.name
      returning id, name
      `,
      [deckId, name.trim()]
    );

    return result.rows[0];
  }

  async rename(deckId: string, tagId: string, name: string) {
    try {
      const result = await this.database.query<TagRow>(
        `
        update tags
        set name = lower($3::text)
        where id = $1::uuid and deck_id = $2::uuid
        returning id, name
        `,
        [tagId, deckId, name.trim()]
      );

      if (!result.rows[0]) throw new NotFoundError("Tag not found");
      return result.rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw new ConflictError("A tag with this name already exists");
      }
      throw error;
    }
  }

  async delete(deckId: string, tagId: string) {
    const result = await this.database.query<{ id: string }>(
      `
      delete from tags
      where id = $1::uuid and deck_id = $2::uuid
      returning id
      `,
      [tagId, deckId]
    );

    if (!result.rows[0]) throw new NotFoundError("Tag not found");
    return { id: tagId };
  }
}
