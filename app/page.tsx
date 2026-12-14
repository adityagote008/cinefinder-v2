"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FILTER_GROUPS, LANGUAGE_OPTIONS, RUNTIME_OPTIONS, PLATFORM_OPTIONS } from "@/lib/constants";
import {
  getLegacyWatchlist,
  getWatchlist,
  mergeWatchlist,
  SyncData,
  takeMigrationTurn,
  toggleWatchlist,
} from "@/lib/watchlist";
import {
  addToCollection,
  getCollection,
  isInCollection,
  isUnreleased,
  mergeIntoCollection,
  removeFromCollection,
} from "@/lib/collections";
import { loadSavedPrefs, savePrefs } from "@/lib/preferences";
import { Movie, QuickPick, Screen, SearchResult } from "@/types";
import { useFilters } from "@/hooks/useFilters";
import HomeScreen from "@/components/HomeScreen";
import PlatformsScreen from "@/components/PlatformsScreen";
import PreferencesScreen from "@/components/PreferencesScreen";
import FiltersScreen from "@/components/FiltersScreen";
import ResultsScreen from "@/components/ResultsScreen";
import MovieDetailsScreen from "@/components/MovieDetailsScreen";
import WatchlistScreen from "@/components/WatchlistScreen";
import DiscoverScreen from "@/components/DiscoverScreen";

interface ResultsContext {
  title: string;
  mood: string[];
  genre: string[];
  category: string[];
  style: string[];
  searchQuery: string;
  platforms: string[];
  languages: string[];
  runtimes: string[];
}

function labelFor(options: { id: string; label: string }[], id: string): string {
  return options.find((o) => o.id === id)?.label ?? id;
}

