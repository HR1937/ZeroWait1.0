import { prisma } from "../../config/prisma";
import { createTokenPair, verifyRefreshToken, rotateRefreshToken, revokeRefreshToken } from "../../utils/jwt";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../config/env";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);

// ── PATIENT: Google OAuth ─────────────────────────────────────────────────────

export async function googleLogin(idToken: string) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload?.email) throw new Error("Invalid Google token");

  const { email, name, sub: googleId } = payload;

  // Upsert user
  let auth = await prisma.userAuth.findUnique({ where: { googleId }, include: { user: true } });

  if (!auth) {
    // Check if email exists (edge: previously registered with password)
    auth = await prisma.userAuth.findUnique({ where: { email }, include: { user: true } });
    if (auth) {
      await prisma.userAuth.update({ where: { email }, data: { googleId } });
    } else {
      // New patient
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
  const tokens = await createTokenPair({ userId: user.id, role: user.role });
  return { tokens, user: { id: user.id, name: user.name, role: user.role } };
}

// ── STAFF: Email + Password ───────────────────────────────────────────────────

export async function staffLogin(email: string, password: string) {
  const auth = await prisma.userAuth.findUnique({
    where: { email },
    include: { user: true },
  });

  if (!auth?.passwordHash) throw new Error("Invalid credentials");

  const valid = await bcrypt.compare(password, auth.passwordHash);
  if (!valid) throw new Error("Invalid credentials");

  const user = auth.user;
  if (!user.isActive) throw new Error("Account is deactivated");
  if (user.role === Role.PATIENT) throw new Error("Use Google login for patient accounts");

  const tokens = await createTokenPair({
    userId: user.id,
    role: user.role,
    hospitalId: user.hospitalId ?? undefined,
  });

  return {
    tokens,
    user: { id: user.id, name: user.name, role: user.role, hospitalId: user.hospitalId },
  };
}

// ── REFRESH TOKEN ─────────────────────────────────────────────────────────────

export async function refreshSession(refreshToken: string) {
  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
  if (!stored || stored.expiresAt < new Date()) {
    throw new Error("Refresh token invalid or expired");
  }

  const payload = verifyRefreshToken(refreshToken);
  return rotateRefreshToken(refreshToken, {
    userId: payload.userId,
    role: payload.role,
    hospitalId: payload.hospitalId,
  });
}

// ── LOGOUT ────────────────────────────────────────────────────────────────────

export async function logout(refreshToken: string) {
  await revokeRefreshToken(refreshToken);
}

// ── CREATE STAFF (Admin only) ─────────────────────────────────────────────────

export async function createStaffUser(data: {
  email: string;
  password: string;
  name: string;
  role: Role;
  hospitalId: string;
  phone?: string;
}) {
  const existing = await prisma.userAuth.findUnique({ where: { email: data.email } });
  if (existing) throw new Error("Email already in use");

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      role: data.role,
      hospitalId: data.hospitalId,
      phone: data.phone,
      auth: { create: { email: data.email, passwordHash } },
    },
    select: { id: true, name: true, role: true, hospitalId: true },
  });

  return user;
}
