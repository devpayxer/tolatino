import "server-only";
import { db } from "../db";
import { CODIGO_PROPIO, enviarSms, type EstadoSms } from "./index";

/* 9l · El SMS del código para entrar (y del código del reclamo de un negocio): su texto es la plantilla `cuenta_codigo` (Super Admin › Notificaciones,
   editable en ES y EN; siempre lleva {codigo}), en el idioma de la cuenta de ese teléfono (o el de la pantalla). Al final, la línea que el teléfono
   reconoce para llenar el código solo (WebOTP / iOS: «@dominio #código»; no se edita). Sale por el único camino de los SMS (reintentos mientras el
   código no venza; el texto viaja cifrado). S-78 · `para`: el de la cuenta lo pide la propia persona y sale aunque el teléfono esté de baja; el del
   reclamo de un negocio y el de un número nuevo para la cuenta, no (la pantalla dice que ese número pidió STOP). */
const BASE = () => (process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "");
export async function smsCodigo(tel: string, codigo: string, minutos: number, lang: "es" | "en", para: "cuenta" | "nuevo" | "reclamo", negocio?: string): Promise<{ id: string | null; estado: EstadoSms } | null> {
  const r = (await db().query<{ body: { es: string; en: string }; lang: string | null; city: string | null }>(
    `select t.body, (select u.lang from users u where u.phone = $1 and u.status not in ('deleted', 'merged') limit 1) as lang,
            (select u.home_city_id from users u where u.phone = $1 and u.status not in ('deleted', 'merged') limit 1) as city
       from notif_templates t where t.key = $2`, [tel, negocio ? "traspaso_codigo" : "cuenta_codigo"]).catch(() => ({ rows: [] }))).rows[0];
  const es = (r?.lang ?? lang) !== "en";
  // El código para pasar un negocio dice para qué es y de cuál: quien lo recibe sin pedirlo sabe que no debe darlo.
  const base = r ? (es ? r.body.es : r.body.en) : negocio ? (es ? "{codigo} es tu código para pasar {negocio}. No lo compartas con nadie. Vence en {min} minutos." : "{codigo} is your code to hand over {negocio}. Do not share it with anyone. It expires in {min} minutes.") : es ? "{codigo} es tu código de To'Latino. Vence en {min} minutos." : "{codigo} is your To'Latino code. It expires in {min} minutes.";
  // Sin {codigo} el SMS no serviría: se usa el de fábrica (la edición tampoco lo deja quitar).
  const t = (base.includes("{codigo}") ? base : "{codigo} · To'Latino").replace(/\{codigo\}/g, codigo).replace(/\{min\}/g, String(minutos)).replace(/\{negocio\}/g, () => String(negocio ?? "").replace(/\s+/g, " ").slice(0, 60));
  let host = "tolatino.com";
  try { host = new URL(BASE()).host; } catch { /* el de fábrica */ }
  if (negocio && para === "cuenta") return enviarSms({ tel, texto: `${t}\n\n@${host} #${codigo}`, tpl: "traspaso_codigo", origen: { kind: "codigo", id: CODIGO_PROPIO }, ciudad: r?.city ?? null, venceSeg: minutos * 60 });
  return enviarSms({ tel, texto: `${t}\n\n@${host} #${codigo}`, tpl: "cuenta_codigo", origen: { kind: "codigo", id: para === "cuenta" ? CODIGO_PROPIO : para }, ciudad: r?.city ?? null, venceSeg: minutos * 60 });
}

/* El SMS con el enlace para quien recibe un negocio (lib/traspaso.ts). Va directo por el camino de los SMS, tenga o no cuenta ese teléfono: los mismos pasos, y el enlace
   nunca queda en la campana ni en claro en la base (sms_outbox lo guarda cifrado). No dice de qué negocio es: eso solo lo ve la cuenta de ese teléfono. */
export async function smsTraspaso(tel: string, enlace: string, lang: "es" | "en"): Promise<void> {
  // Un teléfono que respondió STOP no lo recibe. Quien lo pidió no lo sabe: la respuesta y los pasos son los de siempre.
  if (await (await import("../avisos")).enBajaSms(tel)) return;
  const r = (await db().query<{ body: { es: string; en: string }; lang: string | null; city: string | null }>(
    `select t.body, (select u.lang from users u where u.phone = $1 and u.status not in ('deleted', 'merged') limit 1) as lang,
            (select u.home_city_id from users u where u.phone = $1 and u.status not in ('deleted', 'merged') limit 1) as city
       from notif_templates t where t.key = 'traspaso_invitacion'`, [tel])).rows[0];
  const es = (r?.lang ?? lang) !== "en", base = r ? (es ? r.body.es : r.body.en) : "";
  const t = base.includes("{enlace}") ? base : es ? "Alguien quiere pasarte un negocio en To'Latino. Entra con este teléfono antes de 7 días: {enlace}" : "Someone wants to hand you a business on To'Latino. Sign in with this phone within 7 days: {enlace}";
  await enviarSms({ tel, texto: t.replace(/\{enlace\}/g, () => `${BASE()}${enlace}`), tpl: "traspaso_invitacion", origen: { kind: "telefono" }, ciudad: r?.city ?? null });
}
