import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 p-4 sm:p-8">
      <header className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </header>
      <main>
        <p className="text-xs font-bold uppercase tracking-wide text-label">WIM / En construcción</p>
        <h1 className="mt-2 text-3xl font-bold text-accent-text">{title}</h1>
      </main>
    </div>
  );
}
