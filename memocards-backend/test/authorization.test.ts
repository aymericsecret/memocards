import { beforeEach, describe, expect, it } from "vitest";
import { createCard, createDeck, setupTestApi, type TestUser } from "./helpers.js";

const api = setupTestApi();

interface Fixture {
  deckId: string;
  cardId: string;
  tagId: string;
  reviewTypeId: string;
  shareId: string;
}

async function createFixture(user: TestUser, name: string): Promise<Fixture> {
  const deck = await createDeck(api, user, name);
  const tag = await api.request(user, "POST", `/api/decks/${deck.id}/tags`, { name: "verb" });
  const cardId = await createCard(api, user, deck.id, "hello", "bonjour", [tag.body.id]);
  const share = await api.request(user, "POST", `/api/decks/${deck.id}/public-shares`, {
    reviewTypeId: deck.reviewTypeId,
    sidePositions: [0, 1]
  });

  return {
    deckId: deck.id,
    cardId,
    tagId: tag.body.id,
    reviewTypeId: deck.reviewTypeId,
    shareId: share.body.share.id
  };
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Route = [Method, (f: Fixture) => string, ((f: Fixture) => unknown)?];

/** Every route that lives under a deck, with a valid body for the owner. */
const deckRoutes: Route[] = [
  ["GET", (f) => `/api/decks/${f.deckId}`],
  ["PATCH", (f) => `/api/decks/${f.deckId}`, () => ({ name: "x", requestRetention: 0.9 })],
  ["DELETE", (f) => `/api/decks/${f.deckId}`],
  ["PATCH", (f) => `/api/decks/${f.deckId}/side-templates`, () => ({ sideLabels: ["a", "b"] })],
  ["GET", (f) => `/api/decks/${f.deckId}/stats`],
  ["GET", (f) => `/api/decks/${f.deckId}/cards`],
  ["GET", (f) => `/api/decks/${f.deckId}/table-settings`],
  ["PUT", (f) => `/api/decks/${f.deckId}/table-settings`, () => ({ columns: {} })],
  [
    "POST",
    (f) => `/api/decks/${f.deckId}/cards`,
    () => ({ sides: [{ position: 0, content: "x" }] })
  ],
  ["POST", (f) => `/api/decks/${f.deckId}/tags`, () => ({ name: "noun" })],
  ["GET", (f) => `/api/decks/${f.deckId}/review-types`],
  [
    "POST",
    (f) => `/api/decks/${f.deckId}/review-types`,
    () => ({ name: "x", frontSidePosition: 1 })
  ],
  ["GET", (f) => `/api/decks/${f.deckId}/public-shares`],
  [
    "POST",
    (f) => `/api/decks/${f.deckId}/public-shares`,
    (f) => ({ reviewTypeId: f.reviewTypeId, sidePositions: [0] })
  ]
];

/** Routes addressing a resource inside the deck. */
const childRoutes: Route[] = [
  ["GET", (f) => `/api/decks/${f.deckId}/cards/${f.cardId}`],
  [
    "PATCH",
    (f) => `/api/decks/${f.deckId}/cards/${f.cardId}`,
    () => ({ sides: [{ position: 0, content: "hacked" }] })
  ],
  ["DELETE", (f) => `/api/decks/${f.deckId}/cards/${f.cardId}`],
  ["PUT", (f) => `/api/decks/${f.deckId}/cards/${f.cardId}/tags/${f.tagId}`],
  ["DELETE", (f) => `/api/decks/${f.deckId}/cards/${f.cardId}/tags/${f.tagId}`],
  ["PATCH", (f) => `/api/decks/${f.deckId}/tags/${f.tagId}`, () => ({ name: "hacked" })],
  ["DELETE", (f) => `/api/decks/${f.deckId}/tags/${f.tagId}`],
  ["GET", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}`],
  ["PATCH", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}`, () => ({ name: "x" })],
  ["DELETE", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}`],
  ["PUT", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}/favorite`],
  ["POST", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}/reset-progress`],
  ["GET", (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}/due-cards`],
  [
    "POST",
    (f) => `/api/decks/${f.deckId}/review-types/${f.reviewTypeId}/reviews`,
    (f) => ({ cardId: f.cardId, rating: 3 })
  ],
  ["DELETE", (f) => `/api/decks/${f.deckId}/public-shares/${f.shareId}`]
];

