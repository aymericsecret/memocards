import { describe, expect, it } from "vitest";
import { envVariablesSchema } from "./env.js";

const base = { DATABASE_URL: "postgres://user:pass@localhost:5432/db" };
const secret = "a-real-secret-that-is-at-least-32-characters";

describe("AUTH_TOKEN_SECRET", () => {
  it("falls back to the development secret locally", () => {
    const env = envVariablesSchema.parse(base);
    expect(env.AUTH_TOKEN_SECRET).toBe("local-dev-auth-token-secret-change-me");
  });

  it("is required when NODE_ENV is production", () => {
    expect(() => envVariablesSchema.parse({ ...base, NODE_ENV: "production" })).toThrow(
      /AUTH_TOKEN_SECRET is required/
    );
  });

  it("is required on Railway even without NODE_ENV", () => {
    expect(() =>
      envVariablesSchema.parse({ ...base, RAILWAY_ENVIRONMENT_NAME: "production" })
    ).toThrow(/AUTH_TOKEN_SECRET is required/);
  });

  it("uses the configured secret when deployed", () => {
    const env = envVariablesSchema.parse({
      ...base,
      RAILWAY_ENVIRONMENT_NAME: "develop",
      AUTH_TOKEN_SECRET: secret
    });
    expect(env.AUTH_TOKEN_SECRET).toBe(secret);
  });
});
