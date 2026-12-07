import { beforeAll, describe, expect, it } from "vitest";
import { createAuthToken, hashPassword, verifyAuthToken, verifyPassword } from "./auth.js";
import { parseEnv } from "./env.js";

beforeAll(() => {
  parseEnv({ testing: true });
});

describe("auth tokens", () => {
  const userId = "7b4c8a52-3a9c-4c55-9f3e-0f1b2a3c4d5e";

  it("round-trips the user id", () => {
    expect(verifyAuthToken(createAuthToken(userId))).toBe(userId);
  });

  it("rejects an expired token", () => {
    const issuedEightDaysAgo = Date.now() - 8 * 24 * 60 * 60 * 1000;
    expect(verifyAuthToken(createAuthToken(userId, issuedEightDaysAgo))).toBeNull();
  });

  it("rejects a token whose payload was tampered with", () => {
    const [, signature] = createAuthToken(userId).split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: "someone-else", exp: Date.now() + 60_000 })
    ).toString("base64url");
    expect(verifyAuthToken(`${forgedPayload}.${signature}`)).toBeNull();
  });

  it.each(["", "abc", "a.b.c", "only."])("rejects malformed token %j", (token) => {
    expect(verifyAuthToken(token)).toBeNull();
  });
});

describe("passwords", () => {
  it("verifies the right password only", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong horse", hash)).toBe(false);
  });

  it("rejects unknown hash formats", async () => {
    expect(await verifyPassword("x", "md5:abc")).toBe(false);
  });
});
