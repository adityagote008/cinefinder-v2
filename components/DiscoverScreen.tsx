"use client";

import { useState } from "react";
import { Movie, SearchResult } from "@/types";
import { cn } from "@/lib/utils";
import { isInCollection } from "@/lib/collections";
import HomeNav from "./HomeNav";
import MovieCard from "./MovieCard";
import CinemaTagline from "./CinemaTagline";
import SearchSheet from "./SearchSheet";
import { Bookmark, CheckCircle, Compass } from "./icons";

interface DiscoverScreenProps {
  mustWatch: Movie[];
  watched: Movie[];
  watchlist: Movie[];
  onCustomFilters: () => void;
  onHome: () => void;
  onOpenWatchlist: () => void;
  onSelectMovie: (movie: Movie) => void;
  onSelectSearchResult: (result: SearchResult) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onToggleMustWatch: (movie: Movie) => void;
  onToggleWatched: (movie: Movie) => void;
  initialTab?: "must" | "watched";
}

export default function DiscoverScreen({
  mustWatch,
  watched,
  watchlist,
  onCustomFilters,
  onHome,
  onOpenWatchlist,
  onSelectMovie,
  onSelectSearchResult,
  onToggleWatchlist,
  onToggleMustWatch,
  onToggleWatched,
  initialTab = "must",
}: DiscoverScreenProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [tab, setTab] = useState<"must" | "watched">(initialTab);
  const list = tab === "must" ? mustWatch : watched;

  return (
    <div className="min-h-screen lg:pl-64">
      <HomeNav
        active="discover"
        onHome={onHome}
        onSearch={() => setSearchOpen(true)}
        onDiscover={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        onYou={onOpenWatchlist}
        savedCount={watchlist.length}
      />

      <main className="mx-auto w-full max-w-[1000px] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">
        <CinemaTagline className="mb-2" />
        <h1 className="text-[28px] font-extrabold tracking-tight sm:text-[34px]">Discover</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          Find something new, or come back to the titles you’ve set aside.
        </p>

        <button
          type="button"
          onClick={onCustomFilters}
          className="group relative mt-5 flex w-full items-center gap-4 overflow-hidden rounded-card border border-red-primary/35 bg-gradient-to-br from-red-deep to-red-darker p-5 text-left shadow-[0_24px_60px_-28px_rgba(224,32,47,0.6)] transition-transform duration-200 ease-out hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
            <Compass className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block text-[18px] font-bold">Find with filters</span>
            <span className="block text-[13px] text-rose-100/80">
              Pick platforms, language, mood and style — get your perfect watch.
            </span>
          </span>
        </button>

        <div className="mt-8 flex items-center gap-2" role="tablist" aria-label="Your collections">
          {(
            [
              { id: "must", label: "Must Watch", count: mustWatch.length, Icon: Bookmark },
              { id: "watched", label: "Watched", count: watched.length, Icon: CheckCircle },
            ] as const
          ).map(({ id, label, count, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-200 ease-out",
                tab === id
                  ? "border-transparent bg-red-bright text-white"
                  : "border-border-chip bg-bg-chip text-ink-secondary hover:text-ink-primary"
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
              <span className={cn("rounded-full px-2 text-[12px]", tab === id ? "bg-black/25" : "bg-white/10")}>{count}</span>
            </button>
          ))}
        </div>

        <p className="mt-3 text-[13px] text-ink-secondary">
          {tab === "must"
            ? "Titles you promised yourself you’ll watch — a trailer got you, a friend swore by it, or it just looks too good to miss."
            : "Everything you’ve already watched, so CineFinder never has to guess twice."}
        </p>

        {list.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-border-chip p-8 text-center">
            <p className="text-[15px] font-semibold">
              {tab === "must" ? "No Must Watch titles yet" : "Nothing marked as watched yet"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-ink-secondary">
              {tab === "must"
                ? "Open any title and tap Must Watch to keep it here for later."
                : "Open any title and tap Watched once you’ve seen it."}
            </p>
          </div>
        ) : (
          <ul className="mt-5 space-y-4">
            {list.map((movie, i) => (
              <li key={movie.title}>
                <MovieCard
                  movie={movie}
                  index={i}
                  onSelect={onSelectMovie}
                  isSaved={isInCollection(watchlist, movie.title)}
                  onToggleWatchlist={onToggleWatchlist}
                />
                <div className="mt-2 flex flex-wrap gap-2 px-1">
                  {tab === "must" ? (
                    <button
                      type="button"
                      onClick={() => onToggleWatched(movie)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-[12px] font-semibold text-emerald-300 transition-colors duration-200 ease-out hover:bg-emerald-500/20"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      I watched it
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleMustWatch(movie)} // moves it from Watched back to Must Watch
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-chip bg-bg-chip px-3.5 text-[12px] font-semibold text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      Watch again later
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (tab === "must" ? onToggleMustWatch(movie) : onToggleWatched(movie))}
                    className="inline-flex h-9 items-center rounded-full border border-border-chip bg-bg-chip px-3.5 text-[12px] font-semibold text-ink-secondary transition-colors duration-200 ease-out hover:border-red-900/50 hover:text-red-primary"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      <SearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={(r) => {
          setSearchOpen(false);
          onSelectSearchResult(r);
        }}
      />
    </div>
  );
}
