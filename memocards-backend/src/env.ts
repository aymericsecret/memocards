import "dotenv/config";
import { z } from "zod";

const devAuthTokenSecret = "local-dev-auth-token-secret-change-me";

const corsAllowedOriginsSchema = z
  .string()
  .default("http://localhost:3000,https://memocards-frontend-develop.up.railway.app")
  .transform((value, context) => {
    const origins = value
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);

    for (const origin of origins) {
      const parsed = z.string().url().safeParse(origin);
      if (!parsed.success) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Invalid CORS origin: ${origin}`
        });
      }
    }

    return origins;
  });

export const envVariablesSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().default("0.0.0.0"),
    PORT: z.coerce.number().int().positive().default(8000),
    DATABASE_URL: z.string().url(),
    CORS_ALLOWED_ORIGINS: corsAllowedOriginsSchema,
    AUTH_TOKEN_SECRET: z.string().min(32).optional()
  })
  .transform((value, context) => {
    if (!value.AUTH_TOKEN_SECRET && value.NODE_ENV === "production") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "AUTH_TOKEN_SECRET is required in production"
      });
      return z.NEVER;
    }

    return { ...value, AUTH_TOKEN_SECRET: value.AUTH_TOKEN_SECRET ?? devAuthTokenSecret };
  });

export type Env = z.infer<typeof envVariablesSchema>;

export let env: Env;

export const parseEnv = ({ testing = false }: { testing?: boolean } = {}): Env => {
  if (testing) {
    env = envVariablesSchema.parse({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgres://memocards:memocards@localhost:5432/memocards_test?sslmode=disable",
      AUTH_TOKEN_SECRET: "test-auth-token-secret-at-least-32-chars"
    });

    return env;
  }

  env = envVariablesSchema.parse(process.env);
  return env;
};
