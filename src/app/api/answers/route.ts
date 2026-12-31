import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QuestionType, YesNoChoice } from "@prisma/client";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { VISITOR_COOKIE_NAME } from "@/lib/config";

const submitAnswerSchema = z.object({
  sessionId: z.string().uuid().optional(),
  questionId: z.string().min(1).max(128),
  yesNoAnswer: z.enum(["YES", "NO"]).optional().nullable(),
  textAnswer: z.string().max(10000).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = submitAnswerSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid answer payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const cookieSessionId = req.cookies.get(VISITOR_COOKIE_NAME)?.value;
    const sessionId = cookieSessionId || parsed.data.sessionId;
    if (!sessionId) {
      return NextResponse.json(
        { error: "No active session found. Please refresh the page." },
        { status: 401 }
      );
    }

    // Security: if cookie is present, it must match the submitted sessionId
    if (
      cookieSessionId &&
      parsed.data.sessionId &&
      cookieSessionId !== parsed.data.sessionId
    ) {
      return NextResponse.json(
        { error: "Session mismatch." },
        { status: 403 }
      );
    }

    const [session, question, allActiveQuestions] = await Promise.all([
      prisma.session.findUnique({ where: { id: sessionId } }),
      prisma.question.findFirst({
        where: { id: parsed.data.questionId, isActive: true },
      }),
      prisma.question.findMany({
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: { id: true, order: true, type: true },
      }),
    ]);

    if (!session) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 }
      );
    }

    if (!question) {
      return NextResponse.json(
        { error: "Question not found or inactive." },
        { status: 404 }
      );
    }

    let yesNoValue: YesNoChoice | null = null;
    let textValue: string | null = null;

    if (question.type === QuestionType.YES_NO) {
      if (parsed.data.yesNoAnswer !== "YES" && parsed.data.yesNoAnswer !== "NO") {
        return NextResponse.json(
          { error: "Please select YES or NO." },
          { status: 400 }
        );
      }
      yesNoValue = parsed.data.yesNoAnswer as YesNoChoice;
      const optionalComment = parsed.data.textAnswer ?? "";
      textValue =
        optionalComment.trim().length > 0
          ? optionalComment.replace(/\r\n/g, "\n")
          : null;
    } else {
      // OPEN_ENDED: preserve line breaks, spacing inside paragraphs, and punctuation verbatim.
      const rawText = parsed.data.textAnswer ?? "";
      if (rawText.trim().length === 0) {
        return NextResponse.json(
          { error: "Please write something before submitting." },
          { status: 400 }
        );
      }
      textValue = rawText.replace(/\r\n/g, "\n");
      yesNoValue = null;
    }

    const result = await prisma.$transaction(async (tx) => {
      const answer = await tx.answer.upsert({
        where: {
          sessionId_questionId: {
            sessionId: session.id,
            questionId: question.id,
          },
        },
        update: {
          questionText: question.text,
          questionType: question.type,
          yesNoAnswer: yesNoValue,
          textAnswer: textValue,
          submittedAt: new Date(),
        },
        create: {
          sessionId: session.id,
          questionId: question.id,
          questionText: question.text,
          questionType: question.type,
          yesNoAnswer: yesNoValue,
          textAnswer: textValue,
        },
      });

      const answeredRows = await tx.answer.findMany({
        where: { sessionId: session.id },
        select: { questionId: true },
      });
      const answeredIds = new Set(answeredRows.map((a) => a.questionId));
      const answerableQuestions = allActiveQuestions.filter(
        (q) => q.type !== QuestionType.VIEW_ONLY
      );
      const allAnswered =
        answerableQuestions.length > 0 &&
        answerableQuestions.every((q) => answeredIds.has(q.id));

      const questionIdx = allActiveQuestions.findIndex(
        (q) => q.id === question.id
      );
      const nextIndex = Math.max(
        session.lastQuestionIndex,
        questionIdx >= 0 ? questionIdx + 1 : session.lastQuestionIndex
      );

      const updatedSession = await tx.session.update({
        where: { id: session.id },
        data: {
          lastQuestionIndex: Math.min(nextIndex, allActiveQuestions.length),
          isCompleted: allAnswered ? true : session.isCompleted,
          completedAt: allAnswered
            ? session.completedAt ?? new Date()
            : session.completedAt,
        },
      });

      return { answer, updatedSession };
    });

    return NextResponse.json({
      answer: {
        id: result.answer.id,
        sessionId: result.answer.sessionId,
        questionId: result.answer.questionId,
        questionText: result.answer.questionText,
        questionType: result.answer.questionType,
        yesNoAnswer: result.answer.yesNoAnswer,
        textAnswer: result.answer.textAnswer,
        submittedAt: result.answer.submittedAt.toISOString(),
      },
      session: {
        id: result.updatedSession.id,
        isCompleted: result.updatedSession.isCompleted,
        completedAt: result.updatedSession.completedAt?.toISOString() ?? null,
        lastQuestionIndex: result.updatedSession.lastQuestionIndex,
      },
    });
  } catch (err) {
    console.error("POST /api/answers error:", err);
    if (isDatabaseConnectionError(err)) {
      return NextResponse.json(
        { error: "Database is unreachable. Your answer could not be saved." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to save answer." },
      { status: 500 }
    );
  }
}
