import { beforeEach, describe, expect, it } from "vitest";
import { createCard, createDeck, setupTestApi, type TestUser } from "./helpers.js";

const api = setupTestApi();

describe("decks and cards", () => {
  let user: TestUser;

  beforeEach(async () => {
    user = await api.createUser();
  });

  it("creates a deck with its side templates and a favorite review type", async () => {
    const deck = await createDeck(api, user, "Japanese");
    expect(deck.sideTemplates.map((side: { label: string }) => side.label)).toEqual([
      "Front",
      "Back"
    ]);

    const list = await api.request(user, "GET", "/api/decks");
    expect(list.body.decks).toHaveLength(1);
    expect(list.body.decks[0].reviewTypes[0]).toMatchObject({ isFavorite: true, dueCount: 0 });
  });

  it("counts cards and due cards in the decks list", async () => {
    const deck = await createDeck(api, user);
    await createCard(api, user, deck.id, "one", "un");
    await createCard(api, user, deck.id, "two", "deux");

    const list = await api.request(user, "GET", "/api/decks");
    expect(list.body.decks[0].stats).toMatchObject({ totalCards: 2, dueCards: 2 });
  });

  it("returns 404 (not 500) for unknown cards", async () => {
    const deck = await createDeck(api, user);
    const missing = "00000000-0000-4000-8000-000000000000";

    for (const [method, body] of [
      ["GET", undefined],
      ["PATCH", { sides: [{ position: 0, content: "x" }] }],
      ["DELETE", undefined]
    ] as const) {
      const response = await api.request(
        user,
        method,
        `/api/decks/${deck.id}/cards/${missing}`,
        body
      );
      expect(response.status).toBe(404);
    }
  });

  it("rejects side positions the deck does not have", async () => {
    const deck = await createDeck(api, user);
    const response = await api.request(user, "POST", `/api/decks/${deck.id}/cards`, {
      sides: [{ position: 5, content: "x" }]
    });
    expect(response.status).toBe(400);
  });

  it("updates sides in one call and keeps the other sides", async () => {
    const deck = await createDeck(api, user);
    const cardId = await createCard(api, user, deck.id, "cat", "chat");

    await api.request(user, "PATCH", `/api/decks/${deck.id}/cards/${cardId}`, {
      sides: [{ position: 1, content: "le chat" }]
    });

    const card = await api.request(user, "GET", `/api/decks/${deck.id}/cards/${cardId}`);
    expect(card.body.card.sides.map((side: { content: string }) => side.content)).toEqual([
      "cat",
      "le chat"
    ]);
  });

  it("removing a side clears review types pointing to it", async () => {
    const deck = await api.request(user, "POST", "/api/decks", {
      name: "Three sides",
      sideLabels: ["A", "B", "C"]
    });
    const created = await api.request(user, "POST", `/api/decks/${deck.body.id}/review-types`, {
      name: "C to B",
      frontSidePosition: 2,
      backSidePosition: 1
    });
    const backToRemoved = await api.request(
      user,
      "POST",
      `/api/decks/${deck.body.id}/review-types`,
      {
        name: "A to C",
        frontSidePosition: 0,
        backSidePosition: 2
      }
    );

    const updated = await api.request(user, "PATCH", `/api/decks/${deck.body.id}/side-templates`, {
      sideLabels: ["A", "B"]
    });
    expect(updated.status).toBe(200);

    const cToB = await api.request(
      user,
      "GET",
      `/api/decks/${deck.body.id}/review-types/${created.body.id}`
    );
    expect(cToB.body.reviewType).toMatchObject({ frontSidePosition: 0, backSidePosition: 1 });

    const aToC = await api.request(
      user,
      "GET",
      `/api/decks/${deck.body.id}/review-types/${backToRemoved.body.id}`
    );
    expect(aToC.body.reviewType).toMatchObject({ frontSidePosition: 0, backSidePosition: null });
  });

  it("filters the card list by tag and search", async () => {
    const deck = await createDeck(api, user);
    const tag = await api.request(user, "POST", `/api/decks/${deck.id}/tags`, { name: "Animal" });
    expect(tag.body.name).toBe("animal");
    await createCard(api, user, deck.id, "cat", "chat", [tag.body.id]);
    await createCard(api, user, deck.id, "house", "maison");

    const byTag = await api.request(
      user,
      "GET",
      `/api/decks/${deck.id}/cards?tagIds=${tag.body.id}`
    );
    expect(byTag.body.totalCount).toBe(1);

    const bySearch = await api.request(user, "GET", `/api/decks/${deck.id}/cards?search=mais`);
    expect(bySearch.body.cards[0].sides[0].content).toBe("house");
  });
});
