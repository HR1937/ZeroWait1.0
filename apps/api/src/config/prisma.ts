import { PrismaClient } from "@prisma/client";
import { env } from "./env";

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma =
  global.__prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["query", "warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}

export async function connectDB() {
  try {
    await prisma.$connect();
    console.log("✅  PostgreSQL connected via Prisma");
  } catch (err) {
    console.error("❌  Database connection failed:", err);
    process.exit(1);
  }
}
