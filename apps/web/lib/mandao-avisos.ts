import "server-only";
import { descifrar } from "./cifrado";
import { db } from "./db";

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

export async function mandarLinkSms(userId: string, opId: string, ruta: string, de: string, ciudad: string): Promise<boolean> {
  if (!/^\/envio\/[A-Za-z0-9_-]{22}$/.test(ruta)) return false;
  const enc = (await db().query<{ t: Buffer | null }>(`select mandao_telefono_para_link($1::uuid, $2::bigint) as t`, [userId, opId])).rows[0]?.t ?? null;
  const tel = descifrar(enc);
  if (!tel) return false;
  const t = (await db().query<{ body: { es: string; en: string } }>(`select body from notif_templates where key = 'mandao_link'`).catch(() => ({ rows: [] }))).rows[0]?.body;
  const quien = String(de ?? "").replace(/[^\p{L} .'-]/gu, "").trim().slice(0, 30) || "Alguien";
  const enlace = `${BASE_URL()}${ruta}`;
  // Sin {enlace} el SMS no serviría: se usa el de fábrica.
  const llenar = (x: string | undefined, f: string) => ((x && x.includes("{enlace}") ? x : f).replace(/\{quien\}/g, quien).replace(/\{enlace\}/g, enlace));
  const es = llenar(t?.es, FABRICA.es), en = llenar(t?.en, FABRICA.en).replace(` ${enlace}`, "").replace(/:\s*$/, ".");
  const { enviarSms } = await import("./sms");
  const r = await enviarSms({ tel, ciudad, tpl: "mandao_link", origen: { kind: "telefono", id: null }, texto: `${es}\n\n${en}\n\nSTOP para salir / to opt out` });
  return !!r;
}
