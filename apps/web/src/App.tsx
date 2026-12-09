import { Navigate, Route, Routes } from "react-router";
import { LoginPage } from "./routes/LoginPage";
import { Placeholder } from "./routes/Placeholder";

/**
 * Rutas por rol. Todos entran por /login; después del login la API devuelve el rol
 * y se redirige a la home que corresponde.
 */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/invitacion/:token" element={<Placeholder title="Aceptar invitación" />} />
      <Route path="/admin/*" element={<Placeholder title="Superadmin" />} />
      <Route path="/asesor/*" element={<Placeholder title="Asesor" />} />
      <Route path="/cliente/*" element={<Placeholder title="Panel de mercado" />} />
      <Route path="*" element={<Placeholder title="Página no encontrada" />} />
    </Routes>
  );
}
