import { Link, useLocation } from "react-router";
import { AuthLayout } from "../components/AuthLayout";

export function NotFound() {
  const { pathname } = useLocation();
  return (
    <AuthLayout title="Página no encontrada">
      <p className="text-sm text-text-muted">
        La dirección <code className="text-text">{pathname}</code> no existe en la plataforma. Puede que el link esté mal copiado o que la página se haya movido.
      </p>
      <Link to="/login" className="mt-4 inline-block text-sm text-label hover:underline">Ir al inicio</Link>
    </AuthLayout>
  );
}
