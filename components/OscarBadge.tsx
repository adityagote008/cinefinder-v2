"use client";

import { useEffect, useState } from "react";
import { Statuette } from "./icons";

// Gold "OSCAR ×N" label for titles that have won Academy Awards.
export default function OscarBadge({ count, size = "md" }: { count: number; size?: "sm" | "md" }) {
  if (count < 1) return null;
  const small = size === "sm";
  return (
    <span
      title={`${count} Academy Award${count > 1 ? "s" : ""} won`}
      aria-label={`Won ${count} Academy Award${count > 1 ? "s" : ""}`}
      className={`relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-full border border-amber-200/60 bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 font-extrabold uppercase text-amber-950 shadow-[0_0_14px_-2px_rgba(251,191,36,0.65)] ${
        small ? "px-2 py-0.5 text-[10px] tracking-wider" : "px-2.5 py-1 text-[11px] tracking-widest"
      }`}
    >
      <Statuette className={small ? "h-3 w-3" : "h-3.5 w-3.5"} />
      Oscar
      <span className="rounded-full bg-amber-950/85 px-1.5 text-[10px] leading-4 text-amber-200">×{count}</span>
      <span
        className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-white/50 blur-[2px] motion-safe:animate-[oscar-shine_4.5s_ease-in-out_infinite]"
        aria-hidden="true"
      />
    </span>
  );
}

// Looks up a title's Oscar count. Stops asking entirely if the server says no
// OMDb key is configured, so nothing breaks (or spams requests) without one.
const cache = new Map<string, number | null>();
let disabled = false;

export function useOscars(title: string, year: string): number | null {
  const key = `${title.toLowerCase()}|${year}`;
  const [count, setCount] = useState<number | null>(cache.get(key) ?? null);

  useEffect(() => {
    if (disabled) return;
    if (cache.has(key)) {
      setCount(cache.get(key) ?? null);
      return;
    }
    let cancelled = false;
    fetch(`/api/awards?title=${encodeURIComponent(title)}&year=${encodeURIComponent(year)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.configured === false) {
          disabled = true;
          return;
        }
        const value = typeof d?.oscars === "number" ? d.oscars : null;
        if (value !== null) cache.set(key, value);
        if (!cancelled) setCount(value);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [key, title, year]);

  return count;
}
