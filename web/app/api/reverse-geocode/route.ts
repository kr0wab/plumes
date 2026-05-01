import type { NextRequest } from "next/server";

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
  const lat = params.get("lat");
  const lon = params.get("lon");
  if (!lat || !lon) {
    return Response.json(
      { error: "lat and lon are required" },
      { status: 400 },
    );
  }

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
        "user-agent": "plumes/0.1 (local birding companion)",
        accept: "application/json",
        "accept-language": params.get("lang") ?? "en",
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
