import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import { Role } from "@prisma/client";

export interface JwtPayload {
  userId: string;
  role: Role;
  hospitalId?: string;
}

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as jwt.SignOptions["expiresIn"],
  });
}

export function signRefreshToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
}

export async function rotateRefreshToken(
  oldToken: string,
  payload: JwtPayload
): Promise<{ accessToken: string; refreshToken: string }> {
  await prisma.refreshToken.deleteMany({ where: { token: oldToken } });

  const newRefresh = signRefreshToken(payload);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 180);

  await prisma.refreshToken.create({
    data: {
      userId: payload.userId,
      token: newRefresh,
      expiresAt,
    },
  });

  return {
    accessToken: signAccessToken(payload),
    refreshToken: newRefresh,
  };
}

export async function createTokenPair(
  payload: JwtPayload
): Promise<{ accessToken: string; refreshToken: string }> {
  const refreshToken = signRefreshToken(payload);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 180);

  await prisma.refreshToken.create({
    data: {
      userId: payload.userId,
      token: refreshToken,
      expiresAt,
    },
  });

  return {
    accessToken: signAccessToken(payload),
    refreshToken,
  };
}

export async function revokeRefreshToken(token: string): Promise<void> {
  await prisma.refreshToken.deleteMany({ where: { token } });
}