export default function Page() {
  const [screen, setScreen] = useState<Screen>("home");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resultsCtx, setResultsCtx] = useState<ResultsContext | null>(null);

  const [pendingQuickPick, setPendingQuickPick] = useState<QuickPick | null>(null);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  // Where "Back" should go from the details screen — normally "results",
  // but a shared link has no results list behind it, so it goes home instead.
  const [detailsBackTarget, setDetailsBackTarget] = useState<Screen>("results");
  const [deepLinkLoading, setDeepLinkLoading] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("movie")
  );

  // Handles arriving via a shared "Send to a friend" link
  // (?movie=<tmdbId>&type=movie|tv) — fetches that title's details and
  // jumps straight to the details screen instead of the home screen.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tmdbId = params.get("movie");
    const mediaType = params.get("type");
    if (!tmdbId || (mediaType !== "movie" && mediaType !== "tv")) return;

    let cancelled = false;
    setDeepLinkLoading(true);

    fetch("/api/movie-details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: Number(tmdbId), mediaType }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data?.details) return;
        const d = data.details;
        setSelectedMovie({
          title: d.title,
          year: d.year,
          genre: d.genre,
          rating: d.rating,
          reason: "Shared with you via CineFinder.",
          posterUrl: d.posterUrl ?? null,
          tmdbId: Number(tmdbId),
          mediaType,
        });
        setDetailsBackTarget("home");
        setScreen("details");
      })
      .catch(() => {
        // Broken/expired share link — just land on the normal home screen.
      })
      .finally(() => {
        if (!cancelled) setDeepLinkLoading(false);
      });

    // Clean the URL so refreshing or navigating away doesn't keep
    // re-triggering this, and Reset behaves normally afterward.
    window.history.replaceState({}, "", window.location.pathname);

    return () => {
      cancelled = true;
    };
  }, []);

  // Where to return to when the person taps "Back" from the Watchlist —
  // whichever screen they opened it from.
  const [screenBeforeWatchlist, setScreenBeforeWatchlist] = useState<Screen>("home");

  // Personal, device-only saved titles (no backend/database involved).
  const [watchlist, setWatchlist] = useState<Movie[]>([]);
  useEffect(() => {
    setWatchlist(getWatchlist());
  }, []);

  const handleOpenWatchlist = useCallback(() => {
    setScreenBeforeWatchlist(screen);
    setScreen("watchlist");
  }, [screen]);

  // "Must Watch" (watch later) and "Watched" collections — device-only, like
  // the watchlist. Marking something watched takes it off Must Watch.
  const [mustWatch, setMustWatch] = useState<Movie[]>([]);
  const [watched, setWatched] = useState<Movie[]>([]);
  useEffect(() => {
    let mw = getCollection("mustWatch");
    let w = getCollection("watched");
    // One-time: what used to be "saved for later" now lives in Must Watch.
    // (The old list is left in storage untouched, as a backup.)
    if (takeMigrationTurn()) {
      for (const m of getLegacyWatchlist()) {
        if (!isInCollection(w, m.title)) mw = addToCollection("mustWatch", mw, m);
      }
    }
    // Anything unreleased that ended up in Watched belongs in Must Watch.
    for (const m of w.filter(isUnreleased)) {
      mw = addToCollection("mustWatch", mw, m);
      w = removeFromCollection("watched", w, m.title);
    }
    setMustWatch(mw);
    setWatched(w);
  }, []);

  // A title is in Must Watch OR Watched, never both: choosing one moves it
  // out of the other. (Unreleased titles can only be Must Watch.)
  const handleToggleMustWatch = useCallback(
    (movie: Movie) => {
      if (isInCollection(mustWatch, movie.title)) {
        setMustWatch(removeFromCollection("mustWatch", mustWatch, movie.title));
        return;
      }
      setWatched((prev) => removeFromCollection("watched", prev, movie.title));
      setMustWatch(addToCollection("mustWatch", mustWatch, movie));
    },
    [mustWatch]
  );

  const handleToggleWatched = useCallback(
    (movie: Movie) => {
      if (isInCollection(watched, movie.title)) {
        setWatched(removeFromCollection("watched", watched, movie.title));
        return;
      }
      if (isUnreleased(movie)) return; // can't have watched something that isn't out yet
      setMustWatch((mw) => removeFromCollection("mustWatch", mw, movie.title));
      setWatched(addToCollection("watched", watched, movie));
    },
    [watched]
  );

  // Crown / un-crown. A crowned title is, by definition, one you have watched
  // and loved — so crowning also marks it Watched and takes it off Must Watch,
  // and an unreleased title can't be crowned yet.
  const handleToggleWatchlist = useCallback(
    (movie: Movie) => {
      if (isInCollection(watchlist, movie.title)) {
        setWatchlist(toggleWatchlist(watchlist, movie));
        return;
      }
      if (isUnreleased(movie)) return;
      setWatchlist(toggleWatchlist(watchlist, movie));
      setMustWatch((mw) => removeFromCollection("mustWatch", mw, movie.title));
      setWatched((prev) => addToCollection("watched", prev, movie));
    },
    [watchlist]
  );

  // Details discovered a title in "Watched" that isn't released yet: fix it.
  const handleUnreleasedDetected = useCallback((movie: Movie) => {
    setWatched((prev) => removeFromCollection("watched", prev, movie.title));
    setMustWatch((prev) => addToCollection("mustWatch", prev, movie));
  }, []);

  const handleSelectSearch = useCallback(
    (r: SearchResult) => {
      setSelectedMovie({
        title: r.title,
        year: r.year,
        genre: "—",
        rating: r.rating ? `${r.rating}/10` : "N/A",
        reason: r.overview,
        posterUrl: r.posterUrl,
        tmdbId: r.tmdbId,
        mediaType: r.mediaType,
        releaseDate: r.releaseDate,
        upcoming: r.upcoming,
      });
      setDetailsBackTarget(screen === "discover" ? "discover" : "home");
      setScreen("details");
    },
    [screen]
  );

  // Pasting a sync code: adds what's missing to all three lists. Anything
  // that arrives as Watched also leaves Must Watch.
  const handleImportSync = useCallback(
    (data: SyncData) => {
      const nextWatchlist = mergeWatchlist(watchlist, data.watchlist);
      const nextWatched = mergeIntoCollection("watched", watched, data.watched);
      const nextMust = mergeIntoCollection("mustWatch", mustWatch, data.mustWatch, nextWatched);
      setWatchlist(nextWatchlist);
      setWatched(nextWatched);
      setMustWatch(nextMust);
      return {
        watchlist: nextWatchlist.length - watchlist.length,
        watched: nextWatched.length - watched.length,
        mustWatch: data.mustWatch.filter(
          (m) => !isInCollection(mustWatch, m.title) && !isInCollection(nextWatched, m.title)
        ).length,
      };
    },
    [watchlist, watched, mustWatch]
  );

  const [discoverTab, setDiscoverTab] = useState<"must" | "watched">("must");
  const handleOpenDiscover = useCallback(() => {
    setDiscoverTab("must");
    setScreen("discover");
  }, []);
  const handleOpenDiscoverTab = useCallback((tab: "must" | "watched") => {
    setDiscoverTab(tab);
    setScreen("discover");
  }, []);

  // Opening another title from inside the details screen (a franchise or
  // universe entry): same back target, new title, back to the top.
  const handleOpenTitle = useCallback((movie: Movie) => {
    setSelectedMovie(movie);
    window.scrollTo({ top: 0 });
  }, []);

  // Slide 2 + Slide 3 state — precision-narrowing preferences (all multi-select)
  // Starts from whatever was saved last time, same as the filters above.
  const [platforms, setPlatforms] = useState<string[]>(
    () => loadSavedPrefs()?.platforms ?? []
  );
  const [languages, setLanguages] = useState<string[]>(
    () => loadSavedPrefs()?.languages ?? []
  );
  const [runtimes, setRuntimes] = useState<string[]>(
    () => loadSavedPrefs()?.runtimes ?? []
  );

  useEffect(() => {
    savePrefs({ platforms, languages, runtimes });
  }, [platforms, languages, runtimes]);

  const { filters, toggle, setSearchQuery, clearAll, totalCount } = useFilters();

  const togglePlatform = useCallback((id: string) => {
    setPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }, []);

  const toggleLanguage = useCallback((id: string) => {
    setLanguages((prev) =>
      prev.includes(id) ? prev.filter((l) => l !== id) : [...prev, id]
    );
  }, []);

  const toggleRuntime = useCallback((id: string) => {
    setRuntimes((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  }, []);

  const labelsForGroup = useCallback(
    (groupKey: "mood" | "genre" | "category" | "style") => {
      const group = FILTER_GROUPS.find((g) => g.key === groupKey);
      if (!group) return [];
      return group.options
        .filter((opt) => filters[groupKey].includes(opt.id))
        .map((opt) => opt.label);
    },
    [filters]
  );

  const canSubmit = useMemo(
    () => totalCount > 0 || pendingQuickPick !== null,
    [totalCount, pendingQuickPick]
  );

  const fetchRecommendations = useCallback(
    async (
      ctx: ResultsContext,
      excludeTitles: string[],
      count: number,
      onMovie?: (movie: Movie) => void
    ) => {
      setLoading(true);
      setError(null);
      setNotice(null);
      try {
        const requestBody = JSON.stringify({
            mood: ctx.mood,
            genre: ctx.genre,
            category: ctx.category,
            style: ctx.style,
            searchQuery: ctx.searchQuery,
            platforms: ctx.platforms.map((id) => labelFor(PLATFORM_OPTIONS, id)),
            languages: ctx.languages.map((id) => labelFor(LANGUAGE_OPTIONS, id)),
            runtimes: ctx.runtimes.map((id) => labelFor(RUNTIME_OPTIONS, id)),
            // Soft personalization signal — the AI is told to use this only
            // as a taste hint, never a hard requirement.
            // Crown Jewels = the viewer's all-time favourites: the best taste signal.
            tasteSignals: watchlist.slice(0, 8).map((m) => m.title),
            // Never suggest something they have already watched.
            excludeTitles: [...excludeTitles, ...watched.map((m) => m.title)].slice(0, 80),
            count,
            stream: true,
        });
        // One automatic retry if the connection drops (e.g. server restarting).
        const send = () =>
          fetch("/api/recommend", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: requestBody,
          });
        let res: Response;
        try {
          res = await send();
        } catch {
          await new Promise((r) => setTimeout(r, 1200));
          res = await send();
        }
        // Titles arrive one per line as soon as they are ready.
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error ?? "Something went wrong.");
        }
        const collected: Movie[] = [];
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let pending = "";
        const handleLine = (line: string) => {
          if (!line.trim()) return;
          const msg = JSON.parse(line);
          if (msg.type === "movie") {
            collected.push(msg.movie as Movie);
            onMovie?.(msg.movie as Movie);
          } else if (msg.type === "notice") {
            setNotice(typeof msg.message === "string" ? msg.message : null);
          } else if (msg.type === "error") {
            throw new Error(msg.message || "Something went wrong.");
          }
        };
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            pending += decoder.decode(value, { stream: true });
            let nl: number;
            while ((nl = pending.indexOf("\n")) !== -1) {
              handleLine(pending.slice(0, nl));
              pending = pending.slice(nl + 1);
            }
          }
          handleLine(pending);
        } catch (streamErr) {
          // Keep whatever already arrived; only fail if nothing did.
          if (collected.length === 0) throw streamErr;
        }
        return collected;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong.";
        setError(
          message === "Failed to fetch"
            ? "Couldn’t reach the server. Check your connection and tap Show 5 More to try again."
            : message
        );
        return [];
      } finally {
        setLoading(false);
      }
    },
    [watchlist, watched]
  );

  const handleQuickPick = useCallback((pick: QuickPick) => {
    setPendingQuickPick(pick);
    setScreen("platforms");
  }, []);

  // Opens a title picked on Home (featured pick or trending list) straight
  // on its details screen; "Back" returns to Home.
  const handleSelectFromHome = useCallback((movie: Movie) => {
    setSelectedMovie(movie);
    setDetailsBackTarget("home");
    setScreen("details");
  }, []);

  const handleCustomFilters = useCallback(() => {
    setPendingQuickPick(null);
    setScreen("platforms");
  }, []);

  // Zero-click instant pick — skips Platforms/Preferences/Filters entirely
  // and goes straight to results. Randomizes a mood + genre pairing each
  // time so repeated presses actually feel different, not just the same
  // generic "surprise me" prompt.
  const handleSurpriseMe = useCallback(async () => {
    const moodGroup = FILTER_GROUPS.find((g) => g.key === "mood");
    const genreGroup = FILTER_GROUPS.find((g) => g.key === "genre");
    const randomMood = moodGroup
      ? moodGroup.options[Math.floor(Math.random() * moodGroup.options.length)]
      : null;
    const randomGenre = genreGroup
      ? genreGroup.options[Math.floor(Math.random() * genreGroup.options.length)]
      : null;

    const flavor = [randomMood?.label, randomGenre?.label].filter(Boolean).join(", ");
    const searchQuery = flavor
      ? `Surprise me with something excellent and a bit ${flavor.toLowerCase()} — anything goes, be bold and varied.`
      : "Surprise me with something excellent — anything goes, be bold and varied.";

    const ctx: ResultsContext = {
      title: "Surprise Me",
      mood: [],
      genre: [],
      category: [],
      style: [],
      searchQuery,
      platforms: [],
      languages: [],
      runtimes: [],
    };
    setPendingQuickPick(null);
    setResultsCtx(ctx);
    setMovies([]);
    setScreen("results");
    const newMovies = await fetchRecommendations(ctx, [], 5, (m) => setMovies((prev) => [...prev, m]));
    setMovies(newMovies);
  }, [fetchRecommendations]);

  // Lets the step dots (or a screen's own "Back" link) jump directly to any
  // step already reached — never forward to one that hasn't been visited yet.
  const handleStepClick = useCallback((step: number) => {
    if (step === 1) setScreen("platforms");
    else if (step === 2) setScreen("preferences");
    else if (step === 3) setScreen("filters");
  }, []);

  const handleFindMovies = useCallback(async () => {
    const filterLabels = {
      mood: labelsForGroup("mood"),
      genre: labelsForGroup("genre"),
      category: labelsForGroup("category"),
      style: labelsForGroup("style"),
    };

    const title = pendingQuickPick
      ? pendingQuickPick.label
      : filterLabels.mood[0] ?? filterLabels.genre[0] ?? filterLabels.category[0] ?? filterLabels.style[0] ?? "Your Picks";

    const searchQuery = pendingQuickPick
      ? [pendingQuickPick.label, filters.searchQuery].filter(Boolean).join(". ")
      : filters.searchQuery;

    const ctx: ResultsContext = {
      title,
      mood: filterLabels.mood,
      genre: filterLabels.genre,
      category: filterLabels.category,
      style: filterLabels.style,
      searchQuery,
      platforms,
      languages,
      runtimes,
    };
    setResultsCtx(ctx);
    setMovies([]);
    setScreen("results");
    const newMovies = await fetchRecommendations(ctx, [], 5, (m) => setMovies((prev) => [...prev, m]));
    setMovies(newMovies);
  }, [
    filters.searchQuery,
    labelsForGroup,
    pendingQuickPick,
    fetchRecommendations,
    platforms,
    languages,
    runtimes,
  ]);

  const handleShowMore = useCallback(async () => {
    if (!resultsCtx) return;
    const existingTitles = movies.map((m) => m.title);
    // Each new title is appended the moment it arrives.
    await fetchRecommendations(resultsCtx, existingTitles, 5, (m) => setMovies((prev) => [...prev, m]));
  }, [resultsCtx, movies, fetchRecommendations]);

  const handleSelectMovie = useCallback((movie: Movie) => {
    setSelectedMovie(movie);
    setDetailsBackTarget("results");
    setScreen("details");
  }, []);

  const handleBackFromDetails = useCallback(() => {
    setSelectedMovie(null);
    setScreen(detailsBackTarget);
  }, [detailsBackTarget]);

  const handleReset = useCallback(() => {
    clearAll();
    setPlatforms([]);
    setLanguages([]);
    setRuntimes([]);
    setPendingQuickPick(null);
    setMovies([]);
    setResultsCtx(null);
    setError(null);
    setNotice(null);
    setSelectedMovie(null);
    setScreen("home");
    // Note: the watchlist is intentionally NOT cleared on reset — it's
    // meant to persist across sessions, that's the whole point of it.
  }, [clearAll]);

  if (deepLinkLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <p className="text-[14px] text-ink-muted">Opening your shared pick…</p>
      </div>
    );
  }

  if (screen === "home") {
    return (
      <HomeScreen
        onQuickPick={handleQuickPick}
        onCustomFilters={handleCustomFilters}
        onOpenDiscover={handleOpenDiscover}
        onSurpriseMe={handleSurpriseMe}
        surpriseLoading={loading}
        onOpenWatchlist={handleOpenWatchlist}
        watchlistCount={watchlist.length}
        watchlist={watchlist}
        onToggleWatchlist={handleToggleWatchlist}
        onSelectMovie={handleSelectFromHome}
        onSelectSearchResult={handleSelectSearch}
        platforms={platforms}
        onTogglePlatform={togglePlatform}
        onClearPlatforms={() => setPlatforms([])}
      />
    );
  }

  if (screen === "platforms") {
    return (
      <PlatformsScreen
        selected={platforms}
        onToggle={togglePlatform}
        onContinue={() => setScreen("preferences")}
        onSkip={() => setScreen("preferences")}
        onReset={handleReset}
      />
    );
  }

  if (screen === "preferences") {
    return (
      <PreferencesScreen
        languages={languages}
        runtimes={runtimes}
        onToggleLanguage={toggleLanguage}
        onToggleRuntime={toggleRuntime}
        onContinue={() => setScreen("filters")}
        onSkip={() => setScreen("filters")}
        onBack={() => setScreen("platforms")}
        onStepClick={handleStepClick}
        onReset={handleReset}
      />
    );
  }

  if (screen === "filters") {
    return (
      <FiltersScreen
        filters={filters}
        totalCount={totalCount}
        canSubmit={canSubmit}
        onToggle={toggle}
        onSearchChange={setSearchQuery}
        onClearAll={clearAll}
        onReset={handleReset}
        onFindMovies={handleFindMovies}
        onOpenWatchlist={handleOpenWatchlist}
        watchlistCount={watchlist.length}
        onBack={() => setScreen("preferences")}
        onStepClick={handleStepClick}
      />
    );
  }

  if (screen === "details" && selectedMovie) {
    const backLabel =
      detailsBackTarget === "home"
        ? "Back to home"
        : detailsBackTarget === "watchlist"
        ? "Back to Crown Jewels"
        : detailsBackTarget === "discover"
        ? "Back to Discover"
        : "Back to results";
    return (
      <MovieDetailsScreen
        movie={selectedMovie}
        onBack={handleBackFromDetails}
        onReset={handleReset}
        isSaved={watchlist.some(
          (m) => m.title.toLowerCase() === selectedMovie.title.toLowerCase()
        )}
        onToggleWatchlist={handleToggleWatchlist}
        onOpenWatchlist={handleOpenWatchlist}
        watchlistCount={watchlist.length}
        backLabel={backLabel}
        isMustWatch={isInCollection(mustWatch, selectedMovie.title)}
        isWatched={isInCollection(watched, selectedMovie.title)}
        onToggleMustWatch={handleToggleMustWatch}
        onToggleWatched={handleToggleWatched}
        onOpenTitle={handleOpenTitle}
        onUnreleasedDetected={handleUnreleasedDetected}
      />
    );
  }

  if (screen === "discover") {
    return (
      <DiscoverScreen
        key={discoverTab}
        initialTab={discoverTab}
        mustWatch={mustWatch}
        watched={watched}
        watchlist={watchlist}
        onCustomFilters={handleCustomFilters}
        onHome={() => setScreen("home")}
        onOpenWatchlist={handleOpenWatchlist}
        onSelectSearchResult={handleSelectSearch}
        onSelectMovie={(movie) => {
          setSelectedMovie(movie);
          setDetailsBackTarget("discover");
          setScreen("details");
        }}
        onToggleWatchlist={handleToggleWatchlist}
        onToggleMustWatch={handleToggleMustWatch}
        onToggleWatched={handleToggleWatched}
      />
    );
  }

  if (screen === "watchlist") {
    return (
      <WatchlistScreen
        watchlist={watchlist}
        mustWatch={mustWatch}
        watched={watched}
        onOpenDiscover={handleOpenDiscoverTab}
        onSelectMovie={(movie) => {
          setSelectedMovie(movie);
          setDetailsBackTarget("watchlist");
          setScreen("details");
        }}
        onToggleWatchlist={handleToggleWatchlist}
        onImport={handleImportSync}
        onBack={() => setScreen(screenBeforeWatchlist)}
        onReset={handleReset}
      />
    );
  }

  return (
    <ResultsScreen
      title={resultsCtx?.title ?? "Your Picks"}
      movies={movies}
      loading={loading}
      error={error}
      notice={notice}
      onShowMore={handleShowMore}
      onAdjustFilters={() => setScreen("filters")}
      onReset={handleReset}
      onSelectMovie={handleSelectMovie}
      watchlist={watchlist}
      onToggleWatchlist={handleToggleWatchlist}
      onOpenWatchlist={handleOpenWatchlist}
    />
  );
}
