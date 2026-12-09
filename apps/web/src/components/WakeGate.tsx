import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Logo } from "./Logo";

/**
 * En el plan gratis de Render la API se duerme tras 15 minutos sin uso y tarda ~1 minuto en volver.
 * Esta pantalla aparece mientras tanto: al abrir la web y también si la API se cae en medio del uso
 * (respuestas 502/503/504 o sin conexión con el servidor). Cuando /api/health responde, sigue sola.
 */

let waking = true; // al abrir la web se chequea primero que la API esté despierta
const listeners = new Set<() => void>();
const setWaking = (v: boolean) => {
  waking = v;
  listeners.forEach((l) => l());
};
/** La llama main.tsx cuando una request falla porque el servidor no está disponible. */
export const markApiAsleep = () => setWaking(true);

async function healthy() {
  try {
    const res = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    return res.ok;
  } catch {
    return false;
  }
}

const MESSAGES = [
  "Preparando la plataforma…",
  "Despertando el servidor…",
  "Cargando los datos del mercado…",
  "Ya casi está…",
];

export function WakeGate({ children, onAwake }: { children: ReactNode; onAwake?: () => void }) {
  const isWaking = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => waking);
  // Si la API responde rápido no se muestra nada (evita un parpadeo en cada carga).
  const [visible, setVisible] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const onAwakeRef = useRef(onAwake);
  onAwakeRef.current = onAwake;

  useEffect(() => {
    if (!isWaking) return;
    let stop = false;
    setSeconds(0);
    const show = setTimeout(() => setVisible(true), 700);
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    (async () => {
      while (!stop) {
        if (await healthy()) break;
        await new Promise((r) => setTimeout(r, 2500));
      }
      if (stop) return;
      setWaking(false);
      setVisible(false);
      onAwakeRef.current?.();
    })();
    return () => {
      stop = true;
      clearTimeout(show);
      clearInterval(tick);
    };
  }, [isWaking]);

  if (!isWaking) return <>{children}</>;
  if (!visible) return null;
  const message = MESSAGES[Math.min(Math.floor(seconds / 12), MESSAGES.length - 1)];
  return (
    <div role="status" aria-live="polite" className="wim-bg flex min-h-dvh flex-col items-center justify-center gap-8 p-6 text-center">
      <Logo className="h-12" />
      <div className="h-1.5 w-56 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full w-1/3 animate-[wim-load_1.4s_ease-in-out_infinite] rounded-full bg-accent" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-lg font-bold text-accent-text">{message}</p>
        <p className="max-w-xs text-sm text-text-muted">
          {seconds < 8 ? "Un momento." : "La primera carga del día puede tardar hasta un minuto. No cierres la página."}
        </p>
      </div>
    </div>
  );
}
