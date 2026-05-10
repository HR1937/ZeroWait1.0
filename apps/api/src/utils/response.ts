import { Request, Response } from "express";

/** Cast req.params[key] to string (Express types param as string|string[]) */
export const param = (req: Request, key: string): string => req.params[key] as string;

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  meta?: Record<string, unknown>;
}

export function ok<T>(res: Response, data: T, message?: string, meta?: Record<string, unknown>): Response {
  return res.status(200).json({ success: true, message, data, meta } as ApiResponse<T>);
}

export function created<T>(res: Response, data: T, message?: string): Response {
  return res.status(201).json({ success: true, message, data } as ApiResponse<T>);
}

export function noContent(res: Response): Response {
  return res.status(204).send();
}

export function badRequest(res: Response, error: string): Response {
  return res.status(400).json({ success: false, error } as ApiResponse);
}

export function unauthorized(res: Response, error = "Unauthorized"): Response {
  return res.status(401).json({ success: false, error } as ApiResponse);
}

export function forbidden(res: Response, error = "Forbidden"): Response {
  return res.status(403).json({ success: false, error } as ApiResponse);
}

export function notFound(res: Response, error = "Not found"): Response {
  return res.status(404).json({ success: false, error } as ApiResponse);
}

export function conflict(res: Response, error: string): Response {
  return res.status(409).json({ success: false, error } as ApiResponse);
}

export function serverError(res: Response, error = "Internal server error"): Response {
  return res.status(500).json({ success: false, error } as ApiResponse);
}
