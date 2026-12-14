import {
  CastMember,
  CollectionPart,
  FranchiseInfo,
  Movie,
  MovieDetails,
  SearchResult,
  SeasonInfo,
  SeasonTrailer,
  TrendingItem,
  WhereToWatch,
} from "@/types";

// Some networks block api.themoviedb.org. TMDB also serves the same API from
// api.tmdb.org — set TMDB_API_BASE=https://api.tmdb.org/3 in .env.local to use it.
const TMDB_BASE = (process.env.TMDB_API_BASE ?? "https://api.themoviedb.org/3").replace(/\/$/, "");
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_LARGE = "https://image.tmdb.org/t/p/w1280";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w780";
const TMDB_PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

interface TmdbSearchResult {
  id: number;
  poster_path: string | null;
  media_type: string;
  popularity: number;
  release_date?: string;
  first_air_date?: string;
}

interface TmdbIdentity {
  tmdbId: number;
  mediaType: "movie" | "tv";
  posterUrl: string | null;
}

// Resilient TMDB fetch: 8s timeout, up to 3 attempts, retries on network
// errors / 429 / 5xx. Never logs the URL (it contains the API key).
let tmdbDownUntil = 0;
let tmdbFailStreak = 0;

async function tmdbFetch(
  url: string,
  init: RequestInit & { next?: { revalidate?: number } } = {},
  attempts = 2
): Promise<Response | null> {
  // If TMDB just timed out, skip it for a short while so pages load fast
  // (without posters) instead of waiting on every request to time out.
  if (Date.now() < tmdbDownUntil) return null;

  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(7000) });
      if (res.ok) {
        tmdbFailStreak = 0;
        return res;
      }
      if (res.status !== 429 && res.status < 500) {
        console.warn(`[tmdb] request failed with status ${res.status}`);
        return null;
      }
      console.warn(`[tmdb] status ${res.status}, attempt ${i + 1}/${attempts}`);
    } catch (err) {
      const code =
        (err as { cause?: { code?: string } })?.cause?.code ?? (err as Error)?.name ?? "unknown";
      console.warn(`[tmdb] network error (${code}), attempt ${i + 1}/${attempts}`);
      if (code === "TimeoutError" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ENOTFOUND") {
        tmdbFailStreak += 1;
        // Only after several failures in a row do we pause TMDB, and only briefly.
        if (tmdbFailStreak >= 4) {
          tmdbDownUntil = Date.now() + 10_000;
          tmdbFailStreak = 0;
        }
      }
    }
    await new Promise((r) => setTimeout(r, 300 * (i + 1)));
  }
  return null;
}

// Successful poster lookups are remembered for a day so repeated titles
// (and "Show 5 More") don't hit TMDB again.
const IDENTITY_TTL_MS = 24 * 60 * 60 * 1000;
const identityCache = new Map<string, { value: TmdbIdentity; at: number }>();

export async function findTmdbIdentity(title: string, year?: string): Promise<TmdbIdentity | null> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return null;

  const cacheKey = `${title.toLowerCase()}|${year ?? ""}`;
  const cached = identityCache.get(cacheKey);
  if (cached && Date.now() - cached.at < IDENTITY_TTL_MS) return cached.value;

  const url = new URL(`${TMDB_BASE}/search/multi`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("query", title);
  url.searchParams.set("include_adult", "false");

  // Cached for a week by Next's data cache: once a title has been found, it
  // never needs the network again (also survives server restarts).
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 604800 } }, 2);
  if (!res) return null;

  try {
    const data = await res.json();
    const results: TmdbSearchResult[] = (data?.results ?? []).filter(
      (r: TmdbSearchResult) =>
        r.poster_path && (r.media_type === "movie" || r.media_type === "tv")
    );
    if (results.length === 0) return null;

    // Prefer a result whose release year matches the one we were given
    // (within a year), then the most popular among those.
    const wanted = Number(year);
    const yearOf = (r: TmdbSearchResult) =>
      Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4));
    const yearMatches = Number.isFinite(wanted) && wanted > 1800
      ? results.filter((r) => Math.abs(yearOf(r) - wanted) <= 1)
      : [];
    const pool = yearMatches.length ? yearMatches : results;
    const best = [...pool].sort((a, b) => b.popularity - a.popularity)[0];

    const identity: TmdbIdentity = {
      tmdbId: best.id,
      mediaType: best.media_type as "movie" | "tv",
      posterUrl: best.poster_path ? `${TMDB_IMAGE_BASE}${best.poster_path}` : null,
    };
    identityCache.set(cacheKey, { value: identity, at: Date.now() });
    return identity;
  } catch {
    return null;
  }
}

export async function enrichWithPosters(movies: Movie[]): Promise<Movie[]> {
  if (!process.env.TMDB_API_KEY) {
    return movies.map((m) => ({ ...m, posterUrl: null, tmdbId: null, mediaType: null }));
  }

  // Each lookup gets at most POSTER_BUDGET_MS. Anything slower is left for the
  // result card to fetch in the background, so the answer is never held up.
  const POSTER_BUDGET_MS = 3500;
  return Promise.all(
    movies.map(async (movie) => {
      const identity = await Promise.race([
        findTmdbIdentity(movie.title, movie.year),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), POSTER_BUDGET_MS)),
      ]);
      return {
        ...movie,
        posterUrl: identity?.posterUrl ?? null,
        tmdbId: identity?.tmdbId ?? null,
        mediaType: identity?.mediaType ?? null,
      };
    })
  );
}

// Fetches trailer, cast, director/creator, synopsis, and a backdrop image
// for one specific title, shown on the "before you watch" details screen.
// Uses TMDB's append_to_response to get videos + credits in a single call.
interface TmdbVideo {
  key: string;
  site: string;
  type: string;
  official?: boolean;
  name?: string;
  iso_639_1?: string;
  published_at?: string;
}

// Words that mark songs/clips/etc. that TMDB sometimes files as "Trailer".
const NOT_A_TRAILER =
  /\b(song|songs|jukebox|lyric|lyrical|theme|intro|introduction|opening|full movie|audio|making|behind the scenes|bts|scene|promo|bgm|soundtrack|reaction|review|interview)\b/i;

