import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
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
  if (err.status === 401 && SESSION_CODES.has(err.code)) {
    setLogoutReason(err.message);
    queryClient.setQueryData(["me"], null);
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
