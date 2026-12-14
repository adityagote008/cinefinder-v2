"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FranchiseInfo, Movie } from "@/types";
import { findUniverses, Universe, UniverseEntry } from "@/lib/universes";
import { cn } from "@/lib/utils";
import TmdbImage from "./TmdbImage";
import { formatReleaseDate } from "@/lib/format";

interface FranchiseSectionProps {
  movie: Movie;
  collectionId: number | null;
  onOpenTitle: (movie: Movie) => void;
}

function toMovie(title: string, year: string, extra: Partial<Movie> = {}): Movie {
  return {
    title,
    year,
    genre: "—",
    rating: "N/A",
    reason: "",
    posterUrl: null,
    tmdbId: null,
    mediaType: null,
    ...extra,
  };
}

function UniverseGuide({
  universe,
  currentKeys,
  onOpenTitle,
}: {
  universe: Universe;
  currentKeys: string[];
  onOpenTitle: (m: Movie) => void;
}) {
  const [order, setOrder] = useState<"release" | "story">("release");
  const [filmsOnly, setFilmsOnly] = useState(false);
  const currentRef = useRef<HTMLLIElement>(null);

  const list: UniverseEntry[] = order === "release" ? universe.release : universe.story;
  const shown = filmsOnly ? list.filter((e) => e.type === "film") : list;
  const hasSeries =
    universe.release.some((e) => e.type === "series") && universe.release.some((e) => e.type === "film");

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest" });
  }, [order, filmsOnly]);

  return (
    <div className="rounded-2xl border border-border-subtle bg-bg-card p-4">
      <h3 className="text-[16px] font-bold text-ink-primary">{universe.name}</h3>
      <p className="mt-0.5 text-[12px] text-ink-secondary">{universe.blurb}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Watch order" className="inline-flex rounded-full border border-border-chip bg-bg-chip p-0.5">
          {(["release", "story"] as const).map((o) => (
            <button
              key={o}
              type="button"
              role="tab"
              aria-selected={order === o}
              onClick={() => setOrder(o)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors duration-200 ease-out",
                order === o ? "bg-red-bright text-white" : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              {o === "release" ? "Release order" : "Story order"}
            </button>
          ))}
        </div>
        {hasSeries && (
          <button
            type="button"
            aria-pressed={filmsOnly}
            onClick={() => setFilmsOnly((v) => !v)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors duration-200 ease-out",
              filmsOnly
                ? "border-red-primary/50 bg-red-primary/15 text-red-bright"
                : "border-border-chip bg-bg-chip text-ink-secondary hover:text-ink-primary"
            )}
          >
            Films only
          </button>
        )}
      </div>

      <p className="mt-2 text-[11px] leading-snug text-ink-muted">
        {order === "release"
          ? "The order they came out — best for a first watch."
          : universe.storyNote ?? "The order events happen inside the story."}
        {order === "story" && universe.story.length < universe.release.length
          ? " Upcoming titles whose place in the story isn’t confirmed yet appear in Release order only."
          : ""}
      </p>

      <ol className="mt-3 max-h-[360px] space-y-1 overflow-y-auto pr-1">
        {shown.map((e, i) => {
          const isCurrent = currentKeys.includes(e.key);
          return (
            <li key={`${order}-${e.key}`} ref={isCurrent ? currentRef : undefined}>
              <button
                type="button"
                onClick={() => !isCurrent && onOpenTitle(toMovie(e.base, e.year, { genre: e.type === "series" ? "Series" : "—" }))}
                disabled={isCurrent}
                className={cn(
                  "grid w-full grid-cols-[28px_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-200 ease-out",
                  isCurrent ? "bg-red-primary/15 ring-1 ring-red-primary/40" : "hover:bg-white/5"
                )}
              >
                <span className={cn("text-center text-[13px] font-extrabold", isCurrent ? "text-red-bright" : "text-ink-muted")}>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold text-ink-primary">{e.label}</span>
                  <span className={cn("text-[11px]", e.when ? "font-semibold text-red-bright" : "text-ink-secondary")}>
                    {e.when ? `Coming ${e.when}` : e.year}
                    {e.type === "series" ? " · Series" : ""}
                  </span>
                </span>
                {isCurrent && (
                  <span className="rounded-full bg-red-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    You are here
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[10px] text-ink-faint">Curated list · reviewed {universe.reviewed}</p>
    </div>
  );
}

export default function FranchiseSection({ movie, collectionId, onOpenTitle }: FranchiseSectionProps) {
  const [franchise, setFranchise] = useState<FranchiseInfo | null>(null);
  const universes = useMemo(() => findUniverses(movie.title, movie.year), [movie.title, movie.year]);

  useEffect(() => {
    setFranchise(null);
    if (!collectionId) return;
    let cancelled = false;
    (async () => {
      for (const delay of [0, 1500]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          const res = await fetch(`/api/franchise?collectionId=${collectionId}`);
          if (res.ok) {
            const data = await res.json();
            if (!cancelled && data?.franchise) setFranchise(data.franchise as FranchiseInfo);
            return;
          }
        } catch {
          // retry once
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [collectionId]);

  const showFranchise = franchise && franchise.parts.length > 1;
  if (!showFranchise && universes.length === 0) return null;

  return (
    <section className="mt-8" aria-labelledby="franchise-title">
      <h2 id="franchise-title" className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
        WHERE TO START &amp; WHAT’S NEXT
      </h2>

      <div className="space-y-4">
        {showFranchise && (
          <div className="rounded-2xl border border-border-subtle bg-bg-card p-4">
            <h3 className="text-[16px] font-bold text-ink-primary">{franchise.name}</h3>
            <p className="mt-0.5 text-[12px] text-ink-secondary">
              Every part in release order — start at #1 for the best experience.
            </p>
            <ol className="mt-3 space-y-1">
              {franchise.parts.map((p, i) => {
                const isCurrent = p.tmdbId === movie.tmdbId || (p.title.toLowerCase() === movie.title.toLowerCase() && p.year === movie.year);
                return (
                  <li key={p.tmdbId}>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() =>
                        onOpenTitle(
                          toMovie(p.title, p.year, {
                            posterUrl: p.posterUrl,
                            tmdbId: p.tmdbId,
                            mediaType: "movie",
                            releaseDate: p.releaseDate,
                            upcoming: p.upcoming,
                          })
                        )
                      }
                      className={cn(
                        "grid w-full grid-cols-[28px_44px_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-200 ease-out",
                        isCurrent ? "bg-red-primary/15 ring-1 ring-red-primary/40" : "hover:bg-white/5"
                      )}
                    >
                      <span className={cn("text-center text-[13px] font-extrabold", isCurrent ? "text-red-bright" : "text-ink-muted")}>
                        {i + 1}
                      </span>
                      <span className="relative aspect-[2/3] overflow-hidden rounded-md border border-white/10 bg-bg-chip">
                        {p.posterUrl && (
                          <TmdbImage src={p.posterUrl} alt="" sizes="44px" className="object-cover" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink-primary">{p.title}</span>
                        <span className="text-[11px] text-ink-secondary">
                          {p.upcoming ? `Coming ${formatReleaseDate(p.releaseDate)}` : p.year}
                        </span>
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-red-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          You are here
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {universes.map(({ universe, currentKeys }) => (
          <UniverseGuide key={universe.id} universe={universe} currentKeys={currentKeys} onOpenTitle={onOpenTitle} />
        ))}
      </div>
    </section>
  );
}