// Best-first list of YouTube keys that look like a real trailer.
function rankTrailers(videos: TmdbVideo[], originalLang?: string): string[] {
  return videos
    // Songs, intros, clips etc. are never shown; better a "search YouTube"
    // button than the wrong video.
    .filter((v) => v.site === "YouTube" && v.key && !NOT_A_TRAILER.test(v.name ?? ""))
    .map((v) => {
      let score = 0;
      if (v.type === "Trailer") score += 100;
      else if (v.type === "Teaser") score += 40;
      else if (v.type === "Clip") score += 5;
      if (v.official) score += 20;
      const name = v.name ?? "";
      if (/trailer/i.test(name)) score += 30;
      if (/official/i.test(name)) score += 10;
      if (v.iso_639_1 && (v.iso_639_1 === originalLang || v.iso_639_1 === "en")) score += 8;
      return { key: v.key, score, published: v.published_at ?? "" };
    })
    .filter((v) => v.score > 0)
    .sort((a, b) => b.score - a.score || b.published.localeCompare(a.published))
    .slice(0, 4)
    .map((v) => v.key);
}

// YouTube's oEmbed answers 401/404 for removed or embedding-disabled videos,
// so we can skip those instead of showing "This video is unavailable".
async function isEmbeddable(key: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${key}`
      )}&format=json`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) return true;
    return !(res.status === 401 || res.status === 403 || res.status === 404);
  } catch {
    return true; // can't verify — assume it works
  }
}

async function pickTrailerKey(videos: TmdbVideo[], originalLang?: string): Promise<string | null> {
  for (const key of rankTrailers(videos, originalLang)) {
    if (await isEmbeddable(key)) return key;
  }
  return null;
}

export async function getMovieDetails(
  tmdbId: number,
  mediaType: "movie" | "tv"
): Promise<MovieDetails | null> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return null;

  try {
    const url = new URL(`${TMDB_BASE}/${mediaType}/${tmdbId}`);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("append_to_response", "videos,credits");
    url.searchParams.set("include_video_language", "en,hi,ta,te,ml,kn,null");

    const res = await tmdbFetch(url.toString());
    if (!res) return null;

    const data = await res.json();

    const videos: TmdbVideo[] = data?.videos?.results ?? [];
    const trailerKey = await pickTrailerKey(videos, data?.original_language);

    const castRaw: Array<{ name: string; character: string; profile_path: string | null }> =
      data?.credits?.cast ?? [];
    const cast: CastMember[] = castRaw.slice(0, 8).map((c) => ({
      name: c.name,
      character: c.character,
      photoUrl: c.profile_path ? `${TMDB_PROFILE_BASE}${c.profile_path}` : null,
    }));

    const crew: Array<{ name: string; job: string }> = data?.credits?.crew ?? [];
    const director =
      mediaType === "movie"
        ? crew.find((c) => c.job === "Director")?.name ?? null
        : (data?.created_by?.[0]?.name as string | undefined) ?? null;

    const title: string = data?.title ?? data?.name ?? "Untitled";
    const releaseDate: string = data?.release_date ?? data?.first_air_date ?? "";
    const year = releaseDate.slice(0, 4) || "—";
    const genres: Array<{ name: string }> = data?.genres ?? [];
    const genre = genres.length ? genres.slice(0, 2).map((g) => g.name).join(", ") : "—";
    const voteAverage: number | undefined = data?.vote_average;
    const rating = typeof voteAverage === "number" ? `${voteAverage.toFixed(1)}/10` : "N/A";

    // TV: the list of real seasons (specials, "Season 0", are left out).
    const now = Date.now();
    const seasons: SeasonInfo[] =
      mediaType === "tv"
        ? ((data?.seasons ?? []) as Array<{
            season_number: number;
            name?: string;
            air_date?: string | null;
            episode_count?: number;
            poster_path: string | null;
          }>)
            .filter((s) => s.season_number >= 1)
            .map((s) => ({
              number: s.season_number,
              name: s.name || `Season ${s.season_number}`,
              year: (s.air_date ?? "").slice(0, 4) || "—",
              airDate: s.air_date || null,
              episodes: s.episode_count ?? 0,
              posterUrl: s.poster_path ? `${TMDB_IMAGE_BASE}${s.poster_path}` : null,
              upcoming: s.air_date ? new Date(`${s.air_date}T00:00:00Z`).getTime() > now : false,
            }))
            .sort((a, b) => a.number - b.number)
        : [];

    return {
      trailerKey,
      tmdbId,
      mediaType,
      seasons,
      originalLanguage: (data?.original_language as string | undefined) ?? null,
      releaseDate: releaseDate || null,
      upcoming: releaseDate ? new Date(`${releaseDate}T00:00:00Z`).getTime() > Date.now() : false,
      collectionId: (data?.belongs_to_collection?.id as number | undefined) ?? null,
      collectionName: (data?.belongs_to_collection?.name as string | undefined) ?? null,
      trailerSearchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${title} ${year !== "—" ? year : ""} official trailer`.replace(/\s+/g, " ").trim()
      )}`,
      cast,
      director,
      synopsis: data?.overview ?? "",
      backdropUrl: data?.backdrop_path ? `${TMDB_BACKDROP_BASE}${data.backdrop_path}` : null,
      title,
      year,
      genre,
      rating,
      posterUrl: data?.poster_path ? `${TMDB_IMAGE_BASE}${data.poster_path}` : null,
    };
  } catch {
    return null;
  }
}

// Fetches TMDB's official list of streaming providers with their real
// logos, hosted by TMDB specifically for third-party apps to display —
// this is a legitimate, sanctioned way to show real brand logos rather
// than scraping them from elsewhere. Returns a flat list; callers match
// against provider_name themselves (naming can vary/lag real-world rebrands).
const TMDB_LOGO_BASE = "https://image.tmdb.org/t/p/w92";

export interface TmdbProvider {
  providerName: string;
  logoUrl: string;
}

export async function getWatchProviders(): Promise<TmdbProvider[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return [];

  try {
    const url = new URL(`${TMDB_BASE}/watch/providers/movie`);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("watch_region", "IN");

    const res = await fetch(url.toString());
    if (!res.ok) return [];

    const data = await res.json();
    const results: Array<{ provider_name: string; logo_path: string | null }> =
      data?.results ?? [];

    return results
      .filter((r) => r.logo_path)
      .map((r) => ({
        providerName: r.provider_name,
        logoUrl: `${TMDB_LOGO_BASE}${r.logo_path}`,
      }));
  } catch {
    return [];
  }
}

