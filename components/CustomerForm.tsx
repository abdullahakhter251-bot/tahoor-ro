"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { DAYS } from "@/lib/format";

const PickerMap = dynamic(
  () => import("@/components/LeafletMap").then((m) => m.PickerMap),
  { ssr: false, loading: () => <p className="text-slate-400">Loading map…</p> }
);

export default function CustomerForm({ customerId }: { customerId?: string }) {
  const router = useRouter();
  const [areas, setAreas] = useState<{ id: string; name: string }[]>([]);
  const [addingArea, setAddingArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState("");
  const [areaBusy, setAreaBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    floor: "",
    area_id: "",
    bottle_rate: 100,
    usual_bottles: 1,
    security_deposit: 0,
    payment_type: "cash",
    delivery_days: ["mon", "wed", "fri"] as string[],
    status: "active",
    lat: null as number | null,
    lng: null as number | null,
    note: "",
  });

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const { data: ar } = await supabase.from("areas").select("*").order("name");
      setAreas((ar as any) || []);
      if (customerId) {
        const { data } = await supabase
          .from("customers")
          .select("*")
          .eq("id", customerId)
          .single();
        if (data)
          setForm({
            name: data.name || "",
            phone: data.phone || "",
            address: data.address || "",
            floor: data.floor || "",
            area_id: data.area_id || "",
            bottle_rate: Number(data.bottle_rate),
            usual_bottles: data.usual_bottles,
            security_deposit: Number(data.security_deposit),
            payment_type: data.payment_type || "cash",
            delivery_days: data.delivery_days || [],
            status: data.status,
            lat: data.lat,
            lng: data.lng,
            note: data.note || "",
          });
      }
    })();
  }, [customerId]);

  function set(k: string, v: any) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function toggleDay(day: string) {
    setForm((f) => ({
      ...f,
      delivery_days: f.delivery_days.includes(day)
        ? f.delivery_days.filter((d) => d !== day)
        : [...f.delivery_days, day],
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError("Name is required.");
    setBusy(true);
    setError("");
    const supabase = getSupabase();
    const payload = {
      ...form,
      area_id: form.area_id || null,
      floor: form.floor || null,
    };
    const res = customerId
      ? await supabase.from("customers").update(payload).eq("id", customerId)
      : await supabase.from("customers").insert(payload);
    setBusy(false);
    if (res.error)
      setError(
        res.error.code === "23505"
          ? `“${form.name.trim()}” already exists in this society. Add something to tell them apart, like the floor or a name.`
          : "Could not save. Check internet and try again."
      );
    else router.push(customerId ? `/customers/${customerId}` : "/customers");
  }

  return (
    <form onSubmit={save} className="space-y-4 max-w-2xl">
      <div className="card space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Customer name *</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="e.g. Ahmed Bhai"
            />
          </div>
          <div>
            <label className="label">Phone (for WhatsApp)</label>
            <input
              className="input"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="03xx-xxxxxxx"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Society / Area</label>
            {addingArea ? (
              <div className="flex gap-2">
                <input
                  className="input flex-1"
                  placeholder="New society name…"
                  value={newAreaName}
                  onChange={(e) => setNewAreaName(e.target.value)}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-primary !py-2"
                  disabled={areaBusy || !newAreaName.trim()}
                  onClick={async () => {
                    setAreaBusy(true);
                    const { data, error: err } = await getSupabase()
                      .from("areas")
                      .insert({ name: newAreaName.trim() })
                      .select("id, name")
                      .single();
                    setAreaBusy(false);
                    if (err) {
                      setError("Could not add area. It may already exist.");
                      return;
                    }
                    setAreas((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
                    set("area_id", data.id);
                    setNewAreaName("");
                    setAddingArea(false);
                  }}
                >
                  {areaBusy ? "…" : "Save"}
                </button>
                <button
                  type="button"
                  className="btn-outline !py-2"
                  onClick={() => { setAddingArea(false); setNewAreaName(""); }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <select
                className="input"
                value={form.area_id}
                onChange={(e) => {
                  if (e.target.value === "__add__") {
                    setAddingArea(true);
                  } else {
                    set("area_id", e.target.value);
                  }
                }}
              >
                <option value="">— select —</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
                <option value="__add__">＋ Add new society…</option>
              </select>
            )}
          </div>
          <div>
            <label className="label">House no. / street address</label>
            <input
              className="input"
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              placeholder="e.g. A1/148"
            />
          </div>
          <div>
            <label className="label">Floor</label>
            <select
              className="input"
              value={form.floor}
              onChange={(e) => set("floor", e.target.value)}
            >
              <option value="">Not specified</option>
              <option value="ground">Ground floor</option>
              <option value="1st">1st floor</option>
              <option value="2nd">2nd floor</option>
              <option value="3rd">3rd floor</option>
              <option value="4th">4th floor</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card space-y-2">
        <label className="label">House location (tap the map to drop pin)</label>
        <PickerMap
          lat={form.lat}
          lng={form.lng}
          onPick={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
        />
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {form.lat
              ? `Pinned ✓ (${form.lat.toFixed(5)}, ${form.lng!.toFixed(5)})`
              : "No pin yet — zoom in and tap the house"}
          </span>
          {form.lat && (
            <button
              type="button"
              className="text-rose-600 font-semibold"
              onClick={() => setForm((f) => ({ ...f, lat: null, lng: null }))}
            >
              Remove pin
            </button>
          )}
        </div>
      </div>

      <div className="card space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="label">Rate per bottle (Rs)</label>
            <input
              className="input"
              type="number"
              min={0}
              value={form.bottle_rate}
              onChange={(e) => set("bottle_rate", Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Usual bottles</label>
            <input
              className="input"
              type="number"
              min={1}
              value={form.usual_bottles}
              onChange={(e) => set("usual_bottles", Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Security deposit (Rs)</label>
            <input
              className="input"
              type="number"
              min={0}
              value={form.security_deposit}
              onChange={(e) => set("security_deposit", Number(e.target.value))}
            />
          </div>
        </div>
        <div>
          <label className="label">How they pay</label>
          <select
            className="input"
            value={form.payment_type}
            onChange={(e) => set("payment_type", e.target.value)}
          >
            <option value="cash">Cash on delivery</option>
            <option value="monthly">Monthly bill</option>
            <option value="coupon">Coupon / token</option>
            <option value="sarkari">Sarkari</option>
          </select>
        </div>
        <div>
          <label className="label">Delivery days</label>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d) => (
              <button
                type="button"
                key={d.key}
                onClick={() => toggleDay(d.key)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold border ${
                  form.delivery_days.includes(d.key)
                    ? "bg-brand-600 text-white border-brand-600"
                    : "bg-white border-slate-300 text-slate-500"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
            >
              <option value="active">Active</option>
              <option value="paused">Paused (holiday etc.)</option>
              <option value="left">Left / closed</option>
            </select>
          </div>
          <div>
            <label className="label">Note (optional)</label>
            <input
              className="input"
              value={form.note}
              onChange={(e) => set("note", e.target.value)}
            />
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-3">
        <button className="btn-primary flex-1" disabled={busy}>
          {busy ? "Saving…" : customerId ? "Save changes" : "Add customer"}
        </button>
        <button
          type="button"
          className="btn-outline"
          onClick={() => router.back()}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
