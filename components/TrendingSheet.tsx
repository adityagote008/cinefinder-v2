"use client";

import { useEffect, useRef } from "react";
import TmdbImage from "./TmdbImage";
import { AnimatePresence, motion } from "framer-motion";
import { TrendingItem } from "@/types";
import { Star, X } from "./icons";
import { cn } from "@/lib/utils";

function formatComing(releaseDate: string | null): string {
  if (!releaseDate) return "Coming soon";
  const d = new Date(`${releaseDate}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? "Coming soon"
    : `Coming ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`;
}

interface TrendingSheetProps {
  open: boolean;
  items: TrendingItem[];
  onClose: () => void;
  onSelect: (item: TrendingItem) => void;
}

// Floating panel: bottom sheet on phones, centered card on tablet/laptop.
export default function TrendingSheet({ open, items, onClose, onSelect }: TrendingSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-md md:items-center md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trending-title"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full flex-col rounded-t-[28px] border border-white/10 bg-[#0e0b0c] pb-[env(safe-area-inset-bottom)] shadow-[0_-20px_80px_rgba(0,0,0,0.7)] md:max-h-[84vh] md:max-w-3xl md:rounded-[28px] md:pb-0 lg:max-w-4xl"
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/15 md:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-4 md:px-7 md:pt-6">
              <div>
                <h3 id="trending-title" className="text-[22px] font-extrabold tracking-tight">
                  Trending now
                </h3>
                <p className="mt-0.5 text-[13px] text-ink-secondary">Hot now, coming soon and critics’ picks from around the world</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close trending list"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="grid gap-x-2 overflow-y-auto overscroll-contain px-3 pb-4 md:grid-cols-2 md:px-5 md:pb-6">
              {items.map((item, i) => (
                <motion.li
                  key={`${item.mediaType}-${item.tmdbId}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(i * 0.04, 0.3) }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="grid w-full grid-cols-[28px_56px_1fr_auto] items-center gap-3.5 rounded-2xl p-2.5 text-left transition-colors duration-200 ease-out hover:bg-white/5"
                  >
                    <span className={cn("text-center text-[15px] font-extrabold", i < 3 ? "text-red-bright" : "text-ink-muted")}>
                      {i + 1}
                    </span>
                    <span className="relative aspect-[2/3] overflow-hidden rounded-lg border border-white/10 bg-bg-chip">
                      {item.posterUrl && (
                        <TmdbImage src={item.posterUrl} alt="" sizes="56px" className="object-cover" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{item.title}</span>
                      <span className="block truncate text-[12px] text-ink-secondary">
                        {[item.year, item.genre, item.mediaType === "tv" ? "Series" : "Movie"]
                          .filter((v) => v && v !== "—")
                          .join(" · ")}
                      </span>
                      {item.badge === "regional" && item.badgeLabel && (
                        <span className="mt-0.5 block text-[11px] font-semibold text-sky-300">{item.badgeLabel}</span>
                      )}
                      {item.badge === "acclaimed" && (
                        <span className="mt-0.5 block text-[11px] font-semibold text-amber-300">
                          Critically acclaimed pick
                        </span>
                      )}
                    </span>
                    {item.upcoming ? (
                      <span className="rounded-full bg-red-primary/15 px-2.5 py-1.5 text-[12px] font-bold text-red-bright">
                        {formatComing(item.releaseDate)}
                      </span>
                    ) : item.rating ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-2.5 py-1.5 text-[13px] font-bold text-amber-300">
                        <Star className="h-3.5 w-3.5" />
                        {item.rating}
                        <span className="text-[10px] font-semibold text-ink-secondary">{item.ratingSource}</span>
                      </span>
                    ) : (
                      <span className="text-[12px] text-ink-muted">—</span>
                    )}
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
