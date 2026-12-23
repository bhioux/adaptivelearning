import { Router, type Request, type Response, type NextFunction } from "express";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import type { UserView } from "@al/shared";
import { prisma } from "../../db/prisma";
import { badRequest, conflict, notFound, unauthorized } from "../../errors/AppError";
import { logger } from "../../lib/logger";
import { setAuthCookies, clearAuthCookies, parseCookies, COOKIE_REFRESH_NAME } from "../../lib/cookies";
import { signAccessToken, createRefreshToken, hashRefreshToken, createOpaqueToken } from "../../lib/tokens";
import { generateTotpSecret, generateTotpUri, verifyTotpCode } from "../../lib/totp";
import { rateLimit } from "../../lib/rateLimit";
import { sessionAuth, requireRoles, type AuthedRequest } from "../../middleware/auth";
import { logAudit } from "../../lib/audit";
import { sendVerificationEmail, sendPasswordResetEmail } from "../../lib/email";
import { redisSet, redisGet, redisDel } from "../../lib/redis";
import { env } from "../../config/env";

export const usersRouter: Router = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(255).email("Invalid email"),
  password: z.string().min(1, "Password is required").max(128),
});

const userUpsertSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(255).email("Invalid email"),
  password: z.string().min(1, "Password is required").max(128),
  role: z.enum(["STUDENT", "TUTOR", "PARENT", "ADMIN"]),
  displayName: z.string().trim().max(200).optional(),
});

const userUpdateSchema = z.object({
  email: z.string().trim().min(1).max(255).email("Invalid email").optional(),
  role: z.enum(["STUDENT", "TUTOR", "PARENT", "ADMIN"]).optional(),
  twoFactorEnabled: z.boolean().optional(),
  displayName: z.string().trim().max(200).optional(),
  resetPassword: z.boolean().optional(),
});

const passwordResetRequestSchema = z.object({
  email: z.string().trim().min(1, "Email is required").max(255).email("Invalid email"),
});

const passwordResetSchema = z.object({
  token: z.string().min(1, "Token is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
});

const linkStudentSchema = z.object({
  studentId: z.string().min(1, "Student ID is required"),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type UserRow = {
  id: string;
  email: string;
  role: string;
  created_at: Date;
  is_totp_enabled: boolean;
  display_name: string | null;
  avatar_url: string | null;
};

function serializeUser(u: UserRow): UserView {
  return {
    id: u.id,
    email: u.email,
    role: u.role as UserView["role"],
    twoFactorEnabled: Boolean(u.is_totp_enabled),
    displayName: u.display_name ?? null,
    avatar: u.avatar_url ?? null,
    createdAt: u.created_at.toISOString(),
  };
}

function issueTokens(user: { id: string; role: string; email: string }, res: Response): string {
  const { token: refreshToken, record } = createRefreshToken();
  void prisma.refresh_tokens
    .create({ data: { user_id: user.id, token_hash: record.tokenHash, expires_at: record.expiresAt } })
    .catch((err: unknown) => logger.error({ err }, "failed to store refresh token"));
  const accessToken = signAccessToken(user);
  setAuthCookies(res, accessToken, refreshToken);
  return accessToken;
}

// In-memory 2FA sessions (production: store in Redis/DB — Phase 2 hardening).
interface PendingTfaSession {
  userId: string;
  expiresAt: number;
}
const pendingTfaSessions = new Map<string, PendingTfaSession>();

// ---------------------------------------------------------------------------
// Auth routes
// ---------------------------------------------------------------------------

usersRouter.post("/auth/login", rateLimit({ max: 100, windowMs: 5 * 60 * 1000 }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const { email } = parsed.data;
    const user = await prisma.users.findUnique({ where: { email } });
    if (!user) throw unauthorized("Invalid credentials");
    const passwordOk = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!passwordOk) throw unauthorized("Invalid credentials");

    if (user.is_totp_enabled) {
      const sessionId = `tfa_${randomUUID()}`;
      const expiresAt = Date.now() + 5 * 60 * 1000;
      const stored = await redisSet(
        `tfa:session:${sessionId}`,
        JSON.stringify({ userId: user.id, expiresAt }),
        300,
      );
      if (!stored) {
        pendingTfaSessions.set(sessionId, { userId: user.id, expiresAt });
      }
      return res.status(202).json({
        userId: user.id,
        tfaRequired: true,
        sessionId,
        message: "Enter your 2FA code via /auth/verify-2fa",
      });
    }

    const accessToken = issueTokens(user, res);
    res.json({ user: serializeUser(user), accessToken });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/verify-2fa", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ sessionId: z.string().min(1), code: z.string().min(1).max(10) }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body"));
    const { sessionId } = parsed.data;
    const redisKey = `tfa:session:${sessionId}`;
    let session: PendingTfaSession | undefined;
    const redisVal = await redisGet(redisKey);
    if (redisVal) {
      try {
        session = JSON.parse(redisVal) as PendingTfaSession;
      } catch {
        session = undefined;
      }
    }
    if (!session) {
      session = pendingTfaSessions.get(sessionId);
    }
    if (!session) throw unauthorized("Verification session expired or not found");
    if (session.expiresAt < Date.now()) {
      await redisDel(redisKey);
      pendingTfaSessions.delete(sessionId);
      throw unauthorized("Verification session expired");
    }
    const user = await prisma.users.findUnique({ where: { id: session.userId } });
    if (!user || !user.totp_secret) throw unauthorized();
    const ok = verifyTotpCode(parsed.data.code, user.totp_secret);
    if (!ok) throw unauthorized("Invalid verification code");
    await redisDel(redisKey);
    pendingTfaSessions.delete(sessionId);
    const accessToken = issueTokens(user, res);
    res.json({ user: serializeUser(user), accessToken });
  } catch (err) {
    next(err);
  }
});

