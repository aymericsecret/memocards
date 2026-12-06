import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate, createAuthToken, hashPassword, verifyPassword } from "../auth.js";
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from "../errors.js";

const credentialsSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8)
});

const registerSchema = credentialsSchema.extend({
  displayName: z.string().trim().min(1).optional()
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).nullable()
});

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8)
});

function toPublicUser(user: { display_name: string | null; email: string; id: string }) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name
  };
}

function toAuthResponse(user: { display_name: string | null; email: string; id: string }) {
  return {
    user: toPublicUser(user),
    token: createAuthToken(user.id)
  };
}

export async function registerAuthRoutes(app: FastifyInstance) {
  const { users } = app.ctx;

  app.post("/auth/register", async (request, reply) => {
    const body = registerSchema.parse(request.body);

    if (await users.findByEmail(body.email)) {
      throw new ConflictError("An account already exists for this email");
    }

    const user = await users.createWithPassword({
      displayName: body.displayName,
      email: body.email,
      passwordHash: await hashPassword(body.password)
    });

    return reply.status(201).send(toAuthResponse(user));
  });

  app.post("/auth/login", async (request) => {
    const body = credentialsSchema.parse(request.body);
    const user = await users.findByEmail(body.email);

    if (!user?.password_hash || !(await verifyPassword(body.password, user.password_hash))) {
      throw new UnauthorizedError("Invalid email or password");
    }

    return toAuthResponse(user);
  });

  app.get("/auth/me", { preHandler: authenticate }, async (request) => {
    const user = await users.findById(request.userId);
    if (!user) throw new NotFoundError("User not found");

    return { user: toPublicUser(user) };
  });

  app.patch("/auth/me", { preHandler: authenticate }, async (request) => {
    const body = updateProfileSchema.parse(request.body);
    const user = await users.updateDisplayName(request.userId, body.displayName);
    if (!user) throw new NotFoundError("User not found");

    return { user: toPublicUser(user) };
  });

  app.patch("/auth/password", { preHandler: authenticate }, async (request) => {
    const body = updatePasswordSchema.parse(request.body);
    const user = await users.findById(request.userId);

    if (
      !user?.password_hash ||
      !(await verifyPassword(body.currentPassword, user.password_hash))
    ) {
      throw new BadRequestError("Invalid current password");
    }

    await users.updatePassword(request.userId, await hashPassword(body.newPassword));
    return { ok: true };
  });
}
