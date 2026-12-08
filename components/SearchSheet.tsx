"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SearchResult } from "@/types";
import { Search, Star, X } from "./icons";
import TmdbImage from "./TmdbImage";

interface SearchSheetProps {
  open: boolean;
  onClose: () => void;
  onSelect: (result: SearchResult) => void;
}

type Status = "idle" | "loading" | "done" | "error";

function formatComing(releaseDate: string | null): string {
  if (!releaseDate) return "Coming soon";
  const d = new Date(`${releaseDate}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? "Coming soon"
    : `Coming ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
}

export default function SearchSheet({ open, onClose, onSelect }: SearchSheetProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<Status>("idle");

  // Open: lock page scroll, focus the box, close on Escape.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  // Debounced search (waits for a pause in typing, cancels stale requests).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    setStatus("loading");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        const data = await res.json();
        setResults(Array.isArray(data?.results) ? data.results : []);
        setStatus("done");
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") setStatus("error");
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-md md:p-6 md:pt-[8vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search movies and shows"
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[100dvh] w-full flex-col bg-[#0e0b0c] md:max-h-[80vh] md:max-w-2xl md:rounded-[24px] md:border md:border-white/10 md:shadow-[0_30px_90px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-3">
              <Search className="h-5 w-5 shrink-0 text-ink-secondary" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any movie or show…"
                aria-label="Search any movie or show"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-[17px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain px-2 pb-4 pt-2">
              {status === "idle" && (
                <p className="px-3 py-8 text-center text-[14px] text-ink-secondary">
                  Type a title — a movie, a series, anything from any country.
                </p>
              )}
              {status === "loading" && (
                <p className="px-3 py-8 text-center text-[14px] text-ink-secondary">Searching…</p>
              )}
              {status === "error" && (
                <p className="px-3 py-8 text-center text-[14px] text-red-primary">
                  Couldn’t reach the movie database. Check your connection and try again.
                </p>
              )}
              {status === "done" && results.length === 0 && (
                <p className="px-3 py-8 text-center text-[14px] text-ink-secondary">
                  No titles found for “{query.trim()}”. Check the spelling or try fewer words.
                </p>
              )}
              {status === "done" && results.length > 0 && (
                <ul>
                  {results.map((r) => (
                    <li key={`${r.mediaType}-${r.tmdbId}`}>
                      <button
                        type="button"
                        onClick={() => onSelect(r)}
                        className="grid w-full grid-cols-[48px_1fr_auto] items-center gap-3.5 rounded-2xl p-2.5 text-left transition-colors duration-200 ease-out hover:bg-white/5"
                      >
                        <span className="relative aspect-[2/3] overflow-hidden rounded-lg border border-white/10 bg-bg-chip">
                          {r.posterUrl && <TmdbImage src={r.posterUrl} alt="" sizes="48px" className="object-cover" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-semibold">{r.title}</span>
                          <span className="block truncate text-[12px] text-ink-secondary">
                            {[r.year !== "—" ? r.year : null, r.mediaType === "tv" ? "Series" : "Movie"]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {r.overview && (
                            <span className="mt-0.5 line-clamp-1 block text-[12px] text-ink-muted">{r.overview}</span>
                          )}
                        </span>
                        {r.upcoming ? (
                          <span className="rounded-full bg-red-primary/15 px-2.5 py-1.5 text-[11px] font-bold text-red-bright">
                            {formatComing(r.releaseDate)}
                          </span>
                        ) : r.rating ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-2.5 py-1.5 text-[13px] font-bold text-amber-300">
                            <Star className="h-3.5 w-3.5" />
                            {r.rating}
                            <span className="text-[10px] font-semibold text-ink-secondary">TMDB</span>
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
