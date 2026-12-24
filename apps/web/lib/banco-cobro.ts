/* 1147 (VIII, S-72) · Quién toca la cuenta de cobro de un negocio. Verla: quien tiene «Cobros». Abrir en Stripe una cuenta que ya recibe (cambiar su banco o completar un
   dato): solo el dueño, y lo decide el servidor, con un código a SU teléfono. Al abrirla le avisamos por otros medios (campana, app y correo verificado).
   Guardián bancoSoloDueno. */
import "server-only";
import { qAcceso } from "./acceso-db";
import { db, tx } from "./db";
import type { Acceso } from "./panel";

type Bi = { es: string; en: string };
export const SOLO_DUENO: Bi = { es: "Solo el dueño puede conectar la cuenta o cambiar el banco.", en: "Only the owner can connect the account or change the bank." };

/* El dueño es la persona de businesses.owner_user_id (la que queda, si juntó cuentas); si el negocio no lo dice, quien es dueño en su equipo. «Ver como» del equipo, nunca. */
export async function esElDueno(a: Acceso): Promise<boolean> {
  if (a.soloVer) return false;
  const b = (await db().query<{ si: boolean }>(
    `select case when b.owner_user_id is null then exists (select 1 from business_members m where m.business_id = b.id and m.user_id = $2::uuid and m.kind = 'owner' and m.status = 'active')
                 else cuenta_que_queda(b.owner_user_id) = cuenta_que_queda($2::uuid) end as si from businesses b where b.id = $1`, [a.negocio.id, a.yo.id])).rows[0];
  return b?.si === true;
}

/* ¿Esta cuenta ya recibe dinero o tiene su banco puesto? Desde ahí, abrirla en Stripe es poder cambiar a dónde llega lo cobrado. */
export async function cuentaProtegida(negocio: string): Promise<boolean> {
  return (await qAcceso<{ si: boolean }>({ negocio }, `select charges_enabled or payouts_enabled or bank_last4 is not null as si from stripe_accounts where business_id = $1`, [negocio])).rows[0]?.si === true;
}
/* ¿Se puede dar el enlace de ESTA cuenta sin código? Solo si sigue siendo la del negocio (pudo cambiar de dueño mientras Stripe contestaba) y no tiene banco. */
export async function cuentaSigueSinBanco(negocio: string, cuenta: string): Promise<boolean> {
  return (await qAcceso({ negocio }, `select 1 from stripe_accounts where business_id = $1 and stripe_account_id = $2 and not (charges_enabled or payouts_enabled or bank_last4 is not null)`, [negocio, cuenta])).rowCount === 1;
}

/* El código sale al teléfono de quien pide, que ya se comprobó que es el dueño. */
export async function pedirCodigoBanco(tel: string): Promise<{ ok: true; codigoPrueba?: string } | { ok: false; mensaje: Bi }> {
  const { pedirCodigo, ErrorCuenta } = await import("./cuenta");
  try { return { ok: true, codigoPrueba: (await pedirCodigo(tel, "bank_change")).codigoPrueba }; }
  catch (e) {
    const k = e instanceof ErrorCuenta ? e.codigo : "";
    return { ok: false, mensaje: k === "espera" ? { es: "Espera un momento para pedir otro código.", en: "Wait a moment to ask for another code." }
      : k === "demasiados" ? { es: "Demasiados intentos. Pide un código nuevo en un rato.", en: "Too many tries. Ask for a new code in a while." }
      : { es: "No pudimos mandar el código ahora. Prueba más tarde.", en: "We could not send the code right now. Try later." } };
  }
}

/* Gasta el código (una vez, con tope de intentos) y deja en la auditoría que se abrió el cambio de banco, en la misma transacción. null = pasó. */
export async function gastarCodigoBanco(a: Acceso, codigo: string): Promise<Bi | null> {
  const { consumirCodigo } = await import("./cuenta");
  return tx(async (c): Promise<Bi | null> => {
    const v = await consumirCodigo(c, a.yo.phone, "bank_change", codigo);
    if (v === "codigo_incorrecto") return { es: "Ese código no es. Revísalo.", en: "That code is not right. Check it." };
    if (v === "codigo_vencido") return { es: "El código venció. Pide uno nuevo.", en: "The code expired. Ask for a new one." };
    if (v !== "ok") return { es: "Demasiados intentos. Pide un código nuevo en un rato.", en: "Too many tries. Ask for a new code in a while." };
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'cobros.cambiar_banco', 'business', $2, $3, '{"codigo":"confirmado"}'::jsonb)`, [a.yo.id, a.negocio.id, a.negocio.city_id]);
    return null;
  });
}

/* El aviso, por lo que no es el teléfono del código: campana y app siempre; correo si lo tiene verificado (no mira «mis recibos»: es de seguridad). */
export async function avisarBancoAbierto(a: Acceso): Promise<void> {
  const { avisar } = await import("./avisos");
  await avisar(a.yo.id, "biz_banco_abierto", { negocio: a.negocio.name }, { href: `/panel/${a.negocio.id}/cobros`, ref: ["business", a.negocio.id] }).catch(() => undefined);
  try {
    const u = (await db().query<{ email: string; en: boolean; city: string | null }>(`select email::text as email, lang = 'en' as en, home_city_id as city from users where id = $1 and email is not null and email_verified and status not in ('deleted', 'merged')`, [a.yo.id])).rows[0];
    if (!u) return;
    const { BASE_URL, encolar } = await import("./correo"), { marco } = await import("./correo/plantillas"), es = !u.en, b = a.negocio.name;
    const titulo = es ? "Se abrió el cambio de tu banco" : "Your bank change was opened";
    const { html, text } = marco({ es, pre: `${titulo} · ${b}`, titulo, intro: es ? `Alguien entró con tu código a cambiar el banco donde ${b} recibe sus pagos. Si fuiste tú, no tienes que hacer nada. Si no, escríbele a Soporte ahora.` : `Someone used your code to change the bank where ${b} gets paid. If it was you, there is nothing to do. If it wasn’t, write to Support now.`,
      filas: [], cta: { l: es ? "Ver mis cobros" : "See my payouts", href: `${BASE_URL()}/panel/${a.negocio.id}/cobros` } });
    await encolar({ userId: a.yo.id, city: u.city, to: u.email, tpl: "bank_change", subject: `${titulo} · ${b}`, html, text, ref: ["business", a.negocio.id] });
  } catch (e) { console.error(`[banco] el correo del cambio de banco no salió: ${String((e as Error)?.message ?? e).slice(0, 160)}`); }
}
