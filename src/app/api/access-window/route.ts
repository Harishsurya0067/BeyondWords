import { NextResponse } from "next/server";
import { prisma, withDbRetry } from "@/lib/prisma";
import { DEFAULT_ACCESS_WINDOW, mapAccessWindowRows } from "@/lib/config";

export async function GET() {
  try {
    const rows = await withDbRetry(() =>
      prisma.appConfig.findMany({
        where: {
          key: {
            in: [
              "access_window_enabled",
              "access_open_time",
              "access_close_time",
              "access_desktop_only",
            ],
          },
        },
      })
    );

    return NextResponse.json(mapAccessWindowRows(rows), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    console.error("GET /api/access-window error:", err);
    return NextResponse.json(DEFAULT_ACCESS_WINDOW, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
}
