import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { shareParamsSchema } from "./params.js";

const publicShareParamsSchema = z.object({
  token: z.string().min(16)
});

const createPublicShareBodySchema = z.object({
  createdAfter: z.string().date().nullable().optional(),
  mode: z.enum(["ai", "people"]).default("ai"),
  reviewTypeId: z.string().uuid(),
  sidePositions: z.array(z.number().int().min(0)).min(1)
});

/** Registered under `/decks/:deckId`, behind `requireDeckAccess`. */
export async function registerDeckShareRoutes(app: FastifyInstance) {
  const { publicDeckShares } = app.ctx;

  app.get("/public-shares", async (request) => {
    return { shares: await publicDeckShares.listByDeck(request.deckId) };
  });

  app.post("/public-shares", async (request, reply) => {
    const body = createPublicShareBodySchema.parse(request.body);
    const share = await publicDeckShares.create(request.deckId, {
      createdAfter: body.createdAfter ?? null,
      mode: body.mode,
      reviewTypeId: body.reviewTypeId,
      sidePositions: [...new Set(body.sidePositions)].toSorted((a, b) => a - b)
    });

    return reply.status(201).send({ share });
  });

  app.delete("/public-shares/:shareId", async (request) => {
    const { shareId } = shareParamsSchema.parse(request.params);
    return publicDeckShares.delete(request.deckId, shareId);
  });
}

/** Anonymous exports, addressed by the share's secret token. */
export async function registerPublicShareExportRoutes(app: FastifyInstance) {
  const { publicDeckShares } = app.ctx;

  const notFound = (reply: FastifyReply) =>
    reply.status(404).type("text/plain; charset=utf-8").send("Share not found");

  app.get("/public/shares/:token.json", async (request, reply) => {
    const { token } = publicShareParamsSchema.parse(request.params);
    const exportedShare = await publicDeckShares.getExport(token);
    if (!exportedShare) {
      return reply.status(404).send({ error: "Not Found", message: "Share not found" });
    }

    return reply
      .type("application/json; charset=utf-8")
      .header("cache-control", "no-store")
      .send(exportedShare);
  });

  app.get("/public/shares/:token.txt", async (request, reply) => {
    const { token } = publicShareParamsSchema.parse(request.params);
    const exportedShare = await publicDeckShares.getExport(token);
    if (!exportedShare) return notFound(reply);

    return reply
      .type("text/plain; charset=utf-8")
      .header("cache-control", "no-store")
      .send(JSON.stringify(exportedShare, null, 2));
  });

  app.get("/public/shares/:token.md", async (request, reply) => {
    const { token } = publicShareParamsSchema.parse(request.params);
    const exportedShare = await publicDeckShares.getExport(token);
    if (!exportedShare) return notFound(reply);

    return reply
      .header("content-disposition", `attachment; filename="memocards-${token}.md"`)
      .type("text/markdown; charset=utf-8")
      .header("cache-control", "no-store")
      .send(publicDeckShares.renderMarkdown(exportedShare));
  });
}
