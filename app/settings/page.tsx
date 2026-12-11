"use client";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { getSupabase } from "@/lib/supabase";
import { useRole } from "@/lib/role";
import { useRouter } from "next/navigation";

type Profile = { id: string; email: string; role: string; created_at: string };

export default function SettingsPage() {
  const role = useRole();
  const router = useRouter();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePw, setInvitePw] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState("");

  useEffect(() => {
    if (role !== "admin") {
      router.replace("/");
      return;
    }
    load();
  }, [role, router]);

  async function load() {
    const { data } = await getSupabase().from("profiles").select("*").order("created_at");
    setProfiles((data as Profile[]) || []);
    setLoading(false);
  }

  async function toggleRole(p: Profile) {
    const newRole = p.role === "admin" ? "viewer" : "admin";
    if (!confirm(`Change ${p.email || p.id} to ${newRole}?`)) return;
    await getSupabase().from("profiles").update({ role: newRole }).eq("id", p.id);
    load();
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim() || !invitePw.trim()) return;
    setInviteBusy(true);
    setInviteMsg("");
    const { error } = await getSupabase().auth.signUp({
      email: inviteEmail.trim(),
      password: invitePw.trim(),
    });
    setInviteBusy(false);
    if (error) {
      setInviteMsg("Error: " + error.message);
    } else {
      setInviteMsg("User created! They can now sign in. Default role: viewer.");
      setInviteEmail("");
      setInvitePw("");
      setTimeout(load, 1500);
    }
  }

  if (role !== "admin") return null;

  return (
    <AppShell>
      <h1 className="text-2xl font-bold mb-4">Settings</h1>

      <div className="card mb-5">
        <h2 className="font-semibold mb-1">Users &amp; Roles</h2>
        <p className="text-sm text-slate-500 mb-4">
          <strong>Admin</strong> — full access: add customers, mark deliveries, receive payments, record expenses, manage users.<br />
          <strong>Viewer</strong> — read-only: can see everything but cannot add, edit, or delete anything.
        </p>

        {loading ? (
          <p className="text-slate-400">Loading…</p>
        ) : (
          <div className="card !p-0 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Email</th>
                  <th className="th">Role</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.id}>
                    <td className="td">{p.email || p.id.slice(0, 8) + "…"}</td>
                    <td className="td">
                      <span
                        className={`badge ${
                          p.role === "admin"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {p.role}
                      </span>
                    </td>
                    <td className="td text-right">
                      <button
                        className="text-sm font-semibold text-brand-600 hover:underline"
                        onClick={() => toggleRole(p)}
                      >
                        Make {p.role === "admin" ? "viewer" : "admin"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card max-w-md">
        <h2 className="font-semibold mb-3">+ Invite new user</h2>
        <form onSubmit={invite} className="space-y-3">
          <div>
            <label className="label">Email</label>
            <input
              className="input"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="user@example.com"
              required
            />
          </div>
          <div>
            <label className="label">Temporary password</label>
            <input
              className="input"
              type="text"
              value={invitePw}
              onChange={(e) => setInvitePw(e.target.value)}
              placeholder="Set a password for them"
              required
              minLength={6}
            />
          </div>
          {inviteMsg && (
            <p className={`text-sm ${inviteMsg.startsWith("Error") ? "text-rose-600" : "text-emerald-600"}`}>
              {inviteMsg}
            </p>
          )}
          <button className="btn-primary w-full" disabled={inviteBusy}>
            {inviteBusy ? "Creating…" : "Create user"}
          </button>
        </form>
      </div>
    </AppShell>
  );
}
