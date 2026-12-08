"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";

export interface Point {
  lat: number;
  lng: number;
}

const pin = L.divIcon({
  className: "",
  html: '<div style="font-size:34px;line-height:1;transform:translate(-50%,-100%)">📍</div>',
  iconSize: [0, 0],
});

function Recenter({ point }: { point: Point }) {
  const map = useMap();
  useEffect(() => {
    map.setView([point.lat, point.lng], map.getZoom());
  }, [map, point.lat, point.lng]);
  return null;
}

// Fallback preview (OpenStreetMap) with a draggable pin.
export default function LeafletPinPreview({ point, onMove }: { point: Point; onMove: (p: Point) => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return <div className="h-44 w-full animate-pulse rounded-2xl bg-stone-200" />;

  return (
    <MapContainer
      key="pin-preview"
      center={[point.lat, point.lng]}
      zoom={17}
      scrollWheelZoom={false}
      className="z-0 h-44 w-full rounded-2xl border-2 border-stone-400"
    >
      <Recenter point={point} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Marker
        position={[point.lat, point.lng]}
        icon={pin}
        draggable
        eventHandlers={{
          dragend: (e) => {
            const ll = (e.target as L.Marker).getLatLng();
            onMove({ lat: ll.lat, lng: ll.lng });
          },
        }}
      />
    </MapContainer>
  );
}
