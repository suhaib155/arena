/**
 * HTTP routes for the admin panel, mounted at /admin.
 *
 * Every route except the two sign-in steps needs an admin session token in
 * `Authorization: Bearer`. The routes only check input shape: who may do
 * what is decided in service.ts, on every call, so a hidden button in the
 * page never grants anything.
 */
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { z, ZodError } from "zod";
import { AdminError, isAdminError } from "./errors.js";
import { ADMIN_ROLES } from "./permissions.js";
import { FLAG_KEYS, type FlagKey } from "./store.js";
import type { AdminContext, AdminService } from "./service.js";

export interface AdminRouterOptions {
  /** Sign-in attempts per IP per window. */
  authLimit?: number;
  authWindowMs?: number;
  /** All admin requests per IP per minute. */
  generalLimit?: number;
}

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const reason = z.string().trim().min(5).max(500);
const code = z.string().trim().regex(/^\d{6}$/);
const token = z.string().min(16).max(4096);

const schemas = {
  start: z.object({ playerAccessToken: token }).strict(),
  verify: z.object({
    pendingToken: token,
    code: code.optional(),
    recoveryCode: z.string().trim().min(10).max(16).optional(),
  }).strict().refine((b) => Boolean(b.code) !== Boolean(b.recoveryCode), { message: "one of code or recoveryCode" }),
  stepUp: z.object({ code }).strict(),
  reason: z.object({ reason }).strict(),
  suspend: z.object({ reason, days: z.number().int().min(1).max(365) }).strict(),
  del: z.object({ reason, confirm: z.string().max(64) }).strict(),
  review: z.object({ reason, decision: z.enum(["approved", "voided"]) }).strict(),
  member: z.object({ reason, userId: id, role: z.enum(ADMIN_ROLES as unknown as [string, ...string[]]) }).strict(),
  flag: z.object({ reason, enabled: z.boolean() }).strict(),
  capacity: z.object({ reason, maxAccounts: z.number().int().min(0).max(10_000_000), maxNewPerHour: z.number().int().min(0).max(100_000) }).strict(),
};

type Handler = (req: Request, res: Response) => Promise<unknown>;

function bearer(req: Request): string {
  const header = req.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9_-]{16,256})$/.exec(header);
  if (!match) throw new AdminError("unauthenticated");
  return match[1];
}

function queryText(value: unknown, max = 120): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function optionalId(value: unknown): string | null {
  if (value === undefined || value === "") return null;
  const parsed = id.safeParse(value);
  if (!parsed.success) throw new AdminError("invalid_request");
  return parsed.data;
}

function param(req: Request, name: string): string {
  const parsed = id.safeParse(req.params[name]);
  if (!parsed.success) throw new AdminError("invalid_request");
  return parsed.data;
}

