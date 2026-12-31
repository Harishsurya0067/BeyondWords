import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { clearAdminCookie, getAuthenticatedAdmin } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (auth) {
      await prisma.adminSession
        .delete({ where: { id: auth.sessionId } })
        .catch(() => {});
    }
  } catch {
    // Still clear cookie even if DB cleanup fails
  }
  const res = NextResponse.json({ ok: true });
  clearAdminCookie(res, req);
  return res;
}
