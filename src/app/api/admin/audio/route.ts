import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { prisma, isDatabaseConnectionError } from "@/lib/prisma";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { MUSIC_TRACKS, type MusicStage, type MusicStageMap } from "@/lib/audio/audioConfig";

const BUILTIN_MUSIC_DIR = path.resolve(process.cwd(), "public", "audio", "music");
const MIME_MAP: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
};
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MUSIC_MAP_KEY = "music_stage_map";

const stageMapSchema = z.record(
  z.enum([
    "intro_ambient",
    "new_year_formation",
    "sorry_animation",
    "panda_transformation",
    "panda_appearance",
    "questions",
    "questions_after_23",
    "final_surprise",
  ]),
  z.string().min(1).max(300)
);

async function listAvailableSongs() {
  const songs: Array<{ name: string; url: string; source: "custom" | "builtin" }> = [];

  try {
    const dbSongs = await prisma.customSong.findMany({
      orderBy: { createdAt: "desc" },
      select: { name: true },
    });
    for (const s of dbSongs) {
      songs.push({
        name: s.name,
        url: `/api/audio/custom/${encodeURIComponent(s.name)}`,
        source: "custom",
      });
    }
  } catch {
    // ignore
  }

  try {
    const builtinFiles = await fs.readdir(BUILTIN_MUSIC_DIR);
    for (const file of builtinFiles.sort()) {
      const ext = path.extname(file).toLowerCase();
      if (MIME_MAP[ext]) {
        songs.push({
          name: file,
          url: `/audio/music/${encodeURIComponent(file)}`,
          source: "builtin",
        });
      }
    }
  } catch {
    // ignore
  }

  return songs;
}

export async function GET() {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const [songs, row] = await Promise.all([
      listAvailableSongs(),
      prisma.appConfig.findUnique({ where: { key: MUSIC_MAP_KEY } }),
    ]);

    let musicMap: MusicStageMap = {};
    if (row?.value) {
      try {
        musicMap = JSON.parse(row.value) as MusicStageMap;
      } catch {
        musicMap = {};
      }
    }

    const fullMap: Record<MusicStage, string> = {
      intro_ambient: musicMap.intro_ambient || MUSIC_TRACKS.intro_ambient.src,
      new_year_formation: musicMap.new_year_formation || MUSIC_TRACKS.new_year_formation.src,
      sorry_animation: musicMap.sorry_animation || MUSIC_TRACKS.sorry_animation.src,
      panda_transformation: musicMap.panda_transformation || MUSIC_TRACKS.panda_transformation.src,
      panda_appearance: musicMap.panda_appearance || MUSIC_TRACKS.panda_appearance.src,
      questions: musicMap.questions || MUSIC_TRACKS.questions.src,
      questions_after_23:
        musicMap.questions_after_23 ||
        musicMap.questions ||
        MUSIC_TRACKS.questions_after_23.src,
      final_surprise: musicMap.final_surprise || MUSIC_TRACKS.final_surprise.src,
    };

    return NextResponse.json({ songs, musicMap: fullMap });
  } catch (err) {
    console.error("GET /api/admin/audio error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to load audio settings." },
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
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No audio file uploaded." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File must be between 1 byte and 25 MB." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase();
    const mimeType = MIME_MAP[ext];
    if (!mimeType) {
      return NextResponse.json(
        { error: "Unsupported format. Use MP3, WAV, M4A, OGG, AAC, FLAC, or WEBM." },
        { status: 400 }
      );
    }

    const base =
      path
        .basename(file.name, ext)
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || "song";
    const finalName = `${base}-${Date.now().toString().slice(-5)}${ext}`;

    const buf = Buffer.from(await file.arrayBuffer());
    await prisma.customSong.create({
      data: {
        name: finalName,
        mimeType,
        data: buf,
      },
    });

    return NextResponse.json(
      {
        song: {
          name: finalName,
          url: `/api/audio/custom/${encodeURIComponent(finalName)}`,
          source: "custom",
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/admin/audio error:", err);
    return NextResponse.json({ error: "Failed to upload song." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => null);
    const parsed = stageMapSchema.safeParse(body?.musicMap);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid music stage map." }, { status: 400 });
    }

    for (const url of Object.values(parsed.data)) {
      if (
        !url.startsWith("/audio/music/") &&
        !url.startsWith("/api/audio/custom/")
      ) {
        return NextResponse.json({ error: "Invalid audio path." }, { status: 400 });
      }
    }

    await prisma.appConfig.upsert({
      where: { key: MUSIC_MAP_KEY },
      update: { value: JSON.stringify(parsed.data) },
      create: { key: MUSIC_MAP_KEY, value: JSON.stringify(parsed.data) },
    });

    return NextResponse.json({ musicMap: parsed.data });
  } catch (err) {
    console.error("PUT /api/admin/audio error:", err);
    return NextResponse.json(
      { error: isDatabaseConnectionError(err) ? "Database is unreachable." : "Failed to save song mapping." },
      { status: isDatabaseConnectionError(err) ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedAdmin();
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const name = req.nextUrl.searchParams.get("name")?.trim();
    if (!name || path.basename(name) !== name) {
      return NextResponse.json({ error: "Invalid song name." }, { status: 400 });
    }

    await prisma.customSong.deleteMany({ where: { name } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/audio error:", err);
    return NextResponse.json({ error: "Failed to delete song." }, { status: 500 });
  }
}
