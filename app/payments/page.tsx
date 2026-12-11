"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, waLink, todayStr } from "@/lib/format";
import { useCanEdit, ViewerNotice } from "@/lib/role";

export default function KhataPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [onlyDue, setOnlyDue] = useState(true);
  const [loading, setLoading] = useState(true);
  const canEdit = useCanEdit();

  async function load() {
    const supabase = getSupabase();
    const [c, s] = await Promise.all([
      supabase.from("customers").select("id, name, phone, status"),
      supabase.from("customer_stats").select("*"),
    ]);
    const statById: Record<string, any> = {};
    (s.data || []).forEach((r: any) => (statById[r.customer_id] = r));
    setRows(
      ((c.data as any) || [])
        .filter((cu: any) => cu.status !== "left")
        .map((cu: any) => ({
          ...cu,
          balance: Number(statById[cu.id]?.balance || 0),
          billed: Number(statById[cu.id]?.total_billed || 0),
          paid: Number(statById[cu.id]?.total_paid || 0),
        }))
        .sort((a: any, b: any) => b.balance - a.balance)
    );
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!onlyDue || r.balance > 0) &&
          r.name.toLowerCase().includes(q.toLowerCase())
      ),
    [rows, q, onlyDue]
  );

  const totalDue = rows.reduce((s, r) => s + Math.max(0, r.balance), 0);

  async function quickReceive(r: any) {
    const input = prompt(
      `Receive payment from ${r.name}\nBalance: ${rs(r.balance)}\n\nEnter amount (Rs):`,
      String(Math.max(0, Math.round(r.balance)))
    );
    if (!input) return;
    const amount = Number(input);
    if (!amount || amount <= 0) return;
    await getSupabase().from("payments").insert({
      customer_id: r.id,
      amount,
      method: "cash",
      date: todayStr(),
    });
    load();
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Khata / Payments</h1>
          <p className="text-sm text-slate-500">
            Total to collect:{" "}
            <span className="font-bold text-amber-600">{rs(totalDue)}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <input
          className="input flex-1 min-w-[180px]"
          placeholder="🔍 Search customer…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          className={onlyDue ? "btn-primary" : "btn-outline"}
          onClick={() => setOnlyDue((v) => !v)}
        >
          {onlyDue ? "Showing dues only" : "Show everyone"}
        </button>
      </div>

      {!canEdit && <ViewerNotice />}

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="card text-center text-slate-400">
          {onlyDue ? "No outstanding dues. 🎉" : "No customers found."}
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((r) => {
            const msg = `Assalam o Alaikum ${r.name}! Tahoor RO Plant ki taraf se yaad-dehani: aap ka pani ka bill Rs ${Math.round(
              r.balance
            ).toLocaleString()} hai. Meharbani kar ke adaigi kar dein. Shukriya! 💧`;
            const wa = waLink(r.phone, msg);
            return (
              <div
                key={r.id}
                className="card flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <Link
                    href={`/customers/${r.id}`}
                    className="font-semibold hover:text-brand-600"
                  >
                    {r.name}
                  </Link>
                  <div className="text-xs text-slate-400">
                    billed {rs(r.billed)} · paid {rs(r.paid)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-bold ${
                      r.balance > 0 ? "text-amber-600" : "text-emerald-600"
                    }`}
                  >
                    {rs(r.balance)}
                  </span>
                  {wa && r.balance > 0 && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-green !py-1.5"
                    >
                      💬
                    </a>
                  )}
                  {canEdit && (
                    <button
                      className="btn-primary !py-1.5"
                      onClick={() => quickReceive(r)}
                    >
                      Receive
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
