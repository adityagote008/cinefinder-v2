import { NextRequest, NextResponse } from "next/server";
import { searchTitles } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// Search any movie or TV show by name.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 100) {
    return NextResponse.json({ results: [] });
  }
  const results = await searchTitles(q);
  return NextResponse.json({ results }, { headers: { "Cache-Control": "public, s-maxage=600" } });
}
