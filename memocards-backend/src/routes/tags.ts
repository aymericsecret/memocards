import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { tagParamsSchema } from "./params.js";

const tagBodySchema = z.object({
  name: z.string().trim().min(1)
});

/** Registered under `/decks/:deckId`, behind `requireDeckAccess`. */
export async function registerTagRoutes(app: FastifyInstance) {
  const { tags } = app.ctx;

  app.post("/tags", async (request, reply) => {
    const body = tagBodySchema.parse(request.body);
    const tag = await tags.create(request.deckId, body.name);
    return reply.status(201).send(tag);
  });

  app.patch("/tags/:tagId", async (request) => {
    const { tagId } = tagParamsSchema.parse(request.params);
    const body = tagBodySchema.parse(request.body);
    return tags.rename(request.deckId, tagId, body.name);
  });

  app.delete("/tags/:tagId", async (request) => {
    const { tagId } = tagParamsSchema.parse(request.params);
    return tags.delete(request.deckId, tagId);
  });
}
