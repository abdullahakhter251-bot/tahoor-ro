"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { useRole } from "@/lib/role";

const NAV = [
  { href: "/", label: "Dashboard", icon: "📊", adminOnly: false },
  { href: "/delivery", label: "Delivery Sheet", icon: "🚚", adminOnly: false },
  { href: "/customers", label: "Customers", icon: "👥", adminOnly: false },
  { href: "/payments", label: "Khata / Payments", icon: "💰", adminOnly: false },
  { href: "/coupons", label: "Coupon Books", icon: "🎟️", adminOnly: false },
  { href: "/map", label: "Map", icon: "🗺️", adminOnly: false },
  { href: "/expenses", label: "Expenses", icon: "🧾", adminOnly: false },
  { href: "/reports", label: "Reports", icon: "📈", adminOnly: false },
  { href: "/settings", label: "Settings", icon: "⚙️", adminOnly: true },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const role = useRole();
  const [email, setEmail] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    (async () => {
      const { data } = await getSupabase().auth.getSession();
      if (data.session) setEmail(data.session.user.email || "");
    })();
  }, []);

  const items = NAV.filter((i) => !i.adminOnly || role === "admin");

  const roleBadge = (
    <span
      className={`badge ${
        role === "admin"
          ? "bg-emerald-100 text-emerald-700"
          : "bg-slate-200 text-slate-600"
      }`}
    >
      {role === "admin" ? "Admin" : "View only"}
    </span>
  );

  const nav = (
    <nav className="space-y-1">
      {items.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMenuOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
              active
                ? "bg-brand-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span>{item.icon}</span> {item.label}
          </Link>
        );
      })}
      <button
        onClick={async () => {
          await getSupabase().auth.signOut();
        }}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
      >
        <span>🚪</span> Logout
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-slate-200 bg-white p-4">
        <div className="mb-6 px-2">
          <div className="text-lg font-bold text-brand-700">Tahoor<span className="text-red-600">.</span></div>
          <div className="text-[9px] font-semibold tracking-[0.2em] text-brand-600 uppercase">Premium Drinking Water</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Scheme 33, Karachi</div>
        </div>
        {nav}
        <div className="mt-auto pt-4 px-2 text-xs text-slate-400">
          <div className="mb-1">{roleBadge}</div>
          <div className="truncate">{email}</div>
        </div>
      </aside>

      <div className="lg:hidden sticky top-0 z-[500] flex items-center justify-between bg-white border-b border-slate-200 px-4 py-3">
        <div className="font-bold text-brand-700 flex items-center gap-2">
          <span className="text-brand-700 font-bold">Tahoor<span className="text-red-600">.</span></span> {roleBadge}
        </div>
        <button
          className="btn-outline !py-1.5"
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? "✕ Close" : "☰ Menu"}
        </button>
      </div>
      {menuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-[53px] z-[500] bg-white border-b border-slate-200 p-4 shadow-lg">
          {nav}
        </div>
      )}

      <main className="flex-1 p-4 lg:p-8 max-w-6xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
