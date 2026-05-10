import { Router, Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { createTokenPair } from "../../utils/jwt";
import { Role } from "@prisma/client";
import * as ctrl from "./auth.controller";
import { authenticate, authorize } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { z } from "zod";
import { createStaffUser } from "./auth.service";
import { created, badRequest, ok, serverError } from "../../utils/response";

const router = Router();
const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL);

// ── GOOGLE OAUTH FLOW ─────────────────────────────────────────────────────────
router.get("/google", (_req: Request, res: Response) => {
  const url = googleClient.generateAuthUrl({
    access_type: "offline",
    scope: ["profile", "email"],
    prompt: "select_account",
  });
  res.redirect(url);
});

router.get("/google/callback", async (req: Request, res: Response) => {
  const code = req.query.code as string;
  if (!code) { res.redirect(`${env.FRONTEND_URL}/login?error=missing_code`); return; }

  try {
    const { tokens: googleTokens } = await googleClient.getToken(code);
    googleClient.setCredentials(googleTokens);

    const ticket = await googleClient.verifyIdToken({
      idToken: googleTokens.id_token!,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email) throw new Error("No email from Google");

    const { email, name, sub: googleId } = payload;

    // Upsert user
    let auth = await prisma.userAuth.findUnique({ where: { googleId }, include: { user: true } });
    if (!auth) {
      auth = await prisma.userAuth.findUnique({ where: { email }, include: { user: true } });
      if (auth) {
        await prisma.userAuth.update({ where: { email }, data: { googleId } });
      } else {
        const user = await prisma.user.create({
          data: {
            name: name ?? email,
            role: Role.PATIENT,
            auth: { create: { email, googleId } },
            patient: { create: {} },
          },
          include: { auth: true },
        });
        auth = await prisma.userAuth.findUnique({ where: { id: user.auth!.id }, include: { user: true } });
      }
    }

    const user = auth!.user;
    const tokenPair = await createTokenPair({ userId: user.id, role: user.role, hospitalId: user.hospitalId ?? undefined });

    // Set refresh token cookie and redirect with access token
    res.cookie("refreshToken", tokenPair.refreshToken, {
      httpOnly: true, secure: env.NODE_ENV === "production",
      sameSite: "lax", maxAge: 180 * 24 * 60 * 60 * 1000,
    });

    // Redirect to frontend callback page with data in query (for SPA to pick up)
    const redirectData = encodeURIComponent(JSON.stringify({
      accessToken: tokenPair.accessToken,
      user: { id: user.id, name: user.name, role: user.role, hospitalId: user.hospitalId },
    }));
    res.redirect(`${env.FRONTEND_URL}/auth/callback?data=${redirectData}`);
  } catch (err) {
    console.error("OAuth callback error:", err);
    res.redirect(`${env.FRONTEND_URL}/login?error=auth_failed`);
  }
});

// ── OTHER AUTH ROUTES ─────────────────────────────────────────────────────────
router.post("/google/verify", ctrl.googleLogin);
router.post("/login", ctrl.staffLogin);
router.post("/refresh", ctrl.refresh);
router.post("/logout", ctrl.logout);

// Patient walk-in creation (no auth — receptionist creates for walk-in)
router.post("/patient-walkin",
  validate(z.object({ name: z.string().min(2), phone: z.string().optional() })),
  async (req: Request, res: Response) => {
    try {
      // Create or find patient by phone
      let user = req.body.phone
        ? await prisma.user.findFirst({ where: { phone: req.body.phone, role: Role.PATIENT } })
        : null;

      if (!user) {
        user = await prisma.user.create({
          data: {
            name: req.body.name,
            phone: req.body.phone,
            role: Role.PATIENT,
            patient: { create: {} },
          },
        });
      }

      const patient = await prisma.patient.findUnique({ where: { userId: user.id } });
      created(res, { id: patient?.id ?? user.id, name: user.name }, "Walk-in patient ready");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Admin: create staff accounts
router.post(
  "/create-staff",
  authenticate, authorize(Role.ADMIN),
  validate(z.object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().min(2),
    role: z.enum([Role.RECEPTIONIST, Role.DOCTOR, Role.OWNER]),
    hospitalId: z.string().cuid(),
    phone: z.string().optional(),
  })),
  async (req: Request, res: Response) => {
    try {
      const user = await createStaffUser(req.body);
      created(res, user, "Staff account created");
    } catch (err: unknown) { badRequest(res, (err as Error).message); }
  }
);

// Me endpoint
router.get("/me", authenticate, (req: Request, res: Response) => {
  ok(res, req.user);
});

export default router;
