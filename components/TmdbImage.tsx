"use client";

import { ReactNode, useState } from "react";
import Image from "next/image";

interface TmdbImageProps {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
  fallback?: ReactNode;
}

// Fills its (relatively positioned) parent with a TMDB image, and survives
// network trouble instead of showing a broken picture:
//   1. Next's image optimizer (resized + cached; our server fetches from TMDB)
//   2. if that fails, the browser loads the original straight from TMDB
//   3. if that also fails, the `fallback` is shown
export default function TmdbImage({
  src,
  alt,
  sizes,
  className,
  priority,
  fallback = null,
}: TmdbImageProps) {
  const [state, setState] = useState({ src, stage: 0 });
  // A new src always starts again from stage 0.
  const stage = state.src === src ? state.stage : 0;

  if (stage >= 2) return <>{fallback}</>;

  return (
    <Image
      key={`${src}-${stage}`}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      priority={priority}
      unoptimized={stage === 1}
      onError={() => setState({ src, stage: stage + 1 })}
    />
  );
}
