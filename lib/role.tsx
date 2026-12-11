"use client";
import { createContext, useContext } from "react";

export type Role = "admin" | "viewer";

export const RoleContext = createContext<Role>("viewer");

/** Returns "admin" or "viewer" for the logged-in user. */
export function useRole(): Role {
  return useContext(RoleContext);
}

/** Convenience: true when the user may add/edit/delete. */
export function useCanEdit(): boolean {
  return useContext(RoleContext) === "admin";
}

/** Banner shown on read-only screens. */
export function ViewerNotice() {
  return (
    <div className="card !bg-slate-50 !border-slate-200 text-sm text-slate-500 mb-4">
      👁️ <strong>View-only account.</strong> You can see all records but cannot
      add or change anything. Ask the owner for an admin account if you need to
      make changes.
    </div>
  );
}
