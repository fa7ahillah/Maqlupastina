"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Perbaikan ikon marker bawaan Leaflet untuk Next.js
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

interface MapPickerProps {
  onLocationSelect: (mapsLink: string, addressText: string) => void;
}

export default function MapPicker({ onLocationSelect }: MapPickerProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const [addressText, setAddressText] = useState<string>("");
  const [isLoadingAddress, setIsLoadingAddress] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerInstanceRef = useRef<L.Marker | null>(null);

  const defaultCenter: [number, number] = [-8.5833, 116.1167];

  // Fungsi untuk mengambil teks alamat dari koordinat (Reverse Geocoding Nominatim)
  const fetchAddressName = async (lat: number, lng: number) => {
    if (!isMountedRef.current) return;
    setIsLoadingAddress(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          headers: {
            "User-Agent": "MaqlupastinaPreOrderApp/1.0",
          },
        },
      );
      const data = await response.json();
      if (!isMountedRef.current) return;
      if (data && data.display_name) {
        setAddressText(data.display_name);
        onLocationSelect(
          `https://www.google.com/maps?q=${lat},${lng}`,
          data.display_name,
        );
      } else {
        const fallback = `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setAddressText(fallback);
        onLocationSelect(
          `https://www.google.com/maps?q=${lat},${lng}`,
          fallback,
        );
      }
    } catch (error) {
      if (!isMountedRef.current) return;
      console.error("Gagal mengambil teks alamat:", error);
      const fallback = `Koordinat: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      setAddressText(fallback);
      onLocationSelect(`https://www.google.com/maps?q=${lat},${lng}`, fallback);
    } finally {
      if (isMountedRef.current) {
        setIsLoadingAddress(false);
      }
    }
  };

  const updateMarker = (map: L.Map, lat: number, lng: number) => {
    if (!mapInstanceRef.current || !isMountedRef.current) return;
    if (markerInstanceRef.current) {
      markerInstanceRef.current.setLatLng([lat, lng]);
    } else {
      const marker = L.marker([lat, lng], { draggable: true }).addTo(map);

      marker.on("dragend", () => {
        if (!isMountedRef.current) return;
        const pos = marker.getLatLng();
        fetchAddressName(pos.lat, pos.lng);
      });

      markerInstanceRef.current = marker;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    const container = mapRef.current;
    if (!container) return;

    // Bersihkan sisa ID Leaflet pada DOM container untuk mencegah konflik
    if ((container as any)._leaflet_id) {
      (container as any)._leaflet_id = null;
    }

    const map = L.map(container).setView(defaultCenter, 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    mapInstanceRef.current = map;

    // Pastikan ukuran tile peta terhitung akurat saat dibuka di ponsel
    const resizeTimer = setTimeout(() => {
      if (isMountedRef.current && mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 200);

    map.on("click", (e) => {
      if (!isMountedRef.current) return;
      setGpsError(null);
      const { lat, lng } = e.latlng;
      updateMarker(map, lat, lng);
      fetchAddressName(lat, lng);
    });

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!isMountedRef.current || !mapInstanceRef.current) return;
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          mapInstanceRef.current.setView([lat, lng], 16);
          updateMarker(mapInstanceRef.current, lat, lng);
          fetchAddressName(lat, lng);
        },
        () => {
          if (!isMountedRef.current || !mapInstanceRef.current) return;
          updateMarker(
            mapInstanceRef.current,
            defaultCenter[0],
            defaultCenter[1],
          );
          fetchAddressName(defaultCenter[0], defaultCenter[1]);
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    }

    return () => {
      isMountedRef.current = false;
      clearTimeout(resizeTimer);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerInstanceRef.current = null;
      }
    };
  }, []);

  const handleManualRecenter = () => {
    if (!navigator.geolocation) {
      setGpsError("Browser Anda tidak mendukung layanan lokasi.");
      return;
    }

    setIsLocating(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!isMountedRef.current) return;
        setIsLocating(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([lat, lng], 16);
          updateMarker(mapInstanceRef.current, lat, lng);
        }
        fetchAddressName(lat, lng);
      },
      () => {
        if (!isMountedRef.current) return;
        setIsLocating(false);
        setGpsError("Gagal mendeteksi GPS. Pastikan izin lokasi aktif.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3 font-arial">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-arial">
        <span className="text-xs font-medium text-text-main/75 leading-snug">
          Geser pin atau ketuk peta untuk menyesuaikan titik antar:
        </span>
        <button
          type="button"
          onClick={handleManualRecenter}
          disabled={isLocating}
          className="self-start sm:self-auto min-h-[36px] inline-flex items-center justify-center gap-1.5 text-xs bg-primary/10 text-primary font-semibold px-3.5 py-1.5 rounded-xl hover:bg-primary/20 active:scale-95 disabled:opacity-60 transition whitespace-nowrap shrink-0"
        >
          {isLocating ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span>Mencari GPS...</span>
            </>
          ) : (
            <>
              <span>📍</span>
              <span>Pusatkan GPS</span>
            </>
          )}
        </button>
      </div>

      {gpsError && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {gpsError}
        </p>
      )}

      <div
        ref={mapRef}
        className="w-full h-60 sm:h-72 rounded-2xl border border-gray-200 shadow-inner z-10 overflow-hidden"
      />

      <div className="bg-gray-50 p-3 sm:p-3.5 rounded-xl border border-gray-200 font-arial">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-main/60 block mb-1">
          Alamat Terdeteksi dari Peta:
        </span>
        <p className="text-xs font-medium text-text-main leading-relaxed break-words">
          {isLoadingAddress
            ? "Mencari nama jalan..."
            : addressText || "Memuat lokasi..."}
        </p>
      </div>
    </div>
  );
}
