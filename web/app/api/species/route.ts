import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const revalidate = 3600;

interface WikipediaSummary {
  title?: string;
  extract?: string;
  thumbnail?: { source: string };
  originalimage?: { source: string };
  content_urls?: { desktop?: { page?: string } };
}

interface XenoCantoRecording {
  id: string;
  file: string;
  type: string;
  q: string; // quality, A is best
}

interface XenoCantoResponse {
  recordings?: XenoCantoRecording[];
}

async function fetchWikipedia(query: string): Promise<WikipediaSummary | null> {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      "user-agent": "plumes/0.1 (local dev)",
      accept: "application/json",
    },
  });
  if (!res.ok) return null;
  return (await res.json()) as WikipediaSummary;
}

async function fetchXenoCanto(scientific: string): Promise<string | null> {
  // v3 requires an API key. Skip silently if no key is configured — the user
  // can still hear their own recording on the species page.
  const key = process.env.XENO_CANTO_KEY;
  if (!key) return null;
  const query = `sp:"${scientific}" q:A type:song`;
  const url = `https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(
    query,
  )}&key=${encodeURIComponent(key)}`;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "plumes/0.1 (local dev)" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as XenoCantoResponse;
    const first = data.recordings?.[0];
    if (!first?.file) return null;
    return first.file.startsWith("//") ? `https:${first.file}` : first.file;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const scientific = params.get("scientific") ?? "";
  const common = params.get("common") ?? scientific;
  if (!scientific) {
    return Response.json({ error: "scientific is required" }, { status: 400 });
  }

  // Try scientific name first (unambiguous), fall back to common name.
  // Common names can be ambiguous (e.g. "Cricket" matches the sport, not the insect).
  const wiki =
    (await fetchWikipedia(scientific)) ||
    (common && (await fetchWikipedia(common))) ||
    null;

  const sample = await fetchXenoCanto(scientific);

  return Response.json(
    {
      scientificName: scientific,
      commonName: wiki?.title ?? common,
      imageUrl:
        wiki?.originalimage?.source ?? wiki?.thumbnail?.source ?? null,
      imageAttribution: wiki?.content_urls?.desktop?.page ?? null,
      summary: wiki?.extract ?? null,
      sampleCallUrl: sample,
    },
    {
      headers: {
        "cache-control": "public, max-age=3600, s-maxage=86400",
      },
    },
  );
}
