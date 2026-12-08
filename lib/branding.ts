// The "absolute favourites" feature lives under one name, so it can be renamed
// in a single place. (Storage keys and code identifiers keep the older word
// "watchlist" internally on purpose — they never show on screen.)
export const CROWN = {
  collection: "Crown Jewels",
  action: "Crown it",
  actionDone: "Crowned",
  badge: "Crowned",
  tagline: "The films you’d crown",
  blurb:
    "Absolute perfection — the films that own your heart and that you’d tell every friend to watch.",
} as const;
