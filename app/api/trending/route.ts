import { NextResponse } from "next/server";
import { getTrendingDetailed } from "@/lib/tmdb";

// Dynamic so an empty/failed lookup is never cached; successful results are
// cached at the CDN for an hour via the header below (and 6h at fetch level).
export const dynamic = "force-dynamic";

export async function GET() {
  const items = await getTrendingDetailed(10);
  const headers: HeadersInit = items.length
    ? { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" }
    : { "Cache-Control": "no-store" };
  return NextResponse.json({ items }, { headers });
}
