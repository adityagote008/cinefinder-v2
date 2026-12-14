import { NextRequest, NextResponse } from "next/server";
import { getSeasonTrailer } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// A working trailer for ONE season of a series, so viewers can watch the
// trailer of the season they are about to start without spoilers from later ones.
export async function GET(req: NextRequest) {
  const tvId = Number(req.nextUrl.searchParams.get("tvId"));
  const season = Number(req.nextUrl.searchParams.get("season"));
  const title = (req.nextUrl.searchParams.get("title") ?? "").slice(0, 200);
  const lang = req.nextUrl.searchParams.get("lang") ?? undefined;
  if (!Number.isInteger(tvId) || tvId <= 0 || !Number.isInteger(season) || season < 1 || season > 100) {
    return NextResponse.json({ error: "tvId and season are required" }, { status: 400 });
  }
  const result = await getSeasonTrailer(tvId, season, title, lang);
  return NextResponse.json(result, {
    headers: {
      "Cache-Control": result.trailerKey ? "public, s-maxage=86400, stale-while-revalidate=86400" : "no-store",
    },
  });
}
