"use client";

import { useState } from "react";
import { Movie } from "@/types";
import { encodeFullSyncCode, decodeFullSyncCode, SyncData } from "@/lib/watchlist";
import Header from "./Header";
import MovieCard from "./MovieCard";
import CinemaTagline from "./CinemaTagline";
import { Crown } from "./icons";
import { CROWN } from "@/lib/branding";

interface WatchlistScreenProps {
  watchlist: Movie[];
  mustWatch: Movie[];
  watched: Movie[];
  onSelectMovie: (movie: Movie) => void;
  onToggleWatchlist: (movie: Movie) => void;
  onImport: (data: SyncData) => { watchlist: number; mustWatch: number; watched: number };
  onBack: () => void;
  onReset: () => void;
  onOpenDiscover: (tab: "must" | "watched") => void;
}

export default function WatchlistScreen({
  watchlist,
  mustWatch,
  watched,
  onSelectMovie,
  onToggleWatchlist,
  onImport,
  onBack,
  onReset,
  onOpenDiscover,
}: WatchlistScreenProps) {
  const [syncOpen, setSyncOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  // If the browser blocks automatic copying, the code is shown here to copy by hand.
  const [manualCode, setManualCode] = useState<string | null>(null);

  async function copyText(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to the older method
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function handleCopyCode() {
    if (watchlist.length + mustWatch.length + watched.length === 0) {
      setSyncStatus("Crown, save or mark something first — nothing to copy yet.");
      return;
    }
    const code = encodeFullSyncCode({ watchlist, mustWatch, watched });
    if (await copyText(code)) {
      setManualCode(null);
      setSyncStatus(
        `Code copied (${watchlist.length} crowned, ${mustWatch.length} must watch, ${watched.length} watched). Paste it in the You tab of your other browser.`
      );
    } else {
      setManualCode(code);
      setSyncStatus("Your browser blocked automatic copying. Tap the box below, select everything and copy it yourself.");
    }
  }

  function handleImportCode() {
    const decoded = decodeFullSyncCode(pasteValue);
    if (!decoded) {
      setSyncStatus("That code didn't look right — check it was copied in full.");
      return;
    }
    const added = onImport(decoded);
    const total = added.watchlist + added.mustWatch + added.watched;
    setSyncStatus(
      total > 0
        ? `Added ${added.watchlist} to ${CROWN.collection}, ${added.mustWatch} to Must Watch and ${added.watched} to Watched.`
        : "Already had everything from that code — nothing new to add."
    );
    setPasteValue("");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header showReset onReset={onReset} />

      <div className="px-5 pt-4">
        <button
          type="button"
          onClick={onBack}
          className="text-[14px] text-ink-secondary transition-colors duration-200 ease-out hover:text-ink-primary"
        >
          ← Back
        </button>
      </div>

      <div className="flex-1 px-5 pb-10">
        <CinemaTagline className="mt-4" />

        {/* The crown of the whole app: the titles that are absolute perfection */}
        <section
          aria-labelledby="crown-title"
          className="relative mt-3 overflow-hidden rounded-card border border-fuchsia-300/30 bg-gradient-to-br from-violet-900/70 via-fuchsia-900/40 to-black p-5 shadow-[0_28px_70px_-30px_rgba(217,70,239,0.7)] sm:p-7"
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-fuchsia-500/30 blur-3xl" aria-hidden="true" />
          <div className="relative flex items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-white shadow-[0_0_30px_rgba(217,70,239,0.6)]">
              <Crown className="h-7 w-7" filled />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest2 text-fuchsia-200/80">
                {CROWN.tagline}
              </p>
              <h1
                id="crown-title"
                className="mt-0.5 bg-gradient-to-r from-white via-fuchsia-100 to-violet-200 bg-clip-text text-[30px] font-extrabold leading-tight tracking-tight text-transparent sm:text-[38px]"
              >
                {CROWN.collection}
              </h1>
            </div>
          </div>
          <p className="relative mt-3 max-w-xl text-[14px] leading-relaxed text-fuchsia-50/80">{CROWN.blurb}</p>
          <div className="relative mt-4 inline-flex items-center gap-2 rounded-full border border-fuchsia-300/30 bg-black/30 px-3.5 py-1.5 text-[13px] font-semibold text-fuchsia-100">
            <Crown className="h-4 w-4" filled />
            {watchlist.length === 0
              ? "No titles crowned yet"
              : `${watchlist.length} title${watchlist.length === 1 ? "" : "s"} crowned`}
          </div>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onOpenDiscover("must")}
            className="rounded-2xl border border-border-subtle bg-bg-card p-4 text-left transition-colors duration-200 ease-out hover:border-amber-400/40"
          >
            <span className="block text-[22px] font-extrabold text-amber-300">{mustWatch.length}</span>
            <span className="text-[13px] font-semibold text-ink-primary">Must Watch</span>
            <span className="block text-[11px] text-ink-muted">Open in Discover →</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenDiscover("watched")}
            className="rounded-2xl border border-border-subtle bg-bg-card p-4 text-left transition-colors duration-200 ease-out hover:border-emerald-400/40"
          >
            <span className="block text-[22px] font-extrabold text-emerald-300">{watched.length}</span>
            <span className="text-[13px] font-semibold text-ink-primary">Watched</span>
            <span className="block text-[11px] text-ink-muted">Open in Discover →</span>
          </button>
        </div>

        {/* Cross-browser sync — no login, since browsers can never share
            storage with each other automatically. */}
        <div className="mt-4 rounded-2xl border border-border-subtle bg-bg-chip p-4">
          <button
            type="button"
            onClick={() => setSyncOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-[13px] font-bold text-ink-primary">
              🔄 Sync with another browser — Crown Jewels, Must Watch &amp; Watched
            </span>
            <span className="text-[12px] text-ink-muted">{syncOpen ? "Hide" : "Show"}</span>
          </button>

          {syncOpen && (
            <div className="mt-4 flex flex-col gap-4">
              <p className="text-[12px] text-ink-muted">
                Chrome, Brave, Safari, etc. each keep your list separately — this
                copies it across in one paste, no account needed.
              </p>

              <div>
                <p className="mb-1.5 text-[12px] font-semibold text-ink-secondary">
                  On this browser (has the list you want to send):
                </p>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="w-full rounded-xl bg-gradient-to-b from-red-bright to-red-deep py-2.5 text-[13px] font-bold text-white"
                >
                  Copy Sync Code
                </button>
              </div>

              <div>
                <p className="mb-1.5 text-[12px] font-semibold text-ink-secondary">
                  On your other browser (open CineFinder there, come to this same
                  screen, and paste it here):
                </p>
                <textarea
                  value={pasteValue}
                  onChange={(e) => setPasteValue(e.target.value)}
                  placeholder="Paste your sync code here"
                  rows={2}
                  className="w-full resize-none rounded-xl border border-border-chip bg-black/30 p-3 text-[13px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleImportCode}
                  disabled={!pasteValue.trim()}
                  className="mt-2 w-full rounded-xl border border-border-chip bg-bg-elevated py-2.5 text-[13px] font-bold text-ink-primary disabled:opacity-50"
                >
                  Import Code
                </button>
              </div>

              {manualCode && (
                <div>
                  <textarea
                    readOnly
                    value={manualCode}
                    rows={3}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.currentTarget.select()}
                    aria-label="Your sync code"
                    className="w-full resize-none rounded-xl border border-red-primary/40 bg-black/40 p-3 text-[12px] text-ink-primary focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Tap the box (it selects everything), then Copy — Ctrl+C on a computer, or long-press on a phone.
                  </p>
                </div>
              )}

              {syncStatus && (
                <p className="text-[12px] font-medium text-red-primary">{syncStatus}</p>
              )}
            </div>
          )}
        </div>

        {watchlist.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-fuchsia-400/30 p-8 text-center">
            <p className="text-[16px] font-bold text-fuchsia-100">Your crown is waiting</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] text-ink-secondary">
              Open any title you’ve watched and loved, then tap <strong>{CROWN.action}</strong>. Only the
              films you’d recommend to everyone belong here.
            </p>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-3">
            {watchlist.map((movie, i) => (
              <MovieCard
                key={`${movie.title}-${i}`}
                movie={movie}
                index={i}
                onSelect={onSelectMovie}
                isSaved
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
