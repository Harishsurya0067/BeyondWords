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