usersRouter.get("/auth/totp/setup", sessionAuth, requireRoles("STUDENT", "TUTOR", "PARENT", "ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const secret = generateTotpSecret(20);
    const user = await prisma.users.update({ where: { id: userId }, data: { totp_secret: secret } });
    return res.json({ secret, uri: generateTotpUri(secret, user.email) });
    void generateTotpSecret;
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/totp/enable", sessionAuth, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ code: z.string().min(1).max(10) }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body"));
    const userId = req.user!.id;
    const user = await prisma.users.findUnique({ where: { id: userId } });
    if (!user?.totp_secret) throw badRequest("Call /auth/totp/setup first");
    if (!verifyTotpCode(parsed.data.code, user.totp_secret)) throw unauthorized("Invalid verification code");
    const updated = await prisma.users.update({ where: { id: userId }, data: { is_totp_enabled: true } });
    await logAudit(req, "totp.enable", "user", userId, { userEmail: user.email });
    return res.json({ ok: true, twoFactorEnabled: updated.is_totp_enabled });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/totp/disable", sessionAuth, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    await prisma.users.update({ where: { id: userId }, data: { is_totp_enabled: false, totp_secret: null } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/refresh", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const bodyToken = typeof req.body === "object" && req.body !== null && "refreshToken" in req.body
      ? (req.body as { refreshToken?: string }).refreshToken
      : undefined;
    const token = cookies[COOKIE_REFRESH_NAME] ?? (typeof bodyToken === "string" ? bodyToken : undefined);
    if (!token) throw badRequest("Refresh token required");
    const row = await prisma.refresh_tokens.findUnique({ where: { token_hash: hashRefreshToken(token) } });
    if (!row) throw unauthorized();
    const user = await prisma.users.findUnique({ where: { id: row.user_id } });
    if (!user) throw unauthorized();
    await prisma.refresh_tokens.delete({ where: { id: row.id } });
    const { token: newRefreshToken, record } = createRefreshToken();
    await prisma.refresh_tokens.create({ data: { user_id: user.id, token_hash: record.tokenHash, expires_at: record.expiresAt } });
    const accessToken = signAccessToken(user);
    setAuthCookies(res, accessToken, newRefreshToken);
    res.json({ user: serializeUser(user), accessToken });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/logout", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_REFRESH_NAME];
    if (token) {
      const row = await prisma.refresh_tokens.findUnique({ where: { token_hash: hashRefreshToken(token) } });
      if (row) await prisma.refresh_tokens.delete({ where: { id: row.id } });
    }
    clearAuthCookies(res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

usersRouter.get("/auth/me", sessionAuth, (_req: AuthedRequest, res: Response) => {
  const user = _req.user!;
  res.json({ id: user.id, email: user.email, role: user.role });
});

// ---------------------------------------------------------------------------
// Email verification
// ---------------------------------------------------------------------------

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

usersRouter.post("/auth/verify-email", sessionAuth, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const user = await prisma.users.findUnique({ where: { id: userId } });
    if (!user) throw notFound("User not found");
    if (user.email_verified) return res.json({ message: "Email already verified" });

    const { token, record } = createOpaqueToken(EMAIL_VERIFICATION_TTL_MS);
    await prisma.email_verification_tokens.create({
      data: { user_id: userId, token_hash: record.tokenHash, expires_at: record.expiresAt },
    });
    const rawToken = token;
    const verifyUrl = `${env.APP_URL}/verify-email?token=${rawToken}`;
    await sendVerificationEmail(user.email, verifyUrl);
    logger.info({ userId }, "email verification token issued");
    res.json({ message: "Verification email sent" });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/verify-email/confirm", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = z.object({ token: z.string().min(1, "Token is required") }).safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const row = await prisma.email_verification_tokens.findUnique({
      where: { token_hash: hashRefreshToken(parsed.data.token) },
    });
    if (!row || row.used_at || row.expires_at < new Date()) throw badRequest("Invalid or expired token");
    await prisma.$transaction([
      prisma.users.update({ where: { id: row.user_id }, data: { email_verified: true } }),
      prisma.email_verification_tokens.update({ where: { id: row.id }, data: { used_at: new Date() } }),
    ]);
    res.json({ message: "Email verified" });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

