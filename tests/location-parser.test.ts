import { describe, expect, it } from "vitest";
import {
  buildDeviceMapsUrl,
  buildGoogleMapsUrl,
  isShortMapsUrl,
  parseMapLocationInput,
} from "@/lib/forum/location";

describe("forum location parser", () => {
  it("parses raw latitude and longitude coordinates", () => {
    expect(parseMapLocationInput("-6.917464, 107.619123")).toEqual({
      latitude: -6.917464,
      longitude: 107.619123,
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.917464,107.619123",
    });
  });

  it("parses Google Maps place URLs with !3d and !4d coordinates", () => {
    const url =
      "https://www.google.com/maps/place/Universitas+Sangga+Buana/@-6.9218,107.6321,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-6.921845!4d107.634512!16s";
    expect(parseMapLocationInput(url)).toEqual({
      latitude: -6.921845,
      longitude: 107.634512,
      label: "Universitas Sangga Buana",
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.921845,107.634512",
    });
  });

  it("parses Google Maps search query URLs", () => {
    expect(
      parseMapLocationInput("https://www.google.com/maps/search/?api=1&query=-6.2088,106.8456"),
    ).toEqual({
      latitude: -6.2088,
      longitude: 106.8456,
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.208800,106.845600",
    });
  });

  it("parses Apple Maps URLs with ll and q", () => {
    expect(
      parseMapLocationInput("https://maps.apple.com/?ll=-6.917464,107.619123&q=Gedung+Sate"),
    ).toEqual({
      latitude: -6.917464,
      longitude: 107.619123,
      label: "Gedung Sate",
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.917464,107.619123",
    });
  });

  it("parses geo: URIs from mobile devices", () => {
    expect(parseMapLocationInput("geo:-6.917464,107.619123?q=Bandung")).toEqual({
      latitude: -6.917464,
      longitude: 107.619123,
      label: "Bandung",
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.917464,107.619123",
    });

    expect(parseMapLocationInput("geo:0,0?q=-6.917464,107.619123(Alun-Alun)")).toEqual({
      latitude: -6.917464,
      longitude: 107.619123,
      label: "Alun-Alun",
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.917464,107.619123",
    });
  });

  it("parses OpenStreetMap URLs", () => {
    expect(parseMapLocationInput("https://www.openstreetmap.org/#map=16/-6.9175/107.6191")).toEqual({
      latitude: -6.9175,
      longitude: 107.6191,
      sourceUrl: "https://www.google.com/maps/search/?api=1&query=-6.917500,107.619100",
    });
  });

  it("detects short maps links that require server redirect resolution", () => {
    expect(isShortMapsUrl("https://maps.app.goo.gl/abc123")).toBe(true);
    expect(isShortMapsUrl("https://goo.gl/maps/xyz789")).toBe(true);
    expect(isShortMapsUrl("https://www.google.com/maps")).toBe(false);
    expect(parseMapLocationInput("https://maps.app.goo.gl/abc123")).toBeNull();
  });

  it("builds device-appropriate maps URLs", () => {
    expect(buildGoogleMapsUrl(-6.2088, 106.8456)).toBe(
      "https://www.google.com/maps/search/?api=1&query=-6.208800,106.845600",
    );
    expect(
      buildDeviceMapsUrl(
        -6.2088,
        106.8456,
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      ),
    ).toBe("https://maps.apple.com/?ll=-6.208800,106.845600&q=-6.208800,106.845600");
    expect(
      buildDeviceMapsUrl(-6.2088, 106.8456, "Mozilla/5.0 (Linux; Android 14)"),
    ).toBe("https://www.google.com/maps/search/?api=1&query=-6.208800,106.845600");
  });

  it("returns null for plain place names or invalid coordinates", () => {
    expect(parseMapLocationInput("Universitas Sangga Buana")).toBeNull();
    expect(parseMapLocationInput("95.0, 107.0")).toBeNull();
    expect(parseMapLocationInput("")).toBeNull();
  });
});
