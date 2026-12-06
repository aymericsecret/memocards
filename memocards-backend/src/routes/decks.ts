import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  learningStatusCsv,
  pagination,
  positionCsv,
  reviewGroupCsv,
  uuidCsv
} from "./params.js";

const createDeckBodySchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().nullable(),
  sideLabels: z.array(z.string().trim().min(1)).min(2).max(20).default(["Recto", "Verso"])
});

const updateDeckBodySchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().nullable(),
  requestRetention: z.number().min(0.7).max(0.97)
});

const updateDeckSideTemplatesBodySchema = z.object({
  sideLabels: z.array(z.string().trim().min(1)).min(2).max(20)
});

const cardsQuerySchema = z.object({
  search: z.string().optional(),
  tagIds: uuidCsv,
  statuses: learningStatusCsv,
  reviewTypeId: z.string().uuid().optional(),
  groups: reviewGroupCsv,
  sideFilled: positionCsv,
  sideEmpty: positionCsv,
  sortField: z.enum(["created_at", "last_review"]).default("created_at"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  ...pagination
});

const tableColumnKeySchema = z.string().regex(/^(side:\d+|tags|lastReview)$/);

const tableSettingsBodySchema = z.object({
  columns: z
    .record(
      tableColumnKeySchema,
      z
        .object({
          width: z.number().int().min(60).max(1200).optional(),
          hidden: z.boolean().optional()
        })
        .strict()
    )
    .refine((columns) => Object.keys(columns).length <= 50, "Too many columns")
});

/** `/decks`: the user's deck collection (no deck access check needed). */
export async function registerDeckCollectionRoutes(app: FastifyInstance) {
  const { decks } = app.ctx;

  app.get("/decks", async (request) => {
    return { decks: await decks.listDecks(request.userId) };
  });

  app.post("/decks", async (request, reply) => {
    const body = createDeckBodySchema.parse(request.body);
    const deck = await decks.createDeck(request.userId, body);
    return reply.status(201).send(deck);
  });
}

/** Registered under `/decks/:deckId`, behind `requireDeckAccess`. */
export async function registerDeckRoutes(app: FastifyInstance) {
  const { decks, deckCards, deckTableSettings } = app.ctx;

  app.get("/", async (request) => {
    return { deck: await decks.getDeck(request.deckId) };
  });

  app.patch("/", async (request) => {
    const body = updateDeckBodySchema.parse(request.body);
    return decks.updateDeck(request.deckId, body);
  });

  app.delete("/", async (request) => {
    return decks.deleteDeck(request.deckId);
  });

  app.patch("/side-templates", async (request) => {
    const body = updateDeckSideTemplatesBodySchema.parse(request.body);
    return decks.updateDeckSideTemplates(request.deckId, body.sideLabels);
  });

  app.get("/stats", async (request) => {
    return decks.getDeckStats(request.deckId);
  });

  app.get("/cards", async (request) => {
    const query = cardsQuerySchema.parse(request.query);

    return deckCards.search(request.deckId, {
      search: query.search,
      tagIds: query.tagIds,
      learningStatuses: query.statuses,
      reviewTypeId: query.reviewTypeId ?? null,
      reviewGroups: query.groups,
      sideFilledPositions: query.sideFilled,
      sideEmptyPositions: query.sideEmpty,
      sortField: query.sortField,
      sortDir: query.sortDir,
      limit: query.pageSize,
      offset: query.page * query.pageSize
    });
  });

  app.get("/table-settings", async (request) => {
    return { columns: await deckTableSettings.get(request.deckId, request.userId) };
  });

  app.put("/table-settings", async (request) => {
    const body = tableSettingsBodySchema.parse(request.body);
    return {
      columns: await deckTableSettings.save(request.deckId, request.userId, body.columns)
    };
  });
}
