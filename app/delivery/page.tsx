"use client";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { todayStr, dayKeyOf, niceDate, floorLabel } from "@/lib/format";
import { useCanEdit, ViewerNotice } from "@/lib/role";

export default function DeliveryPage() {
  const canEdit = useCanEdit();
  const [date, setDate] = useState(todayStr());
  const [areaFilter, setAreaFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [done, setDone] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const supabase = getSupabase();
    const [c, a, d] = await Promise.all([
      supabase.from("customers").select("*").eq("status", "active").order("name"),
      supabase.from("areas").select("*").order("name"),
      supabase.from("deliveries").select("*").eq("date", date),
    ]);
    setCustomers((c.data as any) || []);
    setAreas((a.data as any) || []);
    const byCustomer: Record<string, any> = {};
    (d.data || []).forEach((r: any) => (byCustomer[r.customer_id] = r));
    setDone(byCustomer);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const dayKey = dayKeyOf(date);

  const term = q.trim().toLowerCase();

  const list = useMemo(() => {
    let l = customers;
    // Searching means you are looking for someone specific — an unscheduled
    // walk-up or an extra drop — so the day filter must not hide them.
    if (!showAll && !term)
      l = l.filter((c) => (c.delivery_days || []).includes(dayKey));
    if (areaFilter !== "all") l = l.filter((c) => c.area_id === areaFilter);
    if (term)
      l = l.filter((c) =>
        [c.name, c.address, c.phone, c.floor]
          .filter(Boolean)
          .some((v: string) => String(v).toLowerCase().includes(term))
      );
    return l;
  }, [customers, dayKey, areaFilter, showAll, term]);

  const areaName = useMemo(() => {
    const m: Record<string, string> = {};
    areas.forEach((a) => (m[a.id] = a.name));
    return m;
  }, [areas]);

  const doneCount = list.filter((c) => done[c.id]).length;

  async function mark(
    customer: any,
    status: "delivered" | "skipped",
    given: number,
    taken: number
  ) {
    const supabase = getSupabase();
    const existing = done[customer.id];
    const row = {
      customer_id: customer.id,
      date,
      bottles_delivered: status === "delivered" ? given : 0,
      empties_collected: status === "delivered" ? taken : 0,
      unit_price: customer.bottle_rate,
      status,
    };
    if (existing) {
      await supabase.from("deliveries").update(row).eq("id", existing.id);
    } else {
      await supabase.from("deliveries").insert(row);
    }
    load();
  }

  async function undo(customer: any) {
    const existing = done[customer.id];
    if (!existing) return;
    await getSupabase().from("deliveries").delete().eq("id", existing.id);
    load();
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Delivery Sheet</h1>
          <p className="text-sm text-slate-500">
            {niceDate(date)} · {doneCount} of {list.length} done
          </p>
        </div>
        <input
          type="date"
          className="input !w-auto"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <input
        className="input w-full mb-2"
        placeholder="🔍 Find any customer to deliver — name, house, phone…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="flex flex-wrap gap-2 mb-4">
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
        <button
          className={showAll ? "btn-primary" : "btn-outline"}
          onClick={() => setShowAll((v) => !v)}
          disabled={!!term}
        >
          {showAll ? "Showing everyone" : "Show everyone (not just today)"}
        </button>
        {q && (
          <button className="btn-outline" onClick={() => setQ("")}>
            ✕ Clear search
          </button>
        )}
      </div>

      {!canEdit && <ViewerNotice />}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : list.length === 0 ? (
        <div className="card text-center text-slate-400">
          {term ? (
            <>No customer matches “{q}”.</>
          ) : (
            <>
              No deliveries scheduled for this day.
              <div className="mt-1 text-xs">
                Search above, or tap “Show everyone”, to deliver to anyone.
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((c) => (
            <DeliveryRow
              key={c.id}
              customer={c}
              area={areaName[c.area_id] || ""}
              record={done[c.id]}
              scheduled={(c.delivery_days || []).includes(dayKey)}
              onMark={mark}
              onUndo={undo}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}
    </AppShell>
  );
}

function DeliveryRow({
  customer,
  area,
  record,
  scheduled,
  onMark,
  onUndo,
  canEdit,
}: {
  customer: any;
  area: string;
  record: any;
  scheduled: boolean;
  onMark: (c: any, s: "delivered" | "skipped", g: number, t: number) => void;
  onUndo: (c: any) => void;
  canEdit: boolean;
}) {
  const [given, setGiven] = useState(customer.usual_bottles || 1);
  const [taken, setTaken] = useState(customer.usual_bottles || 1);

  if (record) {
    return (
      <div
        className={`card flex items-center justify-between gap-3 ${
          record.status === "delivered" ? "!bg-emerald-50" : "!bg-slate-50"
        }`}
      >
        <div>
          <div className="font-semibold">{customer.name}</div>
          <div className="text-xs text-slate-500">
            {record.status === "delivered"
              ? `✅ Delivered — ${record.bottles_delivered} given, ${record.empties_collected} empties taken`
              : "⏭️ Skipped"}
          </div>
        </div>
        <button className="btn-outline !py-1.5" onClick={() => onUndo(customer)}>
          Undo
        </button>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold flex flex-wrap items-center gap-2">
            {customer.name}
            {!scheduled && (
              <span className="badge bg-amber-100 text-amber-700">
                Extra delivery
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500">
            {[customer.address, floorLabel(customer.floor), area]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <div className="text-xs text-slate-400 shrink-0">
          Rs {Number(customer.bottle_rate)}/bottle
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Counter label="Given" value={given} onChange={setGiven} />
        <Counter label="Empties taken" value={taken} onChange={setTaken} />
        <button
          className="btn-green flex-1 min-w-[120px]"
          onClick={() => onMark(customer, "delivered", given, taken)}
        >
          ✅ Delivered
        </button>
        <button
          className="btn-outline"
          onClick={() => onMark(customer, "skipped", 0, 0)}
        >
          Skip
        </button>
      </div>
    </div>
  );
}

function Counter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden">
        <button
          type="button"
          className="px-3 py-2 text-lg font-bold bg-slate-50 active:bg-slate-200"
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          −
        </button>
        <span className="w-10 text-center font-bold">{value}</span>
        <button
          type="button"
          className="px-3 py-2 text-lg font-bold bg-slate-50 active:bg-slate-200"
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
