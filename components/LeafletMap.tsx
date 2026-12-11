"use client";
import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Scheme 33, Karachi — default center
export const SCHEME33: [number, number] = [24.9385, 67.1245];

const pin = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

function ClickCatcher({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

/** Small map inside the customer form: tap once to drop the house pin. */
export function PickerMap({
  lat,
  lng,
  onPick,
}: {
  lat: number | null;
  lng: number | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const center: [number, number] = lat && lng ? [lat, lng] : SCHEME33;
  return (
    <MapContainer
      center={center}
      zoom={lat && lng ? 17 : 13}
      style={{ height: 260, width: "100%", borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickCatcher onPick={onPick} />
      {lat && lng && <Marker position={[lat, lng]} icon={pin} />}
    </MapContainer>
  );
}

export type MapPoint = {
  id: string;
  name: string;
  address: string | null;
  area: string;
  lat: number;
  lng: number;
  bottles_held: number;
  balance: number;
};

/** Full-screen map of all customers. */
export function CustomersMap({ points }: { points: MapPoint[] }) {
  return (
    <MapContainer
      center={SCHEME33}
      zoom={13}
      style={{ height: "70vh", width: "100%", borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {points.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={pin}>
          <Popup>
            <div style={{ minWidth: 160 }}>
              <strong>{p.name}</strong>
              <br />
              {p.address || ""}
              <br />
              <em>{p.area}</em>
              <br />
              Bottles held: {p.bottles_held}
              <br />
              Balance: Rs {Math.round(p.balance).toLocaleString()}
              <br />
              <a href={`/customers/${p.id}`}>Open customer →</a>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

export default function noop() {
  useEffect(() => {}, []);
  return null;
}
