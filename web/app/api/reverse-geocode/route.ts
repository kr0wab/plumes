import type { NextRequest } from "next/server";

import { isLocale } from "@/i18n/config";
import { parseLatLon } from "@/lib/geoParams";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const revalidate = 86400;

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  municipality?: string;
  county?: string;
  state?: string;
  country?: string;
  country_code?: string;
}

interface NominatimResponse {
  address?: NominatimAddress;
  display_name?: string;
  error?: string;
}

function pickLocality(a: NominatimAddress | undefined): string | null {
  if (!a) return null;
  return (
    a.city ??
    a.town ??
    a.village ??
    a.hamlet ??
    a.municipality ??
    a.county ??
    a.state ??
    null
  );
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const coords = parseLatLon(params.get("lat"), params.get("lon"));
  if (!coords) {
    return Response.json(
      { error: "valid lat and lon are required" },
      { status: 400 },
    );
  }
  // ~1 km precision is plenty for a town name, and keeps Nominatim requests
  // (rate-limited to 1/s by its usage policy) shared through the CDN cache.
  const lat = coords.lat.toFixed(2);
  const lon = coords.lon.toFixed(2);
  const lang = params.get("lang");

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "json");
  url.searchParams.set("lat", lat);
  url.searchParams.set("lon", lon);
  url.searchParams.set("zoom", "10");
  url.searchParams.set("addressdetails", "1");

  try {
    const res = await fetch(url, {
      headers: {
        // Nominatim requires a descriptive User-Agent; without one they 403.
        "user-agent": `plumes (${SITE_URL})`,
        accept: "application/json",
        "accept-language": isLocale(lang) ? lang : "en",
      },
    });
    if (!res.ok) {
      return Response.json(
        { city: null, country: null, error: `nominatim ${res.status}` },
        { status: 200 },
      );
    }
    const data = (await res.json()) as NominatimResponse;
    return Response.json(
      {
        city: pickLocality(data.address),
        country: data.address?.country ?? null,
        countryCode: data.address?.country_code?.toUpperCase() ?? null,
      },
      {
        headers: {
          "cache-control": "public, max-age=86400, s-maxage=2592000",
        },
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    return Response.json(
      { city: null, country: null, error: message },
      { status: 200 },
    );
  }
}
