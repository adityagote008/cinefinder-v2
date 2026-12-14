"use client";

import { useEffect, useState } from "react";
import TmdbImage from "./TmdbImage";
import { motion } from "framer-motion";
import { Comment, Movie, MovieDetails } from "@/types";
import Header from "./Header";
import ShareModal from "./ShareModal";
import { ArrowLeft, Bookmark, CheckCircle, Share } from "./icons";
import CrownButton from "./CrownBadge";
import OscarBadge, { useOscars } from "./OscarBadge";
import FranchiseSection from "./FranchiseSection";
import SeasonTrailer from "./SeasonTrailer";
import SeasonsSection from "./SeasonsSection";
import WhereToWatch from "./WhereToWatch";
import { formatReleaseDate } from "@/lib/format";

interface MovieDetailsScreenProps {
  movie: Movie;
  onBack: () => void;
  onReset: () => void;
  isSaved: boolean;
  onToggleWatchlist: (movie: Movie) => void;
  onOpenWatchlist: () => void;
  watchlistCount: number;
  backLabel?: string;
  isMustWatch: boolean;
  isWatched: boolean;
  onToggleMustWatch: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  onOpenTitle: (movie: Movie) => void;
  onUnreleasedDetected: (movie: Movie) => void;
}

// Comments are personal notes saved only on this device (localStorage) —
// there's no shared backend, so nothing here is visible to other visitors.
// Keeping that clearly labeled avoids the wrong impression.
function notesKey(movie: Movie): string {
  return `cinefinder:notes:${movie.title.toLowerCase().trim()}`;
}

function loadNotes(movie: Movie): Comment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(notesKey(movie));
    return raw ? (JSON.parse(raw) as Comment[]) : [];
  } catch {
    return [];
  }
}

function saveNotes(movie: Movie, notes: Comment[]) {
  try {
    window.localStorage.setItem(notesKey(movie), JSON.stringify(notes));
  } catch {
    // Storage can fail (private browsing, quota) — notes just won't persist.
  }
}

