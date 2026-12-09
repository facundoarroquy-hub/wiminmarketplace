import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Igual que en producción (rewrite de Vercel): /api/* va a la API sin el prefijo.
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3000", rewrite: (p) => p.replace(/^\/api/, "") },
    },
  },
});
