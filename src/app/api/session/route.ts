import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { prisma, isDatabaseConnectionError, withDbRetry } from "@/lib/prisma";
import { mapConfigRows, VISITOR_COOKIE_NAME } from "@/lib/config";
import { shouldUseSecureCookie } from "@/lib/auth";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days

function attachVisitorCookie(res: NextResponse, sessionId: string, req: Request) {
  res.cookies.set(VISITOR_COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export async function GET(req: NextRequest) {
  try {
    const existingCookieId = req.cookies.get(VISITOR_COOKIE_NAME)?.value;
    const isUuid =
      typeof existingCookieId === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        existingCookieId
      );

    let session = isUuid
      ? await withDbRetry(() =>
          prisma.session.findUnique({
            where: { id: existingCookieId },
            include: {
              answers: {
                orderBy: { submittedAt: "asc" },
              },
            },
          })
        )
      : null;

    let createdNew = false;
    if (!session) {
      const newId = crypto.randomUUID();
      session = await withDbRetry(() =>
        prisma.session.create({
          data: {
            id: newId,
            userAgent: req.headers.get("user-agent")?.slice(0, 512) ?? null,
          },
          include: {
            answers: {
              orderBy: { submittedAt: "asc" },
            },
          },
        })
      );
      createdNew = true;
    }

    const [questions, configRows, photoRows] = await withDbRetry(() =>
      Promise.all([
        prisma.question.findMany({
          where: { isActive: true },
          orderBy: { order: "asc" },
          select: {
            id: true,
            order: true,
            slug: true,
            text: true,
            type: true,
          },
        }),
        prisma.appConfig.findMany({
          where: {
            key: {
              in: ["closing_title", "closing_message", "closing_signature", "music_stage_map"],
            },
          },
        }),
        prisma.customPhoto.findMany({
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          select: { id: true, name: true, caption: true },
        }),
      ])
    );

    const musicMapRow = configRows.find((r) => r.key === "music_stage_map");
    let musicMap: Record<string, string> | undefined;
    if (musicMapRow?.value) {
      try {
        musicMap = JSON.parse(musicMapRow.value) as Record<string, string>;
      } catch {
        musicMap = undefined;
      }
    }

    const res = NextResponse.json({
      session: {
        id: session.id,
        isCompleted: session.isCompleted,
        completedAt: session.completedAt?.toISOString() ?? null,
        createdAt: session.createdAt.toISOString(),
        lastQuestionIndex: session.lastQuestionIndex,
      },
      questions,
      answers: session.answers.map((a) => ({
        id: a.id,
        sessionId: a.sessionId,
        questionId: a.questionId,
        questionText: a.questionText,
        questionType: a.questionType,
        yesNoAnswer: a.yesNoAnswer,
        textAnswer: a.textAnswer,
        submittedAt: a.submittedAt.toISOString(),
      })),
      closing: mapConfigRows(configRows),
      musicMap,
      photos: photoRows.map((p) => ({
        id: p.id,
        name: p.name,
        caption: p.caption,
        url: `/api/photos/${encodeURIComponent(p.name)}`,
      })),
      restored: !createdNew,
    });

    attachVisitorCookie(res, session.id, req);
    return res;
  } catch (err) {
    console.error("GET /api/session error:", err);
    if (isDatabaseConnectionError(err)) {
      return NextResponse.json(
        {
          error:
            "Database is unreachable. Ensure PostgreSQL is running, DATABASE_URL is configured, and Prisma migrations/seed have been applied.",
          code: "DB_UNAVAILABLE",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to load session." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // Explicit endpoint if a visitor wants to start a fresh visit while keeping previous records intact in DB
    const newId = crypto.randomUUID();
    const [session, questions, configRows, photoRows] = await withDbRetry(async () => {
      const created = await prisma.session.create({
        data: {
          id: newId,
          userAgent: req.headers.get("user-agent")?.slice(0, 512) ?? null,
        },
      });
      const [qs, cfgs, phs] = await Promise.all([
        prisma.question.findMany({
          where: { isActive: true },
          orderBy: { order: "asc" },
          select: { id: true, order: true, slug: true, text: true, type: true },
        }),
        prisma.appConfig.findMany({
          where: {
            key: {
              in: ["closing_title", "closing_message", "closing_signature", "music_stage_map"],
            },
          },
        }),
        prisma.customPhoto.findMany({
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          select: { id: true, name: true, caption: true },
        }),
      ]);
      return [created, qs, cfgs, phs] as const;
    });

    const musicMapRow = configRows.find((r) => r.key === "music_stage_map");
    let musicMap: Record<string, string> | undefined;
    if (musicMapRow?.value) {
      try {
        musicMap = JSON.parse(musicMapRow.value) as Record<string, string>;
      } catch {
        musicMap = undefined;
      }
    }

    const res = NextResponse.json(
      {
        session: {
          id: session.id,
          isCompleted: false,
          completedAt: null,
          createdAt: session.createdAt.toISOString(),
          lastQuestionIndex: 0,
        },
        questions,
        answers: [],
        closing: mapConfigRows(configRows),
        musicMap,
        photos: photoRows.map((p) => ({
          id: p.id,
          name: p.name,
          caption: p.caption,
          url: `/api/photos/${encodeURIComponent(p.name)}`,
        })),
      },
      { status: 201 }
    );

    attachVisitorCookie(res, session.id, req);
    return res;
  } catch (err) {
    console.error("POST /api/session error:", err);
    return NextResponse.json(
      { error: "Database is unreachable. Unable to create session." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
