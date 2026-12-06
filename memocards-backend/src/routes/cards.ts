import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { cardParamsSchema } from "./params.js";

const cardSideSchema = z.object({
  position: z.number().int().min(0),
  label: z.string().min(1).optional(),
  content: z.string()
});

const createCardBodySchema = z.object({
  sides: z.array(cardSideSchema).min(1),
  tagIds: z.array(z.string().uuid()).default([])
});

const updateCardBodySchema = z.object({
  sides: z.array(cardSideSchema).min(1)
});

const cardTagParamsSchema = cardParamsSchema.extend({
  tagId: z.string().uuid()
});

/** Registered under `/decks/:deckId`, behind `requireDeckAccess`. */
export async function registerCardRoutes(app: FastifyInstance) {
  const { cards } = app.ctx;

  app.post("/cards", async (request, reply) => {
    const body = createCardBodySchema.parse(request.body);
    const card = await cards.createCard(request.deckId, body);
    return reply.status(201).send(card);
  });

  app.get("/cards/:cardId", async (request) => {
    const { cardId } = cardParamsSchema.parse(request.params);
    return { card: await cards.getCardDetail(request.deckId, cardId) };
  });

  app.patch("/cards/:cardId", async (request) => {
    const { cardId } = cardParamsSchema.parse(request.params);
    const body = updateCardBodySchema.parse(request.body);
    return cards.updateCard(request.deckId, cardId, body.sides);
  });

  app.delete("/cards/:cardId", async (request) => {
    const { cardId } = cardParamsSchema.parse(request.params);
    return cards.deleteCard(request.deckId, cardId);
  });

  app.put("/cards/:cardId/tags/:tagId", async (request) => {
    const { cardId, tagId } = cardTagParamsSchema.parse(request.params);
    return cards.addTag(request.deckId, cardId, tagId);
  });

  app.delete("/cards/:cardId/tags/:tagId", async (request) => {
    const { cardId, tagId } = cardTagParamsSchema.parse(request.params);
    return cards.removeTag(request.deckId, cardId, tagId);
  });
}
