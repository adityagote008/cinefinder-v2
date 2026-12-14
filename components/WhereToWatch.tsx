"use client";

import { useEffect, useState } from "react";
import { WhereToWatch as WhereData } from "@/types";

// Where this title streams (TMDB / JustWatch data for India).
export default function WhereToWatch({ tmdbId, mediaType }: { tmdbId: number; mediaType: "movie" | "tv" }) {
  const [data, setData] = useState<WhereData | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    (async () => {
      for (const delay of [0, 1500]) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          const res = await fetch(`/api/availability?tmdbId=${tmdbId}&mediaType=${mediaType}`);
          if (res.ok) {
            const d = (await res.json()) as WhereData;
            if (!cancelled) setData(d);
            return;
          }
        } catch {
          // retry once
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tmdbId, mediaType]);

  if (!data) return null;
  const regionName = data.region === "IN" ? "India" : data.region;

  return (
    <section className="mt-7" aria-labelledby="where-title">
      <h2 id="where-title" className="mb-3 text-[13px] font-bold tracking-widest2 text-ink-muted">
        WHERE TO WATCH ({regionName.toUpperCase()})
      </h2>
      {data.known && data.stream.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {data.stream.map((n) => (
            <span key={n} className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-[13px] font-semibold text-emerald-300">
              {n}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-ink-secondary">
          {data.known
            ? "Not on a subscription service in India right now."
            : "No streaming information for India yet — availability changes often."}
        </p>
      )}
      {data.rentBuy.length > 0 && (
        <p className="mt-2 text-[12px] text-ink-muted">Also to rent or buy: {data.rentBuy.slice(0, 5).join(", ")}</p>
      )}
    </section>
  );
}
