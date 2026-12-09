import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import type { Role } from "@wim/shared";
import { useMe } from "../lib/auth";
import { homeFor } from "../lib/api";
import { ErrorAlert } from "./ui";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { data: me, isLoading, error, refetch } = useMe();
  const location = useLocation();
  if (isLoading) return <div className="grid min-h-dvh place-items-center text-text-muted">Cargando…</div>;
  if (error)
    return (
      <div className="grid min-h-dvh place-items-center p-4">
        <div className="w-full max-w-md">
          <h1 className="mb-3 text-lg font-bold text-text">No pudimos verificar tu sesión</h1>
          <ErrorAlert error={error} onRetry={() => refetch()} />
        </div>
      </div>
    );
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(me.role)) return <Navigate to={homeFor(me.role)} replace />;
  return <>{children}</>;
}
