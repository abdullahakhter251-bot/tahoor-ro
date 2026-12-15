"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, niceDate, waLink, todayStr, floorLabel } from "@/lib/format";
import { useCanEdit } from "@/lib/role";

export default function CustomerDetail() {
  const canEdit = useCanEdit();
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<any>(null);
  const [stat, setStat] = useState<any>({});
  const [areaName, setAreaName] = useState("");
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [busy, setBusy] = useState(false);

  async function load() {
    const supabase = getSupabase();
    const [cu, st, de, pa] = await Promise.all([
      supabase.from("customers").select("*").eq("id", id).single(),
      supabase.from("customer_stats").select("*").eq("customer_id", id).single(),
      supabase
        .from("deliveries")
        .select("*")
        .eq("customer_id", id)
        .order("date", { ascending: false })
        .limit(30),
      supabase
        .from("payments")
        .select("*")
        .eq("customer_id", id)
        .order("date", { ascending: false })
        .limit(30),
    ]);
    setC(cu.data);
    setStat(st.data || {});
    setDeliveries((de.data as any) || []);
    setPayments((pa.data as any) || []);
    if (cu.data?.area_id) {
      const { data: a } = await supabase
        .from("areas")
        .select("name")
        .eq("id", cu.data.area_id)
        .single();
      setAreaName(a?.name || "");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function addPayment(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(payAmount);
    if (!amount || amount <= 0) return;
    setBusy(true);
    await getSupabase().from("payments").insert({
      customer_id: id,
      amount,
      method: payMethod,
      date: todayStr(),
    });
    setPayAmount("");
    setBusy(false);
    load();
  }

  if (!c)
    return (
      <AppShell>
        <p className="text-slate-400">Loading…</p>
      </AppShell>
    );

  const balance = Number(stat.balance || 0);
  const billMsg = `Assalam o Alaikum ${c.name}! Tahoor RO Plant ki taraf se yaad-dehani: aap ka pani ka bill Rs ${Math.round(
    balance
  ).toLocaleString()} hai. Meharbani kar ke adaigi kar dein. Shukriya! 💧`;
  const wa = waLink(c.phone, billMsg);

  return (
    <AppShell>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {c.name}
            {c.status !== "active" && (
              <span className="badge bg-slate-100 text-slate-500">
                {c.status}
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-500">
            {[c.address, c.floor && floorLabel(c.floor), areaName]
              .filter(Boolean)
              .join(" · ")}
            {c.phone && <> · 📞 {c.phone}</>}
          </p>
        </div>
        <div className="flex gap-2">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              className="btn-green"
            >
              💬 WhatsApp bill
            </a>
          )}
          {canEdit && (
            <Link href={`/customers/${id}/edit`} className="btn-outline">
              ✏️ Edit
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="card">
          <div className="label !mb-0">Balance (udhaar)</div>
          <div
            className={`text-xl font-bold ${
              balance > 0 ? "text-amber-600" : "text-emerald-600"
            }`}
          >
            {rs(balance)}
          </div>
        </div>
        <div className="card">
          <div className="label !mb-0">Bottles held</div>
          <div className="text-xl font-bold text-sky-600">
            {Number(stat.bottles_held || 0)}
          </div>
        </div>
        <div className="card">
          <div className="label !mb-0">Rate / deposit</div>
          <div className="text-xl font-bold">
            {rs(c.bottle_rate)}{" "}
            <span className="text-xs text-slate-400 font-normal">
              / {rs(c.security_deposit)} dep.
            </span>
          </div>
        </div>
        <div className="card">
          <div className="label !mb-0">Last delivery</div>
          <div className="text-xl font-bold">
            {niceDate(stat.last_delivery)}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="space-y-5">
          {canEdit && (
          <form onSubmit={addPayment} className="card space-y-3">
            <h2 className="font-semibold">Receive payment</h2>
            <div className="flex gap-2">
              <input
                className="input"
                type="number"
                min={1}
                placeholder="Amount (Rs)"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
              <select
                className="input !w-36"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="cash">Cash</option>
                <option value="jazzcash">JazzCash</option>
                <option value="easypaisa">Easypaisa</option>
                <option value="bank">Bank</option>
              </select>
              <button className="btn-primary" disabled={busy}>
                Save
              </button>
            </div>
            {balance > 0 && (
              <button
                type="button"
                className="text-xs text-brand-600 font-semibold"
                onClick={() => setPayAmount(String(Math.round(balance)))}
              >
                Fill full balance ({rs(balance)})
              </button>
            )}
          </form>
          )}

          <div className="card">
            <h2 className="font-semibold mb-2">Payments</h2>
            {payments.length === 0 ? (
              <p className="text-sm text-slate-400">No payments yet.</p>
            ) : (
              <table className="w-full">
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="td !border-0">{niceDate(p.date)}</td>
                      <td className="td !border-0 text-slate-400">{p.method}</td>
                      <td className="td !border-0 text-right font-semibold text-emerald-600">
                        {rs(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="font-semibold mb-2">Delivery history</h2>
          {deliveries.length === 0 ? (
            <p className="text-sm text-slate-400">No deliveries yet.</p>
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Date</th>
                  <th className="th text-right">Given</th>
                  <th className="th text-right">Taken</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id} className={d.status === "skipped" ? "opacity-50" : ""}>
                    <td className="td">
                      {niceDate(d.date)}
                      {d.status === "skipped" && (
                        <span className="badge bg-slate-100 text-slate-500 ml-1">
                          skipped
                        </span>
                      )}
                    </td>
                    <td className="td text-right">{d.bottles_delivered}</td>
                    <td className="td text-right">{d.empties_collected}</td>
                    <td className="td text-right">
                      {rs(d.bottles_delivered * d.unit_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
