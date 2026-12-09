import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col p-4 sm:p-8">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <main className="m-auto w-full max-w-sm py-8">
        <Logo className="mx-auto h-12" />
        <div className="mt-10 rounded-lg border border-border bg-surface p-6">
          <h1 className="text-xl font-bold text-accent-text">{title}</h1>
          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}
