import { Movie } from "@/types";

// Models tried in order. If one is overloaded (503), rate-limited (429) or not
// available to this key, the next one is used automatically. Override without
// touching code by setting GEMINI_MODELS="modelA,modelB,modelC" (env var).
// gemini-3.1-flash-lite is scheduled for shutdown on 7 May 2027; Google's
// recommended replacement is gemini-3.5-flash-lite.
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

function modelChain(): string[] {
  const fromEnv = (process.env.GEMINI_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter((m) => /^[a-z0-9.\-]+$/i.test(m));
  return (fromEnv.length ? fromEnv : DEFAULT_MODELS).slice(0, 5);
}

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

  const { res, model, finish } = await callGemini("generate", prompt);
  console.log(`[gemini] served by ${model}`);
  const data = await res.json();
  finish();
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


// ---- Streaming -----------------------------------------------------------
// Pulls complete top-level {...} objects out of a JSON array that is arriving
// in pieces, so each recommendation can be shown the moment it is finished
// instead of after the whole answer.
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Calls Gemini, moving down the model chain when a model is busy, limited or
// unavailable. Returns the first successful response and the model that
// served it. Gives up new attempts after ~22 seconds so the caller can fall
// back to the backup engine instead of making the viewer wait.
async function callGemini(
  kind: "generate" | "stream",
  prompt: string
): Promise<{ res: Response; model: string; finish: () => void }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured on the server.");

  const started = Date.now();
  const headerMs = kind === "stream" ? 9_000 : 30_000;
  let lastError = "no response";

  for (const model of modelChain()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() - started > 22_000) throw new Error(`Gemini unavailable (${lastError})`);
      const url =
        kind === "stream"
          ? `${GEMINI_BASE}/${model}:streamGenerateContent?alt=sse&key=${apiKey}`
          : `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`;
      const controller = new AbortController();
      const headerTimer = setTimeout(() => controller.abort(), headerMs);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.9, responseMimeType: "application/json" },
          }),
        });
        clearTimeout(headerTimer);
        if (res.ok) {
          const overall = setTimeout(() => controller.abort(), 45_000);
          return { res, model, finish: () => clearTimeout(overall) };
        }
        const body = await res.text().catch(() => "");
        lastError = `${model} ${res.status}`;
        console.warn(`[gemini] ${model} returned ${res.status} (attempt ${attempt + 1})`);
        if (res.status === 401) throw new Error(`Gemini API error (401): invalid API key. ${body.slice(0, 200)}`);
        if (res.status === 429 || res.status >= 500) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 600));
            continue; // one quick retry of the same model
          }
          break; // then try the next model
        }
        break; // 400 / 403 / 404: this model isn't usable here — next model
      } catch (err) {
        clearTimeout(headerTimer);
        if (err instanceof Error && err.message.startsWith("Gemini API error (401)")) throw err;
        lastError = `${model} ${(err as Error)?.name ?? "error"}`;
        console.warn(`[gemini] ${model} failed: ${lastError}`);
        break; // timeout / network: don't hammer the same model
      }
    }
  }
  throw new Error(`Gemini API error (503): all models busy (${lastError})`);
}

export class ArrayObjectParser {
  private buf = "";
  private pos = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private start = -1;
  private seenArray = false;

  push(chunk: string): string[] {
    this.buf += chunk;
    const done: string[] = [];
    for (; this.pos < this.buf.length; this.pos++) {
      const c = this.buf[this.pos];
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (c === "\\") this.escaped = true;
        else if (c === '"') this.inString = false;
        continue;
      }
      if (c === '"') {
        this.inString = true;
      } else if (c === "[" && !this.seenArray && this.depth === 0) {
        this.seenArray = true;
      } else if (c === "{") {
        if (this.depth === 0) this.start = this.pos;
        this.depth++;
      } else if (c === "}") {
        this.depth--;
        if (this.depth === 0 && this.start >= 0) {
          done.push(this.buf.slice(this.start, this.pos + 1));
          this.start = -1;
        }
      }
    }
    return done;
  }
}

// Same prompt and model as getMovieRecommendations, but calls `onMovie` for
// each title as soon as Gemini has written it. Retries once if Gemini is
// briefly overloaded before sending anything.
export async function streamMovieRecommendations(
  params: GeminiRequestParams,
  onMovie: (movie: Movie) => void
): Promise<{ count: number; firstMs: number | null; totalMs: number }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured on the server.");

  const prompt = buildPrompt(params);
  const excluded = new Set(params.excludeTitles.map((t) => t.trim().toLowerCase()));
  const seen = new Set<string>();
  const t0 = Date.now();
  let firstMs: number | null = null;
  let count = 0;

  const { res, model, finish } = await callGemini("stream", prompt);
  if (!res.body) {
    finish();
    throw new Error("Gemini API error (502): empty stream");
  }
  console.log(`[gemini] streaming from ${model}`);

  const parser = new ArrayObjectParser();
  const decoder = new TextDecoder();
  const reader = res.body.getReader();
  let sse = "";

  const handleObject = (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const movie = sanitizeMovie(parsed);
    if (!movie) return;
    const key = movie.title.trim().toLowerCase();
    if (excluded.has(key) || seen.has(key)) return;
    seen.add(key);
    if (firstMs === null) firstMs = Date.now() - t0;
    count += 1;
    onMovie(movie);
  };

  const handleEvent = (event: string) => {
    for (const line of event.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const data = JSON.parse(payload);
        const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) parser.push(text).forEach(handleObject);
      } catch {
        // ignore a partial / non-JSON event
      }
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    sse += decoder.decode(value, { stream: true });
    let idx: number;
    // SSE events are separated by a blank line
    while ((idx = sse.search(/\r?\n\r?\n/)) !== -1) {
      const event = sse.slice(0, idx);
      sse = sse.slice(idx).replace(/^\r?\n\r?\n/, "");
      handleEvent(event);
    }
  }
  if (sse.trim()) handleEvent(sse);
  finish();

  if (count === 0) throw new Error("Gemini did not return any usable recommendations.");
  return { count, firstMs, totalMs: Date.now() - t0 };
}
