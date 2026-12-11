"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import type { MapPoint } from "@/components/LeafletMap";

const CustomersMap = dynamic(
  () => import("@/components/LeafletMap").then((m) => m.CustomersMap),
  { ssr: false, loading: () => <p className="text-slate-400">Loading map…</p> }
);

export default function MapPage() {
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [areas, setAreas] = useState<{ id: string; name: string }[]>([]);
  const [areaFilter, setAreaFilter] = useState("all");
  const [unpinned, setUnpinned] = useState(0);

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const [cust, stats, ar] = await Promise.all([
        supabase
          .from("customers")
          .select("id, name, address, lat, lng, area_id, status")
          .neq("status", "left"),
        supabase.from("customer_stats").select("*"),
        supabase.from("areas").select("*").order("name"),
      ]);
      const statById: Record<string, any> = {};
      (stats.data || []).forEach((s: any) => (statById[s.customer_id] = s));
      const areaById: Record<string, string> = {};
      (ar.data || []).forEach((a: any) => (areaById[a.id] = a.name));
      setAreas((ar.data as any) || []);

      const all = (cust.data || []) as any[];
      setUnpinned(all.filter((c) => !c.lat || !c.lng).length);
      setPoints(
        all
          .filter((c) => c.lat && c.lng)
          .map((c) => ({
            id: c.id,
            name: c.name,
            address: c.address,
            area: areaById[c.area_id] || "—",
            lat: c.lat,
            lng: c.lng,
            bottles_held: Number(statById[c.id]?.bottles_held || 0),
            balance: Number(statById[c.id]?.balance || 0),
            area_id: c.area_id,
          })) as any
      );
    })();
  }, []);

  const shown = useMemo(
    () =>
      areaFilter === "all"
        ? points
        : points.filter((p: any) => p.area_id === areaFilter),
    [points, areaFilter]
  );

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Customer Map</h1>
          <p className="text-sm text-slate-500">
            {shown.length} customers pinned
            {unpinned > 0 && ` · ${unpinned} without a pin yet`}
          </p>
        </div>
        <select
          className="input !w-auto"
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
        >
          <option value="all">All societies</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="card !p-2">
        <CustomersMap points={shown} />
      </div>
      <p className="text-xs text-slate-400 mt-2">
        Tip: to pin a customer&apos;s house, open the customer → Edit → tap
        their house on the small map.
      </p>
    </AppShell>
  );
}
