import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import {
  attachAdminCookie,
  createAdminSession,
  verifyPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(256),
});

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email and password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const admin = await prisma.adminUser.findUnique({ where: { email } });

    if (!admin || !verifyPassword(parsed.data.password, admin.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const { rawToken, expiresAt } = await createAdminSession(admin.id);
    const res = NextResponse.json({
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
      },
    });
    attachAdminCookie(res, rawToken, expiresAt, req);
    return res;
  } catch (err) {
    console.error("POST /api/admin/login error:", err);
    if (isDatabaseConnectionError(err)) {
      return NextResponse.json(
        {
          error:
            "Database is unreachable. Start PostgreSQL, run prisma db push and prisma db seed.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}
