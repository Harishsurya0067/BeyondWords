import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";

const IMAGE_MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

export async function GET() {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rows = await prisma.customPhoto.findMany({
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, caption: true },
    });

    const photos = rows.map((p) => ({
      id: p.id,
      name: p.name,
      caption: p.caption,
      url: `/api/photos/${encodeURIComponent(p.name)}`,
    }));

    return NextResponse.json({ photos });
  } catch (err) {
    console.error("GET /api/admin/photos error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to load photos." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get("file");
    const rawCaption = formData.get("caption");
    const caption =
      typeof rawCaption === "string" && rawCaption.trim().length > 0
        ? rawCaption.trim().slice(0, 300)
        : null;

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No photo file uploaded." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Photo must be between 1 byte and 10 MB." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    const mimeType = IMAGE_MIME_MAP[ext];
    if (!mimeType) {
      return NextResponse.json(
        { error: "Unsupported format. Use JPG, PNG, WEBP, or GIF." },
        { status: 400 }
      );
    }

    const base =
      path
        .basename(file.name, ext)
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "photo";
    const finalName = `${base}-${Date.now().toString().slice(-5)}${ext}`;

    const maxRow = await prisma.customPhoto.aggregate({ _max: { order: true } });
    const nextOrder = (maxRow._max.order ?? 0) + 1;

    const buf = Buffer.from(await file.arrayBuffer());
    const created = await prisma.customPhoto.create({
      data: {
        name: finalName,
        caption,
        mimeType,
        data: buf,
        order: nextOrder,
      },
      select: { id: true, name: true, caption: true },
    });

    return NextResponse.json(
      {
        photo: {
          id: created.id,
          name: created.name,
          caption: created.caption,
          url: `/api/photos/${encodeURIComponent(created.name)}`,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/admin/photos error:", err);
    return NextResponse.json({ error: "Failed to upload photo." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Photo id is required." }, { status: 400 });
    }

    await prisma.customPhoto.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/photos error:", err);
    return NextResponse.json({ error: "Failed to delete photo." }, { status: 500 });
  }
}
