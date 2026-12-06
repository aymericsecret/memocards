import { Database } from "./database.js";
import { CardsRepository } from "./repositories/cards.repository.js";
import { DeckCardsRepository } from "./repositories/deck-cards.repository.js";
import { DeckTableSettingsRepository } from "./repositories/deck-table-settings.repository.js";
import { DecksRepository } from "./repositories/decks.repository.js";
import { PublicDeckSharesRepository } from "./repositories/public-deck-shares.repository.js";
import { ReviewQueueRepository } from "./repositories/review-queue.repository.js";
import { ReviewTypesRepository } from "./repositories/review-types.repository.js";
import { ReviewsRepository } from "./repositories/reviews.repository.js";
import { TagsRepository } from "./repositories/tags.repository.js";
import { UsersRepository } from "./repositories/users.repository.js";

/**
 * Composition root: builds every dependency once. Exposed to routes as `app.ctx`
 * (and `request.server.ctx`). Tests build their own context against the test database.
 */
export function createContext(database: Database) {
  return {
    database,
    cards: new CardsRepository(database),
    deckCards: new DeckCardsRepository(database),
    deckTableSettings: new DeckTableSettingsRepository(database),
    decks: new DecksRepository(database),
    publicDeckShares: new PublicDeckSharesRepository(database),
    reviewQueue: new ReviewQueueRepository(database),
    reviewTypes: new ReviewTypesRepository(database),
    reviews: new ReviewsRepository(database),
    tags: new TagsRepository(database),
    users: new UsersRepository(database)
  };
}

export type AppContext = ReturnType<typeof createContext>;

declare module "fastify" {
  interface FastifyInstance {
    ctx: AppContext;
  }

  interface FastifyRequest {
    /** Set by the `authenticate` preHandler. */
    userId: string;
    /** Set by the `requireDeckAccess` preHandler on `/decks/:deckId/*` routes. */
    deckId: string;
  }
}
