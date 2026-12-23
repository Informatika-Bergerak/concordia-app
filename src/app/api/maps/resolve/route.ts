import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";
import {
  buildGoogleMapsUrl,
  isShortMapsUrl,
  isValidCoordinates,
  parseMapLocationInput,
} from "@/lib/forum/location";

export async function GET(request: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim() ?? "";
  if (!isShortMapsUrl(rawUrl)) {
    return NextResponse.json(
      { ok: false, error: "URL Maps pendek tidak valid." },
      { status: 400 },
    );
  }

  try {
    const response = await fetch(rawUrl, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: {
        "User-Agent": "ConCordiaApp/1.0",
        "Accept-Language": "id,en",
      },
    });

    const parsedFromFinalUrl = parseMapLocationInput(response.url);
    if (parsedFromFinalUrl) {
      return NextResponse.json({
        ok: true,
        latitude: parsedFromFinalUrl.latitude,
        longitude: parsedFromFinalUrl.longitude,
        label: parsedFromFinalUrl.label ?? null,
        url: buildGoogleMapsUrl(parsedFromFinalUrl.latitude, parsedFromFinalUrl.longitude),
      });
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("text/html")) {
      const html = (await response.text()).slice(0, 50000);
      const pinMatch = html.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
      const atMatch = html.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
      const match = pinMatch ?? atMatch;
      if (match) {
        const latitude = Number.parseFloat(match[1]);
        const longitude = Number.parseFloat(match[2]);
        if (isValidCoordinates(latitude, longitude)) {
          return NextResponse.json({
            ok: true,
            latitude,
            longitude,
            label: null,
            url: buildGoogleMapsUrl(latitude, longitude),
          });
        }
      }
    }

    return NextResponse.json(
      { ok: false, error: "Koordinat tidak ditemukan dari tautan Maps tersebut." },
      { status: 404 },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Gagal membuka tautan Maps." },
      { status: 502 },
    );
  }
}
