import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { AuthLayout } from "../components/AuthLayout";
import { Alert, ErrorAlert, Button, Field, PasswordField } from "../components/ui";
import { useMe, useSessionMutation } from "../lib/auth";
import { homeFor } from "../lib/api";
import { takeLogoutReason } from "../lib/session";

export function LoginPage() {
  const { data: me } = useMe();
  const login = useSessionMutation<{ email: string; password: string }>("/auth/login");
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [reason] = useState(takeLogoutReason);

  useEffect(() => {
    if (login.data) navigate(from ?? homeFor(login.data.user.role), { replace: true });
  }, [login.data, from, navigate]);

  if (me && !login.data) return <Navigate to={homeFor(me.role)} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ email, password });
  };

  return (
    <AuthLayout title="Ingresar">
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {reason && !login.error && <Alert kind="info">{reason}</Alert>}
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField label="Contraseña" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorAlert error={login.error} />
        <Button type="submit" disabled={login.isPending} className="mt-1 py-2.5">
          {login.isPending ? "Ingresando…" : "Entrar"}
        </Button>
        <Link to="/recuperar" className="text-center text-sm text-label hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="text-center text-xs text-text-muted">El acceso es solo por invitación.</p>
      </form>
    </AuthLayout>
  );
}
