import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  console.error(`[Error] ${req.method} ${req.path}:`, err.message);

  if (env.NODE_ENV === "development") {
    console.error(err.stack);
  }

  const status = (err as NodeJS.ErrnoException & { status?: number }).status ?? 500;
  const message = env.NODE_ENV === "production" && status === 500
    ? "Something went wrong. Please try again."
    : err.message;

  res.status(status).json({ success: false, error: message });
}
