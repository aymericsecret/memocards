import { createHmac, pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { FastifyRequest } from "fastify";
import { env } from "./env.js";
import { UnauthorizedError } from "./errors.js";

const pbkdf2Async = promisify(pbkdf2);

const passwordIterations = 120_000;
const passwordKeyLength = 32;
const passwordDigest = "sha256";
const tokenLifetimeMs = 1000 * 60 * 60 * 24 * 7;

function sign(value: string) {
  return createHmac("sha256", env.AUTH_TOKEN_SECRET).update(value).digest();
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("base64url");
  const hash = await pbkdf2Async(
    password,
    salt,
    passwordIterations,
    passwordKeyLength,
    passwordDigest
  );

  return `pbkdf2:${passwordIterations}:${salt}:${hash.toString("base64url")}`;
}

export async function verifyPassword(password: string, passwordHash: string) {
  const [algorithm, iterationsValue, salt, expectedHash] = passwordHash.split(":");
  const iterations = Number(iterationsValue);

  if (algorithm !== "pbkdf2" || !Number.isInteger(iterations) || !salt || !expectedHash) {
    return false;
  }

  const actual = await pbkdf2Async(
    password,
    salt,
    iterations,
    passwordKeyLength,
    passwordDigest
  );
  const expected = Buffer.from(expectedHash, "base64url");

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createAuthToken(userId: string, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({
      exp: now + tokenLifetimeMs,
      sub: userId
    })
  ).toString("base64url");

  return `${payload}.${sign(payload).toString("base64url")}`;
}

/** Returns the user id carried by a valid, unexpired token, or null. */
export function verifyAuthToken(token: string, now = Date.now()) {
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;

  const expected = sign(payload);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
      sub?: unknown;
    };

    if (typeof decoded.sub !== "string" || typeof decoded.exp !== "number") return null;
    if (decoded.exp < now) return null;
    return decoded.sub;
  } catch {
    return null;
  }
}

/**
 * preHandler: requires a valid bearer token whose user still exists,
 * and exposes its id as `request.userId`.
 */
export async function authenticate(request: FastifyRequest) {
  const authorization = request.headers.authorization;
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  const userId = token ? verifyAuthToken(token) : null;

  if (!userId) {
    throw new UnauthorizedError();
  }

  const user = await request.server.ctx.users.findById(userId);
  if (!user) {
    throw new UnauthorizedError("Invalid authentication token");
  }

  request.userId = userId;
}