usersRouter.post("/auth/password-reset/request", rateLimit({ max: 5, windowMs: 15 * 60 * 1000 }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = passwordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const user = await prisma.users.findUnique({ where: { email: parsed.data.email } });
    // Always return the same response to avoid account enumeration.
    if (user) {
      const { token, record } = createOpaqueToken(PASSWORD_RESET_TTL_MS);
      await prisma.password_reset_tokens.create({
        data: { user_id: user.id, token_hash: record.tokenHash, expires_at: record.expiresAt },
      });
      const rawToken = token;
      const resetUrl = `${env.APP_URL}/reset-password?token=${rawToken}`;
      await sendPasswordResetEmail(user.email, resetUrl);
      logger.info({ userId: user.id }, "password reset token issued");
    }
    res.json({ message: "If the email exists, a reset link has been sent" });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/auth/password-reset/confirm", rateLimit({ max: 10, windowMs: 15 * 60 * 1000 }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = passwordResetSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const row = await prisma.password_reset_tokens.findUnique({
      where: { token_hash: hashRefreshToken(parsed.data.token) },
    });
    if (!row || row.used_at || row.expires_at < new Date()) throw badRequest("Invalid or expired token");
    const password_hash = await bcrypt.hash(parsed.data.newPassword, 12);
    await prisma.$transaction([
      prisma.users.update({ where: { id: row.user_id }, data: { password_hash } }),
      prisma.password_reset_tokens.update({ where: { id: row.id }, data: { used_at: new Date() } }),
      prisma.refresh_tokens.deleteMany({ where: { user_id: row.user_id } }),
    ]);
    res.json({ message: "Password reset" });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Parent ↔ student linking
// ---------------------------------------------------------------------------

usersRouter.get("/parents/students", sessionAuth, requireRoles("PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const links = await prisma.parent_student_map.findMany({
      where: { parent_id: req.user!.id },
      include: { student: { select: { id: true, email: true, role: true } } },
    });
    const students = links.map((l) => ({ id: l.student.id, email: l.student.email, role: l.student.role }));
    res.json({ students });
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/parents/students", sessionAuth, requireRoles("PARENT"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = linkStudentSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const student = await prisma.users.findUnique({ where: { id: parsed.data.studentId } });
    if (!student || student.role !== "STUDENT") throw notFound("Student not found");
    await prisma.parent_student_map.upsert({
      where: { parent_id_student_id: { parent_id: req.user!.id, student_id: student.id } },
      update: {},
      create: { parent_id: req.user!.id, student_id: student.id },
    });
    await logAudit(req, "parent.link_student", "user", student.id, { studentEmail: student.email });
    res.status(201).json({ parentId: req.user!.id, studentId: student.id, studentEmail: student.email });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Admin user management
