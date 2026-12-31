import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { QuestionType } from "@prisma/client";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";

const createQuestionSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  type: z.enum(["YES_NO", "OPEN_ENDED", "VIEW_ONLY"]),
  order: z.number().int().min(1).max(999).optional(),
  isActive: z.boolean().optional(),
});

const patchQuestionSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1).max(1000).optional(),
  type: z.enum(["YES_NO", "OPEN_ENDED", "VIEW_ONLY"]).optional(),
  isActive: z.boolean().optional(),
  order: z.number().int().min(1).max(999).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => null);
    const parsed = createQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid question.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const maxRow = await prisma.question.aggregate({ _max: { order: true } });
    const nextOrder = parsed.data.order ?? (maxRow._max.order ?? 0) + 1;
    const slug = `custom-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const created = await prisma.question.create({
      data: {
        order: nextOrder,
        slug,
        text: parsed.data.text,
        type: parsed.data.type as QuestionType,
        isActive: parsed.data.isActive ?? true,
      },
    });

    return NextResponse.json({ question: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/questions error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to create question." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => null);
    const parsed = patchQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid question update.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const updated = await prisma.question.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.text !== undefined ? { text: parsed.data.text } : {}),
        ...(parsed.data.type !== undefined ? { type: parsed.data.type as QuestionType } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(parsed.data.order !== undefined ? { order: parsed.data.order } : {}),
      },
    });

    return NextResponse.json({ question: updated });
  } catch (err) {
    console.error("PATCH /api/admin/questions error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to update question." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Missing question id." }, { status: 400 });
    }

    const answerCount = await prisma.answer.count({
      where: { questionId: id },
    });

    if (answerCount > 0) {
      return NextResponse.json(
        {
          error:
            "This question already has submitted answers. Set it to Hidden instead so response history is preserved.",
        },
        { status: 409 }
      );
    }

    await prisma.question.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/questions error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to delete question." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}
