/** Motivo por el que se mandó al usuario al login (sesión vencida, desactivado, etc.). */
let reason: string | null = null;
export const setLogoutReason = (r: string | null) => {
  reason = r;
};
export const takeLogoutReason = () => {
  const r = reason;
  reason = null;
  return r;
};
