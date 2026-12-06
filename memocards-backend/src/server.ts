import cors from "@fastify/cors";
import Fastify from "fastify";
import { ZodError } from "zod";
import { requireDeckAccess } from "./access.js";
import { authenticate } from "./auth.js";
import type { AppContext } from "./context.js";
import { env } from "./env.js";
import { statusLabel } from "./errors.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerCardRoutes } from "./routes/cards.js";
import { registerDeckCollectionRoutes, registerDeckRoutes } from "./routes/decks.js";
import { registerHealthRoutes } from "./routes/health.js";
import {
  registerDeckShareRoutes,
  registerPublicShareExportRoutes
} from "./routes/public-deck-shares.js";
import { registerReviewTypeRoutes } from "./routes/review-types.js";
import { registerTagRoutes } from "./routes/tags.js";

export async function buildServer(ctx: AppContext) {
  const app = Fastify({
    logger: env.NODE_ENV !== "test"
  });
  const allowedOrigins = new Set(env.CORS_ALLOWED_ORIGINS);

  app.decorate("ctx", ctx);
  app.decorateRequest("userId", "");
  app.decorateRequest("deckId", "");

  await app.register(cors, {
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      void reply.status(400).send({
        error: "Bad Request",
        message: "Invalid request parameters",
        issues: error.issues
      });
      return;
    }

    const { statusCode, message } = error as { statusCode?: unknown; message?: string };
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
      void reply.status(statusCode).send({
        error: statusLabel(statusCode),
        message
      });
      return;
    }

    request.log.error(error);
    void reply.status(500).send({
      error: "Internal Server Error",
      message: "Unexpected server error"
    });
  });

  await app.register(registerHealthRoutes);
  await app.register(registerPublicShareExportRoutes);
  await app.register(registerAuthRoutes, { prefix: "/api" });

  await app.register(
    async (api) => {
      api.addHook("preHandler", authenticate);
      await api.register(registerDeckCollectionRoutes);

      // Everything below belongs to a deck: one access check covers it all.
      await api.register(
        async (deck) => {
          deck.addHook("preHandler", requireDeckAccess);
          await deck.register(registerDeckRoutes);
          await deck.register(registerCardRoutes);
          await deck.register(registerTagRoutes);
          await deck.register(registerReviewTypeRoutes);
          await deck.register(registerDeckShareRoutes);
        },
        { prefix: "/decks/:deckId" }
      );
    },
    { prefix: "/api" }
  );

  return app;
}