// Pulls what's genuinely trending right now from TMDB (free, already-used
// key, no Gemini search-grounding billing involved) so Gemini can be told
// about real current titles instead of relying only on its training data.
// Cached for 6 hours since "trending this week" doesn't need to be
// second-by-second fresh.
// Titles trending this week, given to Gemini as optional context. Kept in
// memory for 6 hours and refreshed in the background, so a recommendation
// request never waits on TMDB for this.
const TRENDING_TITLES_TTL_MS = 6 * 60 * 60 * 1000;
let trendingTitlesCache: { titles: string[]; at: number } | null = null;
let trendingTitlesRefresh: Promise<void> | null = null;

async function refreshTrendingTitles(): Promise<void> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return;
  try {
    const url = new URL(`${TMDB_BASE}/trending/all/week`);
    url.searchParams.set("api_key", apiKey);
    const res = await tmdbFetch(url.toString(), { next: { revalidate: 21600 } }, 1);
    if (!res) return;
    const data = await res.json();
    const results: Array<{
      title?: string;
      name?: string;
      release_date?: string;
      first_air_date?: string;
    }> = data?.results ?? [];
    const titles = results
      .slice(0, 15)
      .map((r) => {
        const title = r.title ?? r.name;
        const year = (r.release_date ?? r.first_air_date ?? "").slice(0, 4);
        return title ? `${title}${year ? ` (${year})` : ""}` : null;
      })
      .filter((t): t is string => t !== null);
    if (titles.length) trendingTitlesCache = { titles, at: Date.now() };
  } catch {
    // keep whatever we had
  }
}

export async function getTrendingTitles(): Promise<string[]> {
  if (trendingTitlesCache && Date.now() - trendingTitlesCache.at < TRENDING_TITLES_TTL_MS) {
    return trendingTitlesCache.titles;
  }
  if (!trendingTitlesRefresh) {
    trendingTitlesRefresh = refreshTrendingTitles().finally(() => {
      trendingTitlesRefresh = null;
    });
  }
  // Wait briefly at most — recommendations matter more than this extra context.
  await Promise.race([trendingTitlesRefresh, new Promise((r) => setTimeout(r, 1200))]);
  return trendingTitlesCache?.titles ?? [];
}


// TMDB genre ids -> readable names (movie + TV ids combined).
const GENRE_NAMES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Sci-Fi",
  53: "Thriller", 10752: "War", 37: "Western", 10759: "Action & Adventure",
  10762: "Kids", 10764: "Reality", 10765: "Sci-Fi & Fantasy", 10768: "War & Politics",
};

// TMDB does not expose IMDb ratings directly. If OMDB_API_KEY is set, we look
// up the title's imdb_id on TMDB and read its rating from OMDb (server-side
// only, cached). Returns null when unavailable so callers can fall back.
async function getImdbRating(
  apiKey: string,
  mediaType: "movie" | "tv",
  id: number,
  omdbKey: string
): Promise<string | null> {
  try {
    const ext = new URL(`${TMDB_BASE}/${mediaType}/${id}/external_ids`);
    ext.searchParams.set("api_key", apiKey);
    const extRes = await tmdbFetch(ext.toString(), { next: { revalidate: 21600 } }, 2);
    if (!extRes) return null;
    const imdbId = (await extRes.json())?.imdb_id as string | undefined;
    if (!imdbId) return null;

    const omdb = new URL("https://www.omdbapi.com/");
    omdb.searchParams.set("i", imdbId);
    omdb.searchParams.set("apikey", omdbKey);
    const omdbRes = await fetch(omdb.toString(), {
      next: { revalidate: 21600 },
      signal: AbortSignal.timeout(8000),
    });
    if (!omdbRes.ok) return null;
    const value = (await omdbRes.json())?.imdbRating as string | undefined;
    return value && value !== "N/A" ? value : null;
  } catch {
    return null;
  }
}

// ---- "Trending now" ranking -------------------------------------------
// TMDB's weekly trending alone favours titles that were big months ago. To
// surface what people are talking about *now* we merge several TMDB lists
// (trending today/week, films releasing within ~6 weeks, and upcoming /
// now-playing for India and the US) and then:
//   1. reserve slots for the hottest upcoming films and brand-new releases,
//   2. fill the rest by popularity x freshness (TV shows weighted lower and
//      capped, since people mostly mean films by "trending").
// All the numbers below can be tweaked.
const TRENDING_REGIONS = ["IN", "US", "KR", "JP", "FR"]; // spread across the world on purpose
const RESERVED_UPCOMING = 2; // hottest films arriving within HYPE_WINDOW_DAYS
const RESERVED_NEW = 2; // hottest films released within NEW_WINDOW_DAYS
// TMDB's popularity number leans towards Western audiences, so each big film
// region also gets its own hottest recent release ("Hot in India" ...).
const REGIONAL_GROUPS = [
  { label: "Hot in India", languages: "hi|ta|te|ml|kn|bn|mr" },
  { label: "Hot in Japan", languages: "ja" },
  { label: "Hot in Korea", languages: "ko" },
];
// A reserved slot needs at least this share of the most popular title's
// popularity, so a tiny documentary can't take a "hot" slot.
const RESERVED_MIN_SHARE = 0.12;
const RESERVED_ACCLAIMED = 2; // critically loved world-cinema picks, chosen by quality, not hype
const TRAKT_BOOST = 1.25; // titles also trending on Trakt (an independent community)
const HYPE_WINDOW_DAYS = 45;
const NEW_WINDOW_DAYS = 45;
const TV_WEIGHT = 0.6;
const MAX_TV = 3;

interface TmdbListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average?: number;
  popularity?: number;
  acclaimed?: boolean;
}

// Languages rotated daily for the "acclaimed" slots so no single country or
// language dominates the list over time.
const ACCLAIMED_LANGS = ["ko", "ja", "fr", "es", "hi", "de", "it", "pt", "ta", "ml", "te", "zh", "th", "tr", "sv", "pl"];

