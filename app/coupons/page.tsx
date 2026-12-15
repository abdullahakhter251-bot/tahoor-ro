"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { rs, todayStr } from "@/lib/format";
import { useCanEdit, ViewerNotice } from "@/lib/role";

type Book = {
  id: string;
  customer_id: string;
  serial_from: string;
  serial_to: string;
  total_coupons: number;
  used_coupons: number;
  rate_per_coupon: number;
  total_amount: number;
  status: string;
  sold_on: string;
  expires_on: string;
  created_at: string;
};

const COUPON_VALID_DAYS = 60; // printed on the coupon: "NOT VALID AFTER 60 DAYS"

function daysLeft(expiresOn: string): number {
  const end = new Date(expiresOn + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - now.getTime()) / 86400000);
}

// Customers buy any quantity, not a fixed book of 20. The serials handed over
// are consecutive, so the count is exactly the size of the range.
function countFromSerials(
  from: string,
  to: string
): { count: number } | { error: string } | null {
  const f = from.trim();
  const t = to.trim();
  if (!f || !t) return null;
  const a = Number(f);
  const b = Number(t);
  if (!/^\d+$/.test(f) || !/^\d+$/.test(t)) {
    return { error: "Serial numbers should be digits only (e.g. 18886)." };
  }
  if (b < a) return { error: "Last serial must not be lower than the first." };
  return { count: b - a + 1 };
}

