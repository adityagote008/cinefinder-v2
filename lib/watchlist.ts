import { Movie } from "@/types";

// Crown Jewels live under their own key. The old "watchlist" key is left
// untouched as a backup; its titles are copied into Must Watch once.
const WATCHLIST_KEY = "cinefinder:crown";
const LEGACY_WATCHLIST_KEY = "cinefinder:watchlist";
const MIGRATED_FLAG = "cinefinder:crown-migrated";

export function getLegacyWatchlist(): Movie[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LEGACY_WATCHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Movie[]) : [];
  } catch {
    return [];
  }
}

// True the first time it is called on this device, false afterwards.
export function takeMigrationTurn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem(MIGRATED_FLAG)) return false;
    window.localStorage.setItem(MIGRATED_FLAG, "1");
    return true;
  } catch {
    return false;
  }
}

export function getWatchlist(): Movie[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCHLIST_KEY);
    return raw ? (JSON.parse(raw) as Movie[]) : [];
  } catch {
    return [];
  }
}

function saveWatchlist(movies: Movie[]) {
  try {
    window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(movies));
  } catch {
    // Storage can fail (private browsing, quota) — the toggle just won't persist.
  }
}

export function isInWatchlist(movies: Movie[], title: string): boolean {
  return movies.some((m) => m.title.toLowerCase() === title.toLowerCase());
}

// Returns the updated list after toggling, so callers can setState directly.
export function toggleWatchlist(current: Movie[], movie: Movie): Movie[] {
  const exists = isInWatchlist(current, movie.title);
  const updated = exists
    ? current.filter((m) => m.title.toLowerCase() !== movie.title.toLowerCase())
    : [movie, ...current];
  saveWatchlist(updated);
  return updated;
}

const SYNC_CODE_PREFIX = "CFW1:";

// Encodes the current watchlist as a compact, copy-pasteable code — this is
// how someone moves their list between two different browsers/devices
// without any account or backend, since browser storage can never be
// shared automatically between separate browser apps (a hard privacy
// boundary, not something any website can override).
export function encodeSyncCode(movies: Movie[]): string {
  const json = JSON.stringify(movies);
  const base64 =
    typeof window !== "undefined" ? window.btoa(unescape(encodeURIComponent(json))) : "";
  return `${SYNC_CODE_PREFIX}${base64}`;
}

export function decodeSyncCode(code: string): Movie[] | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SYNC_CODE_PREFIX)) return null;
  try {
    const base64 = trimmed.slice(SYNC_CODE_PREFIX.length);
    const json = decodeURIComponent(escape(window.atob(base64)));
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return null;
    return parsed as Movie[];
  } catch {
    return null;
  }
}

// Adds any incoming titles not already saved — never removes anything
// already on this browser, so pasting a code is always a safe, additive
// action rather than a risky overwrite.
export function mergeWatchlist(current: Movie[], incoming: Movie[]): Movie[] {
  const toAdd = incoming.filter((m) => !isInWatchlist(current, m.title));
  const updated = [...toAdd, ...current];
  saveWatchlist(updated);
  return updated;
}

// ---- Sync code v2: Watchlist + Must Watch + Watched in one code ----------
// "CFW2:" codes carry all three lists. Older "CFW1:" codes (watchlist only)
// can still be pasted in and keep working.
export interface SyncData {
  watchlist: Movie[];
  mustWatch: Movie[];
  watched: Movie[];
}

const SYNC_V3_PREFIX = "CFW3:";
const SYNC_V2_PREFIX = "CFW2:";

function compactMovie(m: Movie): Movie {
  // The long blurb isn't worth the extra characters in a copy-paste code.
  return { ...m, reason: (m.reason ?? "").slice(0, 140) };
}

// Only accept well-formed movies from a pasted code, and only TMDB poster
// links — anything else is dropped rather than trusted.
function sanitizeMovies(value: unknown): Movie[] {
  if (!Array.isArray(value)) return [];
  const out: Movie[] = [];
  for (const raw of value) {
    const m = raw as Partial<Movie> | null;
    if (!m || typeof m.title !== "string" || !m.title.trim()) continue;
    out.push({
      title: m.title.slice(0, 200),
      year: typeof m.year === "string" ? m.year.slice(0, 10) : "",
      genre: typeof m.genre === "string" ? m.genre.slice(0, 80) : "",
      rating: typeof m.rating === "string" ? m.rating.slice(0, 20) : "N/A",
      reason: typeof m.reason === "string" ? m.reason.slice(0, 300) : "",
      posterUrl:
        typeof m.posterUrl === "string" && m.posterUrl.startsWith("https://image.tmdb.org/")
          ? m.posterUrl
          : null,
      tmdbId: typeof m.tmdbId === "number" ? m.tmdbId : null,
      mediaType: m.mediaType === "movie" || m.mediaType === "tv" ? m.mediaType : null,
    });
  }
  return out;
}

// CFW3 carries Crown Jewels (w), Must Watch (m) and Watched (d).
export function encodeFullSyncCode(data: SyncData): string {
  const json = JSON.stringify({
    w: data.watchlist.map(compactMovie),
    m: data.mustWatch.map(compactMovie),
    d: data.watched.map(compactMovie),
  });
  const base64 =
    typeof window !== "undefined" ? window.btoa(unescape(encodeURIComponent(json))) : "";
  return `${SYNC_V3_PREFIX}${base64}`;
}

export function decodeFullSyncCode(code: string): SyncData | null {
  const trimmed = code.trim();
  try {
    if (trimmed.startsWith(SYNC_V3_PREFIX)) {
      const json = decodeURIComponent(escape(window.atob(trimmed.slice(SYNC_V3_PREFIX.length))));
      const parsed = JSON.parse(json);
      return {
        watchlist: sanitizeMovies(parsed?.w),
        mustWatch: sanitizeMovies(parsed?.m),
        watched: sanitizeMovies(parsed?.d),
      };
    }
    // Older codes (CFW2 / CFW1): their "watchlist" meant "saved for later",
    // which is what Must Watch is now — so those titles go to Must Watch.
    if (trimmed.startsWith(SYNC_V2_PREFIX)) {
      const json = decodeURIComponent(escape(window.atob(trimmed.slice(SYNC_V2_PREFIX.length))));
      const parsed = JSON.parse(json);
      return {
        watchlist: [],
        mustWatch: [...sanitizeMovies(parsed?.w), ...sanitizeMovies(parsed?.m)],
        watched: sanitizeMovies(parsed?.d),
      };
    }
    const legacy = decodeSyncCode(trimmed);
    return legacy ? { watchlist: [], mustWatch: sanitizeMovies(legacy), watched: [] } : null;
  } catch {
    return null;
  }
}
