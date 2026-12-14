"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Movie } from "@/types";
import TmdbImage from "./TmdbImage";
import OscarBadge, { useOscars } from "./OscarBadge";
import CrownButton, { CrownBadge } from "./CrownBadge";
import { isUnreleased } from "@/lib/collections";

interface MovieCardProps {
  movie: Movie;
  index: number;
  onSelect: (movie: Movie) => void;
  isSaved: boolean;
  onToggleWatchlist: (movie: Movie) => void;
}

interface ResolvedPoster {
  posterUrl: string | null;
  tmdbId: number | null;
  mediaType: "movie" | "tv" | null;
}

// If the server couldn't find a poster in time (slow TMDB), keep trying in
// the background a few times instead of giving up for good.
function useResolvedPoster(movie: Movie) {
  const [resolved, setResolved] = useState<ResolvedPoster | null>(null);
  const [resolving, setResolving] = useState(!movie.posterUrl);

  useEffect(() => {
    if (movie.posterUrl) {
      setResolving(false);
      return;
    }
    let cancelled = false;
    setResolving(true);

    (async () => {
      for (const delay of [0, 1500, 4000]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          const res = await fetch(
            `/api/poster?title=${encodeURIComponent(movie.title)}&year=${encodeURIComponent(movie.year)}`
          );
          if (res.ok) {
            const data = (await res.json()) as ResolvedPoster;
            if (data?.posterUrl) {
              if (!cancelled) {
                setResolved(data);
                setResolving(false);
              }
              return;
            }
          }
        } catch {
          // network hiccup — try again after the next delay
        }
      }
      if (!cancelled) setResolving(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [movie.title, movie.year, movie.posterUrl]);

  return { resolved, resolving };
}

function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function MovieCard({
  movie,
  index,
  onSelect,
  isSaved,
  onToggleWatchlist,
}: MovieCardProps) {
  const { resolved, resolving } = useResolvedPoster(movie);
  const oscars = useOscars(movie.title, movie.year);

  // What we hand to Save / Details includes anything we found late.
  const effective: Movie = {
    ...movie,
    posterUrl: movie.posterUrl ?? resolved?.posterUrl ?? null,
    tmdbId: movie.tmdbId ?? resolved?.tmdbId ?? null,
    mediaType: movie.mediaType ?? resolved?.mediaType ?? null,
  };

  const placeholder = (
    <div
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-red-darker to-black text-[22px] font-extrabold tracking-tight text-ink-muted ${
        resolving ? "animate-pulse" : ""
      }`}
      aria-hidden="true"
    >
      {resolving ? "" : initials(movie.title)}
    </div>
  );

  return (
    <motion.div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(effective)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect(effective);
      }}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2, ease: "easeOut", delay: Math.min(index * 0.03, 0.2) }}
      className="relative flex w-full cursor-pointer gap-3 rounded-2xl border border-border-subtle bg-bg-card p-3 text-left transition-colors duration-200 ease-out hover:border-ink-muted/50"
      aria-label={`View details and trailer for ${movie.title}`}
    >
      <div className="absolute right-3 top-3 z-10">
        <CrownButton
          variant="icon"
          crowned={isSaved}
          label={movie.title}
          disabled={!isSaved && isUnreleased(effective)}
          title={!isSaved && isUnreleased(effective) ? "You can crown it once it is released and you’ve watched it" : undefined}
          onClick={() => onToggleWatchlist(effective)}
        />
      </div>

      <div className="relative h-[126px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-bg-chip to-black">
        {effective.posterUrl ? (
          <TmdbImage
            src={effective.posterUrl}
            alt={`${movie.title} poster`}
            sizes="84px"
            className="object-cover"
            fallback={placeholder}
          />
        ) : (
          placeholder
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col pr-8">
        <h3 className="text-[15px] font-bold leading-snug text-ink-primary">
          {movie.title}
        </h3>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-ink-secondary">
            {movie.year} · {movie.genre}
          </span>
          <span className="shrink-0 rounded-full border border-red-900/40 bg-red-darker/30 px-2 py-0.5 text-[11px] font-bold text-red-primary">
            ★ {movie.rating}
          </span>
          {oscars ? <OscarBadge count={oscars} size="sm" /> : null}
          {isSaved ? <CrownBadge size="sm" /> : null}
        </div>
        <p className="mt-1.5 text-[13px] leading-snug text-ink-secondary">
          {movie.reason}
        </p>
        {movie.availableOn && movie.availableOn.length > 0 && (
          <p className="mt-1.5 text-[12px] font-semibold text-emerald-300">
            Streaming on {movie.availableOn.slice(0, 3).join(" · ")}
          </p>
        )}
        {movie.availabilityNote && (
          <p className="mt-1.5 text-[12px] font-medium text-amber-300/90">{movie.availabilityNote}</p>
        )}
        <p className="mt-1.5 text-[11px] font-semibold text-red-primary">
          Tap for trailer &amp; details →
        </p>
      </div>
    </motion.div>
  );
}
