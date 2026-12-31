import "server-only";
import { descifrar, huella } from "./cifrado";
import { db } from "./db";
import { destinoEEUU } from "./llamada-puente";
import type { EstadoSms } from "./sms";

/* 9w-11s · El SMS con el link de la otra persona de un Mandao (plan §5.3: «Llega por WhatsApp o SMS»; mensaje pagado, PLAN §8). El ÚNICO archivo que
   descifra el teléfono de la otra persona de un envío para mandarle algo (guardianes telefonoNuncaSale y privacidadSalud): lo lee por
   mandao_telefono_de_parte (0299; antes mandao_telefono_para_link, 0277: solo de un Mandao de quien lo pidió y sin terminar) y lo entrega directo a lib/sms (enviarSms, el único camino de los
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
/* 9w-12l1 (B-1) · «De una persona a otra» manda dos links (a quien recibe y a quien entrega): el tope por persona al día (el mismo que cuenta
   mandao_link_cupo) tiene que tener lugar para los dos ANTES de pedir. */
export async function cupoParaDos(userId: string): Promise<Bi | null> {
  const r = (await db().query<{ n: number; tope: number }>(
    `select count(*)::int as n, cfg_int('mandao_sms_persona_dia') as tope from shipment_links k join shipments s on s.operation_id = k.operation_id
      where k.created_by = $1::uuid and k.role in ('counterpart', 'origin') and k.created_at > now() - interval '24 hours' and s.service = 'mandao'`, [userId])).rows[0];
  return r && r.n + 2 > r.tope ? TOPE.persona! : null;
}
/* S-78 · La otra persona (o quien entrega) pidió STOP: no le llegan su link ni su código. Se le dice a quien pide ANTES de pagar (al cotizar) y se vuelve a mirar al
   pagar (mandao-cliente.ts › pedirMandao). Para que no sirva de lista, cada persona puede preguntar por tantos números distintos al día como links puede mandar
   (mandao_sms_persona_dia). `aviso` null = a todos les llega; `no` = no se pudo mirar o ya preguntó por muchos. */
export async function avisoDeBaja(userId: string, personas: { nombre: string; telefono: string }[]): Promise<{ aviso: Bi | null } | { no: Bi; tope: boolean }> {
  const { mirarBaja } = await import("./sms/baja"), tope = (await db().query<{ t: number }>(`select cfg_int('mandao_sms_persona_dia') as t`).catch(() => null))?.rows[0]?.t ?? 0;
  const de: string[] = [];
  for (const p of personas) {
    const b = await mirarBaja("baja_mandao", userId, p.telefono, tope);
    if (b === "tope") return { no: { es: "Hoy ya preparaste Mandaos para muchas personas distintas. Intenta mañana.", en: "You've set up Mandaos for many different people today. Try tomorrow." }, tope: true };
    if (b === null) return { no: { es: "No pudimos revisar el teléfono de la otra persona. Intenta otra vez.", en: "We couldn't check the other person's phone. Try again." }, tope: false };
    if (b === "baja") de.push(p.nombre.trim().split(/\s+/)[0] || p.nombre);
  }
  if (!de.length) return { aviso: null };
  return { aviso: de.length > 1
    ? { es: `${de.join(" y ")} pidieron no recibir nuestros mensajes (STOP): no les llegarán el link ni el código. Antes de pagar, pídeles que respondan START al último mensaje de To'Latino.`,
      en: `${de.join(" and ")} asked not to get our texts (STOP): the link and the code won't reach them. Before you pay, ask them to reply START to To'Latino's last text.` }
    : { es: `${de[0]} pidió no recibir nuestros mensajes (STOP): no le llegarán el link ni el código. Antes de pagar, pídele que responda START al último mensaje de To'Latino.`,
      en: `${de[0]} asked not to get our texts (STOP): the link and the code won't reach them. Before you pay, ask them to reply START to To'Latino's last text.` } };
}
/* 9w-12l1 (B-1) · De quién es el link: la otra persona ('counterpart': recibe, o entrega en «Que me traigan algo») o quien entrega en «De una persona a
   otra» ('origin'). Los dos reciben SIEMPRE su link (seguir + su código). */
