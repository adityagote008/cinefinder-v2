import { NextRequest, NextResponse } from "next/server";
import { getMovieRecommendations, streamMovieRecommendations } from "@/lib/gemini";
import { tmdbBackupPicks, verifyOnPlatforms } from "@/lib/tmdb";
import { Movie } from "@/types";
import { enrichWithPosters, getTrendingTitles } from "@/lib/tmdb";

export const runtime = "nodejs";
// Gemini can take a while on a busy day; never let the host cut the request at 10s.
export const maxDuration = 60;

// Best-effort in-memory rate limit. Resets whenever the serverless function
// cold-starts, so it is a courtesy guard, not a hard guarantee — it exists to
// stop a single burst of clicks from burning through the free daily quota.
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 8;
const hits = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const timestamps = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  timestamps.push(now);
  hits.set(key, timestamps);
  return timestamps.length > MAX_REQUESTS_PER_WINDOW;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") ?? "anonymous";
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const {
      mood = [],
      genre = [],
      category = [],
      style = [],
      searchQuery = "",
      platforms = [],
      languages = [],
      runtimes = [],
      tasteSignals = [],
      excludeTitles = [],
      count = 5,
    } = body ?? {};

    // Served from a 6-hour cache (refreshed in the background), so this adds
    // essentially no waiting.
    const trendingTitles = await getTrendingTitles();

    // Lists come from the browser: keep only short strings, and cap their size.
    const cleanList = (v: unknown, max: number): string[] =>
      Array.isArray(v)
        ? v.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 120)).slice(0, max)
        : [];

    // Streaming mode (used by the app): each title is sent the moment Gemini
    // finishes writing it, as one JSON object per line. Posters are filled in
    // by the cards themselves, so nothing waits on TMDB.
    if (body?.stream === true) {
      const encoder = new TextEncoder();
      const params = {
        filters: { mood, genre, category, style, searchQuery, platforms, languages, runtimes },
        excludeTitles: cleanList(excludeTitles, 80),
        count: Math.min(Math.max(Number(count) || 5, 1), 10),
        trendingTitles,
        tasteSignals: cleanList(tasteSignals, 8),
      };
      // If platforms were chosen, each title is checked against TMDB's real
      // streaming data (India). Gemini is asked for a few extra titles so
      // that enough verified ones remain.
      const wanted: string[] = (Array.isArray(platforms) ? platforms : [])
        .filter((l: unknown): l is string => typeof l === "string" && !/^any\b/i.test(l.trim()))
        .map((l: string) => l.slice(0, 40))
        .slice(0, 10);
      const verify = wanted.length > 0;
      const target = params.count;
      params.count = verify ? Math.min(target + 3, 12) : target;

      const stream = new ReadableStream({
        async start(controller) {
          const send = (obj: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
          const emit = (movie: Movie) => {
            emitted += 1;
            send({ type: "movie", movie: { ...movie, posterUrl: null, tmdbId: null, mediaType: null } });
          };
          let accepted = 0;
          let emitted = 0;
          const rejected: Array<{ movie: Movie; providers: string[] }> = [];
          let chain: Promise<void> = Promise.resolve();

          const handleMovie = (movie: Movie) => {
            if (!verify) {
              emit(movie);
              return;
            }
            // Verification of every title starts immediately (in parallel);
            // results are sent in the order Gemini wrote them.
            const verdict = verifyOnPlatforms(movie, wanted);
            chain = chain.then(async () => {
              const v = await verdict;
              if (v.status === "no") {
                rejected.push({ movie, providers: v.providers });
                return;
              }
              if (accepted >= target) return;
              accepted += 1;
              emit({ ...movie, availableOn: v.status === "yes" ? v.providers : undefined });
            });
          };

          try {
            const stats = await streamMovieRecommendations(params, handleMovie);
            await chain;
            // Never leave the viewer short: top up with the nearest titles,
            // clearly labelled as not confirmed on their platforms.
            for (const r of rejected) {
              if (accepted >= target) break;
              accepted += 1;
              emit({
                ...r.movie,
                availabilityNote: r.providers.length
                  ? `Closest fit — streaming on ${r.providers.slice(0, 3).join(", ")}, not on your selected platforms`
                  : "Closest fit — not confirmed on your selected platforms",
              });
            }
            console.log(
              `[recommend] first title ${stats.firstMs}ms, ${stats.count} from Gemini, ${accepted} sent in ${stats.totalMs}ms${verify ? " (platforms verified)" : ""}`
            );
            send({ type: "done" });
          } catch (err) {
            const technical = err instanceof Error ? err.message : "Unknown server error.";
            console.error("[/api/recommend]", technical);
            let rescued = false;
            // The AI failed before showing anything: match picks straight from
            // TMDB using the viewer's filters instead of showing an error.
            if (emitted === 0) {
              try {
                const picks = await tmdbBackupPicks(
                  { mood, genre, category, style, languages, runtimes, platforms: wanted },
                  params.excludeTitles,
                  target
                );
                if (picks.length > 0) {
                  send({
                    type: "notice",
                    message:
                      "Our AI is very busy right now, so these picks were matched straight from your filters. Tap “Show 5 More” in a minute to get AI picks again.",
                  });
                  for (const m of picks) send({ type: "movie", movie: m });
                  console.log(`[recommend] backup engine sent ${picks.length} titles`);
                  rescued = true;
                }
              } catch (backupErr) {
                console.error("[/api/recommend] backup failed", backupErr);
              }
              if (!rescued) {
                send({
                  type: "error",
                  message:
                    "Our picks service is very busy right now. This is temporary — please tap “Show 5 More” again in a few seconds.",
                });
              }
            } else {
              console.warn("[/api/recommend] stream ended early after partial results");
            }
            send({ type: "done" });
          } finally {
            controller.close();
          }
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Accel-Buffering": "no",
        },
      });
    }

    const movies = await getMovieRecommendations({
      filters: { mood, genre, category, style, searchQuery, platforms, languages, runtimes },
      excludeTitles: cleanList(excludeTitles, 80),
      count: Math.min(Math.max(Number(count) || 5, 1), 10),
      trendingTitles,
      tasteSignals: cleanList(tasteSignals, 8),
    });

    // Poster lookups are capped per title (a few seconds); any that miss are
    // filled in later by the result cards themselves.
    const moviesWithPosters = await enrichWithPosters(movies);

    return NextResponse.json({ movies: moviesWithPosters });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown server error.";
    console.error("[/api/recommend]", message);
    return NextResponse.json({ error: message, movies: [] }, { status: 500 });
  }
}
