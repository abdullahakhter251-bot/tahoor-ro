"use client";
import { useEffect, useState, useCallback } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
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

function SearchBox() {
  const map = useMap();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ display_name: string; lat: string; lon: string }[]>([]);
  const [searching, setSearching] = useState(false);

  const search = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const q = query.includes("Karachi") ? query : query + ", Scheme 33, Karachi";
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&countrycodes=pk`,
        { headers: { "Accept-Language": "en" } }
      );
      const data = await res.json();
      setResults(data || []);
    } catch {
      setResults([]);
    }
    setSearching(false);
  }, [query]);

  return (
    <div
      style={{ position: "absolute", top: 10, left: 50, right: 10, zIndex: 1000 }}
      onClick={(e) => e.stopPropagation()}
    >
      <div style={{ display: "flex", gap: 4 }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") search(); }}
          placeholder="Search area or address..."
          style={{
            flex: 1, padding: "6px 10px", fontSize: 13, border: "1px solid #ccc",
            borderRadius: 6, background: "white", boxShadow: "0 1px 4px rgba(0,0,0,0.15)",
          }}
        />
        <button
          onClick={search}
          disabled={searching}
          style={{
            padding: "6px 12px", fontSize: 13, background: "#103A7A", color: "white",
            border: "none", borderRadius: 6, cursor: "pointer",
          }}
        >
          {searching ? "..." : "Go"}
        </button>
      </div>
      {results.length > 0 && (
        <ul
          style={{
            listStyle: "none", margin: "4px 0 0", padding: 0, background: "white",
            borderRadius: 6, border: "1px solid #ddd", boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
            maxHeight: 160, overflowY: "auto",
          }}
        >
          {results.map((r, i) => (
            <li
              key={i}
              onClick={() => {
                map.flyTo([parseFloat(r.lat), parseFloat(r.lon)], 17);
                setResults([]);
                setQuery(r.display_name.split(",").slice(0, 2).join(","));
              }}
              style={{
                padding: "8px 10px", fontSize: 12, cursor: "pointer",
                borderBottom: i < results.length - 1 ? "1px solid #eee" : "none",
              }}
              onMouseEnter={(e) => ((e.target as HTMLElement).style.background = "#f0f4ff")}
              onMouseLeave={(e) => ((e.target as HTMLElement).style.background = "white")}
            >
              {r.display_name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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
      <SearchBox />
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
