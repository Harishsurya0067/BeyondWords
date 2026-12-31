import { NextResponse } from "next/server";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { neutralizeCsvCell } from "@/lib/config";

export async function GET() {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sessions = await prisma.session.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        answers: {
          orderBy: { submittedAt: "asc" },
        },
      },
    });

    const header = [
      "session_id",
      "session_status",
      "session_started_at",
      "session_completed_at",
      "question_id",
      "question_type",
      "question_text",
      "yes_no_answer",
      "written_response",
      "answer_submitted_at",
    ]
      .map(neutralizeCsvCell)
      .join(",");

    const lines: string[] = [header];

    for (const s of sessions) {
      if (s.answers.length === 0) {
        lines.push(
          [
            s.id,
            s.isCompleted ? "COMPLETED" : "INCOMPLETE",
            s.createdAt.toISOString(),
            s.completedAt?.toISOString() ?? "",
            "",
            "",
            "",
            "",
            "",
            "",
          ]
            .map(neutralizeCsvCell)
            .join(",")
        );
        continue;
      }

      for (const a of s.answers) {
        lines.push(
          [
            s.id,
            s.isCompleted ? "COMPLETED" : "INCOMPLETE",
            s.createdAt.toISOString(),
            s.completedAt?.toISOString() ?? "",
            a.questionId,
            a.questionType,
            a.questionText,
            a.yesNoAnswer ?? "",
            a.textAnswer ?? "",
            a.submittedAt.toISOString(),
          ]
            .map(neutralizeCsvCell)
            .join(",")
        );
      }
    }

    // UTF-8 BOM so Excel preserves Tamil/Unicode & multiline paragraphs cleanly
    const csv = "\uFEFF" + lines.join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="apology-responses-${stamp}.csv"`,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (err) {
    console.error("GET /api/admin/export error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to export CSV." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
