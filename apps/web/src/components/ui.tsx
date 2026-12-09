import { ApiError, errorText } from "../lib/api";
import { useState } from "react";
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

/** Campo de contraseña con botón de ojo para mostrar u ocultar lo que se escribe. */
export function PasswordField({ label, hint, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; hint?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="flex flex-col gap-1.5 text-sm text-text-muted">
      {label}
      <span className="relative flex">
        <input {...props} type={visible ? "text" : "password"} className={cx(fieldCls, "w-full pr-11", props.className)} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
          title={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-focus"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </span>
      {hint && <span className="text-xs">{hint}</span>}
    </label>
  );
}

const iconProps = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

function EyeIcon() {
  return (
    <svg {...iconProps}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg {...iconProps}>
      <path d="M10.7 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="m2 2 20 20" />
    </svg>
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

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-2 text-xs text-text sm:flex-row sm:items-center">
      <code className="min-w-0 flex-1 break-all">{url}</code>
      <button
        type="button"
        className="shrink-0 font-semibold text-accent-text underline"
        onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? "¡Copiado!" : "Copiar link"}
      </button>
    </div>
  );
}

/** Muestra un error de la API o del navegador con su explicación. */
export function ErrorAlert({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-md border border-danger/50 px-3 py-2 text-sm text-danger">
      <p>{errorText(error)}</p>
      {error instanceof ApiError && Array.isArray(error.details?.errors) && (error.details.errors as string[]).length > 1 && (
        <ul className="list-disc pl-5 text-xs">
          {(error.details.errors as string[]).slice(1).map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      {error instanceof ApiError && typeof error.details?.inviteUrl === "string" && <CopyLink url={error.details.inviteUrl} />}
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
