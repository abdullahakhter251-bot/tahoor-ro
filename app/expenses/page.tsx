"use client";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, niceDate, todayStr, monthStr } from "@/lib/format";
import { useCanEdit, ViewerNotice } from "@/lib/role";

const CATEGORIES = [
  { key: "electricity", label: "⚡ Electricity" },
  { key: "filters", label: "🧪 Filters / membrane" },
  { key: "fuel", label: "⛽ Fuel" },
  { key: "salary", label: "👷 Salary" },
  { key: "rent", label: "🏠 Rent" },
  { key: "other", label: "📦 Other" },
];

export default function ExpensesPage() {
  const [month, setMonth] = useState(monthStr());
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({
    date: todayStr(),
    category: "electricity",
    amount: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const canEdit = useCanEdit();

  async function load() {
    const start = month + "-01";
    const end = new Date(
      Number(month.slice(0, 4)),
      Number(month.slice(5, 7)),
      1
    )
      .toISOString()
      .slice(0, 10);
    const { data } = await getSupabase()
      .from("expenses")
      .select("*")
      .gte("date", start)
      .lt("date", end)
      .order("date", { ascending: false });
    setRows((data as any) || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!amount || amount <= 0) return;
    setBusy(true);
    await getSupabase().from("expenses").insert({ ...form, amount });
    setForm((f) => ({ ...f, amount: "", note: "" }));
    setBusy(false);
    load();
  }

  async function remove(id: string) {
    if (!confirm("Delete this expense?")) return;
    await getSupabase().from("expenses").delete().eq("id", id);
    load();
  }

  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  const byCat: Record<string, number> = {};
  rows.forEach((r) => (byCat[r.category] = (byCat[r.category] || 0) + Number(r.amount)));
  const catLabel = (k: string) =>
    CATEGORIES.find((c) => c.key === k)?.label || k;

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Expenses</h1>
          <p className="text-sm text-slate-500">
            This month: <span className="font-bold text-rose-600">{rs(total)}</span>
          </p>
        </div>
        <input
          type="month"
          className="input !w-auto"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </div>

      {!canEdit && <ViewerNotice />}

      {canEdit && (
        <form onSubmit={add} className="card mb-4 grid sm:grid-cols-5 gap-2 items-end">
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              className="input"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          </div>
          <div>
            <label className="label">Category</label>
            <select
              className="input"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            >
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Amount (Rs)</label>
            <input
              type="number"
              min={1}
              className="input"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </div>
          <div>
            <label className="label">Note</label>
            <input
              className="input"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </div>
          <button className="btn-primary" disabled={busy}>
            + Add
          </button>
        </form>
      )}

      {Object.keys(byCat).length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {Object.entries(byCat).map(([k, v]) => (
            <span key={k} className="badge bg-white border border-slate-200">
              {catLabel(k)}: <strong className="ml-1">{rs(v)}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="card !p-0 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="th">Date</th>
              <th className="th">Category</th>
              <th className="th">Note</th>
              <th className="th text-right">Amount</th>
              {canEdit && <th className="th"></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td className="td text-slate-400" colSpan={canEdit ? 5 : 4}>
                  No expenses recorded this month.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="td">{niceDate(r.date)}</td>
                <td className="td">{catLabel(r.category)}</td>
                <td className="td text-slate-400">{r.note}</td>
                <td className="td text-right font-semibold">{rs(r.amount)}</td>
                {canEdit && (
                  <td className="td text-right">
                    <button
                      className="text-rose-500 text-xs font-semibold"
                      onClick={() => remove(r.id)}
                    >
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
