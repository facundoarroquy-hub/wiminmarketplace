import { Field } from "./ui";

export function PasswordFields({ password, confirm, onPassword, onConfirm }: { password: string; confirm: string; onPassword: (v: string) => void; onConfirm: (v: string) => void }) {
  return (
    <>
      <Field label="Contraseña" type="password" autoComplete="new-password" required minLength={10} hint="Mínimo 10 caracteres." value={password} onChange={(e) => onPassword(e.target.value)} />
      <Field label="Repetí la contraseña" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => onConfirm(e.target.value)} />
    </>
  );
}

export const passwordError = (password: string, confirm: string) =>
  password.length < 10 ? "La contraseña tiene que tener al menos 10 caracteres." : password !== confirm ? "Las contraseñas no coinciden." : null;