export type ParteLink = "counterpart" | "origin";
const PARTE = (x: unknown): ParteLink => (x === "origin" ? "origin" : "counterpart");
/* El teléfono cifrado de esa parte, solo de un Mandao de quien lo pide y vivo (0299 › mandao_telefono_de_parte). Se descifra aquí y no sale de aquí. */
async function telefonoDe(userId: string, opId: string, papel: ParteLink): Promise<string | null> {
  const enc = (await db().query<{ t: Buffer | null }>(`select mandao_telefono_de_parte($1::uuid, $2::bigint, $3) as t`, [userId, opId, PARTE(papel)])).rows[0]?.t ?? null;
  return descifrar(enc);
}
/* Lo mismo para un Mandao ya pedido («Reenviar link»): el teléfono se descifra aquí y no sale de aquí. */
export async function cupoDelMandao(userId: string, opId: string, papel: ParteLink = "counterpart"): Promise<Bi | null> {
  return cupoDelLink(userId, await telefonoDe(userId, opId, papel));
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
export async function mandarLinkSms(userId: string, opId: string, ruta: string, de: string, ciudad: string, papel: ParteLink = "counterpart"): Promise<EstadoSms | false> {
  if (!/^\/envio\/[A-Za-z0-9_-]{22}$/.test(ruta) || !/^\d{1,18}$/.test(String(opId))) return false;
  const tel = await telefonoDe(userId, opId, papel);
  if (!tel || !destinoEEUU(tel)) return false;
  const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = 'mandao_link'`).catch(() => ({ rows: [] }))).rows[0]?.body;
  const quien = nombreParaSms(de);
  const enlace = `${BASE_URL()}${ruta}`;
  // Sin {enlace} el SMS no serviría: se usa el de fábrica.
  const llenar = (x: string | undefined, f: string) => ((x && x.includes("{enlace}") ? x : f).replace(/\{quien\}/g, quien).replace(/\{enlace\}/g, enlace));
  const es = llenar(t?.es, FABRICA.es), en = llenar(t?.en, FABRICA.en).replace(` ${enlace}`, "").replace(/:\s*$/, ".");
  const { enviarSms } = await import("./sms");
  // El SMS de la otra persona queda atado a «mandao:<operación>» (lo que el seguimiento dice: «Le llegó el link»); el de quien entrega, a «mandao-origen:…».
  const sms = { tel, ciudad, tpl: "mandao_link", texto: `${es}\n\n${en}\n\nSTOP para salir / to opt out` };
  const r = PARTE(papel) === "origin" ? await enviarSms({ ...sms, origen: { kind: "telefono", id: `mandao-origen:${opId}` } })
    : await enviarSms({ ...sms, origen: { kind: "telefono", id: `mandao:${opId}` } });
  return r?.estado ?? false;
}

/* 9w-12l1 (B-3; plan §3.6 «se avisa a quien pidió y a la otra persona») · «Nadie lo tomó», también a la otra persona o a quien entrega: un SMS (plantilla
   mandao_nadie, ES y EN en el mismo mensaje). Quién lo recibe y cuándo lo decide mandao-cliente.ts › avisarNadieALaOtra (solo a quien ya recibió su link,
   una vez por cada «nadie lo tomó»). Solo a EE. UU. No promete nada: dice que no hubo repartidor y que quien lo pidió decide. Nunca lanza; el número no
   sale de aquí. Guardián mandaoNadieALaOtra. */
const FABRICA_NADIE = {
  es: "To'Latino: no encontramos repartidor para el Mandao de {quien}. {quien} decide si lo intenta otra vez.",
  en: "To'Latino: we couldn't find a driver for {quien}'s Mandao. {quien} decides whether to try again.",
};
export async function mandarNadieSms(userId: string, opId: string, de: string, ciudad: string, papel: ParteLink): Promise<EstadoSms | false> {
  try {
    if (!/^\d{1,18}$/.test(String(opId))) return false;
    const tel = await telefonoDe(userId, opId, papel);
    if (!tel || !destinoEEUU(tel)) return false;
    const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = 'mandao_nadie'`).catch(() => ({ rows: [] }))).rows[0]?.body;
    const quien = nombreParaSms(de);
    const llenar = (y: string | undefined, f: string) => ((y && y.includes("{quien}") ? y : f).replace(/\{quien\}/g, quien).replace(/\{enlace\}/g, ""));
    const { enviarSms } = await import("./sms");
    const r = await enviarSms({ tel, ciudad, tpl: "mandao_nadie", origen: { kind: "telefono", id: `${PARTE(papel) === "origin" ? "mandao-origen" : "mandao"}:${opId}` },
      texto: `${llenar(t?.es, FABRICA_NADIE.es)}\n\n${llenar(t?.en, FABRICA_NADIE.en)}\n\nSTOP para salir / to opt out` });
    return r?.estado ?? false;
  } catch { return false; }
}
