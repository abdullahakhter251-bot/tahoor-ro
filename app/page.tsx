"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, todayStr, dayKeyOf, niceDate } from "@/lib/format";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type Stat = {
  customer_id: string;
  balance: number;
  bottles_held: number;
  total_billed: number;
  total_paid: number;
};

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [dueToday, setDueToday] = useState(0);
  const [doneToday, setDoneToday] = useState(0);
  const [bottlesOut, setBottlesOut] = useState(0);
  const [receivables, setReceivables] = useState(0);
  const [monthRevenue, setMonthRevenue] = useState(0);
  const [last14, setLast14] = useState<{ day: string; bottles: number }[]>([]);
  const [topDue, setTopDue] = useState<
    { id: string; name: string; phone: string | null; balance: number }[]
  >([]);

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const today = todayStr();
      const dayKey = dayKeyOf(today);
      const monthStart = today.slice(0, 7) + "-01";
      const d14 = new Date();
      d14.setDate(d14.getDate() - 13);
      const d14str = d14.toISOString().slice(0, 10);

      const [cust, delToday, stats, pays, del14] = await Promise.all([
        supabase
          .from("customers")
          .select("id, name, phone, delivery_days, status"),
        supabase.from("deliveries").select("id, status").eq("date", today),
        supabase.from("customer_stats").select("*"),
        supabase.from("payments").select("amount").gte("date", monthStart),
        supabase
          .from("deliveries")
          .select("date, bottles_delivered, status")
          .gte("date", d14str),
      ]);

      const customers = cust.data || [];
      const due = customers.filter(
        (c: any) => c.status === "active" && (c.delivery_days || []).includes(dayKey)
      ).length;
      setDueToday(due);
      setDoneToday(
        (delToday.data || []).filter((d: any) => d.status === "delivered").length
      );

      const st: Stat[] = (stats.data as any) || [];
      setBottlesOut(st.reduce((s, r) => s + Number(r.bottles_held || 0), 0));
      setReceivables(
        st.reduce((s, r) => s + Math.max(0, Number(r.balance || 0)), 0)
      );

      setMonthRevenue(
        (pays.data || []).reduce((s: number, r: any) => s + Number(r.amount), 0)
      );

      // last 14 days bottles chart
      const byDay: Record<string, number> = {};
      for (let i = 0; i < 14; i++) {
        const d = new Date(d14);
        d.setDate(d14.getDate() + i);
        byDay[d.toISOString().slice(0, 10)] = 0;
      }
      (del14.data || []).forEach((r: any) => {
        if (r.status === "delivered" && byDay[r.date] !== undefined)
          byDay[r.date] += Number(r.bottles_delivered || 0);
      });
      setLast14(
        Object.entries(byDay).map(([d, bottles]) => ({
          day: d.slice(8) + "/" + d.slice(5, 7),
          bottles,
        }))
      );

      // top dues
      const nameById: Record<string, any> = {};
      customers.forEach((c: any) => (nameById[c.id] = c));
      const top = st
        .filter((r) => Number(r.balance) > 0 && nameById[r.customer_id])
        .sort((a, b) => Number(b.balance) - Number(a.balance))
        .slice(0, 5)
        .map((r) => ({
          id: r.customer_id,
          name: nameById[r.customer_id].name,
          phone: nameById[r.customer_id].phone,
          balance: Number(r.balance),
        }));
      setTopDue(top);
      setLoading(false);
    })();
  }, []);

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-slate-500">{niceDate(todayStr())}</p>
        </div>
        <Link href="/delivery" className="btn-primary">
          🚚 Today&apos;s Deliveries
        </Link>
      </div>

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="Deliveries today"
              value={`${doneToday} / ${dueToday}`}
              hint="done / due"
              color="text-brand-600"
            />
            <StatCard
              label="Bottles in market"
              value={String(bottlesOut)}
              hint="with customers"
              color="text-sky-600"
            />
            <StatCard
              label="Total udhaar (receivable)"
              value={rs(receivables)}
              hint="to collect"
              color="text-amber-600"
            />
            <StatCard
              label="Collected this month"
              value={rs(monthRevenue)}
              hint="payments received"
              color="text-emerald-600"
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="card">
              <h2 className="font-semibold mb-3">
                Bottles delivered — last 14 days
              </h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={last14}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
                    <Tooltip />
                    <Bar dataKey="bottles" fill="#103A7A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <h2 className="font-semibold mb-3">Highest udhaar (dues)</h2>
              {topDue.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No outstanding dues. 🎉
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {topDue.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between py-2.5"
                    >
                      <Link
                        href={`/customers/${c.id}`}
                        className="font-medium hover:text-brand-600"
                      >
                        {c.name}
                      </Link>
                      <span className="font-semibold text-amber-600">
                        {rs(c.balance)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Link
                href="/payments"
                className="btn-outline w-full mt-3"
              >
                Open full khata →
              </Link>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function StatCard({
  label,
  value,
  hint,
  color,
}: {
  label: string;
  value: string;
  hint: string;
  color: string;
}) {
  return (
    <div className="card">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className={`text-2xl font-bold mt-1 ${color}`}>{value}</div>
      <div className="text-xs text-slate-400 mt-0.5">{hint}</div>
    </div>
  );
}
