export type Screen = "home" | "platforms" | "preferences" | "filters" | "results" | "details" | "watchlist" | "discover";

export interface QuickPick {
  id: string;
  emoji: string;
  label: string;
  tint: "action" | "mind" | "comedy" | "horror" | "romance" | "scifi";
}

export interface ChipOption {
  id: string;
  label: string;
  emoji?: string;
}

export type FilterGroupKey = "mood" | "genre" | "category" | "style";

export interface FilterState {
  mood: string[];
  genre: string[];
  category: string[];
  style: string[];
  searchQuery: string;
}

// New: precision preferences captured on Slide 2 and Slide 3, used to
// narrow down recommendations further (which platforms, what language, how long).
export interface PrecisionPrefs {
  platforms: string[];
  languages: string[];
  runtimes: string[];
}

export interface Movie {
  title: string;
  year: string;
  genre: string;
  rating: string;
  reason: string;
  posterUrl?: string | null;
  tmdbId?: number | null;
  mediaType?: "movie" | "tv" | null;
  // Set when known (trending, franchise, details) so unreleased titles can't be marked "watched".
  releaseDate?: string | null;
  upcoming?: boolean;
  // Filled in when platforms were verified against TMDB's streaming data.
  availableOn?: string[];
  availabilityNote?: string;
}

export interface RecommendResponse {
  movies: Movie[];
  error?: string;
}

export interface CastMember {
  name: string;
  character: string;
  photoUrl: string | null;
}

export interface MovieDetails {
  trailerKey: string | null;
  collectionId: number | null;
  collectionName: string | null;
  trailerSearchUrl: string;
  tmdbId: number;
  mediaType: "movie" | "tv";
  seasons: SeasonInfo[];
  originalLanguage: string | null;
  releaseDate: string | null;
  upcoming: boolean;
  cast: CastMember[];
  director: string | null;
  synopsis: string;
  backdropUrl: string | null;
  // The fields below let a shared/deep-linked movie reconstruct a full
  // Movie object without needing anything passed in from a prior search.
  title: string;
  year: string;
  genre: string;
  rating: string;
  posterUrl: string | null;
}

export interface Comment {
  id: string;
  name: string;
  rating: number; // 1-5
  text: string;
  createdAt: string; // ISO date string
}

export interface TrendingItem {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  year: string;
  genre: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  rating: string | null;
  ratingSource: "IMDb" | "TMDB";
  releaseDate: string | null;
  upcoming: boolean;
  badge: "hot" | "new" | "soon" | "acclaimed" | "regional";
  badgeLabel?: string;
}

export interface CollectionPart {
  tmdbId: number;
  title: string;
  year: string;
  posterUrl: string | null;
  releaseDate: string | null;
  upcoming: boolean;
}

export interface FranchiseInfo {
  name: string;
  parts: CollectionPart[];
}

export interface SearchResult {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  year: string;
  posterUrl: string | null;
  rating: string | null;
  overview: string;
  releaseDate: string | null;
  upcoming: boolean;
}

export interface SeasonInfo {
  number: number;
  name: string;
  year: string;
  airDate: string | null;
  episodes: number;
  posterUrl: string | null;
  upcoming: boolean;
}

export interface SeasonTrailer {
  trailerKey: string | null;
  searchUrl: string;
}

export interface WhereToWatch {
  region: string;
  known: boolean;
  stream: string[];
  rentBuy: string[];
}