// ---------------------------------------------------------------------------

usersRouter.get("/users", sessionAuth, requireRoles("ADMIN"), async (_req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.users.findMany({
      orderBy: { created_at: "desc" },
      select: { id: true, email: true, role: true, is_totp_enabled: true, created_at: true, display_name: true, avatar_url: true },
    });
    res.json({ users: users.map(serializeUser) });
  } catch (err) {
    next(err);
  }
});

usersRouter.get("/users/:id", sessionAuth, async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id;
    const user = await prisma.users.findUnique({ where: { id } });
    if (!user) throw notFound("User not found");
    if (req.user!.role !== "ADMIN" && req.user!.id !== user.id) throw notFound("User not found");
    res.json(serializeUser(user));
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/users", sessionAuth, requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = userUpsertSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const { email, password, role } = parsed.data;
    const exists = await prisma.users.findUnique({ where: { email } });
    if (exists) throw conflict(`User with email ${email} already exists`);
    const user = await prisma.users.create({
      data: {
        email,
        password_hash: await bcrypt.hash(password, 12),
        role,
        is_totp_enabled: false,
      },
    });
    await logAudit(req, "user.create", "user", user.id, { userEmail: email, role });
    res.status(201).json(serializeUser(user));
  } catch (err) {
    next(err);
  }
});

usersRouter.put("/users/:id", sessionAuth, requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = userUpdateSchema.safeParse(req.body);
    if (!parsed.success) return next(badRequest("Invalid request body", parsed.error.issues));
    const id = req.params.id;
    const existing = await prisma.users.findUnique({ where: { id } });
    if (!existing) throw notFound("User not found");
    if (parsed.data.resetPassword) {
      const raw = await generateTempPassword();
      await prisma.users.update({ where: { id }, data: { password_hash: await bcrypt.hash(raw, 12) } });
      await logAudit(req, "user.password_reset", "user", id, { userEmail: existing.email });
      return res.json({ user: serializeUser(existing), temporaryPassword: raw });
    }
    const data: Record<string, unknown> = {};
    if (parsed.data.email) data.email = parsed.data.email;
    if (parsed.data.role) data.role = parsed.data.role;
    if (parsed.data.displayName !== undefined) data.display_name = parsed.data.displayName;
    if (parsed.data.twoFactorEnabled !== undefined) data.is_totp_enabled = parsed.data.twoFactorEnabled;
    const user = await prisma.users.update({ where: { id }, data: data as never });
    await logAudit(req, "user.update", "user", id, { email: user.email, role: user.role });
    res.json(serializeUser(user));
  } catch (err) {
    next(err);
  }
});

async function generateTempPassword(): Promise<string> {
  // Simple, local — not a production passphrase generator.
  const raw = `Temp${Math.random().toString(36).slice(2, 10)}!`;
  return raw;
}

usersRouter.delete("/users/:id", sessionAuth, requireRoles("ADMIN"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id;
    await prisma.refresh_tokens.deleteMany({ where: { user_id: id } });
    await prisma.users.delete({ where: { id } });
    await logAudit(req, "user.delete", "user", id);
    res.status(204).send("");
  } catch (err) {
    next(err);
  }
});

usersRouter.post("/users/me/avatar", sessionAuth, upload.single("avatar"), async (req: AuthedRequest, res: Response, next: NextFunction) => {
  try {
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      return res.status(501).json({ error: { code: "NOT_IMPLEMENTED", message: "Cloudinary not configured" } });
    }
    if (!req.file) return next(badRequest("No avatar file provided"));

    cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET });

    const uploadResult = await new Promise<{ secure_url: string }>((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "avatars", resource_type: "image", transformation: [{ width: 256, height: 256, crop: "fill" }] },
        (error, result) => {
          if (error || !result) return reject(error ?? new Error("Upload failed"));
          resolve(result as { secure_url: string });
        },
      ).end(req.file!.buffer);
    });

    const updated = await prisma.users.update({
      where: { id: req.user!.id },
      data: { avatar_url: uploadResult.secure_url },
    });
    res.json(serializeUser(updated));
  } catch (err) {
    next(err);
  }
});

export { prisma };
