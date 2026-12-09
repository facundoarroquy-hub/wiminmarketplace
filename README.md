# WIM · Win in Marketplace

Monorepo con la app web (superadmin, asesores y clientes) y la API.

- Plan y arquitectura: [docs/PLAN.md](docs/PLAN.md)
- Manual de marca: [brand/WIM_Manual_de_marca.pdf](brand/WIM_Manual_de_marca.pdf) (fuente: `brand/manual.html`)

```bash
npm install
npm run dev:web      # http://localhost:5173
npm run dev:api      # http://localhost:3000 (copiar apps/api/.env.example a .env)
```

Primera vez: `npm run db:migrate -w @wim/api` y `npm run seed:owner -w @wim/api -- tu@email.com "Tu nombre"`. Detalle en docs/PLAN.md §10.

