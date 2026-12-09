import { PasswordField } from "./ui";

export function PasswordFields({ password, confirm, onPassword, onConfirm }: { password: string; confirm: string; onPassword: (v: string) => void; onConfirm: (v: string) => void }) {
  return (
    <>
      <PasswordField label="Contraseña" autoComplete="new-password" required minLength={10} hint="Mínimo 10 caracteres." value={password} onChange={(e) => onPassword(e.target.value)} />
      <PasswordField label="Repetí la contraseña" autoComplete="new-password" required value={confirm} onChange={(e) => onConfirm(e.target.value)} />
    </>
  );
}

export const passwordError = (password: string, confirm: string) =>
  password.length < 10 ? "La contraseña tiene que tener al menos 10 caracteres." : password !== confirm ? "Las contraseñas no coinciden." : null;