async function fetchAcclaimed(apiKey: string): Promise<TmdbListItem[]> {
  const day = Math.floor(Date.now() / 86_400_000);
  const langs = [0, 1].map((i) => ACCLAIMED_LANGS[(day * 2 + i) % ACCLAIMED_LANGS.length]);
  const lists = await Promise.all(
    langs.map((lang) =>
      fetchList(
        "/discover/movie",
        apiKey,
        {
          with_original_language: lang,
          sort_by: "vote_average.desc",
          "vote_count.gte": "1500",
          "vote_average.gte": "7.6",
          include_adult: "false",
        },
        "movie"
      )
    )
  );
  // One per language, rotating through each language's top few.
  return lists
    .map((list): TmdbListItem | null => {
      const top = list.filter((r) => r.poster_path).slice(0, 5);
      return top.length ? { ...top[day % top.length], acclaimed: true } : null;
    })
    .filter((r): r is TmdbListItem => r !== null);
}

// Optional second, independent signal. Needs a free client id from
// https://trakt.tv/oauth/applications  (set TRAKT_CLIENT_ID).
async function fetchTraktTrendingIds(): Promise<Set<number>> {
  const clientId = process.env.TRAKT_CLIENT_ID;
  if (!clientId) return new Set();
  try {
    const res = await fetch("https://api.trakt.tv/movies/trending?limit=20", {
      headers: {
        "Content-Type": "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": clientId,
      },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return new Set();
    const data = (await res.json()) as Array<{ movie?: { ids?: { tmdb?: number } } }>;
    return new Set(data.map((d) => d.movie?.ids?.tmdb).filter((n): n is number => typeof n === "number"));
  } catch {
    return new Set();
  }
}

async function fetchList(
  path: string,
  apiKey: string,
  extra: Record<string, string> = {},
  forceType?: "movie" | "tv"
): Promise<TmdbListItem[]> {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("api_key", apiKey);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 3600 } });
  if (!res) return [];
  const data = await res.json().catch(() => null);
  const list: TmdbListItem[] = data?.results ?? [];
  return list.map((r) => (forceType ? { ...r, media_type: forceType } : r));
}

// Days since release (negative = not out yet); null if unknown.
function daysSinceRelease(dateStr: string | undefined, now: number): number | null {
  if (!dateStr) return null;
  const t = new Date(`${dateStr}T00:00:00Z`).getTime();
  return Number.isNaN(t) ? null : (now - t) / 86_400_000;
}

function freshnessBoost(days: number | null): number {
  if (days === null) return 0.7;
  if (days < 0) return -days <= 21 ? 2.0 : -days <= HYPE_WINDOW_DAYS ? 1.4 : 0.8;
  if (days <= 30) return 1.5;
  if (days <= 90) return 1.0;
  return 0.7;
}

