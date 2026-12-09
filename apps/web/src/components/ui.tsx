import { ApiError, errorText } from "../lib/api";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover font-bold",
  secondary: "bg-primary text-on-primary hover:bg-primary-hover font-semibold",
  ghost: "border border-border text-text-muted hover:text-text hover:border-label",
  danger: "border border-danger/50 text-danger hover:bg-danger/10",
};

export function Button({ variant = "primary", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={cx(
        "rounded-md px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        variants[variant],
        className,
      )}
    />
  );
}

const fieldCls = "rounded-md border border-border bg-bg px-3 py-2 text-base text-text outline-none focus:border-primary sm:text-sm";

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-text-muted">
      {label}
      <input {...props} className={cx(fieldCls, props.className)} />
      {hint && <span className="text-xs">{hint}</span>}
    </label>
  );
}

export function Select({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-text-muted">
      {label}
      <select {...props} className={cx(fieldCls, props.className)}>
        {children}
      </select>
    </label>
  );
}

export function Card({ title, label, children, className }: { title?: string; label?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-border bg-surface p-4 sm:p-6", className)}>
      {label && <p className="text-xs font-bold uppercase tracking-wide text-label">{label}</p>}
      {title && <h2 className="mt-1 text-lg font-bold text-accent-text">{title}</h2>}
      <div className={title || label ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

/** Muestra un error de la API o del navegador con su explicación. */
export function ErrorAlert({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">
      <p>{errorText(error)}</p>
      {(onRetry || (requestId && error instanceof ApiError && error.status >= 500)) && (
        <div className="flex items-center justify-between gap-3 text-xs">
          {requestId && error instanceof ApiError && error.status >= 500 ? <span className="text-text-muted">Código: {requestId}</span> : <span />}
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-semibold underline">
              Reintentar
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Alert({ kind = "danger", children }: { kind?: "danger" | "success" | "info"; children: ReactNode }) {
  const styles = { danger: "border-danger/50 text-danger", success: "border-success/50 text-success", info: "border-info/50 text-info" };
  return <p role={kind === "danger" ? "alert" : "status"} className={cx("rounded-md border px-3 py-2 text-sm", styles[kind])}>{children}</p>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "primary" | "danger" | "success" }) {
  const tones = {
    neutral: "border border-border text-text-muted",
    accent: "bg-accent text-on-accent",
    primary: "bg-primary text-on-primary",
    danger: "bg-danger/15 text-danger",
    success: "bg-success/15 text-success",
  };
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone])}>{children}</span>;
}

export function PageTitle({ crumb, title, subtitle, actions }: { crumb: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-label">WIM / {crumb}</p>
        <h1 className="mt-1 text-2xl font-bold text-accent-text sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 text-text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export { cx };
