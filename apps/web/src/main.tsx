import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { WakeGate, markApiAsleep } from "./components/WakeGate";
import { ApiError, setApiErrorListener } from "./lib/api";
import { setLogoutReason } from "./lib/session";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // No reintentar errores que no se arreglan solos (permisos, validación, sesión).
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

// Si la sesión venció o el usuario fue desactivado mientras navegaba, se lo manda al login con el motivo.
const SESSION_CODES = new Set(["SESSION_EXPIRED", "USER_DISABLED", "COMPANY_INACTIVE"]);
setApiErrorListener((err) => {
  // Servidor dormido o reiniciándose: pantalla de carga hasta que vuelva y después se reintenta todo.
  // Si la respuesta trae requestId vino de nuestra API (ej. MAIL_FAILED): es un error normal, no que esté dormida.
  if (!err.requestId && ([502, 503, 504].includes(err.status) || err.code === "NETWORK_ERROR" || err.code === "BAD_GATEWAY")) {
    markApiAsleep();
    return;
  }
  if (err.status === 401 && SESSION_CODES.has(err.code)) {
    setLogoutReason(err.message);
    queryClient.setQueryData(["me"], null);
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <WakeGate onAwake={() => queryClient.invalidateQueries()}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </WakeGate>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
