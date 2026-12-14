"use client";

import { MovieDetails } from "@/types";
import { formatReleaseDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import TmdbImage from "./TmdbImage";

interface SeasonsSectionProps {
  details: MovieDetails;
  activeSeason: number | null;
  onPick: (season: number) => void;
}

// The series version of "franchise order": every season, in order.
export default function SeasonsSection({ details, activeSeason, onPick }: SeasonsSectionProps) {
  if (details.mediaType !== "tv" || details.seasons.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="seasons-title">
      <h2 id="seasons-title" className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
        SEASONS — WATCH IN ORDER
      </h2>
      <div className="rounded-2xl border border-border-subtle bg-bg-card p-4">
        <p className="text-[12px] text-ink-secondary">
          {details.seasons.length} season{details.seasons.length === 1 ? "" : "s"}. Start at Season 1 — tap a season to
          see its own trailer.
        </p>
        <ol className="mt-3 space-y-1">
          {details.seasons.map((s) => (
            <li key={s.number}>
              <button
                type="button"
                onClick={() => onPick(s.number)}
                className={cn(
                  "grid w-full grid-cols-[44px_1fr_auto] items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-200 ease-out",
                  activeSeason === s.number ? "bg-red-primary/15 ring-1 ring-red-primary/40" : "hover:bg-white/5"
                )}
              >
                <span className="relative aspect-[2/3] overflow-hidden rounded-md border border-white/10 bg-bg-chip">
                  {s.posterUrl && <TmdbImage src={s.posterUrl} alt="" sizes="44px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold text-ink-primary">Season {s.number}</span>
                  <span className="text-[11px] text-ink-secondary">
                    {s.upcoming
                      ? `Coming ${formatReleaseDate(s.airDate)}`
                      : [s.year !== "—" ? s.year : null, s.episodes ? `${s.episodes} episodes` : null]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </span>
                <span className="rounded-full border border-border-chip px-2.5 py-1 text-[11px] font-semibold text-ink-secondary">
                  {activeSeason === s.number ? "Playing" : "Trailer"}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
