import { NextRequest, NextResponse } from "next/server";
import { findTmdbIdentity } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// Looks up one title's poster. Used by result cards whose poster wasn't ready
// when the recommendations first arrived (e.g. TMDB was slow).
export async function GET(req: NextRequest) {
  const title = req.nextUrl.searchParams.get("title")?.trim();
  const year = req.nextUrl.searchParams.get("year")?.trim() || undefined;
  if (!title || title.length > 200) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const identity = await findTmdbIdentity(title, year);
  if (!identity?.posterUrl) {
    return NextResponse.json(
      { posterUrl: null, tmdbId: null, mediaType: null },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(identity, {
    headers: { "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400" },
  });
}
