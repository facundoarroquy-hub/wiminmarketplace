import { useState, type FormEvent } from "react";
import { Navigate, useParams } from "react-router";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordFields, passwordError } from "../components/PasswordFields";
import { Alert, ErrorAlert, Button } from "../components/ui";
import { useSessionMutation } from "../lib/auth";
import { homeFor } from "../lib/api";

export function ResetPasswordPage() {
  const { token = "" } = useParams();
  const reset = useSessionMutation<{ token: string; password: string }>("/auth/reset-password");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (reset.data) return <Navigate to={homeFor(reset.data.user.role)} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err = passwordError(password, confirm);
    setLocalError(err);
    if (!err) reset.mutate({ token, password });
  };

  return (
    <AuthLayout title="Definí tu contraseña">
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <PasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
        {localError ? <Alert>{localError}</Alert> : <ErrorAlert error={reset.error} />}
        <Button type="submit" disabled={reset.isPending}>Guardar y entrar</Button>
      </form>
    </AuthLayout>
  );
}
