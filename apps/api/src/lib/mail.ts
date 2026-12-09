import { Resend } from "resend";
import { env } from "../env";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

type Mail = { to: string; subject: string; html: string; text: string };

/** Sin RESEND_API_KEY (desarrollo) el mail se imprime en la consola. */
export async function sendMail(mail: Mail, log: { info: (o: object, m: string) => void }) {
  if (!resend) {
    log.info({ to: mail.to, subject: mail.subject, text: mail.text }, "MAIL (no enviado, falta RESEND_API_KEY)");
    return;
  }
  const { error } = await resend.emails.send({ from: env.MAIL_FROM, ...mail });
  if (error) throw new Error(mailErrorText(error.message));
}

/** Traduce los rechazos más comunes de Resend a algo que se entienda y diga qué hacer. */
function mailErrorText(raw: string) {
  if (/testing emails|your own email|verify a domain/i.test(raw))
    return "Resend está en modo prueba y solo entrega mails a la casilla con la que se creó la cuenta de Resend. Para mandar a cualquier email hay que verificar el dominio en Resend";
  if (/domain is not verified|not verified/i.test(raw))
    return "el dominio que figura como remitente (MAIL_FROM) no está verificado en Resend";
  if (/api key|unauthorized|forbidden/i.test(raw)) return "la clave de Resend (RESEND_API_KEY) es incorrecta o fue borrada";
  if (/rate limit|too many/i.test(raw)) return "se mandaron demasiados mails seguidos; esperá un minuto";
  return `Resend respondió: ${raw}`;
}

const layout = (title: string, body: string, cta: string, url: string) => `
<div style="background:#05071a;padding:40px 16px;font-family:Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#0b1440;border:1px solid #2c3c9c;border-radius:16px;padding:32px;color:#ffffff">
    <p style="margin:0;color:#7d8bff;font-size:12px;font-weight:bold;letter-spacing:.05em">WIN IN MARKETPLACE</p>
    <h1 style="margin:12px 0 0;color:#ffd60a;font-size:24px">${title}</h1>
    <p style="margin:16px 0 0;color:#a9b1d6;font-size:15px;line-height:1.5">${body}</p>
    <a href="${url}" style="display:inline-block;margin-top:24px;background:#ffd60a;color:#05071a;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:10px">${cta}</a>
    <p style="margin:24px 0 0;color:#a9b1d6;font-size:12px">Si el botón no funciona, copiá este link: ${url}</p>
  </div>
</div>`;

export const invitationMail = (to: string, url: string, inviterName: string) => ({
  to,
  subject: "Te invitaron a WIM",
  html: layout("Te invitaron a WIM", `${inviterName} te invitó a la plataforma de Win in Marketplace. El link vence en 7 días.`, "Crear mi cuenta", url),
  text: `${inviterName} te invitó a WIM. Creá tu cuenta acá (vence en 7 días): ${url}`,
});

export const passwordResetMail = (to: string, url: string) => ({
  to,
  subject: "Definí tu contraseña de WIM",
  html: layout("Definí tu contraseña", "Usá este link para crear una contraseña nueva. Vence en 1 hora. Si no lo pediste, ignorá este mail.", "Definir contraseña", url),
  text: `Definí tu contraseña de WIM (vence en 1 hora): ${url}`,
});
