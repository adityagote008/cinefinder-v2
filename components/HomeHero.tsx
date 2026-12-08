"use client";

import TmdbImage from "./TmdbImage";
import { motion } from "framer-motion";
import { TrendingItem } from "@/types";
import { Play, Star } from "./icons";
import CrownButton from "./CrownBadge";

interface HomeHeroProps {
  item: TrendingItem | null;
  loading: boolean;
  isSaved: boolean;
  onOpen: (item: TrendingItem) => void;
  onToggleSave: (item: TrendingItem) => void;
  onDiscover: () => void;
}

const SHELL =
  "relative isolate flex min-h-[270px] overflow-hidden rounded-card border sm:min-h-[340px] lg:min-h-[430px]";

export default function HomeHero({
  item,
  loading,
  isSaved,
  onOpen,
  onToggleSave,
  onDiscover,
}: HomeHeroProps) {
  if (loading) {
    return (
      <div
        className={`${SHELL} animate-pulse border-border-subtle bg-bg-card`}
        aria-hidden="true"
      />
    );
  }

  // Fallback when trending data isn't available — still a strong, useful hero.
  if (!item) {
    return (
      <section
        className={`${SHELL} items-end border-red-primary/30 bg-gradient-to-br from-red-deep via-red-darker to-black p-6 sm:p-10`}
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-red-glow blur-3xl" aria-hidden="true" />
        <div className="relative max-w-md">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-widest2 text-rose-200">
            Tonight’s pick
          </p>
          <h2 className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[40px]">
            Discover Your <span className="text-red-bright">Perfect Watch</span>
          </h2>
          <p className="mt-2 text-[15px] text-rose-100/80">Picks that actually get your taste</p>
          <button
            type="button"
            onClick={onDiscover}
            className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-red-bright to-red-deep px-6 text-[15px] font-bold text-white shadow-red-glow transition-transform duration-200 ease-out hover:-translate-y-0.5"
          >
            Start discovering
          </button>
        </div>
      </section>
    );
  }

  const image = item.backdropUrl ?? item.posterUrl;
  const meta = [item.year, item.genre].filter((v) => v && v !== "—").join(" · ");

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`${SHELL} border-red-primary/30 bg-gradient-to-br from-red-deep to-red-darker shadow-[0_28px_64px_-28px_rgba(224,32,47,0.6)]`}
    >
      {image && (
        <TmdbImage
          src={image}
          alt=""
          priority
          sizes="(min-width: 1024px) 60vw, 100vw"
          className="-z-10 object-cover"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-black/10" aria-hidden="true" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-red-darker/80 via-black/20 to-transparent" aria-hidden="true" />

      <div className="relative z-10 flex w-full flex-col justify-end p-5 sm:p-8 lg:p-10">
        <div className="max-w-xl md:pr-52 lg:pr-60">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-widest2 text-rose-200">
            Tonight’s pick
          </p>
          <h2 className="text-[30px] font-extrabold leading-[1.05] tracking-tight sm:text-[40px] lg:text-[52px]">
            {item.title}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-rose-100/85 sm:text-[15px]">
            {meta && <span>{meta}</span>}
            {item.rating && (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                <Star className="h-3.5 w-3.5" />
                {item.rating}
                <span className="text-[11px] font-semibold text-rose-100/70">{item.ratingSource}</span>
              </span>
            )}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-red-bright to-red-deep px-6 text-[15px] font-bold text-white shadow-red-glow transition-transform duration-200 ease-out hover:-translate-y-0.5"
            >
              <Play className="h-4 w-4" />
              View details
            </button>
            <CrownButton
              crowned={isSaved}
              label={item.title}
              disabled={!isSaved && item.upcoming}
              title={!isSaved && item.upcoming ? "You can crown it once it is released and you’ve watched it" : undefined}
              onClick={() => onToggleSave(item)}
            />
          </div>
        </div>
      </div>

      {item.posterUrl && (
        <div className="absolute bottom-8 right-8 hidden aspect-[2/3] w-[150px] rotate-3 overflow-hidden rounded-2xl border border-white/15 shadow-2xl md:block lg:w-[190px]">
          <TmdbImage
            src={item.posterUrl}
            alt={`${item.title} poster`}
            sizes="190px"
            className="object-cover"
          />
        </div>
      )}
    </motion.article>
  );
}
