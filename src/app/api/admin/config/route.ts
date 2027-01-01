import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { mapAccessWindowRows, mapConfigRows } from "@/lib/config";

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateConfigSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    message: z.string().min(1).max(5000).optional(),
    signature: z.string().trim().min(1).max(250).optional(),
    accessWindow: z
      .object({
        enabled: z.boolean(),
        openTime: z.string().regex(HHMM_RE),
        closeTime: z.string().regex(HHMM_RE),
        desktopOnly: z.boolean().optional(),
      })
      .optional(),
  })
  .refine(
    (d) =>
      d.accessWindow !== undefined ||
      (d.title !== undefined && d.message !== undefined && d.signature !== undefined),
    { message: "Provide closing message fields or accessWindow timing." }
  );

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
            in: [
              "closing_title",
              "closing_message",
              "closing_signature",
              "access_window_enabled",
              "access_open_time",
              "access_close_time",
              "access_desktop_only",
            ],
          },
        },
      }),
      prisma.question.findMany({
        orderBy: { order: "asc" },
      }),
    ]);

    return NextResponse.json({
      closing: mapConfigRows(configRows),
      accessWindow: mapAccessWindowRows(configRows),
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
        { error: "Invalid configuration fields.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const ops = [];

    if (
      parsed.data.title !== undefined &&
      parsed.data.message !== undefined &&
      parsed.data.signature !== undefined
    ) {
      const normalizedMsg = parsed.data.message.replace(/\r\n/g, "\n");
      ops.push(
        prisma.appConfig.upsert({
          where: { key: "closing_title" },
          update: { value: parsed.data.title },
          create: { key: "closing_title", value: parsed.data.title },
        }),
        prisma.appConfig.upsert({
          where: { key: "closing_message" },
          update: { value: normalizedMsg },
          create: { key: "closing_message", value: normalizedMsg },
        }),
        prisma.appConfig.upsert({
          where: { key: "closing_signature" },
          update: { value: parsed.data.signature },
          create: { key: "closing_signature", value: parsed.data.signature },
        })
      );
    }

    if (parsed.data.accessWindow) {
      const { enabled, openTime, closeTime, desktopOnly } = parsed.data.accessWindow;
      ops.push(
        prisma.appConfig.upsert({
          where: { key: "access_window_enabled" },
          update: { value: String(enabled) },
          create: { key: "access_window_enabled", value: String(enabled) },
        }),
        prisma.appConfig.upsert({
          where: { key: "access_open_time" },
          update: { value: openTime },
          create: { key: "access_open_time", value: openTime },
        }),
        prisma.appConfig.upsert({
          where: { key: "access_close_time" },
          update: { value: closeTime },
          create: { key: "access_close_time", value: closeTime },
        })
      );
      if (desktopOnly !== undefined) {
        ops.push(
          prisma.appConfig.upsert({
            where: { key: "access_desktop_only" },
            update: { value: String(desktopOnly) },
            create: { key: "access_desktop_only", value: String(desktopOnly) },
          })
        );
      }
    }

    await prisma.$transaction(ops);

    const updatedRows = await prisma.appConfig.findMany({
      where: {
        key: {
          in: [
            "closing_title",
            "closing_message",
            "closing_signature",
            "access_window_enabled",
            "access_open_time",
            "access_close_time",
          ],
        },
      },
    });

    return NextResponse.json({
      closing: mapConfigRows(updatedRows),
      accessWindow: mapAccessWindowRows(updatedRows),
    });
  } catch (err) {
    console.error("PUT /api/admin/config error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to save configuration." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
