import { beforeEach, describe, expect, it } from "vitest";
import { createCard, createDeck, setupTestApi, type TestUser } from "./helpers.js";

const api = setupTestApi();

describe("review flow", () => {
  let user: TestUser;
  let deck: Awaited<ReturnType<typeof createDeck>>;
  let base: string;

  beforeEach(async () => {
    user = await api.createUser();
    deck = await createDeck(api, user);
    base = `/api/decks/${deck.id}/review-types/${deck.reviewTypeId}`;
  });

  it("serves new cards, then removes reviewed ones from the due queue", async () => {
    const cardId = await createCard(api, user, deck.id);
    await createCard(api, user, deck.id, "two", "deux");

    const due = await api.request(user, "GET", `${base}/due-cards`);
    expect(due.body.totalCount).toBe(2);

    const review = await api.request(user, "POST", `${base}/reviews`, { cardId, rating: 4 });
    expect(review.status).toBe(200);
    expect(review.body.recentRatings).toEqual([4]);

    const after = await api.request(user, "GET", `${base}/due-cards`);
    expect(after.body.totalCount).toBe(1);
    expect(after.body.cards[0].cardId).not.toBe(cardId);
  });

  it("logs reviews in the card detail and the deck stats", async () => {
    const cardId = await createCard(api, user, deck.id);
    await api.request(user, "POST", `${base}/reviews`, { cardId, rating: 1 });
    await api.request(user, "POST", `${base}/reviews`, { cardId, rating: 3 });

    const card = await api.request(user, "GET", `/api/decks/${deck.id}/cards/${cardId}`);
    expect(card.body.card.reviewCount).toBe(2);
    expect(card.body.card.reviewStates[0].learningStatus).toBe("learning");

    const stats = await api.request(user, "GET", `/api/decks/${deck.id}/stats`);
    expect(stats.body.statsByReviewType[deck.reviewTypeId]).toMatchObject({
      totalCards: 1,
      totalReviews: 2,
      learningCount: 1
    });
  });

  it("only includes cards whose front side is filled", async () => {
    await createCard(api, user, deck.id, "", "empty front");
    await createCard(api, user, deck.id, "filled", "x");

    const due = await api.request(user, "GET", `${base}/due-cards`);
    expect(due.body.totalCount).toBe(1);
  });

  it("reset progress clears the review state", async () => {
    const cardId = await createCard(api, user, deck.id);
    await api.request(user, "POST", `${base}/reviews`, { cardId, rating: 4 });

    const reset = await api.request(user, "POST", `${base}/reset-progress`);
    expect(reset.status).toBe(200);

    const card = await api.request(user, "GET", `/api/decks/${deck.id}/cards/${cardId}`);
    expect(card.body.card).toMatchObject({ reviewCount: 0, reviewStates: [] });
  });
});