export function createAdminRouter(service: AdminService, options: AdminRouterOptions = {}) {
  const router = express.Router();
  const key = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");
  const limited = (req: Request, res: Response) => { res.status(429).json({ error: { code: "too_many_attempts" } }); void req; };
  const authLimiter = rateLimit({
    windowMs: options.authWindowMs ?? 5 * 60 * 1000, limit: options.authLimit ?? 10,
    standardHeaders: true, legacyHeaders: false, keyGenerator: key, handler: limited,
  });
  const generalLimiter = rateLimit({
    windowMs: 60 * 1000, limit: options.generalLimit ?? 120,
    standardHeaders: true, legacyHeaders: false, keyGenerator: key, handler: limited,
  });

  router.use((req, res, next) => {
    // Admin answers hold personal data and tokens: never cached, never framed.
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    if (req.method !== "GET" && req.method !== "POST" && req.method !== "OPTIONS") {
      res.status(405).json({ error: { code: "invalid_request" } });
      return;
    }
    next();
  });
  router.use(generalLimiter);

  const open = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).then((body) => { if (!res.headersSent) res.json(body); }, (err) => fail(err, res, next));
  };
  const authed = (handler: (ctx: AdminContext, req: Request, res: Response) => Promise<unknown>) =>
    open(async (req, res) => handler(await service.authenticate(bearer(req)), req, res));

  // ---------------- sign-in ----------------
  router.post("/auth/start", authLimiter, open(async (req) => service.start(schemas.start.parse(req.body).playerAccessToken)));
  router.post("/auth/verify", authLimiter, open(async (req) => {
    const body = schemas.verify.parse(req.body);
    return service.verify(body.pendingToken, { code: body.code, recoveryCode: body.recoveryCode });
  }));
  router.post("/auth/step-up", authLimiter, authed(async (ctx, req) => service.stepUp(ctx, schemas.stepUp.parse(req.body).code)));
  router.post("/auth/sign-out", authed(async (ctx) => { await service.signOut(ctx); return { ok: true }; }));
  router.get("/me", authed(async (ctx) => service.describe(ctx)));

  // ---------------- overview and players ----------------
  router.get("/dashboard", authed(async (ctx) => service.dashboard(ctx)));
  router.get("/players", authed(async (ctx, req) => service.searchPlayers(ctx, queryText(req.query.q))));
  router.get("/players/:id", authed(async (ctx, req) => service.getPlayer(ctx, param(req, "id"))));
  router.post("/players/:id/suspend", authed(async (ctx, req) => {
    const b = schemas.suspend.parse(req.body);
    return service.suspend(ctx, param(req, "id"), b.reason, b.days);
  }));
  router.post("/players/:id/ban", authed(async (ctx, req) => service.ban(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));
  router.post("/players/:id/restore", authed(async (ctx, req) => service.restore(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));
  router.post("/players/:id/sign-out", authed(async (ctx, req) => service.revokeSessions(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));
  router.post("/players/:id/export", authed(async (ctx, req) => service.exportPlayer(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));
  router.post("/players/:id/delete", authed(async (ctx, req) => {
    const b = schemas.del.parse(req.body);
    return service.deletePlayer(ctx, param(req, "id"), b.reason, b.confirm);
  }));

  // ---------------- runs, consents ----------------
  router.get("/runs", authed(async (ctx, req) => service.listRuns(ctx, {
    flaggedOnly: req.query.flagged === "1",
    unreviewedOnly: req.query.unreviewed === "1",
    userId: optionalId(req.query.player),
  })));
  router.post("/runs/:id/review", authed(async (ctx, req) => {
    const b = schemas.review.parse(req.body);
    return service.reviewRun(ctx, param(req, "id"), b.decision, b.reason);
  }));
  router.get("/consents", authed(async (ctx, req) => service.listConsents(ctx, optionalId(req.query.player))));

  // ---------------- audit log ----------------
  router.get("/audit", authed(async (ctx, req) => {
    const before = typeof req.query.before === "string" && /^\d{1,15}$/.test(req.query.before) ? Number(req.query.before) : null;
    return service.listAudit(ctx, before, optionalId(req.query.target));
  }));
  router.get("/audit/verify", authed(async (ctx) => service.verifyAudit(ctx)));

  // ---------------- admin team ----------------
  router.get("/members", authed(async (ctx) => service.listMembers(ctx)));
  router.post("/members", authed(async (ctx, req) => {
    const b = schemas.member.parse(req.body);
    return service.upsertMember(ctx, b.userId, b.role as (typeof ADMIN_ROLES)[number], b.reason);
  }));
  router.post("/members/:id/remove", authed(async (ctx, req) => service.removeMember(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));
  router.post("/members/:id/reset-two-step", authed(async (ctx, req) =>
    service.resetMemberTwoStep(ctx, param(req, "id"), schemas.reason.parse(req.body).reason)));

  // ---------------- safety switches ----------------
  router.get("/controls", authed(async (ctx) => service.getFlagsAndCapacity(ctx)));
  router.post("/controls/flags/:key", authed(async (ctx, req) => {
    const flag = req.params.key;
    if (!(FLAG_KEYS as readonly string[]).includes(flag)) throw new AdminError("not_found");
    const b = schemas.flag.parse(req.body);
    return service.setFlag(ctx, flag as FlagKey, b.enabled, b.reason);
  }));
  router.post("/controls/capacity", authed(async (ctx, req) => {
    const b = schemas.capacity.parse(req.body);
    return service.setCapacity(ctx, { maxAccounts: b.maxAccounts, maxNewPerHour: b.maxNewPerHour }, b.reason);
  }));

  router.use((_req, res) => { res.status(404).json({ error: { code: "not_found" } }); });
  return router;
}

function fail(err: unknown, res: Response, next: NextFunction) {
  if (isAdminError(err)) {
    res.status(err.status).json(err.toJSON());
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: "invalid_request" } });
    return;
  }
  next(err);
}
