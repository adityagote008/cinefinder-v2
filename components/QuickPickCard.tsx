"use client";

import TmdbImage from "./TmdbImage";
import { motion } from "framer-motion";
import { QuickPick } from "@/types";
import { cn } from "@/lib/utils";

// Used for the border/glow and as the fallback look while (or if) the real
// artwork is unavailable.
const TINTS: Record<QuickPick["tint"], string> = {
  action: "from-red-950/70 via-bg-chip to-black border-red-900/50 hover:border-red-primary/70",
  mind: "from-purple-950/60 via-bg-chip to-black border-purple-900/40 hover:border-purple-500/60",
  comedy: "from-yellow-950/50 via-bg-chip to-black border-yellow-900/40 hover:border-yellow-500/60",
  horror: "from-emerald-950/50 via-bg-chip to-black border-emerald-900/35 hover:border-emerald-500/50",
  romance: "from-rose-950/60 via-bg-chip to-black border-rose-900/45 hover:border-rose-500/60",
  scifi: "from-blue-950/60 via-bg-chip to-black border-blue-900/45 hover:border-blue-500/60",
};

const WASH: Record<QuickPick["tint"], string> = {
  action: "from-red-primary/35",
  mind: "from-purple-600/30",
  comedy: "from-yellow-500/25",
  horror: "from-emerald-600/25",
  romance: "from-rose-500/30",
  scifi: "from-blue-600/30",
};

interface QuickPickCardProps {
  pick: QuickPick;
  art?: { imageUrl: string; title: string } | null;
  onSelect: (pick: QuickPick) => void;
}

export default function QuickPickCard({ pick, art, onSelect }: QuickPickCardProps) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      onClick={() => onSelect(pick)}
      className={cn(
        "group relative isolate flex h-[124px] flex-col justify-end overflow-hidden rounded-2xl border bg-gradient-to-br p-4 text-left sm:h-[150px] lg:h-[176px]",
        "transition-all duration-300 ease-out hover:-translate-y-0.5",
        TINTS[pick.tint]
      )}
      aria-label={`Quick pick: ${pick.label}`}
    >
      {art && (
        <TmdbImage
          src={art.imageUrl}
          alt=""
          sizes="(min-width: 1280px) 170px, (min-width: 640px) 33vw, 50vw"
          className="-z-10 object-cover transition-transform duration-500 ease-out group-hover:scale-110"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/55 to-black/10" aria-hidden="true" />
      <div
        className={cn("absolute inset-0 -z-10 bg-gradient-to-br to-transparent mix-blend-screen", WASH[pick.tint])}
        aria-hidden="true"
      />
      <span className="text-[16px] font-bold leading-tight tracking-tight text-ink-primary drop-shadow">
        {pick.label}
      </span>
      {art && (
        <span className="mt-0.5 line-clamp-1 text-[11px] text-ink-secondary">
          e.g. {art.title}
        </span>
      )}
    </motion.button>
  );
}
