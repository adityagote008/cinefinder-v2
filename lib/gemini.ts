import { Movie } from "@/types";

const GEMINI_MODEL = "gemini-3.1-flash-lite";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

interface GeminiRequestParams {
  filters: {
    mood: string[];
    genre: string[];
    category: string[];
    style: string[];
    searchQuery: string;
    platforms: string[];
    languages: string[];
    runtimes: string[];
  };
  excludeTitles: string[];
  count: number;
  trendingTitles?: string[];
  tasteSignals?: string[];
}

function buildPrompt({
  filters,
  excludeTitles,
  count,
  trendingTitles,
  tasteSignals,
}: GeminiRequestParams): string {
  const parts: string[] = [];
  if (filters.searchQuery) parts.push(`Free-text request: "${filters.searchQuery}"`);
  if (filters.mood.length) parts.push(`Mood: ${filters.mood.join(", ")}`);
  if (filters.genre.length) parts.push(`Genre: ${filters.genre.join(", ")}`);
  if (filters.category.length) parts.push(`Category: ${filters.category.join(", ")}`);
  if (filters.style.length) parts.push(`Style: ${filters.style.join(", ")}`);
  if (filters.platforms.length)
    parts.push(`Must be available on one of these platforms: ${filters.platforms.join(", ")}`);
  if (filters.languages.length)
    parts.push(`Preferred language(s): ${filters.languages.join(", ")}`);
  if (filters.runtimes.length)
    parts.push(`Preferred runtime(s): ${filters.runtimes.join(", ")}`);

  const criteria = parts.length ? parts.join("\n") : "Surprise me with a varied, distinctive selection.";
  const exclusions = excludeTitles.length
    ? `\nDo not repeat any of these already-shown titles: ${excludeTitles.join(", ")}.`
    : "";

  // Optional, non-mandatory awareness of what's genuinely trending right
  // now (sourced live from TMDB, not Gemini's own memory) — this exists so
  // recent, current titles are actually available as candidates, not to
  // override normal relevance-based selection.
  const trendingContext = trendingTitles?.length
    ? `\n\nFor awareness only — these titles are verified to be genuinely trending this week: ${trendingTitles.join(", ")}. If one is a strong match for the criteria above, feel free to include it; otherwise ignore this list entirely and recommend your best matches regardless of whether they're on it.`
    : "";

  // Soft personalization: titles this viewer previously saved, used only to
  // infer general taste (genres/tones they gravitate to) — never a
  // requirement to match, and never a source of titles to recommend outright.
  const tasteContext = tasteSignals?.length
    ? `\n\nFor additional personalization only — this viewer has "crowned" these titles as their personal all-time favourites (absolute perfection to them), which is the best hint of their taste: ${tasteSignals.join(", ")}. Let this softly inform tone/genre leanings if it fits naturally with the criteria above; do not let it override the explicit criteria, and do not simply recommend more titles by the same director/franchise unless that's a genuine strong match.`
    : "";

  return `You are a movie/TV recommendation engine. Based on the following criteria, recommend exactly ${count} titles.

${criteria}${exclusions}${trendingContext}${tasteContext}

Respond with ONLY a raw JSON array (no markdown, no code fences, no commentary) of objects shaped exactly like:
[{"title": string, "year": string, "genre": string, "rating": string, "reason": string}]

Rules:
- "rating" should be an approximate IMDb-style rating like "8.2/10".
- "reason" is a single enticing sentence (max 20 words) explaining why it fits the criteria — mention the platform, language, or runtime fit if those were specified. If a title is recommended partly because it resembles one of the viewer's Crown Jewels (their all-time favourites), you may briefly note that connection (e.g., "In the same vein as your Crown Jewels") — but only when it's a genuine, specific similarity, not by default.
- "reason" must NEVER reveal plot twists, endings, deaths, or major turning points — describe only premise, tone, and genre appeal, the way an official trailer or streaming service blurb would.
- Only recommend real, existing titles.
- Unless the person's criteria specifically call for classics, favor a mix that includes newer/recent titles alongside well-regarded older ones rather than skewing entirely toward decades-old picks — but never invent a title or release date; only include something you're confident actually exists.
- If a platform was specified, only recommend titles genuinely available there (to the best of your knowledge); if unsure, prefer widely-available titles instead of guessing.
- Be fair and global. Choose purely on how well a title fits the person's criteria and how much it deserves their time. Do not favour Hollywood, English-language, big-studio, franchise or streamer-owned titles by default; consider cinema from every region and language (Indian, Korean, Japanese, European, Latin American, African, Middle-Eastern, Hollywood and independent films alike). When the person has not fixed a language or region, make the list a genuine mix and avoid more than two titles from the same country or franchise. Include a lesser-known gem when it truly fits. Never recommend something because it is heavily marketed.
- Never choose or rank titles by their rating, score or box-office. Choose by how closely each one matches the person's criteria — mood, genre, category, style, language, platform, runtime and any free-text request. The "rating" field is only information to display, not a reason to pick a title.
- Never leave the person empty-handed. If nothing matches every criterion perfectly, return the nearest matches: relax the least important criterion first (runtime, then platform, then language), keep the rest, and say in "reason" what was relaxed (for example "closest fit — a little longer than you asked"). Never ask a question, never apologise, never return fewer than requested.
- Return exactly ${count} items, no more, no fewer.`;
}

// Guards against a malformed Gemini response silently rendering "undefined"
// in the UI — every field is coerced to a safe string fallback.
function sanitizeMovie(raw: unknown): Movie | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const title = typeof m.title === "string" && m.title.trim() ? m.title.trim() : null;
  if (!title) return null;

  return {
    title,
    year: typeof m.year === "string" && m.year ? m.year : "—",
    genre: typeof m.genre === "string" && m.genre ? m.genre : "—",
    rating: typeof m.rating === "string" && m.rating ? m.rating : "N/A",
    reason:
      typeof m.reason === "string" && m.reason
        ? m.reason
        : "A great match for what you're looking for.",
  };
}

export async function getMovieRecommendations(
  params: GeminiRequestParams
): Promise<Movie[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const prompt = buildPrompt(params);

  const res = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const cleaned = text.replace(/```json|```/g, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("Failed to parse Gemini response as JSON.");
  }

  if (!Array.isArray(parsed)) {
    throw new Error("Gemini response was not an array.");
  }

  const sanitized = parsed.map(sanitizeMovie).filter((m): m is Movie => m !== null);

  if (sanitized.length === 0) {
    throw new Error("Gemini did not return any usable recommendations.");
  }

  return sanitized;
}
