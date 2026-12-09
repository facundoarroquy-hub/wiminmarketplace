/**
 * Crea el superadmin dueño (protegido) y le manda el link para definir su contraseña.
 * Uso: npm run seed:owner -w @wim/api -- email@dominio.com "Nombre"
 */
import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { auditLog, users } from "../db/schema";
import { issuePasswordReset } from "../modules/auth";

const [emailArg, name] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error('Uso: npm run seed:owner -w @wim/api -- email@dominio.com "Nombre"');
  process.exit(1);
}

const [owner] = await db.select().from(users).where(eq(users.isOwner, true)).limit(1);
if (owner && owner.email !== email) {
  console.error(`Ya hay un dueño: ${owner.email}. Solo puede haber uno.`);
  process.exit(1);
}

let user = owner;
if (!user) {
  [user] = await db
    .insert(users)
    .values({ email, name: name ?? null, role: "superadmin", isOwner: true })
    .onConflictDoUpdate({ target: users.email, set: { role: "superadmin", isOwner: true, status: "active" } })
    .returning();
  await db.insert(auditLog).values({ action: "user.owner_seeded", entityType: "user", entityId: user!.id, after: { email } });
}

const log = { info: (o: object, m: string) => console.log(m, o) } as never;
const url = await issuePasswordReset(user!.id, user!.email, log);
console.log(`\nDueño: ${user!.email}\nLink para definir la contraseña (vence en 1 hora):\n${url}\n`);
process.exit(0);
