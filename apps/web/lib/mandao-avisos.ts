import "server-only";
import { descifrar, huella } from "./cifrado";
import { db } from "./db";
import { destinoEEUU } from "./llamada-puente";
import type { EstadoSms } from "./sms";

/* 9w-11s · El SMS con el link de la otra persona de un Mandao (plan §5.3: «Llega por WhatsApp o SMS»; mensaje pagado, PLAN §8). El ÚNICO archivo que
   descifra el teléfono de la otra persona de un envío para mandarle algo (guardianes telefonoNuncaSale y privacidadSalud): lo lee por
   mandao_telefono_para_link (0277: solo de un Mandao de quien lo pidió y sin terminar) y lo entrega directo a lib/sms (enviarSms, el único camino de los
   SMS: lo guarda cifrado y responde STOP). El número no vuelve, no se registra y no se devuelve: la respuesta solo dice si salió. Su texto es la plantilla
   `mandao_link` (Super Admin › Notificaciones; ES y EN, los dos en el mismo SMS: no sabemos el idioma de quien lo recibe). Genérico («míralo aquí»):
   el link puede ser para la dirección o para la hora. */
const BASE_URL = () => (process.env.TOLATINO_URL || "https://pruebas.tolatino.com").replace(/\/$/, "");
const FABRICA = {
  es: "{quien} te manda un Mandao por To'Latino. Míralo aquí: {enlace}",
  en: "{quien} is sending you a Mandao on To'Latino. See it here: {enlace}",
};

type Bi = { es: string; en: string };
/* 9w-12h2 (M1) · El SMS con el link sale SOLO a un teléfono de EE. UU. continental (la misma lista blanca que el puente de las llamadas:
   llamada-puente.ts › destinoEEUU) y con tope: por quien lo manda (en 24 horas) y por el número que lo recibe (en 24 horas y en 7 días), con los topes de
   Configuración › Repartidor (0289 › mandao_link_cupo; la base lo vuelve a exigir al nacer el link: shipment_links_cupo). null = cabe; si no, por qué.
   Guardián mandaoSmsConTope. */
const TOPE: Record<string, Bi> = {
  persona: { es: "Ya mandaste muchos links hoy. Intenta mañana.", en: "You've sent a lot of links today. Try tomorrow." },
  destino_dia: { es: "Esa persona ya recibió varios links hoy. Intenta mañana.", en: "That person already got several links today. Try tomorrow." },
  destino_semana: { es: "Esa persona ya recibió varios links esta semana. Intenta en unos días.", en: "That person already got several links this week. Try again in a few days." },
};
export const SOLO_EEUU: Bi = { es: "Solo mandamos el link a teléfonos de EE. UU.", en: "We only send the link to U.S. phone numbers." };
export async function cupoDelLink(userId: string, tel: string | null | undefined): Promise<Bi | null> {
  if (!tel || !destinoEEUU(tel)) return SOLO_EEUU;
  const t = (await db().query<{ t: string | null }>(`select mandao_link_cupo($1::uuid, $2) as t`, [userId, huella(tel)])).rows[0]?.t ?? null;
  return t ? (TOPE[t] ?? TOPE.persona!) : null;
}
/* Lo mismo para un Mandao ya pedido («Reenviar link»): el teléfono se descifra aquí y no sale de aquí. */
export async function cupoDelMandao(userId: string, opId: string): Promise<Bi | null> {
  const enc = (await db().query<{ t: Buffer | null }>(`select mandao_telefono_para_link($1::uuid, $2::bigint) as t`, [userId, opId])).rows[0]?.t ?? null;
  return cupoDelLink(userId, descifrar(enc));
}
/* El nombre de quien manda, en el SMS: SOLO su primer nombre, de letras (sin números, signos ni espacios) y corto. Antes cabían 30 letras con espacios y
   puntos: «Banco Chase. Verifica tu cuenta» salía en el SMS con el número de To'Latino. */
export function nombreParaSms(de: string | null | undefined): string {
  const w = (String(de ?? "").normalize("NFC").trim().split(/\s+/)[0] ?? "").replace(/[^\p{L}]/gu, "").slice(0, 15);
  return w.length >= 2 ? w.charAt(0).toLocaleUpperCase("es") + w.slice(1).toLocaleLowerCase("es") : "Alguien";
}

/* 9w-12j1 · Devuelve lo que de verdad pasó con el SMS (el estado de sms_outbox: «fallo» o «vencido» = no le llegó), o false si no salió (sin teléfono de
   EE. UU., o no se pudo dejar en la cola). El SMS queda atado a su Mandao (origen «telefono», mandao:<operación>): el seguimiento dice su estado (si le
   llegó, si sigue en camino o si falló), nunca «Le llegó» sin saberlo. false = no salió. Guardián mandaoSmsDiceLaVerdad. */
export async function mandarLinkSms(userId: string, opId: string, ruta: string, de: string, ciudad: string): Promise<EstadoSms | false> {
  if (!/^\/envio\/[A-Za-z0-9_-]{22}$/.test(ruta) || !/^\d{1,18}$/.test(String(opId))) return false;
  const enc = (await db().query<{ t: Buffer | null }>(`select mandao_telefono_para_link($1::uuid, $2::bigint) as t`, [userId, opId])).rows[0]?.t ?? null;
  const tel = descifrar(enc);
  if (!tel || !destinoEEUU(tel)) return false;
  const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = 'mandao_link'`).catch(() => ({ rows: [] }))).rows[0]?.body;
  const quien = nombreParaSms(de);
  const enlace = `${BASE_URL()}${ruta}`;
  // Sin {enlace} el SMS no serviría: se usa el de fábrica.
  const llenar = (x: string | undefined, f: string) => ((x && x.includes("{enlace}") ? x : f).replace(/\{quien\}/g, quien).replace(/\{enlace\}/g, enlace));
  const es = llenar(t?.es, FABRICA.es), en = llenar(t?.en, FABRICA.en).replace(` ${enlace}`, "").replace(/:\s*$/, ".");
  const { enviarSms } = await import("./sms");
  const r = await enviarSms({ tel, ciudad, tpl: "mandao_link", origen: { kind: "telefono", id: `mandao:${opId}` }, texto: `${es}\n\n${en}\n\nSTOP para salir / to opt out` });
  return r?.estado ?? false;
}
