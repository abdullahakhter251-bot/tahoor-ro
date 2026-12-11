"use client";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, monthStr } from "@/lib/format";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

export default function ReportsPage() {
  const [month, setMonth] = useState(monthStr());
  const [loading, setLoading] = useState(true);
  const [bottlesDelivered, setBottlesDelivered] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [totalUdhaar, setTotalUdhaar] = useState(0);
  const [bottlesNotReturned, setBottlesNotReturned] = useState(0);
  const [sixMonths, setSixMonths] = useState<{ month: string; collected: number; newUdhaar: number }[]>([]);
  const [topByBottles, setTopByBottles] = useState<{ name: string; bottles: number }[]>([]);
  const [bySociety, setBySociety] = useState<{ name: string; deliveries: number }[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const supabase = getSupabase();

      const start = month + "-01";
      const endDate = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
      const end = endDate.toISOString().slice(0, 10);

      const [dels, pays, stats, customers, areas] = await Promise.all([
        supabase.from("deliveries").select("*").gte("date", start).lt("date", end),
        supabase.from("payments").select("*").gte("date", start).lt("date", end),
        supabase.from("customer_stats").select("*"),
        supabase.from("customers").select("id, name, area_id"),
        supabase.from("areas").select("id, name"),
      ]);

      const deliveries = (dels.data as any[]) || [];
      const payments = (pays.data as any[]) || [];
      const statRows = (stats.data as any[]) || [];
      const custs = (customers.data as any[]) || [];
      const areaList = (areas.data as any[]) || [];

      const delivered = deliveries.filter((d) => d.status === "delivered");
      setBottlesDelivered(delivered.reduce((s, d) => s + (d.bottles_delivered || 0), 0));
      setTotalCollected(payments.reduce((s, p) => s + Number(p.amount || 0), 0));
      setTotalUdhaar(statRows.reduce((s, r) => s + Math.max(0, Number(r.balance || 0)), 0));
      setBottlesNotReturned(statRows.reduce((s, r) => s + Math.max(0, Number(r.bottles_held || 0)), 0));

      // top customers by bottles this month
      const bottlesByCust: Record<string, number> = {};
      delivered.forEach((d) => {
        bottlesByCust[d.customer_id] = (bottlesByCust[d.customer_id] || 0) + (d.bottles_delivered || 0);
      });
      const custName: Record<string, string> = {};
      custs.forEach((c) => (custName[c.id] = c.name));
      setTopByBottles(
        Object.entries(bottlesByCust)
          .map(([id, bottles]) => ({ name: custName[id] || "Unknown", bottles }))
          .sort((a, b) => b.bottles - a.bottles)
          .slice(0, 10)
      );

      // deliveries by society this month
      const custArea: Record<string, string> = {};
      custs.forEach((c) => { if (c.area_id) custArea[c.id] = c.area_id; });
      const areaName: Record<string, string> = {};
      areaList.forEach((a) => (areaName[a.id] = a.name));
      const countByArea: Record<string, number> = {};
      delivered.forEach((d) => {
        const aId = custArea[d.customer_id];
        if (aId) countByArea[aId] = (countByArea[aId] || 0) + (d.bottles_delivered || 0);
      });
      setBySociety(
        Object.entries(countByArea)
          .map(([id, deliveries]) => ({ name: areaName[id] || "Other", deliveries }))
          .sort((a, b) => b.deliveries - a.deliveries)
      );

      // 6-month collected vs new udhaar chart
      const months: { month: string; collected: number; newUdhaar: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - i, 1);
        const mKey = d.toISOString().slice(0, 7);
        const mStart = mKey + "-01";
        const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10);

        const [mp, md] = await Promise.all([
          supabase.from("payments").select("amount").gte("date", mStart).lt("date", mEnd),
          supabase.from("deliveries").select("bottles_delivered, unit_price, status").gte("date", mStart).lt("date", mEnd),
        ]);
        const collected = ((mp.data as any[]) || []).reduce((s, r) => s + Number(r.amount || 0), 0);
        const billed = ((md.data as any[]) || [])
          .filter((r) => r.status === "delivered")
          .reduce((s, r) => s + (r.bottles_delivered || 0) * Number(r.unit_price || 0), 0);
        const paid = collected;
        months.push({
          month: d.toLocaleString("en-US", { month: "short" }),
          collected,
          newUdhaar: Math.max(0, billed - paid),
        });
      }
      setSixMonths(months);
      setLoading(false);
    })();
  }, [month]);

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Reports</h1>
        <input
          type="month"
          className="input !w-auto"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Bottles delivered" value={String(bottlesDelivered)} color="text-brand-600" />
            <Tile label="Total collected" value={rs(totalCollected)} color="text-emerald-600" />
            <Tile label="Total udhaar" value={rs(totalUdhaar)} color="text-amber-600" />
            <Tile label="Bottles not returned" value={String(bottlesNotReturned)} color="text-rose-600" />
          </div>

          <div className="card">
            <h2 className="font-semibold mb-3">Collected vs New Udhaar — 6 months</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sixMonths}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} width={50} />
                  <Tooltip formatter={(v: number) => rs(v)} />
                  <Legend />
                  <Bar dataKey="collected" name="Collected" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="newUdhaar" name="New udhaar" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card">
              <h2 className="font-semibold mb-3">Top customers by bottles</h2>
              {topByBottles.length === 0 ? (
                <p className="text-sm text-slate-400">No deliveries this month.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {topByBottles.map((c, i) => (
                    <li key={i} className="flex items-center justify-between py-2">
                      <span className="text-sm">{c.name}</span>
                      <span className="font-semibold text-brand-600">{c.bottles}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="card">
              <h2 className="font-semibold mb-3">Deliveries by society</h2>
              {bySociety.length === 0 ? (
                <p className="text-sm text-slate-400">No data for this month.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {bySociety.map((s, i) => (
                    <li key={i} className="flex items-center justify-between py-2">
                      <span className="text-sm">{s.name}</span>
                      <span className="font-semibold text-sky-600">{s.deliveries} bottles</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Tile({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="card">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${color}`}>{value}</div>
    </div>
  );
}
