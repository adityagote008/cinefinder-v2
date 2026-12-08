"use client";

import { useEffect, useState } from "react";
import { QUICK_PICKS } from "@/lib/constants";
import { QuickPick } from "@/types";
import QuickPickCard from "./QuickPickCard";

interface QuickPickGridProps {
  onSelect: (pick: QuickPick) => void;
}

type ArtMap = Record<string, { imageUrl: string; title: string }>;

// Kept between visits to Home so the artwork doesn't reload every time.
let artCache: ArtMap | null = null;

export default function QuickPickGrid({ onSelect }: QuickPickGridProps) {
  const [art, setArt] = useState<ArtMap>(artCache ?? {});

  useEffect(() => {
    if (artCache) return;
    let cancelled = false;
    fetch("/api/quick-pick-art")
      .then((res) => res.json())
      .then((data) => {
        const map: ArtMap = data?.art && typeof data.art === "object" ? data.art : {};
        if (Object.keys(map).length) artCache = map;
        if (!cancelled) setArt(map);
      })
      .catch(() => {
        // Cards keep their gradient look if artwork can't be loaded.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="mt-10">
      <h3 className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
        QUICK PICK
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {QUICK_PICKS.map((pick) => (
          <QuickPickCard key={pick.id} pick={pick} art={art[pick.id] ?? null} onSelect={onSelect} />
        ))}
      </div>
    </section>
  );
}
