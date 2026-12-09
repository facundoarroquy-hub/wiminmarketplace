import { Link } from "react-router";
import { AuthLayout } from "../components/AuthLayout";

export function NotFound() {
  return (
    <AuthLayout title="Página no encontrada">
      <Link to="/login" className="text-sm text-label hover:underline">Ir al inicio</Link>
    </AuthLayout>
  );
}
