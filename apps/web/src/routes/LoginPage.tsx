import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";

export function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col p-4 sm:p-8">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <main className="m-auto w-full max-w-sm">
        <Logo className="mx-auto h-12" />
        <form
          className="mt-10 flex flex-col gap-4 rounded-lg border border-border bg-surface p-6"
          onSubmit={(e) => e.preventDefault()}
        >
          <h1 className="text-xl font-bold text-accent-text">Ingresar</h1>
          <label className="flex flex-col gap-1 text-sm text-text-muted">
            Email
            <input type="email" autoComplete="email" required className="rounded-md border border-border bg-bg px-3 py-2 text-base text-text outline-none focus:border-primary" />
          </label>
          <label className="flex flex-col gap-1 text-sm text-text-muted">
            Contraseña
            <input type="password" autoComplete="current-password" required className="rounded-md border border-border bg-bg px-3 py-2 text-base text-text outline-none focus:border-primary" />
          </label>
          <button type="submit" className="mt-2 rounded-md bg-accent px-4 py-2.5 font-bold text-on-accent hover:bg-accent-hover">
            Entrar
          </button>
          <p className="text-center text-xs text-text-muted">El acceso es solo por invitación.</p>
        </form>
      </main>
    </div>
  );
}
