import { createContext } from "./context.js";
import { Database } from "./database.js";
import { env, parseEnv } from "./env.js";
import { buildServer } from "./server.js";

parseEnv();
const database = new Database(env.DATABASE_URL);
const app = await buildServer(createContext(database));

const shutdown = async () => {
  await app.close();
  await database.close();
};

process.on("SIGINT", () => {
  void shutdown().finally(() => process.exit(0));
});

process.on("SIGTERM", () => {
  void shutdown().finally(() => process.exit(0));
});

await app.listen({
  host: env.HOST,
  port: env.PORT
});