export async function getTrendingDetailed(limit = 10): Promise<TrendingItem[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return [];

  try {
    const iso = (offsetDays: number) =>
      new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

    const [acclaimedPool, traktIds] = await Promise.all([fetchAcclaimed(apiKey), fetchTraktTrendingIds()]);
    const regionalLists = await Promise.all(
      REGIONAL_GROUPS.map((g) =>
        fetchList(
          "/discover/movie",
          apiKey,
          {
            sort_by: "popularity.desc",
            include_adult: "false",
            with_original_language: g.languages,
            "primary_release_date.gte": new Date(Date.now() - NEW_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10),
            "primary_release_date.lte": new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
          },
          "movie"
        )
      )
    );

    const [day, week, windowed, ...regional] = await Promise.all([
      fetchList("/trending/all/day", apiKey),
      fetchList("/trending/all/week", apiKey),
      fetchList(
        "/discover/movie",
        apiKey,
        {
          sort_by: "popularity.desc",
          include_adult: "false",
          "primary_release_date.gte": iso(-NEW_WINDOW_DAYS),
          "primary_release_date.lte": iso(HYPE_WINDOW_DAYS),
        },
        "movie"
      ),
      ...TRENDING_REGIONS.flatMap((region) => [
        fetchList("/movie/upcoming", apiKey, { region }, "movie"),
        fetchList("/movie/now_playing", apiKey, { region }, "movie"),
      ]),
    ]);

    const now = Date.now();
    type Entry = {
      item: TmdbListItem;
      score: number;
      pop: number;
      days: number | null;
      tv: boolean;
      acclaimed?: boolean;
      regionalLabel?: string;
    };
    const unique = new Map<string, Entry>();

    for (const r of [...day, ...week, ...windowed, ...regional.flat()]) {
      if ((r.media_type !== "movie" && r.media_type !== "tv") || !r.poster_path) continue;
      const tv = r.media_type === "tv";
      const days = daysSinceRelease(r.release_date ?? r.first_air_date, now);
      // Not "trending" yet if it's still far from release.
      if (days !== null && days < 0 && -days > HYPE_WINDOW_DAYS) continue;
      const pop = (r.popularity ?? 0) * (tv ? TV_WEIGHT : 1);
      const score = pop * freshnessBoost(days) * (!tv && traktIds.has(r.id) ? TRAKT_BOOST : 1);
      const key = `${r.media_type}-${r.id}`;
      const prev = unique.get(key);
      if (!prev || score > prev.score) unique.set(key, { item: r, score, pop, days, tv });
    }

    const all = [...unique.values()];
    const chosen = new Map<string, Entry>();
    const keyOf = (e: Entry) => `${e.item.media_type}-${e.item.id}`;

    const maxPop = Math.max(1, ...all.map((e) => e.pop));
    const strong = (e: Entry) => e.pop >= maxPop * RESERVED_MIN_SHARE;

    // 0a) each major film region's own hottest recent release
    regionalLists.forEach((list, i) => {
      const r = list.find((x) => x.poster_path);
      if (!r) return;
      const known = unique.get(`movie-${r.id}`);
      const entry: Entry = known
        ? { ...known, regionalLabel: REGIONAL_GROUPS[i].label }
        : {
            item: r,
            score: r.popularity ?? 0,
            pop: r.popularity ?? 0,
            days: daysSinceRelease(r.release_date, now),
            tv: false,
            regionalLabel: REGIONAL_GROUPS[i].label,
          };
      chosen.set(keyOf(entry), entry);
    });

    // 0b) world-cinema picks chosen on merit (rating + vote count), not hype
    for (const r of acclaimedPool.slice(0, RESERVED_ACCLAIMED)) {
      const known = unique.get(`movie-${r.id}`);
      const entry: Entry = known
        ? { ...known, acclaimed: true }
        : {
            item: r,
            score: r.popularity ?? 0,
            pop: r.popularity ?? 0,
            days: daysSinceRelease(r.release_date, now),
            tv: false,
            acclaimed: true,
          };
      chosen.set(keyOf(entry), entry);
    }

    // 1) reserved slots: hottest upcoming films, then hottest fresh releases
    all
      .filter((e) => strong(e) && !e.tv && e.days !== null && e.days < 0 && -e.days <= HYPE_WINDOW_DAYS)
      .sort((a, b) => b.pop - a.pop)
      .slice(0, RESERVED_UPCOMING)
      .forEach((e) => chosen.set(keyOf(e), e));
    all
      .filter((e) => strong(e) && !e.tv && e.days !== null && e.days >= 0 && e.days <= NEW_WINDOW_DAYS)
      .sort((a, b) => b.pop - a.pop)
      .slice(0, RESERVED_NEW)
      .forEach((e) => chosen.set(keyOf(e), e));

    // 2) fill the rest by score, with a cap on TV shows
    let tvCount = [...chosen.values()].filter((e) => e.tv).length;
    for (const e of [...all].sort((a, b) => b.score - a.score)) {
      if (chosen.size >= limit) break;
      if (chosen.has(keyOf(e))) continue;
      if (e.tv) {
        if (tvCount >= MAX_TV) continue;
        tvCount += 1;
      }
      chosen.set(keyOf(e), e);
    }

    // Acclaimed picks keep their slot, interleaved so they aren't buried at the end.
    const ordered = [...chosen.values()].sort((a, b) => b.score - a.score).slice(0, limit);
    const isSpecial = (e: Entry) => Boolean(e.acclaimed || e.regionalLabel);
    const specials = ordered.filter(isSpecial);
    const rest = ordered.filter((e) => !isSpecial(e));
    const top: Entry[] = [];
    let si = 0;
    rest.forEach((e, i) => {
      top.push(e);
      // a regional / acclaimed pick after every 2nd regular title
      if (i % 2 === 1 && si < specials.length) top.push(specials[si++]);
    });
    while (si < specials.length) top.push(specials[si++]);
    const omdbKey = process.env.OMDB_API_KEY;

    return await Promise.all(
      top.map(async ({ item: r, acclaimed, days, regionalLabel }): Promise<TrendingItem> => {
        const mediaType = r.media_type as "movie" | "tv";
        const releaseDate = r.release_date ?? r.first_air_date ?? null;
        const upcomingTitle = (daysSinceRelease(releaseDate ?? undefined, now) ?? 0) < 0;
        const imdb =
          omdbKey && !upcomingTitle
            ? await getImdbRating(apiKey, mediaType, r.id, omdbKey)
            : null;
        const tmdbScore =
          typeof r.vote_average === "number" && r.vote_average > 0
            ? r.vote_average.toFixed(1)
            : null;
        const genre = (r.genre_ids ?? [])
          .map((g) => GENRE_NAMES[g])
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
        return {
          tmdbId: r.id,
          mediaType,
          title: r.title ?? r.name ?? "Untitled",
          year: (releaseDate ?? "").slice(0, 4) || "—",
          genre: genre || "—",
          posterUrl: r.poster_path ? `${TMDB_IMAGE_BASE}${r.poster_path}` : null,
          backdropUrl: r.backdrop_path ? `${TMDB_BACKDROP_LARGE}${r.backdrop_path}` : null,
          rating: imdb ?? tmdbScore,
          ratingSource: imdb ? "IMDb" : "TMDB",
          releaseDate,
          upcoming: upcomingTitle,
          badge: upcomingTitle
            ? "soon"
            : regionalLabel
              ? "regional"
              : acclaimed
                ? "acclaimed"
                : days !== null && days <= NEW_WINDOW_DAYS
                  ? "new"
                  : "hot",
          badgeLabel: regionalLabel,
        };
      })
    );
  } catch {
    return [];
  }
}

// ---- Quick Pick artwork -----------------------------------------------
// One real backdrop per quick-pick genre, taken from TMDB's currently
// popular titles in that genre (rotates daily, cached 24h).
export interface QuickPickArt {
  imageUrl: string;
  title: string;
}

export async function getQuickPickArt(
  config: Record<
    string,
    { genres: string; minVotes: number; featured?: Array<{ title: string; year: string }> }
  >
): Promise<Record<string, QuickPickArt>> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return {};

  const day = Math.floor(Date.now() / 86_400_000);

  async function featuredArt(title: string, year: string): Promise<QuickPickArt | null> {
    const url = new URL(`${TMDB_BASE}/search/movie`);
    url.searchParams.set("api_key", apiKey!);
    url.searchParams.set("query", title);
    url.searchParams.set("year", year);
    url.searchParams.set("include_adult", "false");
    const res = await tmdbFetch(url.toString(), { next: { revalidate: 86400 } });
    if (!res) return null;
    const data = await res.json().catch(() => null);
    const hit = (data?.results ?? []).find((r: { backdrop_path: string | null }) => r.backdrop_path);
    return hit ? { imageUrl: `${TMDB_BACKDROP_BASE}${hit.backdrop_path}`, title: hit.title } : null;
  }

  async function popularArt(genres: string, minVotes: number): Promise<QuickPickArt | null> {
    const url = new URL(`${TMDB_BASE}/discover/movie`);
    url.searchParams.set("api_key", apiKey!);
    url.searchParams.set("with_genres", genres);
    url.searchParams.set("sort_by", "popularity.desc");
    url.searchParams.set("vote_count.gte", String(minVotes));
    url.searchParams.set("include_adult", "false");
    url.searchParams.set("language", "en-US");
    const res = await tmdbFetch(url.toString(), { next: { revalidate: 86400 } });
    if (!res) return null;
    const data = await res.json().catch(() => null);
    const withArt: Array<{ title: string; backdrop_path: string | null }> = (data?.results ?? [])
      .filter((r: { backdrop_path: string | null }) => r.backdrop_path)
      .slice(0, 8);
    if (withArt.length === 0) return null;
    const pick = withArt[day % withArt.length];
    return { imageUrl: `${TMDB_BACKDROP_BASE}${pick.backdrop_path}`, title: pick.title };
  }

  const entries = await Promise.all(
    Object.entries(config).map(async ([id, cfg]) => {
      let art: QuickPickArt | null = null;
      // Hand-picked titles first (rotating daily), popular-in-genre as fallback.
      if (cfg.featured?.length) {
        const f = cfg.featured[day % cfg.featured.length];
        art = await featuredArt(f.title, f.year);
      }
      if (!art) art = await popularArt(cfg.genres, cfg.minVotes);
      return art ? ([id, art] as const) : null;
    })
  );

  const out: Record<string, QuickPickArt> = {};
  for (const e of entries) if (e) out[e[0]] = e[1];
  return out;
}


