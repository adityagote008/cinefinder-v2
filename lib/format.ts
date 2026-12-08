// "2026-12-16" -> "16 Dec 2026" (no time-zone surprises, no raw ISO dates in the UI).
export function formatReleaseDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
