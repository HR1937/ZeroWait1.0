import { Request, Response } from "express";
import * as authService from "./auth.service";
import { ok, created, badRequest, unauthorized, serverError } from "../../utils/response";

export async function googleLogin(req: Request, res: Response) {
  try {
    const { idToken } = req.body;
    if (!idToken) return badRequest(res, "idToken required");
    const result = await authService.googleLogin(idToken);
    setRefreshCookie(res, result.tokens.refreshToken);
    return ok(res, { accessToken: result.tokens.accessToken, user: result.user }, "Login successful");
  } catch (err: unknown) {
    return unauthorized(res, (err as Error).message);
  }
}

export async function staffLogin(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    if (!email || !password) return badRequest(res, "Email and password required");
    const result = await authService.staffLogin(email, password);
    setRefreshCookie(res, result.tokens.refreshToken);
    return ok(res, { accessToken: result.tokens.accessToken, user: result.user }, "Login successful");
  } catch (err: unknown) {
    return unauthorized(res, (err as Error).message);
  }
}

export async function refresh(req: Request, res: Response) {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) return unauthorized(res, "Refresh token missing");
    const tokens = await authService.refreshSession(token);
    setRefreshCookie(res, tokens.refreshToken);
    return ok(res, { accessToken: tokens.accessToken });
  } catch {
    res.clearCookie("refreshToken");
    return unauthorized(res, "Session expired. Please login again.");
  }
}

export async function logout(req: Request, res: Response) {
  try {
    const token = req.cookies?.refreshToken;
    if (token) await authService.logout(token);
    res.clearCookie("refreshToken");
    return ok(res, null, "Logged out successfully");
  } catch {
    return serverError(res);
  }
}

function setRefreshCookie(res: Response, token: string) {
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 180 * 24 * 60 * 60 * 1000, // 180 days
  });
}
