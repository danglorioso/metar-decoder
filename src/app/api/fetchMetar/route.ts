import icaoCodes from "./icaoCodes.json";

const KNOWN_ICAO_CODES = new Set<string>(icaoCodes);
const UPSTREAM_TIMEOUT_MS = 8_000;

const CACHE_METAR = "public, s-maxage=600, stale-while-revalidate=600";
const CACHE_NO_METAR = "public, s-maxage=300";
const CACHE_REJECTED = "public, s-maxage=86400";
const NO_STORE = "no-store";

function json(body: unknown, status: number, cacheControl: string) {
  return Response.json(body, { status, headers: { "Cache-Control": cacheControl } });
}

export async function GET(req: Request) {
  const { search, searchParams } = new URL(req.url);
  const icao = searchParams.get("icao")?.toUpperCase();

  // 404 rather than 400: Vercel's CDN never caches a 400, so repeats would keep running the function.
  if (!icao || !KNOWN_ICAO_CODES.has(icao)) {
    return json({ error: "Unknown ICAO code" }, 404, CACHE_REJECTED);
  }

  // The CDN caches per URL, so send lowercase codes and extra parameters to the airport's one URL.
  const canonicalSearch = `?icao=${icao}`;
  if (search !== canonicalSearch) {
    return new Response(null, {
      status: 308,
      headers: { Location: `/api/fetchMetar${canonicalSearch}`, "Cache-Control": CACHE_REJECTED },
    });
  }

  try {
    const response = await fetch(
      `https://aviationweather.gov/api/data/metar?ids=${icao}&format=json`,
      { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) },
    );
    if (!response.ok) {
      throw new Error(`aviationweather.gov responded with ${response.status}`);
    }

    // aviationweather.gov answers 204 with no body when the airport has no METAR
    const data: unknown = response.status === 204 ? [] : await response.json();
    if (!Array.isArray(data)) {
      throw new Error("aviationweather.gov returned an unexpected response");
    }

    return json(data, 200, data.length === 0 ? CACHE_NO_METAR : CACHE_METAR);
  } catch (error) {
    console.error(`Failed to fetch METAR for ${icao}:`, error);
    return json({ error: "Failed to fetch METAR" }, 500, NO_STORE);
  }
}
