export type ParsedMapLocation = {
  latitude: number;
  longitude: number;
  label?: string;
  sourceUrl?: string;
};

const SHORT_MAPS_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co"]);

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildDeviceMapsUrl(lat: number, lng: number, userAgent = ""): string {
  const isAppleMobile = /iPhone|iPad|iPod/i.test(userAgent);
  if (isAppleMobile) {
    return `https://maps.apple.com/?ll=${lat.toFixed(6)},${lng.toFixed(6)}&q=${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  return buildGoogleMapsUrl(lat, lng);
}

export function isShortMapsUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === "maps.app.goo.gl") return true;
    if ((host === "goo.gl" || host === "g.co") && parsed.pathname.startsWith("/maps")) return true;
    return false;
  } catch {
    return false;
  }
}

function parseCoordPair(raw: string | null | undefined): { lat: number; lng: number } | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number.parseFloat(match[1]);
  const lng = Number.parseFloat(match[2]);
  return isValidCoordinates(lat, lng) ? { lat, lng } : null;
}

function cleanPlaceLabel(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    decoded = raw;
  }
  const cleaned = decoded.trim().slice(0, 120);
  if (!cleaned || parseCoordPair(cleaned)) return undefined;
  return cleaned;
}

export function parseMapLocationInput(input: string): ParsedMapLocation | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Direct coordinates: "-6.917464, 107.619123" or "-6.917464 107.619123"
  const directMatch = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (directMatch) {
    const lat = Number.parseFloat(directMatch[1]);
    const lng = Number.parseFloat(directMatch[2]);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        sourceUrl: buildGoogleMapsUrl(lat, lng),
      };
    }
  }

  // 2. geo: URI (e.g. geo:-6.917464,107.619123?q=Bandung or geo:0,0?q=-6.917464,107.619123(Bandung))
  if (/^geo:/i.test(trimmed)) {
    const withoutScheme = trimmed.slice(4);
    const [coordPart, queryPart = ""] = withoutScheme.split("?");
    const params = new URLSearchParams(queryPart);
    const qParam = params.get("q");

    let coords = parseCoordPair(coordPart);
    let label: string | undefined;

    if (coords && coords.lat === 0 && coords.lng === 0 && qParam) {
      const qCoord = parseCoordPair(qParam);
      if (qCoord) {
        coords = qCoord;
        const parenLabel = qParam.match(/\(([^)]+)\)\s*$/)?.[1];
        label = cleanPlaceLabel(parenLabel);
      }
    } else if (qParam) {
      const qCoord = parseCoordPair(qParam);
      if (qCoord) {
        coords = coords ?? qCoord;
        const parenLabel = qParam.match(/\(([^)]+)\)\s*$/)?.[1];
        label = cleanPlaceLabel(parenLabel);
      } else {
        label = cleanPlaceLabel(qParam);
      }
    }

    if (coords) {
      return {
        latitude: coords.lat,
        longitude: coords.lng,
        ...(label ? { label } : {}),
        sourceUrl: buildGoogleMapsUrl(coords.lat, coords.lng),
      };
    }
    return null;
  }

  // 3. HTTP(S) Maps URLs (Google Maps, Apple Maps, OpenStreetMap)
  if (!/^https?:\/\//i.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (SHORT_MAPS_HOSTS.has(host)) {
    return null;
  }

  const fullText = url.toString();

  // Extract place name from /place/<Name>/ in Google Maps URLs
  const placePathMatch = url.pathname.match(/\/place\/([^/]+)/);
  const pathLabel = cleanPlaceLabel(placePathMatch?.[1]);

  // Prefer exact pin !3d<lat>!4d<lng> if present in Google Maps URLs
  const dataPinMatch = fullText.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (dataPinMatch) {
    const lat = Number.parseFloat(dataPinMatch[1]);
    const lng = Number.parseFloat(dataPinMatch[2]);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        ...(pathLabel ? { label: pathLabel } : {}),
        sourceUrl: buildGoogleMapsUrl(lat, lng),
      };
    }
  }

  // Query parameters used by Google Maps & Apple Maps
  const queryCoordKeys = ["q", "query", "ll", "sll", "center", "daddr"];
  for (const key of queryCoordKeys) {
    const value = url.searchParams.get(key);
    const coords = parseCoordPair(value);
    if (coords) {
      const label =
        cleanPlaceLabel(url.searchParams.get("q")) ??
        cleanPlaceLabel(url.searchParams.get("address")) ??
        pathLabel;
      return {
        latitude: coords.lat,
        longitude: coords.lng,
        ...(label ? { label } : {}),
        sourceUrl: buildGoogleMapsUrl(coords.lat, coords.lng),
      };
    }
  }

  // /@<lat>,<lng> in Google Maps URLs
  const atMatch = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number.parseFloat(atMatch[1]);
    const lng = Number.parseFloat(atMatch[2]);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        ...(pathLabel ? { label: pathLabel } : {}),
        sourceUrl: buildGoogleMapsUrl(lat, lng),
      };
    }
  }

  // OpenStreetMap ?mlat=<lat>&mlon=<lng> or #map=<zoom>/<lat>/<lng>
  const mlat = url.searchParams.get("mlat");
  const mlon = url.searchParams.get("mlon");
  if (mlat && mlon) {
    const lat = Number.parseFloat(mlat);
    const lng = Number.parseFloat(mlon);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        sourceUrl: buildGoogleMapsUrl(lat, lng),
      };
    }
  }

  const osmHashMatch = url.hash.match(/#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  if (osmHashMatch) {
    const lat = Number.parseFloat(osmHashMatch[1]);
    const lng = Number.parseFloat(osmHashMatch[2]);
    if (isValidCoordinates(lat, lng)) {
      return {
        latitude: lat,
        longitude: lng,
        sourceUrl: buildGoogleMapsUrl(lat, lng),
      };
    }
  }

  return null;
}
