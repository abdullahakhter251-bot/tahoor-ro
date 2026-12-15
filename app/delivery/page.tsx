"use client";
import { useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { todayStr, dayKeyOf, niceDate, floorLabel, rs } from "@/lib/format";
import { useCanEdit, ViewerNotice } from "@/lib/role";

type Settlement =
  | { mode: "monthly"; received: number }
  | { mode: "cash"; cash: number }
  | { mode: "coupon"; serials: string[]; book: any };

// Serials in a book run consecutively from serial_from, so the next unused one
// follows from how many have already come back.
function nextSerials(book: any, howMany: number): string[] {
  const start = Number(book.serial_from);
  if (!Number.isFinite(start)) return [];
  const out: string[] = [];
  for (let i = 0; i < howMany; i++) {
    const n = start + book.used_coupons + i;
    if (n > Number(book.serial_to)) break;
    out.push(String(n));
  }
  return out;
}

export default function DeliveryPage() {
  const canEdit = useCanEdit();
  const [date, setDate] = useState(todayStr());
  const [areaFilter, setAreaFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [done, setDone] = useState<Record<string, any>>({});
  const [books, setBooks] = useState<Record<string, any[]>>({});
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const supabase = getSupabase();
    const [c, a, d, b, s] = await Promise.all([
      supabase.from("customers").select("*").eq("status", "active").order("name"),
      supabase.from("areas").select("*").order("name"),
      supabase.from("deliveries").select("*").eq("date", date),
      supabase.from("coupon_books").select("*").eq("status", "active"),
      supabase.from("customer_stats").select("customer_id, balance"),
    ]);
    const balanceBy: Record<string, number> = {};
    (s.data || []).forEach((r: any) => (balanceBy[r.customer_id] = Number(r.balance || 0)));
    setBalances(balanceBy);
    setCustomers((c.data as any) || []);
    setAreas((a.data as any) || []);
    const byCustomer: Record<string, any> = {};
    (d.data || []).forEach((r: any) => (byCustomer[r.customer_id] = r));
    setDone(byCustomer);
    const booksByCustomer: Record<string, any[]> = {};
    (b.data || []).forEach((r: any) => {
      (booksByCustomer[r.customer_id] ||= []).push(r);
    });
    // Oldest book first so the coupons a customer bought earliest get used up
    // before they expire.
    Object.values(booksByCustomer).forEach((list) =>
      list.sort((x, y) => x.sold_on.localeCompare(y.sold_on))
    );
    setBooks(booksByCustomer);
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
    taken: number,
    settle?: Settlement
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

    let deliveryId = existing?.id as string | undefined;
    if (existing) {
      await supabase.from("deliveries").update(row).eq("id", existing.id);
    } else {
      const { data } = await supabase.from("deliveries").insert(row).select().single();
      deliveryId = data?.id;
    }

    if (status === "delivered" && settle) {
      if (settle.mode === "cash" && settle.cash > 0) {
        await supabase.from("payments").insert({
          customer_id: customer.id,
          amount: settle.cash,
          method: "cash",
          date,
          note: `Cash on delivery (${given} bottle${given === 1 ? "" : "s"})`,
        });
      }

      if (settle.mode === "monthly" && settle.received > 0) {
        await supabase.from("payments").insert({
          customer_id: customer.id,
          amount: settle.received,
          method: "cash",
          date,
          note: "Received on delivery (monthly customer)",
        });
      }

      if (settle.mode === "coupon" && settle.serials.length) {
        const book = settle.book;
        await supabase.from("coupon_redemptions").insert(
          settle.serials.map((s) => ({
            book_id: book.id,
            customer_id: customer.id,
            delivery_id: deliveryId ?? null,
            serial: s,
            date,
          }))
        );
        const used = book.used_coupons + settle.serials.length;
        await supabase
          .from("coupon_books")
          .update({
            used_coupons: used,
            status: used >= book.total_coupons ? "finished" : "active",
          })
          .eq("id", book.id);
        // Coupons were paid for when the book was sold, so the delivery is
        // settled by recording a payment of equal value against it.
        await supabase.from("payments").insert({
          customer_id: customer.id,
          amount: settle.serials.length * Number(book.rate_per_coupon),
          method: "coupon",
          date,
          note: `Coupons ${settle.serials.join(", ")}`,
        });
      }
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
              books={books[c.id] || []}
              balance={balances[c.id] || 0}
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
  books,
  balance,
  onMark,
  onUndo,
  canEdit,
}: {
  customer: any;
  area: string;
  record: any;
  scheduled: boolean;
  books: any[];
  balance: number;
  onMark: (
    c: any,
    s: "delivered" | "skipped",
    g: number,
    t: number,
    settle?: Settlement
  ) => void;
  onUndo: (c: any) => void;
  canEdit: boolean;
}) {
  const [given, setGiven] = useState(customer.usual_bottles || 1);
  const [taken, setTaken] = useState(customer.usual_bottles || 1);
  const [mode, setMode] = useState<string>(customer.payment_type || "cash");
  const [cash, setCash] = useState("");
  const [received, setReceived] = useState("");
  const [serialText, setSerialText] = useState("");

  const due = given * Number(customer.bottle_rate);
  const receivedValue = Number(received || 0);
  // What they will owe once today's bottles are added to the running khata.
  const owedAfter = balance + due;
  const book = books[0];
  const couponsLeft = book ? book.total_coupons - book.used_coupons : 0;

  // Pre-fill once the bottle count is known; the driver edits only on exceptions.
  const cashValue = cash === "" ? due : Number(cash);
  const shortfall = due - cashValue;

  const serials =
    serialText.trim() === ""
      ? book
        ? nextSerials(book, given)
        : []
      : serialText
          .split(/[\s,]+/)
          .map((s) => s.trim())
          .filter(Boolean);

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
        <div className="flex-1 min-w-[150px]">
          <div className="label">Paying by</div>
          <select
            className="input"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="cash">Cash now</option>
            <option value="monthly">Monthly bill</option>
            <option value="coupon">Coupon</option>
            <option value="sarkari">Sarkari</option>
          </select>
        </div>
      </div>

      {mode === "cash" && (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <div className="label">Cash taken (Rs)</div>
            <input
              className="input !w-32"
              type="number"
              inputMode="numeric"
              value={cash}
              placeholder={String(due)}
              onChange={(e) => setCash(e.target.value)}
            />
          </div>
          <div className="text-sm pb-2">
            <div className="text-xs text-slate-400">Bill {rs(due)}</div>
            {shortfall > 0 ? (
              <span className="font-bold text-amber-600">
                Udhaar {rs(shortfall)}
              </span>
            ) : shortfall < 0 ? (
              <span className="font-bold text-blue-600">
                Advance {rs(-shortfall)}
              </span>
            ) : (
              <span className="font-bold text-emerald-600">Clear ✓</span>
            )}
          </div>
        </div>
      )}

      {mode === "monthly" && (
        <div className="space-y-2">
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            {rs(due)} added to the monthly bill.
            {owedAfter > 0 && (
              <>
                {" "}
                Total then owed:{" "}
                <span className="font-bold text-amber-600">{rs(owedAfter)}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <div className="label">Received now (optional)</div>
              <input
                className="input !w-32"
                type="number"
                inputMode="numeric"
                value={received}
                placeholder="0"
                onChange={(e) => setReceived(e.target.value)}
              />
            </div>
            {receivedValue > 0 && (
              <div className="text-sm pb-2">
                <div className="text-xs text-slate-400">After paying</div>
                {owedAfter - receivedValue > 0 ? (
                  <span className="font-bold text-amber-600">
                    Still {rs(owedAfter - receivedValue)}
                  </span>
                ) : owedAfter - receivedValue < 0 ? (
                  <span className="font-bold text-blue-600">
                    Advance {rs(receivedValue - owedAfter)}
                  </span>
                ) : (
                  <span className="font-bold text-emerald-600">Clear ✓</span>
                )}
              </div>
            )}
            {owedAfter > 0 && (
              <button
                type="button"
                className="btn-outline !py-1.5 mb-0.5"
                onClick={() => setReceived(String(Math.round(owedAfter)))}
              >
                Paid in full
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "sarkari" && (
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Sarkari — {rs(due)} billed, no cash collected.
        </div>
      )}

      {mode === "coupon" &&
        (!book ? (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            No coupons left. Sell a new lot on the Coupon Books page, or take cash.
          </div>
        ) : (
          <div className="space-y-2">
            <div>
              <div className="label">
                Coupons collected ({couponsLeft} left in their lot)
              </div>
              <input
                className="input"
                value={serialText}
                placeholder={nextSerials(book, given).join(", ") || "serial numbers"}
                onChange={(e) => setSerialText(e.target.value)}
              />
            </div>
            <div className="text-xs text-slate-500">
              {serials.length > 0 ? (
                <>
                  Taking {serials.length} coupon{serials.length === 1 ? "" : "s"}:{" "}
                  {serials.join(", ")}
                  {serials.length !== given && (
                    <span className="text-amber-600">
                      {" "}
                      — {given} bottle{given === 1 ? "" : "s"} given
                    </span>
                  )}
                </>
              ) : (
                "Leave blank to use the next serials in order."
              )}
            </div>
          </div>
        ))}

      <div className="flex flex-wrap items-end gap-2">
        <button
          className="btn-green flex-1 min-w-[120px]"
          disabled={mode === "coupon" && !book}
          onClick={() =>
            onMark(
              customer,
              "delivered",
              given,
              taken,
              mode === "cash"
                ? { mode: "cash", cash: cashValue }
                : mode === "coupon"
                ? { mode: "coupon", serials, book }
                : { mode: "monthly", received: receivedValue }
            )
          }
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
