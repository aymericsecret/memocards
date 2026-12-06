import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { NotFoundError } from "./errors.js";

const deckParamsSchema = z.object({ deckId: z.string().uuid() });

/**
 * preHandler for every route under `/decks/:deckId`.
 * Runs after `authenticate`: checks the authenticated user can access the deck and
 * exposes it as `request.deckId`. Repositories then scope every child resource
 * (cards, tags, review types, shares...) to that deck.
 *
 * Responds 404 rather than 403 so other users' deck ids are not disclosed.
 */
export async function requireDeckAccess(request: FastifyRequest) {
  const parsed = deckParamsSchema.safeParse(request.params);
  if (!parsed.success) {
    throw new NotFoundError("Deck not found");
  }

  const hasAccess = await request.server.ctx.decks.canAccess(
    parsed.data.deckId,
    request.userId
  );
  if (!hasAccess) {
    throw new NotFoundError("Deck not found");
  }

  request.deckId = parsed.data.deckId;
}
