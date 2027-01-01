import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { code?: string; name?: string; message?: string };
  if (
    anyErr.code === "P1000" ||
    anyErr.code === "P1001" ||
    anyErr.code === "P1002" ||
    anyErr.code === "P1003" ||
    anyErr.code === "P1010" ||
    anyErr.code === "P1011" ||
    anyErr.code === "P1017" ||
    anyErr.code === "P2021" ||
    anyErr.name === "PrismaClientInitializationError"
  ) {
    return true;
  }
  const msg = anyErr.message ?? "";
  return (
    msg.includes("Can't reach database server") ||
    msg.includes("DATABASE_URL") ||
    msg.includes("does not exist in the current database") ||
    msg.includes("ECONNREFUSED")
  );
}

/**
 * Retries transient Neon serverless Postgres cold-wake or pooled socket errors (e.g. P1001 / P1017).
 */
export async function withDbRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const code = (err as { code?: string })?.code;
      const msg = (err as { message?: string })?.message ?? "";
      const isTransient =
        code === "P1001" ||
        code === "P1002" ||
        code === "P1017" ||
        msg.includes("Can't reach database server") ||
        msg.includes("Connection terminated");
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}
