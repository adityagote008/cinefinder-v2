"use client";

import { useEffect, useRef, useState } from "react";
import { MovieDetails, SeasonTrailer as SeasonTrailerData } from "@/types";
import { cn } from "@/lib/utils";

interface SeasonTrailerProps {
  details: MovieDetails;
  title: string;
  season: number;
  onSeason: (n: number) => void;
}

// Trailer area for a series: one trailer per season, so someone starting
// Season 1 is never shown scenes from Season 4.
export default function SeasonTrailer({ details, title, season, onSeason }: SeasonTrailerProps) {
  const cache = useRef(new Map<number, SeasonTrailerData>());
  const [result, setResult] = useState<SeasonTrailerData | null>(cache.current.get(season) ?? null);
  const [loading, setLoading] = useState(!cache.current.has(season));
  const [showSeries, setShowSeries] = useState(false);

  useEffect(() => {
    setShowSeries(false);
    const hit = cache.current.get(season);
    if (hit) {
      setResult(hit);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setResult(null);
    (async () => {
      const qs = `tvId=${details.tmdbId}&season=${season}&title=${encodeURIComponent(title)}${
        details.originalLanguage ? `&lang=${details.originalLanguage}` : ""
      }`;
      for (const delay of [0, 1500]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          const res = await fetch(`/api/season-trailer?${qs}`);
          if (res.ok) {
            const data = (await res.json()) as SeasonTrailerData;
            cache.current.set(season, data);
            if (!cancelled) {
              setResult(data);
              setLoading(false);
            }
            return;
          }
        } catch {
          // retry once
        }
      }
      if (!cancelled) {
        setResult({
          trailerKey: null,
          searchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} season ${season} official trailer`)}`,
        });
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [season, details.tmdbId, details.originalLanguage, title]);

  const key = showSeries ? details.trailerKey : result?.trailerKey ?? null;

  return (
    <section id="trailer-section" className="mt-7 scroll-mt-24">
      <h2 className="mb-2 text-[13px] font-bold tracking-widest2 text-ink-muted">🎬 TRAILER</h2>
      <p className="mb-3 text-[12px] text-ink-muted">
        Pick a season — each trailer matches that season only, so later seasons can’t spoil the earlier ones.
      </p>

      <div className="no-scrollbar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="Season trailers">
        {details.seasons.map((s) => (
          <button
            key={s.number}
            type="button"
            role="tab"
            aria-selected={s.number === season && !showSeries}
            onClick={() => onSeason(s.number)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-4 text-[13px] font-semibold transition-colors duration-200 ease-out",
              s.number === season && !showSeries
                ? "border-transparent bg-red-bright text-white"
                : "border-border-chip bg-bg-chip text-ink-secondary hover:text-ink-primary"
            )}
          >
            Season {s.number}
            {s.upcoming && <span className="ml-1.5 text-[10px] uppercase text-red-bright">soon</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="aspect-video w-full animate-pulse rounded-2xl border border-border-subtle bg-bg-chip" aria-hidden="true" />
      ) : key ? (
        <div className="relative w-full overflow-hidden rounded-2xl border border-border-subtle" style={{ paddingTop: "56.25%" }}>
          <iframe
            key={key}
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube.com/embed/${key}`}
            title={`${title} ${showSeries ? "series" : `season ${season}`} trailer`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-border-subtle bg-bg-chip p-4 text-[14px] text-ink-muted">
          <p>No spoiler-free trailer found for Season {season}.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={result?.searchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center rounded-full bg-red-primary px-4 text-[13px] font-semibold text-white transition-transform duration-200 ease-out hover:-translate-y-0.5"
            >
              Search Season {season} trailer on YouTube
            </a>
            {details.trailerKey && (
              <button
                type="button"
                onClick={() => setShowSeries(true)}
                className="inline-flex h-10 items-center rounded-full border border-border-chip px-4 text-[13px] font-semibold text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
              >
                Show the series trailer (may include later seasons)
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
