import { Movie } from "@/types";

// Two personal, device-only lists (same storage approach as the watchlist):
//  - mustWatch: "I want to watch this one day"
//  - watched:   "I have already watched this"
const KEYS = {
  mustWatch: "cinefinder:mustwatch",
  watched: "cinefinder:watched",
} as const;

export type CollectionName = keyof typeof KEYS;

export function getCollection(name: CollectionName): Movie[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEYS[name]);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Movie[]) : [];
  } catch {
    return [];
  }
}

function save(name: CollectionName, movies: Movie[]) {
  try {
    window.localStorage.setItem(KEYS[name], JSON.stringify(movies));
  } catch {
    // Storage can fail (private browsing, quota) — the change just won't persist.
  }
}

export function isInCollection(movies: Movie[], title: string): boolean {
  return movies.some((m) => m.title.toLowerCase() === title.toLowerCase());
}

export function addToCollection(name: CollectionName, current: Movie[], movie: Movie): Movie[] {
  if (isInCollection(current, movie.title)) return current;
  const updated = [movie, ...current];
  save(name, updated);
  return updated;
}

export function removeFromCollection(name: CollectionName, current: Movie[], title: string): Movie[] {
  const updated = current.filter((m) => m.title.toLowerCase() !== title.toLowerCase());
  save(name, updated);
  return updated;
}

// Adds incoming titles that aren't already there (never removes anything the
// user has), after dropping any title found in `exclude` — e.g. something
// already marked Watched shouldn't also sit in Must Watch.
export function mergeIntoCollection(
  name: CollectionName,
  current: Movie[],
  incoming: Movie[],
  exclude: Movie[] = []
): Movie[] {
  const base = current.filter((m) => !isInCollection(exclude, m.title));
  const toAdd = incoming.filter(
    (m) => !isInCollection(base, m.title) && !isInCollection(exclude, m.title)
  );
  const updated = [...toAdd, ...base];
  save(name, updated);
  return updated;
}

// True when we know the title hasn't been released yet — such a title can be
// "Must Watch" but can't be marked as "Watched".
export function isUnreleased(movie: Movie): boolean {
  if (movie.upcoming === true) return true;
  if (!movie.releaseDate) return false;
  const t = new Date(`${movie.releaseDate}T00:00:00Z`).getTime();
  return !Number.isNaN(t) && t > Date.now();
}
