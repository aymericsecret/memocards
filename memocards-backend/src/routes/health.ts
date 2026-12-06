import type { FastifyInstance } from "fastify";

export async function registerHealthRoutes(app: FastifyInstance) {
  app.get("/healthcheck", async () => {
    await app.ctx.database.healthcheck();

    return {
      status: "ok",
      database: "ok"
    };
  });
}