export default function MovieDetailsScreen({
  movie,
  onBack,
  onReset,
  isSaved,
  onToggleWatchlist,
  onOpenWatchlist,
  watchlistCount,
  backLabel = "Back to results",
  isMustWatch,
  isWatched,
  onToggleMustWatch,
  onToggleWatched,
  onOpenTitle,
  onUnreleasedDetected,
}: MovieDetailsScreenProps) {
  const oscars = useOscars(movie.title, movie.year);
  const [details, setDetails] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [season, setSeason] = useState<number | null>(null);

  const [notes, setNotes] = useState<Comment[]>([]);
  const [draftName, setDraftName] = useState("");
  const [draftRating, setDraftRating] = useState(0);
  const [draftText, setDraftText] = useState("");

  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    setNotes(loadNotes(movie));
  }, [movie]);

  // Series: start on Season 1 (the spoiler-free trailer) as soon as details arrive.
  useEffect(() => {
    setSeason(null);
  }, [movie.title, movie.year]);
  useEffect(() => {
    if (details?.mediaType === "tv" && details.seasons.length > 0 && season === null) {
      setSeason(details.seasons[0].number);
    }
  }, [details, season]);
  const pickSeason = (n: number) => {
    setSeason(n);
    document.getElementById("trailer-section")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // Not released yet? It can be "Must Watch" but not "Watched".
  const unreleased = movie.upcoming === true || details?.upcoming === true;
  const comingText = formatReleaseDate(details?.releaseDate ?? movie.releaseDate);

  // What gets saved to Crown Jewels / Must Watch / Watched: the title plus
  // anything the details screen has since learned (genre, poster, ids, date),
  // so a title found through Search is stored just as completely as any other.
  const known = (v: string | undefined | null) => Boolean(v && v !== "—" && v !== "N/A");
  const enriched: Movie = {
    ...movie,
    genre: known(movie.genre) ? movie.genre : details?.genre ?? movie.genre,
    rating: known(movie.rating) ? movie.rating : details?.rating ?? movie.rating,
    posterUrl: movie.posterUrl ?? details?.posterUrl ?? null,
    reason: movie.reason || (details?.synopsis ? details.synopsis.slice(0, 160) : ""),
    releaseDate: movie.releaseDate ?? details?.releaseDate ?? null,
    upcoming: movie.upcoming ?? details?.upcoming,
  };

  useEffect(() => {
    if (details?.upcoming && isWatched) onUnreleasedDetected(movie);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details?.upcoming, isWatched]);

  useEffect(() => {
    let cancelled = false;

    async function fetchDetails() {
      setLoading(true);
      setError(null);
      try {
        // Retry quietly (up to 3 tries) before ever showing an error — most
        // failures are a momentary network hiccup.
        let lastError = "Something went wrong.";
        for (const delay of [0, 1200, 3000]) {
          if (delay) await new Promise((r) => setTimeout(r, delay));
          if (cancelled) return;
          try {
            const res = await fetch("/api/movie-details", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                movie.tmdbId && movie.mediaType
                  ? { tmdbId: movie.tmdbId, mediaType: movie.mediaType }
                  : { title: movie.title, year: movie.year }
              ),
            });
            const data = await res.json();
            if (res.ok) {
              if (!cancelled) setDetails(data.details as MovieDetails);
              return;
            }
            lastError = data?.error ?? lastError;
          } catch (err) {
            lastError = err instanceof Error ? err.message : lastError;
          }
        }
        throw new Error(lastError);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Something went wrong.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchDetails();
    return () => {
      cancelled = true;
    };
  }, [movie.tmdbId, movie.mediaType, movie.title, movie.year, attempt]);

  function handlePostNote() {
    if (!draftText.trim()) return;
    const newNote: Comment = {
      id: `${Date.now()}`,
      name: draftName.trim() || "You",
      rating: draftRating,
      text: draftText.trim(),
      createdAt: new Date().toISOString(),
    };
    const updated = [newNote, ...notes];
    setNotes(updated);
    saveNotes(movie, updated);
    setDraftText("");
    setDraftRating(0);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        showReset
        onReset={onReset}
        onWatchlist={onOpenWatchlist}
        watchlistCount={watchlistCount}
      />

      <div className="px-5 pt-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-[14px] text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          {backLabel}
        </button>
      </div>

      {details?.backdropUrl && (
        <div className="relative mt-4 h-44 w-full overflow-hidden">
          <TmdbImage
            src={details.backdropUrl}
            alt=""
            sizes="100vw"
            className="object-cover opacity-60"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
        </div>
      )}

      <div className="flex-1 px-5 pb-10">
        <div className={details?.backdropUrl ? "-mt-10 relative" : "mt-5"}>
          <h1 className="text-[24px] font-extrabold leading-tight text-ink-primary">
            {movie.title}
          </h1>
          <p className="mt-1 text-[13px] text-ink-secondary">
            {enriched.year} · {enriched.genre}
            {details?.director ? ` · Directed by ${details.director}` : ""}
          </p>
          <span className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-red-900/40 bg-red-darker/30 px-2.5 py-1 text-[12px] font-bold text-red-primary">
              ★ {enriched.rating}
            </span>
            {oscars ? <OscarBadge count={oscars} /> : null}
            <CrownButton
              crowned={isSaved}
              label={movie.title}
              disabled={!isSaved && unreleased}
              title={!isSaved && unreleased ? "You can crown it once it is released and you’ve watched it" : undefined}
              onClick={() => onToggleWatchlist(enriched)}
            />
            <button
              type="button"
              onClick={() => onToggleMustWatch(enriched)}
              aria-pressed={isMustWatch}
              title="Keep this in your Must Watch collection for later"
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors duration-200 ease-out ${
                isMustWatch
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-300"
                  : "border-border-chip bg-bg-chip text-ink-secondary hover:border-amber-400/40 hover:text-amber-300"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" filled={isMustWatch} />
              {isMustWatch ? "In Must Watch" : "Must Watch"}
            </button>
            {unreleased ? (
              <span
                title="You can mark it as watched once it is released"
                className="flex items-center gap-1.5 rounded-full border border-red-primary/40 bg-red-primary/10 px-3 py-1 text-[12px] font-semibold text-red-bright"
              >
                Coming{comingText ? ` ${comingText}` : " soon"}
              </span>
            ) : (
            <button
              type="button"
              onClick={() => onToggleWatched(enriched)}
              aria-pressed={isWatched}
              title="Mark as watched"
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors duration-200 ease-out ${
                isWatched
                  ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-300"
                  : "border-border-chip bg-bg-chip text-ink-secondary hover:border-emerald-400/40 hover:text-emerald-300"
              }`}
            >
              <CheckCircle className="h-3.5 w-3.5" filled={isWatched} />
              {isWatched ? "Watched" : "Mark watched"}
            </button>
            )}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-border-chip bg-bg-chip px-3 py-1 text-[12px] font-semibold text-ink-secondary transition-colors duration-200 ease-out hover:text-red-primary hover:border-red-900/50"
            >
              <Share className="h-3.5 w-3.5" />
              Share
            </button>
          </span>
        </div>

        {loading && (
          <div className="mt-8 flex flex-col gap-8">
            <div className="aspect-video w-full animate-pulse rounded-2xl bg-bg-chip" />
            <div className="flex flex-col gap-2.5">
              <div className="h-3 w-32 animate-pulse rounded bg-bg-chip" />
              <div className="h-3 w-full animate-pulse rounded bg-bg-chip" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-bg-chip" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-bg-chip" />
            </div>
            <div className="flex gap-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="w-20 shrink-0 text-center">
                  <div className="mx-auto h-20 w-20 animate-pulse rounded-full bg-bg-chip" />
                  <div className="mx-auto mt-1.5 h-2.5 w-14 animate-pulse rounded bg-bg-chip" />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="mt-8 rounded-2xl border border-red-900/40 bg-red-darker/20 p-4 text-[14px] text-red-primary">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="mt-3 rounded-full border border-red-primary/50 px-4 py-2 text-[13px] font-semibold text-red-bright transition-colors duration-200 ease-out hover:bg-red-primary/10"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && details && (
          <>
            {details.mediaType === "tv" && details.seasons.length > 0 && season !== null ? (
              <SeasonTrailer
                details={details}
                title={details.title || movie.title}
                season={season}
                onSeason={setSeason}
              />
            ) : (
            <section className="mt-7">
              <h2 className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
                🎬 TRAILER
              </h2>
              {details.trailerKey ? (
                <div className="relative w-full overflow-hidden rounded-2xl border border-border-subtle" style={{ paddingTop: "56.25%" }}>
                  <iframe
                    className="absolute inset-0 h-full w-full"
                    src={`https://www.youtube.com/embed/${details.trailerKey}`}
                    title={`${movie.title} trailer`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="rounded-2xl border border-border-subtle bg-bg-chip p-4 text-[14px] text-ink-muted">
                  <p>No working trailer found for this title.</p>
                  <a
                    href={details.trailerSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex h-10 items-center rounded-full bg-red-primary px-4 text-[13px] font-semibold text-white transition-transform duration-200 ease-out hover:-translate-y-0.5"
                  >
                    Search trailer on YouTube
                  </a>
                </div>
              )}
            </section>
            )}

            <section className="mt-7">
              <h2 className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
                📝 SPOILER-FREE SYNOPSIS
              </h2>
              <p className="text-[14px] leading-relaxed text-ink-secondary">
                {details.synopsis || "No synopsis available for this title."}
              </p>
            </section>

            <WhereToWatch tmdbId={details.tmdbId} mediaType={details.mediaType} />

            {details.cast.length > 0 && (
              <section className="mt-7">
                <h2 className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
                  🎭 CAST
                </h2>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                  {details.cast.map((member) => (
                    <div key={member.name} className="w-20 shrink-0 text-center">
                      <div className="mx-auto h-20 w-20 overflow-hidden rounded-full bg-bg-chip">
                        {member.photoUrl ? (
                          <div className="relative h-full w-full">
                            <TmdbImage
                              src={member.photoUrl}
                              alt={member.name}
                              sizes="80px"
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xl">
                            🎭
                          </div>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-[12px] font-semibold text-ink-primary">
                        {member.name}
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">{member.character}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Shown after the trailer/cast have loaded, so the page never opens on this section */}
        {!loading && details && (
          <SeasonsSection details={details} activeSeason={season} onPick={pickSeason} />
        )}
        {!loading && (
          <FranchiseSection
            movie={movie}
            collectionId={details?.collectionId ?? null}
            onOpenTitle={onOpenTitle}
          />
        )}

        {/* Personal notes — device-only, not a shared public comment section */}
        <section className="mt-8 border-t border-border-subtle pt-6">
          <h2 className="mb-1 text-[13px] font-bold tracking-widest2 text-ink-muted">
            💬 WHAT DID YOU THINK?
          </h2>
          <p className="mb-4 text-[12px] text-ink-muted">
            Saved privately on this device only — not shared with other visitors.
          </p>

          <div className="rounded-2xl border border-border-subtle bg-bg-chip p-4">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Your name (optional)"
              className="w-full bg-transparent text-[14px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
            <div className="mt-2 flex gap-1" aria-label="Rate this title">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setDraftRating(star)}
                  aria-label={`${star} star${star > 1 ? "s" : ""}`}
                  className={
                    star <= draftRating
                      ? "text-lg text-red-primary"
                      : "text-lg text-ink-muted"
                  }
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="What did you think? (Please avoid spoilers for others who read this later.)"
              rows={3}
              className="mt-3 w-full resize-none rounded-xl border border-border-chip bg-black/30 p-3 text-[14px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              onClick={handlePostNote}
              disabled={!draftText.trim()}
              className="mt-3 rounded-xl bg-gradient-to-b from-red-bright to-red-deep px-5 py-2.5 text-[14px] font-bold text-white disabled:opacity-50"
            >
              Save Note
            </motion.button>
          </div>

          {notes.length > 0 && (
            <div className="mt-4 flex flex-col gap-3">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="rounded-2xl border border-border-subtle bg-bg-card p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-ink-primary">{note.name}</p>
                    {note.rating > 0 && (
                      <p className="text-[12px] text-red-primary">
                        {"★".repeat(note.rating)}
                        <span className="text-ink-muted">{"★".repeat(5 - note.rating)}</span>
                      </p>
                    )}
                  </div>
                  <p className="mt-1.5 text-[13px] leading-snug text-ink-secondary">{note.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {shareModalOpen && (
        <ShareModal
          movie={movie}
          latestReview={notes[0] ?? null}
          synopsis={details?.synopsis}
          onClose={() => setShareModalOpen(false)}
        />
      )}
    </div>
  );
}
