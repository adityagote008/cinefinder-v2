import { NextRequest, NextResponse } from "next/server";
import { getCollectionParts } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// All parts of a TMDB collection (e.g. The Matrix) in release order.
export async function GET(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("collectionId"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "collectionId is required" }, { status: 400 });
  }
  const franchise = await getCollectionParts(id);
  if (!franchise) {
    return NextResponse.json({ franchise: null }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(
    { franchise },
    { headers: { "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400" } }
  );
}
