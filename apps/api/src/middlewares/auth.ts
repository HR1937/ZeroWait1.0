import { Request, Response, NextFunction } from "express";
import { verifyAccessToken, JwtPayload } from "../utils/jwt";
import { unauthorized, forbidden } from "../utils/response";
import { Role } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    unauthorized(res, "Access token required");
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    unauthorized(res, "Invalid or expired access token");
  }
}

export function authorize(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      unauthorized(res);
      return;
    }
    if (!roles.includes(req.user.role)) {
      forbidden(res, `Required role: ${roles.join(" or ")}`);
      return;
    }
    next();
  };
}

export function requireHospital(req: Request, res: Response, next: NextFunction): void {
  if (!req.user?.hospitalId) {
    forbidden(res, "Hospital context required");
    return;
  }
  next();
}
