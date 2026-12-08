import { NextResponse } from "next/server";

// Local-only diagnostic: open http://localhost:3000/api/health to see whether
// TMDB, TMDB images and Gemini are reachable with the keys in .env.local.
// Returns 404 in production and never prints any key.
export const dynamic = "force-dynamic";

async function probe(url: string): Promise<{ ok: boolean; status: number | string }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    const code =
      (err as { cause?: { code?: string } })?.cause?.code ?? (err as Error)?.name ?? "error";
    return { ok: false, status: code };
  }
}

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const tmdbKey = process.env.TMDB_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const missing = { ok: false, status: "TMDB_API_KEY missing" };
  const tmdbSearch = tmdbKey
    ? await probe(`https://api.themoviedb.org/3/search/multi?api_key=${tmdbKey}&query=inception`)
    : missing;
  // Same API on TMDB's alternate host — works on some networks that block the first.
  const tmdbSearchAlt = tmdbKey
    ? await probe(`https://api.tmdb.org/3/search/multi?api_key=${tmdbKey}&query=inception`)
    : missing;
  const tmdbImage = await probe("https://image.tmdb.org/t/p/w92/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg");
  const gemini = geminiKey
    ? await probe(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`)
    : { ok: false, status: "GEMINI_API_KEY missing" };

  return NextResponse.json({
    env: {
      GEMINI_API_KEY: Boolean(geminiKey),
      TMDB_API_KEY: Boolean(tmdbKey),
      OMDB_API_KEY: Boolean(process.env.OMDB_API_KEY),
    },
    tmdbSearch_api_themoviedb_org: tmdbSearch,
    tmdbSearch_api_tmdb_org: tmdbSearchAlt,
    tmdbImage,
    hint:
      !tmdbSearch.ok && tmdbSearchAlt.ok
        ? "Set TMDB_API_BASE=https://api.tmdb.org/3 in .env.local and restart npm run dev."
        : !tmdbSearch.ok && !tmdbSearchAlt.ok
          ? "TMDB is unreachable from this network. Change DNS / try a VPN or hotspot."
          : "TMDB reachable.",
    gemini,
  });
}
