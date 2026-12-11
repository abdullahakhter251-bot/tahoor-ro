"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs } from "@/lib/format";
import { useCanEdit } from "@/lib/role";

export default function CustomersPage() {
  const canEdit = useCanEdit();
  const [customers, setCustomers] = useState<any[]>([]);
  const [stats, setStats] = useState<Record<string, any>>({});
  const [areas, setAreas] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const [c, s, a] = await Promise.all([
        supabase.from("customers").select("*").order("name"),
        supabase.from("customer_stats").select("*"),
        supabase.from("areas").select("*").order("name"),
      ]);
      setCustomers((c.data as any) || []);
      const byId: Record<string, any> = {};
      (s.data || []).forEach((r: any) => (byId[r.customer_id] = r));
      setStats(byId);
      setAreas((a.data as any) || []);
      setLoading(false);
    })();
  }, []);

  const areaName = useMemo(() => {
    const m: Record<string, string> = {};
    areas.forEach((a) => (m[a.id] = a.name));
    return m;
  }, [areas]);

  const shown = useMemo(
    () =>
      customers.filter((c) => {
        if (areaFilter !== "all" && c.area_id !== areaFilter) return false;
        const text = (c.name + " " + (c.phone || "") + " " + (c.address || ""))
          .toLowerCase();
        return text.includes(q.toLowerCase());
      }),
    [customers, q, areaFilter]
  );

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold">Customers ({customers.length})</h1>
        {canEdit && (
          <Link href="/customers/new" className="btn-primary">
            + Add customer
          </Link>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <input
          className="input flex-1 min-w-[180px]"
          placeholder="🔍 Search name, phone, house no…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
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

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="card text-center text-slate-400">
          {canEdit
            ? "No customers found. Tap “+ Add customer” to add your first one."
            : "No customers found."}
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((c) => {
            const st = stats[c.id] || {};
            const bal = Number(st.balance || 0);
            return (
              <Link
                key={c.id}
                href={`/customers/${c.id}`}
                className="card flex items-center justify-between gap-3 hover:border-brand-500 transition"
              >
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-2">
                    {c.name}
                    {c.status !== "active" && (
                      <span className="badge bg-slate-100 text-slate-500">
                        {c.status}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {[c.address, areaName[c.area_id]]
                      .filter(Boolean)
                      .join(" · ") || "No address"}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-bold ${
                      bal > 0 ? "text-amber-600" : "text-emerald-600"
                    }`}
                  >
                    {rs(bal)}
                  </div>
                  <div className="text-xs text-slate-400">
                    🍼 {Number(st.bottles_held || 0)} held
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
