"use client";

import TmdbImage from "./TmdbImage";
import { TrendingItem } from "@/types";
import { ChevronRight, Flame } from "./icons";

interface TrendingCardProps {
  items: TrendingItem[];
  loading: boolean;
  onOpen: () => void;
}

export default function TrendingCard({ items, loading, onOpen }: TrendingCardProps) {
  if (loading) {
    return (
      <div
        className="h-[196px] animate-pulse rounded-3xl border border-border-subtle bg-bg-card"
        aria-hidden="true"
      />
    );
  }
  if (items.length === 0) return null;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="group w-full rounded-3xl border border-white/10 bg-white/[0.04] p-5 text-left backdrop-blur-xl transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-red-primary/50"
    >
      <div className="flex items-center gap-2.5">
        <Flame className="h-5 w-5 text-red-bright" />
        <span className="text-[17px] font-bold">Trending now</span>
        <ChevronRight className="ml-auto h-5 w-5 text-ink-secondary transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
      </div>
      <p className="mb-4 mt-1.5 text-[13px] text-ink-secondary">
        Top {items.length} this week · tap for ratings
      </p>
      <div className="grid grid-cols-4 gap-2.5">
        {items.slice(0, 4).map((item) => (
          <div
            key={`${item.mediaType}-${item.tmdbId}`}
            className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-bg-chip"
          >
            {item.posterUrl && (
              <TmdbImage
                src={item.posterUrl}
                alt=""
                sizes="(min-width: 1024px) 90px, 22vw"
                className="object-cover"
              />
            )}
          </div>
        ))}
      </div>
    </button>
  );
}
