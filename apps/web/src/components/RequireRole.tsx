import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import type { Role } from "@wim/shared";
import { useMe } from "../lib/auth";
import { homeFor } from "../lib/api";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <div className="grid min-h-dvh place-items-center text-text-muted">Cargando…</div>;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(me.role)) return <Navigate to={homeFor(me.role)} replace />;
  return <>{children}</>;
}