// ---- Franchises (TMDB "collections") -----------------------------------
// e.g. The Matrix, Fast & Furious, Jurassic Park — every part in RELEASE order.
export async function getCollectionParts(collectionId: number): Promise<FranchiseInfo | null> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !Number.isFinite(collectionId)) return null;

  const url = new URL(`${TMDB_BASE}/collection/${collectionId}`);
  url.searchParams.set("api_key", apiKey);
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 604800 } }, 2);
  if (!res) return null;

  try {
    const data = await res.json();
    const now = Date.now();
    const parts: CollectionPart[] = (data?.parts ?? [])
      .map(
        (p: {
          id: number;
          title?: string;
          release_date?: string;
          poster_path: string | null;
        }): CollectionPart => ({
          tmdbId: p.id,
          title: p.title ?? "Untitled",
          year: (p.release_date ?? "").slice(0, 4) || "—",
          posterUrl: p.poster_path ? `${TMDB_IMAGE_BASE}${p.poster_path}` : null,
          releaseDate: p.release_date || null,
          upcoming: p.release_date ? new Date(`${p.release_date}T00:00:00Z`).getTime() > now : false,
        })
      )
      .sort((a: CollectionPart, b: CollectionPart) => {
        // earliest release first; undated entries go last
        if (!a.releaseDate && !b.releaseDate) return 0;
        if (!a.releaseDate) return 1;
        if (!b.releaseDate) return -1;
        return a.releaseDate.localeCompare(b.releaseDate);
      });
    if (parts.length === 0) return null;
    return { name: (data?.name as string) ?? "Franchise", parts };
  } catch {
    return null;
  }
}

// ---- Oscars (OMDb) ------------------------------------------------------
// OMDb's "Awards" text looks like "Won 3 Oscars. 120 wins & 200 nominations
// total". Needs a free key (OMDB_API_KEY). Cached for 30 days.
const oscarCache = new Map<string, number | null>();

export function oscarsConfigured(): boolean {
  return Boolean(process.env.OMDB_API_KEY);
}

