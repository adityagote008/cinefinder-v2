"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Movie, QuickPick, SearchResult, TrendingItem } from "@/types";
import { PLATFORM_OPTIONS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import CinemaTagline from "./CinemaTagline";
import HomeNav from "./HomeNav";
import HomeHero from "./HomeHero";
import TrendingCard from "./TrendingCard";
import TrendingSheet from "./TrendingSheet";
import SearchSheet from "./SearchSheet";
import { Search } from "./icons";
import QuickPickGrid from "./QuickPickGrid";
import CustomFilterButton from "./CustomFilterButton";
import SurpriseMeButton from "./SurpriseMeButton";
import CreatorCard from "./CreatorCard";
import Footer from "./Footer";

interface HomeScreenProps {
  onQuickPick: (pick: QuickPick) => void;
  onCustomFilters: () => void;
  onOpenDiscover: () => void;
  onSurpriseMe: () => void;
  surpriseLoading: boolean;
  onOpenWatchlist: () => void;
  watchlistCount: number;
  watchlist: Movie[];
  onToggleWatchlist: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
  onSelectSearchResult: (result: SearchResult) => void;
  platforms: string[];
  onTogglePlatform: (id: string) => void;
  onClearPlatforms: () => void;
}

function getGreeting(hour: number): string {
  if (hour < 5) return "Up late? 🌙";
  if (hour < 12) return "Good morning ☀️";
  if (hour < 17) return "Good afternoon 👋";
  if (hour < 21) return "Good evening 🌆";
  return "Movie night? 🍿";
}

function toMovie(item: TrendingItem): Movie {
  return {
    title: item.title,
    year: item.year,
    genre: item.genre,
    rating: item.rating ? `${item.rating}/10` : "N/A",
    reason: "Trending this week on CineFinder.",
    posterUrl: item.posterUrl,
    tmdbId: item.tmdbId,
    mediaType: item.mediaType,
    releaseDate: item.releaseDate,
    upcoming: item.upcoming,
  };
}

// Remembered between visits to Home so coming back from another screen
// doesn't flash a loading state again.
let trendingCache: TrendingItem[] | null = null;

export default function HomeScreen({
  onQuickPick,
  onCustomFilters,
  onOpenDiscover,
  onSurpriseMe,
  surpriseLoading,
  onOpenWatchlist,
  watchlistCount,
  watchlist,
  onToggleWatchlist,
  onSelectMovie,
  onSelectSearchResult,
  platforms,
  onTogglePlatform,
  onClearPlatforms,
}: HomeScreenProps) {
  const [items, setItems] = useState<TrendingItem[]>(trendingCache ?? []);
  const [loading, setLoading] = useState(trendingCache === null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  // Greeting depends on the viewer's local time, so it is set after mount
  // to avoid a server/client mismatch.
  const [greeting, setGreeting] = useState<string | null>(null);

  useEffect(() => {
    setGreeting(getGreeting(new Date().getHours()));
  }, []);

  useEffect(() => {
    if (trendingCache) return;
    let cancelled = false;
    fetch("/api/trending")
      .then((res) => res.json())
      .then((data) => {
        const list: TrendingItem[] = Array.isArray(data?.items) ? data.items : [];
        if (list.length) trendingCache = list;
        if (!cancelled) setItems(list);
      })
      .catch(() => {
        // No trending data — the hero falls back to a static welcome.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A different featured pick each day, from the top of this week's trending.
  const featured = useMemo(() => {
    if (items.length === 0) return null;
    // Prefer titles that are already out — it is "tonight's pick".
    const released = items.filter((i) => !i.upcoming);
    const pool = (released.length ? released : items).slice(0, 8);
    return pool[new Date().getDate() % pool.length];
  }, [items]);

  const isSaved = useCallback(
    (item: TrendingItem) =>
      watchlist.some((m) => m.title.toLowerCase() === item.title.toLowerCase()),
    [watchlist]
  );

  const closeSheet = useCallback(() => setSheetOpen(false), []);

  const handleSelectTrending = useCallback(
    (item: TrendingItem) => {
      setSheetOpen(false);
      onSelectMovie(toMovie(item));
    },
    [onSelectMovie]
  );

  const chipOptions = PLATFORM_OPTIONS.filter((p) => p.id !== "any-platform");

  return (
    <div className="min-h-screen lg:pl-64">
      <HomeNav onSearch={() => setSearchOpen(true)} onDiscover={onOpenDiscover} onYou={onOpenWatchlist} savedCount={watchlistCount} />

      <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">
        <header className="flex items-center justify-between gap-3 lg:hidden">
          <div className="leading-tight">
            <h1 className="text-[24px] font-extrabold tracking-tight">
              <span className="text-ink-primary">Cine</span>
              <span className="text-red-primary">Finder</span>
            </h1>
            <CinemaTagline className="mt-0.5" />
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search movies and shows"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border-chip bg-bg-chip text-ink-primary"
          >
            <Search className="h-5 w-5" />
          </button>
        </header>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="mb-5 hidden h-12 w-full max-w-xl items-center gap-3 rounded-full border border-border-chip bg-bg-chip px-5 text-left text-[15px] text-ink-muted transition-colors duration-200 ease-out hover:border-ink-muted/50 hover:text-ink-secondary lg:flex"
        >
          <Search className="h-5 w-5" />
          Search any movie or show…
        </button>

        <div
          className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-0 lg:flex-wrap lg:px-0"
          role="group"
          aria-label="Your streaming platforms"
        >
          <button
            type="button"
            onClick={onClearPlatforms}
            aria-pressed={platforms.length === 0}
            className={cn(
              "h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium transition-colors duration-200 ease-out",
              platforms.length === 0
                ? "border-transparent bg-red-bright font-semibold text-white"
                : "border-border-chip bg-bg-chip text-ink-secondary hover:text-ink-primary"
            )}
          >
            All
          </button>
          {chipOptions.map((p) => {
            const on = platforms.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onTogglePlatform(p.id)}
                aria-pressed={on}
                className={cn(
                  "h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium transition-colors duration-200 ease-out",
                  on
                    ? "border-transparent bg-red-bright font-semibold text-white"
                    : "border-border-chip bg-bg-chip text-ink-secondary hover:text-ink-primary"
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {greeting && <p className="mb-1 text-[14px] font-medium text-ink-secondary">{greeting}</p>}
          <h2 className="text-[26px] font-bold leading-tight tracking-tight sm:text-[32px] lg:text-[38px]">
            What’s the mood tonight?
          </h2>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:gap-6">
          <HomeHero
            item={featured}
            loading={loading}
            isSaved={featured ? isSaved(featured) : false}
            onOpen={handleSelectTrending}
            onToggleSave={(item) => onToggleWatchlist(toMovie(item))}
            onDiscover={onCustomFilters}
          />
          <div className="grid content-start gap-4">
            <TrendingCard items={items} loading={loading} onOpen={() => setSheetOpen(true)} />
            <CustomFilterButton onClick={onCustomFilters} />
            <SurpriseMeButton onClick={onSurpriseMe} loading={surpriseLoading} />
          </div>
        </div>

        <QuickPickGrid onSelect={onQuickPick} />
        <CreatorCard />
        <Footer />
      </main>

      <SearchSheet
        open={searchOpen}
        onClose={closeSearch}
        onSelect={(r) => {
          setSearchOpen(false);
          onSelectSearchResult(r);
        }}
      />

      <TrendingSheet
        open={sheetOpen}
        items={items}
        onClose={closeSheet}
        onSelect={handleSelectTrending}
      />
    </div>
  );
}
