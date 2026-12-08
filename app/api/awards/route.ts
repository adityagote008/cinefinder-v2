import { NextRequest, NextResponse } from "next/server";
import { getOscarCount, oscarsConfigured } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

// Number of Oscars a title has won. `configured: false` tells the UI there is
// no OMDb key, so it can stop asking.
export async function GET(req: NextRequest) {
  if (!oscarsConfigured()) {
    return NextResponse.json({ configured: false, oscars: null });
  }
  const title = req.nextUrl.searchParams.get("title")?.trim();
  const year = req.nextUrl.searchParams.get("year")?.trim() || undefined;
  if (!title || title.length > 200) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  const oscars = await getOscarCount(title, year);
  return NextResponse.json(
    { configured: true, oscars },
    {
      headers: {
        "Cache-Control":
          oscars === null ? "no-store" : "public, s-maxage=2592000, stale-while-revalidate=86400",
      },
    }
  );
}