describe("authorization", () => {
  let alice: TestUser;
  let bob: TestUser;
  let aliceDeck: Fixture;
  let bobDeck: Fixture;

  beforeEach(async () => {
    alice = await api.createUser();
    bob = await api.createUser();
    aliceDeck = await createFixture(alice, "Alice deck");
    bobDeck = await createFixture(bob, "Bob deck");
  });

  async function expectAliceDataUntouched() {
    const card = await api.request(
      alice,
      "GET",
      `/api/decks/${aliceDeck.deckId}/cards/${aliceDeck.cardId}`
    );
    expect(card.status).toBe(200);
    expect(card.body.card.sides[0].content).toBe("hello");
    expect(card.body.card.tags).toEqual([{ id: aliceDeck.tagId, name: "verb" }]);
    expect(card.body.card.reviewCount).toBe(0);

    const shares = await api.request(alice, "GET", `/api/decks/${aliceDeck.deckId}/public-shares`);
    expect(shares.body.shares).toHaveLength(1);
  }

  it.each([...deckRoutes, ...childRoutes])(
    "%s %s requires authentication",
    async (method, url, body) => {
      const response = await api.request(null, method, url(aliceDeck), body?.(aliceDeck));
      expect(response.status).toBe(401);
    }
  );

  it.each([...deckRoutes, ...childRoutes])(
    "%s %s on another user's deck is 404",
    async (method, url, body) => {
      const response = await api.request(bob, method, url(aliceDeck), body?.(aliceDeck));
      expect(response.status).toBe(404);
      await expectAliceDataUntouched();
    }
  );

  it.each(childRoutes)(
    "%s %s with another user's resource inside one's own deck is 404",
    async (method, url, body) => {
      // Bob's deck id, Alice's child ids: the deck check passes, the child scope must not.
      const mixed: Fixture = { ...aliceDeck, deckId: bobDeck.deckId };
      const response = await api.request(bob, method, url(mixed), body?.(mixed));
      expect(response.status).toBe(404);
      await expectAliceDataUntouched();
    }
  );

  it("rejects ids from another deck passed in request bodies", async () => {
    const base = `/api/decks/${bobDeck.deckId}`;
    const attempts = [
      api.request(bob, "POST", `${base}/cards`, {
        sides: [{ position: 0, content: "x" }],
        tagIds: [aliceDeck.tagId]
      }),
      api.request(bob, "POST", `${base}/review-types`, {
        name: "x",
        frontSidePosition: 0,
        tagId: aliceDeck.tagId
      }),
      api.request(bob, "PATCH", `${base}/review-types/${bobDeck.reviewTypeId}`, {
        tagId: aliceDeck.tagId
      }),
      api.request(bob, "POST", `${base}/review-types/${bobDeck.reviewTypeId}/reviews`, {
        cardId: aliceDeck.cardId,
        rating: 3
      }),
      api.request(bob, "POST", `${base}/public-shares`, {
        reviewTypeId: aliceDeck.reviewTypeId,
        sidePositions: [0]
      }),
      api.request(bob, "PUT", `${base}/cards/${bobDeck.cardId}/tags/${aliceDeck.tagId}`)
    ];

    for (const response of await Promise.all(attempts)) {
      expect(response.status).toBe(404);
    }
    await expectAliceDataUntouched();
  });

  it("only lists the user's own decks", async () => {
    const response = await api.request(bob, "GET", "/api/decks");
    expect(response.status).toBe(200);
    expect(response.body.decks.map((deck: { id: string }) => deck.id)).toEqual([bobDeck.deckId]);
  });

  it.each(["not-a-token", "a.b", ""])("rejects malformed token %j", async (token) => {
    const response = await api.request({ id: "", token }, "GET", "/api/decks");
    expect(response.status).toBe(401);
  });

  it("rejects a valid token of a deleted user", async () => {
    await api.database.query("delete from users where id = $1", [alice.id]);
    const response = await api.request(alice, "GET", "/api/decks");
    expect(response.status).toBe(401);
  });
});
