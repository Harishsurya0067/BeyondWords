import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { mapConfigRows } from "@/lib/config";

const updateConfigSchema = z.object({
  title: z.string().trim().min(1).max(200),
  message: z.string().min(1).max(5000),
  signature: z.string().trim().min(1).max(250),
});

export async function GET() {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [configRows, questions] = await Promise.all([
      prisma.appConfig.findMany({
        where: {
          key: {
            in: ["closing_title", "closing_message", "closing_signature"],
          },
        },
      }),
      prisma.question.findMany({
        orderBy: { order: "asc" },
      }),
    ]);

    return NextResponse.json({
      closing: mapConfigRows(configRows),
      questions,
    });
  } catch (err) {
    console.error("GET /api/admin/config error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to load configuration." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = updateConfigSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid closing message fields.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.appConfig.upsert({
        where: { key: "closing_title" },
        update: { value: parsed.data.title },
        create: { key: "closing_title", value: parsed.data.title },
      }),
      prisma.appConfig.upsert({
        where: { key: "closing_message" },
        update: { value: parsed.data.message.replace(/\r\n/g, "\n") },
        create: {
          key: "closing_message",
          value: parsed.data.message.replace(/\r\n/g, "\n"),
        },
      }),
      prisma.appConfig.upsert({
        where: { key: "closing_signature" },
        update: { value: parsed.data.signature },
        create: { key: "closing_signature", value: parsed.data.signature },
      }),
    ]);

    return NextResponse.json({ closing: parsed.data });
  } catch (err) {
    console.error("PUT /api/admin/config error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to save configuration." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
