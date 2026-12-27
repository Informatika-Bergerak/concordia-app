"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { ExternalLink, LoaderCircle, LocateFixed, MapPin, Minus, Plus, Search, X } from "lucide-react";
import {
  buildDeviceMapsUrl,
  buildGoogleMapsUrl,
  isShortMapsUrl,
  parseMapLocationInput,
} from "@/lib/forum/location";
import styles from "./location-picker-modal.module.css";

export type SelectedLocation = {
  label: string;
  url?: string;
  latitude?: number;
  longitude?: number;
};

type LocationPickerModalProps = {
  initialLocation?: SelectedLocation | null;
  onSelect: (location: SelectedLocation) => void;
  onClose: () => void;
};

type NominatimResult = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

const DEFAULT_LAT = -6.2088;
const DEFAULT_LNG = 106.8456;
const DEFAULT_ZOOM = 13;
const TILE_SIZE = 256;

function clampLat(lat: number) {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

function wrapLng(lng: number) {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

function latLngToWorld(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const sinLat = Math.sin((clampLat(lat) * Math.PI) / 180);
  const x = ((wrapLng(lng) + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = wrapLng((x / scale) * 360 - 180);
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
  return { lat, lng };
}

function shortPlaceName(displayName: string) {
  return displayName
    .split(",")
    .slice(0, 2)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ")
    .slice(0, 120);
}

function getCurrentPositionAsync(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function formatGeolocationError(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Akses lokasi membutuhkan koneksi aman (HTTPS atau localhost).";
  }
  const code = (error as GeolocationPositionError | null)?.code;
  if (code === 1) {
    return "Izin lokasi ditolak. Aktifkan izin lokasi di browser atau perangkat Anda.";
  }
  if (code === 2) {
    return "Lokasi perangkat tidak tersedia. Pastikan GPS atau Layanan Lokasi aktif.";
  }
  if (code === 3) {
    return "Waktu permintaan lokasi habis. Coba lagi atau pilih titik di peta.";
  }
  return "Tidak dapat mengakses lokasi saat ini.";
}

export function LocationPickerModal({
  initialLocation,
  onSelect,
  onClose,
}: LocationPickerModalProps) {
  const hasInitialCoords =
    typeof initialLocation?.latitude === "number" && typeof initialLocation?.longitude === "number";

  const [center, setCenter] = useState({
    lat: hasInitialCoords ? initialLocation!.latitude! : DEFAULT_LAT,
    lng: hasInitialCoords ? initialLocation!.longitude! : DEFAULT_LNG,
  });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(
    hasInitialCoords
      ? { lat: initialLocation!.latitude!, lng: initialLocation!.longitude! }
      : { lat: DEFAULT_LAT, lng: DEFAULT_LNG },
  );
  const [zoom, setZoom] = useState(hasInitialCoords ? 15 : DEFAULT_ZOOM);
  const [label, setLabel] = useState(initialLocation?.label ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapSize, setMapSize] = useState({ width: 520, height: 300 });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startWorldX: number;
    startWorldY: number;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reverseAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    window.setTimeout(() => searchInputRef.current?.focus(), 0);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;

    function updateSize() {
      if (!element) return;
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setMapSize({ width: rect.width, height: rect.height });
      }
    }

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    setResolvingAddress(true);
    setStatusMessage(null);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { signal: controller.signal, headers: { "Accept-Language": "id,en" } },
      );
      if (controller.signal.aborted || !mountedRef.current) return;
      if (response.ok) {
        const data = (await response.json()) as { display_name?: string };
        if (controller.signal.aborted || !mountedRef.current) return;
        if (data.display_name) {
          setLabel(shortPlaceName(data.display_name));
          return;
        }
      }
      setLabel(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    } catch (err) {
      if ((err as Error).name === "AbortError" || !mountedRef.current) return;
      setLabel(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setResolvingAddress(false);
      }
    }
  }, []);

  const applyCoordinates = useCallback(
    (lat: number, lng: number, nextLabel?: string | null) => {
      setCenter({ lat, lng });
      setPin({ lat, lng });
      setZoom((current) => Math.max(current, 16));
      setSearchResults([]);
      setStatusMessage(null);
      if (nextLabel) {
        setLabel(nextLabel.slice(0, 120));
      } else {
        void reverseGeocode(lat, lng);
      }
    },
    [reverseGeocode],
  );

  const requestCurrentLocation = useCallback(
    async (options?: { silentOnError?: boolean }) => {
      const silentOnError = options?.silentOnError ?? false;
      if (typeof window !== "undefined" && !window.isSecureContext) {
        if (!silentOnError) {
          setStatusMessage("Akses lokasi membutuhkan koneksi aman (HTTPS atau localhost).");
        }
        return;
      }
      if (!navigator.geolocation) {
        if (!silentOnError) {
          setStatusMessage("Browser atau perangkat tidak mendukung geolokasi.");
        }
        return;
      }

      setLocating(true);
      if (!silentOnError) setStatusMessage(null);

      try {
        let position: GeolocationPosition;
        try {
          position = await getCurrentPositionAsync({
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: 15000,
          });
        } catch (err) {
          const code = (err as GeolocationPositionError | null)?.code;
          if (code === 2 || code === 3) {
            position = await getCurrentPositionAsync({
              enableHighAccuracy: false,
              timeout: 12000,
              maximumAge: 60000,
            });
          } else {
            throw err;
          }
        }

        if (!mountedRef.current) return;
        const { latitude, longitude } = position.coords;
        setCenter({ lat: latitude, lng: longitude });
        setPin({ lat: latitude, lng: longitude });
        setZoom(16);
        setStatusMessage(null);
        void reverseGeocode(latitude, longitude);
      } catch (err) {
        if (!mountedRef.current) return;
        if (!silentOnError) {
          setStatusMessage(formatGeolocationError(err));
        }
      } finally {
        if (mountedRef.current) {
          setLocating(false);
        }
      }
    },
    [reverseGeocode],
  );

  useEffect(() => {
    if (!hasInitialCoords) {
      void requestCurrentLocation({ silentOnError: true });
    }
  }, [hasInitialCoords, requestCurrentLocation]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const directParsed = parseMapLocationInput(trimmed);
    if (directParsed) {
      applyCoordinates(directParsed.latitude, directParsed.longitude, directParsed.label);
      setSearchQuery("");
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        if (isShortMapsUrl(trimmed)) {
          const response = await fetch(`/api/maps/resolve?url=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          });
          const data = (await response.json()) as {
            ok?: boolean;
            latitude?: number;
            longitude?: number;
            label?: string | null;
            error?: string;
          };
          if (controller.signal.aborted || !mountedRef.current) return;
          if (response.ok && data.ok && typeof data.latitude === "number" && typeof data.longitude === "number") {
            applyCoordinates(data.latitude, data.longitude, data.label);
            setSearchQuery("");
          } else {
            setStatusMessage(data.error ?? "Gagal membaca tautan Maps dari perangkat.");
          }
          return;
        }

        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal, headers: { "Accept-Language": "id,en" } },
        );
        if (!response.ok) {
          setSearchResults([]);
          return;
        }
        const data = (await response.json()) as NominatimResult[];
        setSearchResults(Array.isArray(data) ? data : []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setSearchResults([]);
      } finally {
        if (mountedRef.current) setSearching(false);
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [applyCoordinates, searchQuery]);

  function handleSelectSearchResult(result: NominatimResult) {
    const lat = Number.parseFloat(result.lat);
    const lng = Number.parseFloat(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setCenter({ lat, lng });
    setPin({ lat, lng });
    setZoom((current) => Math.max(current, 15));
    setLabel(shortPlaceName(result.display_name));
    setSearchResults([]);
    setSearchQuery("");
    setStatusMessage(null);
  }

  function handleUseCurrentLocation() {
    void requestCurrentLocation({ silentOnError: false });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      startWorldX: centerWorld.x,
      startWorldY: centerWorld.y,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    if (!drag || !drag.active) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const nextCenter = worldToLatLng(drag.startWorldX - dx, drag.startWorldY - dy, zoom);
    setCenter(nextCenter);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (!drag || drag.moved) return;

    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const offsetX = event.clientX - rect.left - rect.width / 2;
    const offsetY = event.clientY - rect.top - rect.height / 2;
    const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
    const clicked = worldToLatLng(centerWorld.x + offsetX, centerWorld.y + offsetY, zoom);
    setPin(clicked);
    void reverseGeocode(clicked.lat, clicked.lng);
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.deltaY < 0) {
      setZoom((z) => Math.min(18, z + 1));
    } else if (event.deltaY > 0) {
      setZoom((z) => Math.max(3, z - 1));
    }
  }

  function confirmSelection() {
    const trimmedLabel = label.trim() || (pin ? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : "");
    if (!trimmedLabel) {
      setStatusMessage("Klik peta atau isi nama lokasi terlebih dahulu.");
      return;
    }
    onSelect({
      label: trimmedLabel.slice(0, 120),
      url: pin ? buildGoogleMapsUrl(pin.lat, pin.lng) : undefined,
      latitude: pin?.lat,
      longitude: pin?.lng,
    });
  }

  // Compute visible OSM tiles around center
  const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
  const topLeftWorldX = centerWorld.x - mapSize.width / 2;
  const topLeftWorldY = centerWorld.y - mapSize.height / 2;
  const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
  const maxTileX = Math.floor((topLeftWorldX + mapSize.width) / TILE_SIZE);
  const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
  const maxTileY = Math.floor((topLeftWorldY + mapSize.height) / TILE_SIZE);
  const tileCount = 2 ** zoom;

  const tiles: { key: string; left: number; top: number; src: string }[] = [];
  for (let tx = minTileX; tx <= maxTileX; tx += 1) {
    for (let ty = minTileY; ty <= maxTileY; ty += 1) {
      if (ty < 0 || ty >= tileCount) continue;
      const wrappedX = ((tx % tileCount) + tileCount) % tileCount;
      tiles.push({
        key: `${zoom}-${tx}-${ty}`,
        left: tx * TILE_SIZE - topLeftWorldX,
        top: ty * TILE_SIZE - topLeftWorldY,
        src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
      });
    }
  }

  const pinScreen = pin
    ? (() => {
        const pinWorld = latLngToWorld(pin.lat, pin.lng, zoom);
        return {
          left: pinWorld.x - topLeftWorldX,
          top: pinWorld.y - topLeftWorldY,
        };
      })()
    : null;

  const activeCoords = pin ?? center;
  const deviceMapsHref = buildDeviceMapsUrl(
    activeCoords.lat,
    activeCoords.lng,
    typeof navigator !== "undefined" ? navigator.userAgent : "",
  );

  return (
    <div
      className={styles.overlay}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label="Pilih Lokasi di Peta"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <h2>Pilih Lokasi</h2>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Tutup pemilih lokasi">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.searchRow}>
          <div className={styles.searchWrap}>
            <Search size={16} className={styles.searchIcon} aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              className={styles.searchInput}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Cari alamat, koordinat, atau tempel link Maps..."
              aria-label="Cari alamat, koordinat, atau tempel link Maps"
            />
            {searching && <LoaderCircle size={15} className={styles.searchSpinner} aria-hidden="true" />}
          </div>
          <button
            type="button"
            className={styles.locateButton}
            onClick={handleUseCurrentLocation}
            disabled={locating}
            title="Gunakan lokasi saya"
            aria-label="Gunakan lokasi saya"
          >
            {locating ? <LoaderCircle size={17} className={styles.spinner} aria-hidden="true" /> : <LocateFixed size={17} aria-hidden="true" />}
          </button>
          <a
            href={deviceMapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.locateButton}
            title="Buka di Maps perangkat"
            aria-label="Buka di Maps perangkat"
          >
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>

        {searchResults.length > 0 && (
          <ul className={styles.resultsList} aria-label="Hasil pencarian lokasi">
            {searchResults.map((item) => (
              <li key={item.place_id}>
                <button type="button" onClick={() => handleSelectSearchResult(item)}>
                  <MapPin size={15} aria-hidden="true" />
                  <span>{item.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div
          ref={mapRef}
          className={styles.mapCanvas}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          role="application"
          aria-label="Peta interaktif, klik untuk memilih titik lokasi"
        >
          {tiles.map((tile) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={tile.key}
              src={tile.src}
              alt=""
              draggable={false}
              className={styles.tile}
              style={{ left: `${tile.left}px`, top: `${tile.top}px`, width: TILE_SIZE, height: TILE_SIZE }}
            />
          ))}

          {pinScreen && (
            <div
              className={styles.pinMarker}
              style={{ left: `${pinScreen.left}px`, top: `${pinScreen.top}px` }}
              aria-hidden="true"
            >
              <MapPin size={30} fill="#B80E0E" color="#ffffff" strokeWidth={2} />
            </div>
          )}

          <div className={styles.zoomControls} onPointerDown={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(18, z + 1))}
              aria-label="Perbesar peta"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(3, z - 1))}
              aria-label="Perkecil peta"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
          </div>

          <span className={styles.attribution}>© OpenStreetMap</span>
        </div>

        <div className={styles.footer}>
          <div className={styles.labelRow}>
            <input
              type="text"
              className={styles.labelInput}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={resolvingAddress ? "Mengambil nama lokasi..." : "Nama lokasi (contoh: Universitas Sangga Buana)"}
              maxLength={120}
              aria-label="Nama lokasi"
            />
            {pin && (
              <span className={styles.coords}>
                {pin.lat.toFixed(4)}, {pin.lng.toFixed(4)}
              </span>
            )}
          </div>

          {statusMessage && <p className={styles.status}>{statusMessage}</p>}

          <div className={styles.actions}>
            <button type="button" className={styles.cancelButton} onClick={onClose}>
              Batal
            </button>
            <button type="button" className={styles.confirmButton} onClick={confirmSelection}>
              Gunakan Lokasi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
