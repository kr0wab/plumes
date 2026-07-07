/**
 * Parse and validate a lat/lon pair from request query strings.
 * Returns finite, in-range coordinates or null — never forwards raw,
 * unvalidated input into an upstream URL (prevents query-param injection).
 */
export function parseLatLon(
  latRaw: string | null,
  lonRaw: string | null,
): { lat: number; lon: number } | null {
  if (latRaw == null || lonRaw == null) return null;
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}
