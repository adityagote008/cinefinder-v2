"use client";

import { Crown } from "./icons";
import { CROWN } from "@/lib/branding";
import { cn } from "@/lib/utils";

// Royal violet → fuchsia, on purpose different from the gold Oscar label and
// the red brand colour, so a crowned title stands out at a glance.
const GRADIENT = "bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500";

export function CrownBadge({ size = "md" }: { size?: "sm" | "md" }) {
  const small = size === "sm";
  return (
    <span
      title={`${CROWN.badge} — one of your ${CROWN.collection}`}
      className={cn(
        "relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-full border border-fuchsia-200/50 font-extrabold uppercase text-white shadow-[0_0_14px_-2px_rgba(217,70,239,0.7)]",
        GRADIENT,
        small ? "px-2 py-0.5 text-[10px] tracking-wider" : "px-2.5 py-1 text-[11px] tracking-widest"
      )}
    >
      <Crown className={small ? "h-3 w-3" : "h-3.5 w-3.5"} filled />
      {CROWN.badge}
      <span
        className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-white/45 blur-[2px] motion-safe:animate-[oscar-shine_5s_ease-in-out_infinite]"
        aria-hidden="true"
      />
    </span>
  );
}

interface CrownButtonProps {
  crowned: boolean;
  onClick: () => void;
  variant?: "icon" | "pill";
  disabled?: boolean;
  title?: string;
  label?: string;
}

export default function CrownButton({
  crowned,
  onClick,
  variant = "pill",
  disabled = false,
  title,
  label,
}: CrownButtonProps) {
  const name = label ?? "this title";
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        disabled={disabled}
        aria-pressed={crowned}
        aria-label={crowned ? `Remove ${name} from ${CROWN.collection}` : `${CROWN.action}: add ${name} to ${CROWN.collection}`}
        title={title ?? (crowned ? `${CROWN.actionDone}` : CROWN.action)}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full transition-all duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-40",
          crowned
            ? `${GRADIENT} text-white shadow-[0_0_14px_rgba(217,70,239,0.75)]`
            : "bg-black/50 text-white backdrop-blur hover:text-fuchsia-300"
        )}
      >
        <Crown className="h-4 w-4" filled={crowned} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={crowned}
      title={title ?? (crowned ? `Remove from ${CROWN.collection}` : `Add to ${CROWN.collection} — films you’d crown`)}
      className={cn(
        "relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border px-3.5 py-1.5 text-[12px] font-bold transition-all duration-200 ease-out disabled:cursor-not-allowed disabled:opacity-45",
        crowned
          ? `border-fuchsia-200/50 ${GRADIENT} text-white shadow-[0_0_18px_-2px_rgba(217,70,239,0.7)]`
          : "border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-200 hover:bg-fuchsia-500/20"
      )}
    >
      <Crown className="h-3.5 w-3.5" filled={crowned} />
      {crowned ? CROWN.actionDone : CROWN.action}
      {crowned && (
        <span
          className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-white/40 blur-[2px] motion-safe:animate-[oscar-shine_5s_ease-in-out_infinite]"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
