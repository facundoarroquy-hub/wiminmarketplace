import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { Badge, ErrorAlert, cx } from "./ui";
import { useLogout, useMe } from "../lib/auth";
import { roleLabel } from "../lib/api";

export type NavItem = { to: string; label: string; end?: boolean };

export function AppShell({ nav }: { nav: NavItem[] }) {
  const { data: me } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const links = nav.map((item) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      onClick={() => setOpen(false)}
      className={({ isActive }) =>
        cx("rounded-md px-3 py-2 text-sm font-semibold", isActive ? "bg-surface-2 text-text" : "text-text-muted hover:text-text")
      }
    >
      {item.label}
    </NavLink>
  ));

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-border-subtle bg-bg/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-8">
          <Logo className="h-7" />
          <nav className="hidden gap-1 md:flex">{links}</nav>
          <div className="ml-auto hidden items-center gap-3 md:flex">
            {me && (
              <span className="text-right text-sm leading-tight">
                <span className="block text-text">{me.name ?? me.email}</span>
                <span className="block text-xs text-text-muted">{roleLabel[me.role]}{me.isOwner && " · dueño"}</span>
              </span>
            )}
            <ThemeToggle />
            <button
              className="text-sm text-text-muted hover:text-text"
              onClick={() => logout.mutate(undefined, { onSuccess: () => navigate("/login") })}
            >
              Salir
            </button>
          </div>
          <button className="ml-auto rounded-md border border-border px-3 py-1.5 text-sm md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            Menú
          </button>
        </div>
        {open && (
          <div className="flex flex-col gap-1 border-t border-border-subtle px-4 py-3 md:hidden">
            {me && (
              <div className="mb-2 flex items-center gap-2 text-sm">
                <span>{me.name ?? me.email}</span>
                <Badge>{roleLabel[me.role]}</Badge>
              </div>
            )}
            {links}
            <div className="mt-2 flex items-center justify-between">
              <ThemeToggle />
              <button className="text-sm text-text-muted" onClick={() => logout.mutate(undefined, { onSuccess: () => navigate("/login") })}>
                Salir
              </button>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        {logout.error && (
          <div className="mb-6">
            <ErrorAlert error={logout.error} />
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
