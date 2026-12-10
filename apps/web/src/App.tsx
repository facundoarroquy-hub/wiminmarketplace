import { Navigate, Route, Routes } from "react-router";
import { AppShell, type NavItem } from "./components/AppShell";
import { RequireRole } from "./components/RequireRole";
import { LoginPage } from "./routes/LoginPage";
import { ForgotPasswordPage } from "./routes/ForgotPasswordPage";
import { ResetPasswordPage } from "./routes/ResetPasswordPage";
import { AcceptInvitationPage } from "./routes/AcceptInvitationPage";
import { UsersPage } from "./routes/UsersPage";
import { InvitationsPage } from "./routes/InvitationsPage";
import { CompaniesPage } from "./routes/CompaniesPage";
import { MarketPage } from "./routes/MarketPage";
import { ImportsPage } from "./routes/ImportsPage";
import { CompanyDetailPage } from "./routes/CompanyDetailPage";
import { CategoriesPage } from "./routes/CategoriesPage";
import { NotFound } from "./routes/NotFound";
import { PricesPage } from "./routes/PricesPage";

const staffNav = (base: string): NavItem[] => [
  { to: `${base}/mercado`, label: "Mercado" },
  { to: `${base}/usuarios`, label: "Usuarios" },
  { to: `${base}/invitaciones`, label: "Invitaciones" },
  { to: `${base}/empresas`, label: "Empresas" },
  { to: `${base}/categorias`, label: "Categorías" },
  { to: `${base}/cargas`, label: "Cargas" },
];

/** Todos entran por /login; después cada rol va a su sección. */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/recuperar" element={<ForgotPasswordPage />} />
      <Route path="/restablecer/:token" element={<ResetPasswordPage />} />
      <Route path="/invitacion/:token" element={<AcceptInvitationPage />} />

      {(["admin", "asesor"] as const).map((base) => (
        <Route
          key={base}
          path={`/${base}`}
          element={
            <RequireRole roles={base === "admin" ? ["superadmin"] : ["asesor"]}>
              <AppShell nav={staffNav(`/${base}`)} />
            </RequireRole>
          }
        >
          <Route index element={<Navigate to="mercado" replace />} />
          <Route path="mercado" element={<MarketPage />} />
          <Route path="cargas" element={<ImportsPage />} />
          <Route path="usuarios" element={<UsersPage />} />
          <Route path="invitaciones" element={<InvitationsPage />} />
          <Route path="empresas" element={<CompaniesPage />} />
          <Route path="empresas/:id" element={<CompanyDetailPage />} />
          <Route path="categorias" element={<CategoriesPage />} />
        </Route>
      ))}

      <Route
        path="/cliente"
        element={
          <RequireRole roles={["cliente"]}>
            <AppShell nav={[{ to: "/cliente", label: "Mercado", end: true }, { to: "/cliente/precios", label: "Precios" }]} />
          </RequireRole>
        }
      >
        <Route index element={<MarketPage />} />
        <Route path="precios" element={<PricesPage />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
