import { NextRequest, NextResponse } from "next/server";
import { findTmdbIdentity, getMovieDetails } from "@/lib/tmdb";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, year } = body ?? {};
    let id = Number(body?.tmdbId);
    let type: "movie" | "tv" | null =
      body?.mediaType === "movie" || body?.mediaType === "tv" ? body.mediaType : null;

    // If the poster lookup earlier failed we have no id yet — find it now.
    if ((!id || !type) && typeof title === "string" && title.trim()) {
      const identity = await findTmdbIdentity(title.trim(), typeof year === "string" ? year : undefined);
      if (identity) {
        id = identity.tmdbId;
        type = identity.mediaType;
      }
    }

    if (!id || !type) {
      return NextResponse.json(
        { error: "Couldn’t find this title on TMDB right now. Please try again." },
        { status: 404 }
      );
    }

    const details = await getMovieDetails(id, type);

    if (!details) {
      return NextResponse.json(
        { error: "Couldn't load details for this title right now." },
        { status: 502 }
      );
    }

    return NextResponse.json({ details });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown server error.";
    console.error("[/api/movie-details]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
