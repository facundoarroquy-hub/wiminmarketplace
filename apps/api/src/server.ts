import { buildApp } from "./app";
import { env } from "./env";

const app = buildApp();
app.listen({ port: env.PORT, host: "0.0.0.0" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});

// Render manda SIGTERM al publicar una versión nueva: se terminan las requests en curso antes de salir.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    app.close().finally(() => process.exit(0));
  });
}
