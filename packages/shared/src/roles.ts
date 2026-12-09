/**
 * Roles del sistema. Un usuario tiene un solo rol.
 * - superadmin: todo. Puede elevar/quitar superadmin a asesores (salvo al dueño protegido).
 * - asesor: ve todas las empresas y clientes, invita clientes, habilita categorías.
 * - cliente: pertenece a una empresa, ve solo el panel de métricas de sus categorías habilitadas.
 */
export const ROLES = ["superadmin", "asesor", "cliente"] as const;
export type Role = (typeof ROLES)[number];

/** Qué roles puede invitar cada rol. */
export const CAN_INVITE: Record<Role, readonly Role[]> = {
  superadmin: ["superadmin", "asesor", "cliente"],
  asesor: ["cliente"],
  cliente: [],
};

export const canInvite = (inviter: Role, target: Role) => CAN_INVITE[inviter].includes(target);
