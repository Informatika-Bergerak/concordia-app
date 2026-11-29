import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/guards";

const GIPHY_API_BASE = "https://api.giphy.com/v1/gifs";
const GIPHY_URL_PATTERN = /^https:\/\/([a-z0-9-]+\.)?giphy\.com\//i;

type GiphyImageRendition = {
  url?: string;
  width?: string;
  height?: string;
};

type GiphyApiItem = {
  id?: string;
  title?: string;
  images?: {
    fixed_width?: GiphyImageRendition;
    fixed_width_small?: GiphyImageRendition;
    downsized?: GiphyImageRendition;
    original?: GiphyImageRendition;
  };
};

export type GiphyGifResult = {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
  width?: number;
  height?: number;
};

function parsePositiveInt(value?: string): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function mapGiphyItem(item: GiphyApiItem): GiphyGifResult | null {
  const id = item.id?.trim();
  const fullRendition = item.images?.fixed_width ?? item.images?.downsized ?? item.images?.original;
  const previewRendition = item.images?.fixed_width_small ?? fullRendition;
  const url = fullRendition?.url;
  const previewUrl = previewRendition?.url;

  if (!id || !url || !previewUrl) return null;
  if (!GIPHY_URL_PATTERN.test(url) || !GIPHY_URL_PATTERN.test(previewUrl)) return null;

  return {
    id,
    title: item.title?.trim() || "GIF",
    previewUrl,
    url,
    width: parsePositiveInt(fullRendition?.width),
    height: parsePositiveInt(fullRendition?.height),
  };
}

export async function GET(request: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
  }

  const apiKey = process.env.GIPHY_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "GIPHY_API_KEY belum dikonfigurasi di server.", missingKey: true },
      { status: 503 },
    );
  }

  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const endpoint = query ? `${GIPHY_API_BASE}/search` : `${GIPHY_API_BASE}/trending`;
  const params = new URLSearchParams({
    api_key: apiKey,
    limit: "24",
    rating: "pg-13",
  });
  if (query) {
    params.set("q", query);
    params.set("lang", "id");
  }

  try {
    const response = await fetch(`${endpoint}?${params.toString()}`, {
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: "Gagal mengambil GIF dari Giphy." },
        { status: 502 },
      );
    }

    const payload = (await response.json()) as { data?: GiphyApiItem[] };
    const gifs = (payload.data ?? [])
      .map(mapGiphyItem)
      .filter((item): item is GiphyGifResult => item !== null);

    return NextResponse.json({ gifs });
  } catch {
    return NextResponse.json(
      { error: "Tidak dapat terhubung ke layanan Giphy." },
      { status: 502 },
    );
  }
}