export async function getOscarCount(title: string, year?: string): Promise<number | null> {
  const key = process.env.OMDB_API_KEY;
  if (!key) return null;

  const cacheKey = `${title.toLowerCase()}|${year ?? ""}`;
  if (oscarCache.has(cacheKey)) return oscarCache.get(cacheKey) ?? null;

  try {
    const url = new URL("https://www.omdbapi.com/");
    url.searchParams.set("t", title);
    if (year && /^\d{4}$/.test(year)) url.searchParams.set("y", year);
    url.searchParams.set("apikey", key);
    const res = await fetch(url.toString(), {
      next: { revalidate: 2_592_000 },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.Response === "False") {
      oscarCache.set(cacheKey, null);
      return null;
    }
    const awards = typeof data?.Awards === "string" ? data.Awards : "";
    const match = awards.match(/Won\s+(\d+)\s+Oscars?/i);
    const count = match ? Number(match[1]) : 0;
    oscarCache.set(cacheKey, count);
    return count;
  } catch {
    return null;
  }
}


// ---- Title search -------------------------------------------------------
export async function searchTitles(query: string): Promise<SearchResult[]> {
  const apiKey = process.env.TMDB_API_KEY;
  const q = query.trim();
  if (!apiKey || q.length < 2) return [];

  const url = new URL(`${TMDB_BASE}/search/multi`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("query", q);
  url.searchParams.set("include_adult", "false");
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 3600 } }, 2);
  if (!res) return [];

  try {
    const data = await res.json();
    const now = Date.now();
    const results: Array<{
      id: number;
      media_type: string;
      title?: string;
      name?: string;
      release_date?: string;
      first_air_date?: string;
      poster_path: string | null;
      vote_average?: number;
      vote_count?: number;
      popularity?: number;
      overview?: string;
    }> = data?.results ?? [];

    return results
      .filter((r) => (r.media_type === "movie" || r.media_type === "tv") && (r.title ?? r.name))
      .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
      .slice(0, 12)
      .map((r): SearchResult => {
        const date = r.release_date ?? r.first_air_date ?? "";
        return {
          tmdbId: r.id,
          mediaType: r.media_type as "movie" | "tv",
          title: (r.title ?? r.name) as string,
          year: date.slice(0, 4) || "—",
          posterUrl: r.poster_path ? `${TMDB_IMAGE_BASE}${r.poster_path}` : null,
          rating:
            typeof r.vote_average === "number" && (r.vote_count ?? 0) > 0 && r.vote_average > 0
              ? r.vote_average.toFixed(1)
              : null,
          overview: (() => {
            const o = (r.overview ?? "").trim();
            if (o.length <= 160) return o;
            const cut = o.slice(0, 160);
            return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 80))}…`;
          })(),
          releaseDate: date || null,
          upcoming: date ? new Date(`${date}T00:00:00Z`).getTime() > now : false,
        };
      });
  } catch {
    return [];
  }
}


// ---- Season trailers (spoiler-free viewing of a series) -------------------
export async function getSeasonTrailer(
  tvId: number,
  season: number,
  title: string,
  originalLanguage?: string
): Promise<SeasonTrailer> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${title} season ${season} official trailer`
  )}`;
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return { trailerKey: null, searchUrl };

  const url = new URL(`${TMDB_BASE}/tv/${tvId}/season/${season}/videos`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("include_video_language", "en,hi,ta,te,ml,kn,null");
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 86400 } }, 2);
  if (!res) return { trailerKey: null, searchUrl };

  try {
    const data = await res.json();
    const videos: TmdbVideo[] = data?.results ?? [];
    return { trailerKey: await pickTrailerKey(videos, originalLanguage), searchUrl };
  } catch {
    return { trailerKey: null, searchUrl };
  }
}

// ---- Where to watch (TMDB / JustWatch data) --------------------------------
const WATCH_REGION = (process.env.TMDB_WATCH_REGION ?? "IN").toUpperCase();

interface ProviderEntry {
  provider_name: string;
}

export async function getWhereToWatch(
  tmdbId: number,
  mediaType: "movie" | "tv"
): Promise<WhereToWatch> {
  const empty: WhereToWatch = { region: WATCH_REGION, known: false, stream: [], rentBuy: [] };
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return empty;

  const url = new URL(`${TMDB_BASE}/${mediaType}/${tmdbId}/watch/providers`);
  url.searchParams.set("api_key", apiKey);
  const res = await tmdbFetch(url.toString(), { next: { revalidate: 21600 } }, 2);
  if (!res) return empty;

  try {
    const data = await res.json();
    const entry = data?.results?.[WATCH_REGION] as
      | { flatrate?: ProviderEntry[]; ads?: ProviderEntry[]; free?: ProviderEntry[]; rent?: ProviderEntry[]; buy?: ProviderEntry[] }
      | undefined;
    if (!entry) return empty;
    const names = (list?: ProviderEntry[]) => (list ?? []).map((p) => p.provider_name);
    const stream = [...new Set([...names(entry.flatrate), ...names(entry.ads), ...names(entry.free)])];
    const rentBuy = [...new Set([...names(entry.rent), ...names(entry.buy)])].filter((n) => !stream.includes(n));
    return { region: WATCH_REGION, known: true, stream, rentBuy };
  } catch {
    return empty;
  }
}

// TMDB spells providers its own way ("Amazon Prime Video", "Disney Plus
// Hotstar", "Zee5", "Sony LIV"), so each CineFinder platform label is matched
// with a small pattern instead of exact text.
const PLATFORM_PATTERNS: Array<[RegExp, RegExp]> = [
  [/netflix/i, /netflix/i],
  [/prime|amazon/i, /prime|amazon/i],
  [/hotstar|jio\s?cinema|disney/i, /hotstar|jio\s?cinema|disney/i],
  [/zee\s?5/i, /zee\s?5/i],
  [/sony\s?liv/i, /sony\s?liv/i],
  [/apple/i, /apple/i],
  [/mx\s?player/i, /mx\s?player/i],
  [/youtube/i, /youtube/i],
];

export function providerMatchesPlatform(providerName: string, platformLabel: string): boolean {
  for (const [labelRe, providerRe] of PLATFORM_PATTERNS) {
    if (labelRe.test(platformLabel)) return providerRe.test(providerName);
  }
  const wanted = platformLabel.toLowerCase().replace(/[^a-z0-9]/g, "");
  return wanted.length > 2 && providerName.toLowerCase().replace(/[^a-z0-9]/g, "").includes(wanted);
}

export type PlatformVerdict = { status: "yes" | "no" | "unknown"; providers: string[] };

// Is this title on one of the platforms the viewer chose? "unknown" means
// TMDB has no streaming data for it (or couldn't be reached) — never a "no".
export async function verifyOnPlatforms(movie: Movie, platformLabels: string[]): Promise<PlatformVerdict> {
  const budget = <T,>(p: Promise<T>, fallback: T): Promise<T> =>
    Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), 4000))]);

  const identity = await budget(findTmdbIdentity(movie.title, movie.year), null);
  if (!identity) return { status: "unknown", providers: [] };
  const where = await budget(getWhereToWatch(identity.tmdbId, identity.mediaType), null);
  if (!where || !where.known) return { status: "unknown", providers: [] };

  const matching = where.stream.filter((p) => platformLabels.some((l) => providerMatchesPlatform(p, l)));
  return matching.length > 0
    ? { status: "yes", providers: matching }
    : { status: "no", providers: where.stream };
}

// ---- Backup engine -----------------------------------------------------------
// If the AI is unavailable, picks are matched straight from TMDB using the
// viewer's filters (genre/mood, language, runtime, platform, movie vs series).
// Ordering is by current popularity — never by rating — and anything already
// watched or excluded is skipped.
export interface BackupFilters {
  mood: string[];
  genre: string[];
  category: string[];
  style: string[];
  languages: string[];
  runtimes: string[];
  platforms: string[];
}

const MOVIE_GENRES: Record<string, number> = {
  action: 28, adventure: 12, animation: 16, comedy: 35, crime: 80, documentary: 99, drama: 18,
  family: 10751, fantasy: 14, history: 36, horror: 27, music: 10402, musical: 10402, mystery: 9648,
  romance: 10749, romantic: 10749, "sci-fi": 878, "science fiction": 878, thriller: 53, war: 10752, western: 37,
  superhero: 28, heist: 80, supernatural: 14, "psychological thriller": 53, "coming of age": 18,
  biography: 36, political: 18, "adult animation": 16, "adult comedy": 35, "romantic comedy": 35,
};
// Mood words -> the genres that usually carry that feeling.
const MOOD_GENRES: Array<[RegExp, number[]]> = [
  [/happy|feel.?good|uplift|heartwarm|cheer|fun|quirky|light/i, [35, 10751]],
  [/sad|emotional|tear|bittersweet|cry|moving/i, [18, 10749]],
  [/romantic|love|date/i, [10749]],
  [/motivat|inspir|empower/i, [18]],
  [/dark|gritty|brooding/i, [80, 53, 27]],
  [/mind|twist|puzzl|thought|cerebral/i, [878, 9648]],
  [/horror|scary|eerie|creepy/i, [27]],
  [/intense|adrenaline|edge|suspens|thrill|tense/i, [53, 28]],
  [/action|epic|explosive/i, [28, 12]],
  [/nostalg|classic|retro/i, [18, 35]],
  [/chill|relax|cozy|calm/i, [35, 10749]],
  [/family|kids/i, [10751]],
];
const LANGUAGE_CODES: Array<[RegExp, string]> = [
  [/english/i, "en"], [/hindi/i, "hi"], [/korean/i, "ko"], [/japanese/i, "ja"], [/spanish/i, "es"],
  [/french/i, "fr"], [/tamil/i, "ta"], [/telugu/i, "te"], [/malayalam/i, "ml"], [/kannada/i, "kn"],
  [/bengali/i, "bn"], [/marathi/i, "mr"], [/regional/i, "ta|te|ml|kn|bn|mr|pa|gu"], [/german/i, "de"],
  [/italian/i, "it"], [/portuguese/i, "pt"], [/chinese|mandarin/i, "zh"],
];

let providerListCache: { at: number; movie: Array<{ id: number; name: string }> } | null = null;

async function providerIdsFor(apiKey: string, labels: string[]): Promise<number[]> {
  const wanted = labels.filter((l) => !/^any\b/i.test(l.trim()));
  if (wanted.length === 0) return [];
  if (!providerListCache || Date.now() - providerListCache.at > 6 * 3600_000) {
    const url = new URL(`${TMDB_BASE}/watch/providers/movie`);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("watch_region", WATCH_REGION);
    const res = await tmdbFetch(url.toString(), { next: { revalidate: 21600 } }, 2);
    if (!res) return [];
    const data = await res.json().catch(() => null);
    providerListCache = {
      at: Date.now(),
      movie: ((data?.results ?? []) as Array<{ provider_id: number; provider_name: string }>).map((p) => ({
        id: p.provider_id,
        name: p.provider_name,
      })),
    };
  }
  const ids = providerListCache.movie
    .filter((p) => wanted.some((l) => providerMatchesPlatform(p.name, l)))
    .map((p) => p.id);
  return [...new Set(ids)].slice(0, 8);
}

export async function tmdbBackupPicks(
  filters: BackupFilters,
  excludeTitles: string[],
  count: number
): Promise<Movie[]> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return [];

  const isTv = filters.category.concat(filters.runtimes).some((c) => /series|show|binge|episod/i.test(c));
  const isAnime = filters.category.concat(filters.style).some((c) => /anime/i.test(c));
  const type: "movie" | "tv" = isTv ? "tv" : "movie";

  // genres: explicit picks first; otherwise derived from the mood
  const explicit = [...filters.genre, ...filters.style]
    .map((g) => MOVIE_GENRES[g.toLowerCase().trim()])
    .filter((n): n is number => typeof n === "number");
  const fromMood = filters.mood.flatMap((m) => MOOD_GENRES.find(([re]) => re.test(m))?.[1] ?? []);
  let genreIds = [...new Set(explicit.length ? explicit : fromMood)];
  if (isAnime) genreIds = [...new Set([...genreIds, 16])];
  const tvGenre = (id: number) => (id === 28 || id === 12 ? 10759 : id === 878 || id === 14 ? 10765 : id === 27 || id === 53 ? 9648 : id === 10752 ? 10768 : id);
  if (type === "tv") genreIds = [...new Set(genreIds.map(tvGenre))];

  const lang = isAnime
    ? "ja"
    : filters.languages.map((l) => LANGUAGE_CODES.find(([re]) => re.test(l))?.[1]).filter(Boolean).join("|");

  const runtime = filters.runtimes.join(" ");
  const rt: Record<string, string> = {};
  if (type === "movie") {
    if (/under|short|quick|<\s*90/i.test(runtime)) rt["with_runtime.lte"] = "95";
    else if (/epic|long|150\+|2\.5|3\s*h/i.test(runtime)) rt["with_runtime.gte"] = "150";
    else if (/90|standard|2\s*h|feature/i.test(runtime)) {
      rt["with_runtime.gte"] = "85";
      rt["with_runtime.lte"] = "150";
    }
  }
  const providers = await providerIdsFor(apiKey, filters.platforms);

  const build = (loose: number): URLSearchParams => {
    const q = new URLSearchParams({
      api_key: apiKey,
      sort_by: "popularity.desc", // popularity, never rating
      include_adult: "false",
      "vote_count.gte": "150",
      language: "en-US",
    });
    if (genreIds.length) q.set("with_genres", genreIds.join("|"));
    if (lang && loose < 3) q.set("with_original_language", lang);
    if (loose < 1) Object.entries(rt).forEach(([k, v]) => q.set(k, v));
    if (providers.length && loose < 2) {
      q.set("with_watch_providers", providers.join("|"));
      q.set("watch_region", WATCH_REGION);
      q.set("with_watch_monetization_types", "flatrate|ads|free");
    }
    return q;
  };

  const excluded = new Set(excludeTitles.map((t) => t.trim().toLowerCase()));
  const picked = new Map<number, Movie>();
  const day = Math.floor(Date.now() / 86_400_000);

  // Start strict; relax the least important filter first until there are enough.
  for (let loose = 0; loose <= 3 && picked.size < count; loose++) {
    const page = String(1 + ((day + loose + picked.size) % 3));
    const q = build(loose);
    q.set("page", page);
    const res = await tmdbFetch(`${TMDB_BASE}/discover/${type}?${q.toString()}`, { next: { revalidate: 3600 } }, 2);
    if (!res) continue;
    const data = await res.json().catch(() => null);
    const results: Array<{
      id: number; title?: string; name?: string; release_date?: string; first_air_date?: string;
      poster_path: string | null; vote_average?: number; overview?: string; genre_ids?: number[];
    }> = data?.results ?? [];
    // a little variety so repeated taps don't give the same list
    const shuffled = [...results].sort((a, b) => ((a.id * 7 + day) % 13) - ((b.id * 7 + day) % 13));
    for (const r of shuffled) {
      const title = r.title ?? r.name;
      if (!title || !r.poster_path || picked.has(r.id) || excluded.has(title.trim().toLowerCase())) continue;
      const date = r.release_date ?? r.first_air_date ?? "";
      const overview = (r.overview ?? "").trim();
      picked.set(r.id, {
        title,
        year: date.slice(0, 4) || "—",
        genre: (r.genre_ids ?? []).map((g) => GENRE_NAMES[g]).filter(Boolean).slice(0, 2).join("/") || "—",
        rating: typeof r.vote_average === "number" && r.vote_average > 0 ? `${r.vote_average.toFixed(1)}/10` : "N/A",
        reason: overview ? (overview.length > 120 ? `${overview.slice(0, overview.lastIndexOf(" ", 117))}…` : overview) : "Matched to your filters.",
        posterUrl: `${TMDB_IMAGE_BASE}${r.poster_path}`,
        tmdbId: r.id,
        mediaType: type,
        releaseDate: date || null,
      });
      if (picked.size >= count) break;
    }
  }
  return [...picked.values()].slice(0, count);
}
