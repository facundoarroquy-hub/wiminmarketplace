import { useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordFields, passwordError } from "../components/PasswordFields";
import { Alert, ErrorAlert, Button, Field } from "../components/ui";
import { useSessionMutation } from "../lib/auth";
import { api, ApiError, homeFor, roleLabel } from "../lib/api";
import type { Role } from "@wim/shared";

export function AcceptInvitationPage() {
  const { token = "" } = useParams();
  const info = useQuery({
    queryKey: ["invitation", token],
    queryFn: () => api<{ email: string; role: Role; companyName: string | null }>(`/invitations/token/${encodeURIComponent(token)}`),
    retry: false,
  });
  const accept = useSessionMutation<{ token: string; name: string; password: string }>("/invitations/accept");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (accept.data) return <Navigate to={homeFor(accept.data.user.role)} replace />;

  if (info.isLoading) return <AuthLayout title="Crear tu cuenta"><p className="text-text-muted">Cargando…</p></AuthLayout>;
  if (info.error || !info.data)
    return (
      <AuthLayout title="Invitación no válida">
        <div className="flex flex-col gap-4">
          <ErrorAlert error={info.error} onRetry={info.error instanceof ApiError && info.error.status >= 500 || info.error instanceof ApiError && info.error.status === 0 ? () => info.refetch() : undefined} />
          <Link to="/login" className="text-sm text-label hover:underline">Ir a ingresar</Link>
        </div>
      </AuthLayout>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err = passwordError(password, confirm);
    setLocalError(err);
    if (!err) accept.mutate({ token, name, password });
  };

  return (
    <AuthLayout title="Crear tu cuenta">
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <p className="text-sm text-text-muted">
          Te invitaron como <b className="text-text">{roleLabel[info.data.role]}</b>
          {info.data.companyName && <> de <b className="text-text">{info.data.companyName}</b></>}.
        </p>
        <Field label="Email" type="email" value={info.data.email} disabled readOnly />
        <Field label="Nombre y apellido" autoComplete="name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
        <PasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
        {localError ? <Alert>{localError}</Alert> : <ErrorAlert error={accept.error} />}
        <Button type="submit" disabled={accept.isPending}>Crear cuenta y entrar</Button>
      </form>
    </AuthLayout>
  );
}
