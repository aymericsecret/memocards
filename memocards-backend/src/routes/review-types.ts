import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { pagination, reviewGroupCsv, reviewTypeParamsSchema, uuidCsv } from "./params.js";

const createReviewTypeBodySchema = z.object({
  backSidePosition: z.number().int().min(0).nullable().optional(),
  name: z.string().trim().min(1),
  frontSidePosition: z.number().int().min(0),
  tagId: z.string().uuid().nullable().optional()
});

const updateReviewTypeBodySchema = z.object({
  backSidePosition: z.number().int().min(0).nullable().optional(),
  name: z.string().trim().min(1).optional(),
  requestRetention: z.number().min(0.7).max(0.97).optional(),
  tagId: z.string().uuid().nullable().optional()
});

const dueCardsQuerySchema = z.object({
  excludeCardIds: uuidCsv,
  groups: reviewGroupCsv,
  snapshotAt: z.string().datetime().optional(),
  ...pagination
});

const submitReviewBodySchema = z.object({
  cardId: z.string().uuid(),
  rating: z.number().int().min(1).max(4)
});

/** Registered under `/decks/:deckId`, behind `requireDeckAccess`. */
export async function registerReviewTypeRoutes(app: FastifyInstance) {
  const { reviewTypes, reviewQueue, reviews } = app.ctx;

  app.get("/review-types", async (request) => {
    return { reviewTypes: await reviewTypes.listByDeck(request.deckId) };
  });

  app.post("/review-types", async (request, reply) => {
    const body = createReviewTypeBodySchema.parse(request.body);
    const reviewType = await reviewTypes.create(request.deckId, body);
    return reply.status(201).send(reviewType);
  });

  app.get("/review-types/:reviewTypeId", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    return { reviewType: await reviewTypes.getById(request.deckId, reviewTypeId) };
  });

  app.patch("/review-types/:reviewTypeId", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    const body = updateReviewTypeBodySchema.parse(request.body);
    return reviewTypes.update(request.deckId, reviewTypeId, body);
  });

  app.delete("/review-types/:reviewTypeId", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    return reviewTypes.delete(request.deckId, reviewTypeId);
  });

  app.put("/review-types/:reviewTypeId/favorite", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    return reviewTypes.setFavorite(request.deckId, reviewTypeId);
  });

  app.post("/review-types/:reviewTypeId/reset-progress", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    return reviewTypes.resetProgress(request.deckId, reviewTypeId);
  });

  app.get("/review-types/:reviewTypeId/due-cards", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    const query = dueCardsQuerySchema.parse(request.query);

    // 404 for a review type of another deck instead of an empty queue.
    await reviewTypes.getById(request.deckId, reviewTypeId);

    return reviewQueue.getDueCards(request.deckId, reviewTypeId, {
      excludeCardIds: query.excludeCardIds,
      groups: query.groups,
      limit: query.pageSize,
      offset: query.page * query.pageSize,
      snapshotAt: query.snapshotAt ?? new Date().toISOString()
    });
  });

  app.post("/review-types/:reviewTypeId/reviews", async (request) => {
    const { reviewTypeId } = reviewTypeParamsSchema.parse(request.params);
    const body = submitReviewBodySchema.parse(request.body);

    return reviews.submit(request.deckId, {
      reviewTypeId,
      cardId: body.cardId,
      rating: body.rating
    });
  });
}
