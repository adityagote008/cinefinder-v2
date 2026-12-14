import { NextRequest, NextResponse } from "next/server";
import { getWhereToWatch } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// Which streaming services carry a title (TMDB / JustWatch data).
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("tmdbId"));
  const type = req.nextUrl.searchParams.get("mediaType");
  if (!Number.isInteger(id) || id <= 0 || (type !== "movie" && type !== "tv")) {
    return NextResponse.json({ error: "tmdbId and mediaType are required" }, { status: 400 });
  }
  const where = await getWhereToWatch(id, type);
  return NextResponse.json(where, {
    headers: { "Cache-Control": where.known ? "public, s-maxage=21600" : "no-store" },
  });
}
