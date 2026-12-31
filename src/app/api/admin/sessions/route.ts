import { NextRequest, NextResponse } from "next/server";
import { Prisma, QuestionType } from "@prisma/client";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const search = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const statusFilter = req.nextUrl.searchParams.get("status") ?? "all";
    const typeFilter = req.nextUrl.searchParams.get("type") ?? "all";

    const where: Prisma.SessionWhereInput = {};
    if (statusFilter === "completed") where.isCompleted = true;
    if (statusFilter === "incomplete") where.isCompleted = false;

    const validType =
      typeFilter === "YES_NO" || typeFilter === "OPEN_ENDED"
        ? (typeFilter as QuestionType)
        : null;

    if (search || validType) {
      const answerMatch: Prisma.AnswerWhereInput = {};
      if (validType) answerMatch.questionType = validType;
      if (search) {
        answerMatch.OR = [
          { questionText: { contains: search, mode: "insensitive" } },
          { textAnswer: { contains: search, mode: "insensitive" } },
        ];
      }

      if (search) {
        where.OR = [
          { id: { contains: search, mode: "insensitive" } },
          { answers: { some: answerMatch } },
        ];
      } else if (validType) {
        where.answers = { some: answerMatch };
      }
    }

    const [
      totalSessions,
      completedSessions,
      totalAnswers,
      yesCount,
      noCount,
      openEndedCount,
      sessions,
    ] = await Promise.all([
      prisma.session.count(),
      prisma.session.count({ where: { isCompleted: true } }),
      prisma.answer.count(),
      prisma.answer.count({ where: { yesNoAnswer: "YES" } }),
      prisma.answer.count({ where: { yesNoAnswer: "NO" } }),
      prisma.answer.count({ where: { questionType: "OPEN_ENDED" } }),
      prisma.session.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          answers: {
            where: validType ? { questionType: validType } : undefined,
            orderBy: { submittedAt: "asc" },
          },
          _count: {
            select: { answers: true },
          },
        },
        take: 250,
      }),
    ]);

    return NextResponse.json({
      stats: {
        totalSessions,
        completedSessions,
        incompleteSessions: totalSessions - completedSessions,
        totalAnswers,
        yesCount,
        noCount,
        openEndedCount,
      },
      sessions: sessions.map((s) => ({
        id: s.id,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        completedAt: s.completedAt?.toISOString() ?? null,
        isCompleted: s.isCompleted,
        lastQuestionIndex: s.lastQuestionIndex,
        userAgent: s.userAgent,
        answerCount: s._count.answers,
        answers: s.answers.map((a) => ({
          id: a.id,
          sessionId: a.sessionId,
          questionId: a.questionId,
          questionText: a.questionText,
          questionType: a.questionType,
          yesNoAnswer: a.yesNoAnswer,
          textAnswer: a.textAnswer,
          submittedAt: a.submittedAt.toISOString(),
        })),
      })),
    });
  } catch (err) {
    console.error("GET /api/admin/sessions error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to load sessions." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