export default function CouponsPage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [q, setQ] = useState("");
  const canEdit = useCanEdit();

  const [custId, setCustId] = useState("");
  const [serialFrom, setSerialFrom] = useState("");
  const [serialTo, setSerialTo] = useState("");
  const [rate, setRate] = useState("");
  const [saving, setSaving] = useState(false);

  const derived = countFromSerials(serialFrom, serialTo);
  const serialError = derived && "error" in derived ? derived.error : "";
  const effectiveCount = derived && "count" in derived ? derived.count : 0;
  const selectedCustomer = customers.find((c) => c.id === custId);

  async function load() {
    const supabase = getSupabase();
    const [b, c] = await Promise.all([
      supabase.from("coupon_books").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("id, name, phone, bottle_rate").neq("status", "left"),
    ]);
    setBooks((b.data as Book[]) || []);
    setCustomers(c.data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function pickCustomer(id: string) {
    setCustId(id);
    const c = customers.find((x) => x.id === id);
    if (c && !rate) setRate(String(c.bottle_rate));
  }

  async function sellBook(e: React.FormEvent) {
    e.preventDefault();
    if (!custId || serialError || !effectiveCount || !Number(rate)) return;
    setSaving(true);
    const total = effectiveCount * Number(rate);
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + COUPON_VALID_DAYS);
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("coupon_books")
      .insert({
        customer_id: custId,
        serial_from: serialFrom.trim(),
        serial_to: serialTo.trim(),
        total_coupons: effectiveCount,
        rate_per_coupon: Number(rate),
        total_amount: total,
        sold_on: todayStr(),
        expires_on: expiry.toISOString().slice(0, 10),
      })
      .select()
      .single();

    // The book is prepaid, so record the cash taken as a payment too —
    // otherwise the khata would show the customer owing for every delivery.
    if (!error && data) {
      await supabase.from("payments").insert({
        customer_id: custId,
        amount: total,
        method: "cash",
        date: todayStr(),
        note: `Coupon book ${serialFrom.trim()}–${serialTo.trim()} (${effectiveCount} coupons)`,
      });
    }
    setSaving(false);
    if (error) {
      alert(error.message);
      return;
    }
    setCustId("");
    setSerialFrom("");
    setSerialTo("");
    setRate("");
    setShowForm(false);
    load();
  }

  async function redeem(book: Book) {
    const left = daysLeft(book.expires_on);
    if (left < 0) {
      const go = confirm(
        `This book expired ${-left} day(s) ago (${book.expires_on}).\n` +
          `Coupons are printed "NOT VALID AFTER 60 DAYS".\n\nAccept it anyway?`
      );
      if (!go) return;
    }
    const nextGuess = (() => {
      const a = Number(book.serial_from);
      return Number.isInteger(a) ? String(a + book.used_coupons) : "";
    })();
    const serial = prompt(
      `Redeem coupon from book ${book.serial_from}–${book.serial_to}\n` +
        `${book.total_coupons - book.used_coupons} left\n\nEnter coupon serial:`,
      nextGuess
    );
    if (!serial || !serial.trim()) return;

    const supabase = getSupabase();
    const { error } = await supabase.from("coupon_redemptions").insert({
      book_id: book.id,
      customer_id: book.customer_id,
      serial: serial.trim(),
      date: todayStr(),
    });
    if (error) {
      alert(
        error.code === "23505"
          ? `Coupon ${serial.trim()} has already been redeemed from this book.`
          : error.message
      );
      return;
    }
    const used = book.used_coupons + 1;
    await supabase
      .from("coupon_books")
      .update({
        used_coupons: used,
        status: used >= book.total_coupons ? "finished" : "active",
      })
      .eq("id", book.id);
    load();
  }

  const nameById: Record<string, string> = {};
  customers.forEach((c) => (nameById[c.id] = c.name));

  const shown = useMemo(
    () =>
      books.filter((b) => {
        const name = nameById[b.customer_id] || "";
        const term = q.toLowerCase();
        return (
          name.toLowerCase().includes(term) ||
          b.serial_from.toLowerCase().includes(term) ||
          b.serial_to.toLowerCase().includes(term)
        );
      }),
    [books, customers, q]
  );

  const activeBooks = books.filter(
    (b) => b.status === "active" && daysLeft(b.expires_on) >= 0
  );
  const expiredUnused = books.filter(
    (b) =>
      b.status === "active" &&
      daysLeft(b.expires_on) < 0 &&
      b.total_coupons > b.used_coupons
  ).length;
  const outstandingCoupons = activeBooks.reduce(
    (s, b) => s + (b.total_coupons - b.used_coupons),
    0
  );
  const outstandingValue = activeBooks.reduce(
    (s, b) => s + (b.total_coupons - b.used_coupons) * Number(b.rate_per_coupon),
    0
  );

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Coupon Books</h1>
          <p className="text-sm text-slate-500">
            {outstandingCoupons} coupons outstanding ·{" "}
            <span className="font-bold text-amber-600">{rs(outstandingValue)}</span> of water owed
            {expiredUnused > 0 && (
              <>
                {" · "}
                <span className="text-rose-600">{expiredUnused} expired book(s)</span>
              </>
            )}
          </p>
        </div>
        {canEdit && (
          <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "＋ Sell coupons"}
          </button>
        )}
      </div>

      {!canEdit && <ViewerNotice />}

      {canEdit && showForm && (
        <form onSubmit={sellBook} className="card mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-500">Customer</span>
              <select
                className="input w-full"
                value={custId}
                onChange={(e) => pickCustomer(e.target.value)}
                required
              >
                <option value="">Select customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Rate per coupon (Rs)</span>
              <input
                className="input w-full"
                type="number"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder={selectedCustomer ? String(selectedCustomer.bottle_rate) : "70"}
                required
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">First serial no.</span>
              <input
                className="input w-full"
                value={serialFrom}
                onChange={(e) => setSerialFrom(e.target.value)}
                placeholder="e.g. 18886"
                inputMode="numeric"
                required
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Last serial no.</span>
              <input
                className="input w-full"
                value={serialTo}
                onChange={(e) => setSerialTo(e.target.value)}
                placeholder="e.g. 18897"
                inputMode="numeric"
                required
              />
            </label>
          </div>

          {serialError ? (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {serialError}
            </div>
          ) : effectiveCount > 0 ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
              Handing over{" "}
              <span className="font-bold text-brand-600">{effectiveCount} coupons</span>{" "}
              ({serialFrom.trim()} to {serialTo.trim()})
            </div>
          ) : null}

          {effectiveCount > 0 && Number(rate) > 0 && (
            <div className="rounded-lg bg-brand-50 px-3 py-2 text-sm">
              Customer pays{" "}
              <span className="font-bold text-brand-600">
                {rs(effectiveCount * Number(rate))}
              </span>{" "}
              now for {effectiveCount} bottle{effectiveCount === 1 ? "" : "s"} of water.
              This is recorded as a payment automatically.
              <div className="mt-1 text-xs text-slate-500">
                Valid for {COUPON_VALID_DAYS} days — until{" "}
                {new Date(Date.now() + COUPON_VALID_DAYS * 86400000)
                  .toISOString()
                  .slice(0, 10)}
              </div>
            </div>
          )}

          <button
            className="btn-primary"
            disabled={saving || !!serialError || !effectiveCount}
          >
            {saving
              ? "Saving…"
              : effectiveCount
              ? `Sell ${effectiveCount} coupon${effectiveCount === 1 ? "" : "s"}`
              : "Sell coupons"}
          </button>
        </form>
      )}

      <input
        className="input w-full mb-4"
        placeholder="🔍 Search by customer or serial…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="card text-center text-slate-400">No coupon books yet.</div>
      ) : (
        <div className="space-y-2">
          {shown.map((b) => {
            const left = b.total_coupons - b.used_coupons;
            const pct = Math.round((b.used_coupons / b.total_coupons) * 100);
            const dLeft = daysLeft(b.expires_on);
            const expired = dLeft < 0;
            return (
              <div key={b.id} className="card">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link
                      href={`/customers/${b.customer_id}`}
                      className="font-semibold hover:text-brand-600"
                    >
                      {nameById[b.customer_id] || "Unknown customer"}
                    </Link>
                    <div className="text-xs text-slate-400">
                      S.No {b.serial_from} – {b.serial_to} · {rs(b.rate_per_coupon)}/coupon ·
                      paid {rs(b.total_amount)}
                    </div>
                    <div className="mt-1">
                      {expired ? (
                        <span className="badge bg-rose-100 text-rose-700">
                          Expired {b.expires_on}
                        </span>
                      ) : left > 0 ? (
                        <span
                          className={`badge ${
                            dLeft <= 7
                              ? "bg-amber-100 text-amber-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {dLeft} day{dLeft === 1 ? "" : "s"} left to use
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div
                        className={`font-bold ${
                          left > 0 ? "text-emerald-600" : "text-slate-400"
                        }`}
                      >
                        {left} left
                      </div>
                      <div className="text-xs text-slate-400">
                        {b.used_coupons}/{b.total_coupons} used
                      </div>
                    </div>
                    {canEdit && left > 0 && (
                      <button
                        className={`!py-1.5 ${expired ? "btn-outline" : "btn-primary"}`}
                        onClick={() => redeem(b)}
                      >
                        Redeem
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100">
                  <div
                    className="h-1.5 rounded-full bg-brand-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
