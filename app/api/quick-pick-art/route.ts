import { NextResponse } from "next/server";
import { getQuickPickArt } from "@/lib/tmdb";
import { QUICK_PICK_TMDB } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET() {
  const art = await getQuickPickArt(QUICK_PICK_TMDB);
  const headers: HeadersInit =
    Object.keys(art).length > 0
      ? { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" }
      : { "Cache-Control": "no-store" };
  return NextResponse.json({ art }, { headers });
}
