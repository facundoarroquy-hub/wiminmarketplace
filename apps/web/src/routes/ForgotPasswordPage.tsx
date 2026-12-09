import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation } from "@tanstack/react-query";
import { AuthLayout } from "../components/AuthLayout";
import { Alert, Button, Field } from "../components/ui";
import { api } from "../lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const req = useMutation({ mutationFn: () => api("/auth/forgot-password", { body: { email } }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    req.mutate();
  };
  return (
    <AuthLayout title="Recuperar contraseña">
      {req.isSuccess ? (
        <div className="flex flex-col gap-4">
          <Alert kind="success">Si el email tiene una cuenta, te mandamos un link para crear una contraseña nueva. Vence en 1 hora.</Alert>
          <Link to="/login" className="text-center text-sm text-label hover:underline">Volver a ingresar</Link>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <p className="text-sm text-text-muted">Te mandamos un link a tu email para definir una contraseña nueva.</p>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {req.error && <Alert>{req.error.message}</Alert>}
          <Button type="submit" disabled={req.isPending}>Enviar link</Button>
          <Link to="/login" className="text-center text-sm text-label hover:underline">Volver</Link>
        </form>
      )}
    </AuthLayout>
  );
}
