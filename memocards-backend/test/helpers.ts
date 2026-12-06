import type { FastifyInstance, InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { createContext } from "../src/context.js";
import { Database } from "../src/database.js";
import { env, parseEnv } from "../src/env.js";
import { buildServer } from "../src/server.js";

export interface TestUser {
  id: string;
  token: string;
}

export interface TestApi {
  app: FastifyInstance;
  database: Database;
  /** Calls the API as `user` (or anonymously) and returns the parsed response. */
  request: (
    user: TestUser | null,
    method: InjectOptions["method"],
    url: string,
    body?: unknown
  ) => Promise<{ status: number; body: any }>;
  createUser: (email?: string) => Promise<TestUser>;
}

/**
 * Boots the real server against the test database, and empties every table
 * before each test. Call once at the top of a test file.
 */
export function setupTestApi(): TestApi {
  const api = {} as TestApi;

  beforeAll(async () => {
    parseEnv({ testing: true });
    api.database = new Database(env.DATABASE_URL);
    api.app = await buildServer(createContext(api.database));
    await api.app.ready();
  });

  beforeEach(async () => {
    await api.database.query("truncate users cascade");
  });

  afterAll(async () => {
    await api.app?.close();
    await api.database?.close();
  });

  api.request = async (user, method, url, body) => {
    const response = await api.app.inject({
      method,
      url,
      headers: user ? { authorization: `Bearer ${user.token}` } : {},
      ...(body === undefined ? {} : { payload: body as InjectOptions["payload"] })
    });

    let parsed: unknown = response.body;
    try {
      parsed = response.json();
    } catch {
      // non-JSON body (markdown/text exports)
    }

    return { status: response.statusCode, body: parsed };
  };

  let userCounter = 0;
  api.createUser = async (email = `user${++userCounter}-${Date.now()}@test.dev`) => {
    const response = await api.request(null, "POST", "/api/auth/register", {
      email,
      password: "password123"
    });
    if (response.status !== 201) {
      throw new Error(`register failed: ${JSON.stringify(response.body)}`);
    }
    return { id: response.body.user.id, token: response.body.token };
  };

  return api;
}

/** Creates a deck with two sides and returns its detail (incl. default review type id). */
export async function createDeck(api: TestApi, user: TestUser, name = "Deck") {
  const deck = await api.request(user, "POST", "/api/decks", {
    name,
    sideLabels: ["Front", "Back"]
  });
  if (deck.status !== 201) throw new Error(`createDeck failed: ${JSON.stringify(deck.body)}`);

  const reviewTypes = await api.request(user, "GET", `/api/decks/${deck.body.id}/review-types`);
  return { ...deck.body, reviewTypeId: reviewTypes.body.reviewTypes[0].id as string };
}

export async function createCard(
  api: TestApi,
  user: TestUser,
  deckId: string,
  front = "hello",
  back = "bonjour",
  tagIds: string[] = []
) {
  const card = await api.request(user, "POST", `/api/decks/${deckId}/cards`, {
    sides: [
      { position: 0, content: front },
      { position: 1, content: back }
    ],
    tagIds
  });
  if (card.status !== 201) throw new Error(`createCard failed: ${JSON.stringify(card.body)}`);
  return card.body.id as string;
}
