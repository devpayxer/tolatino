"use server";
import { dispositivo } from "@/lib/cuenta";
import { pedirLlamadaDesdeLink } from "@/lib/llamada";
import { ventanaISO } from "@/lib/mandao-vista";
import { segundaEtapaAbierta } from "@/lib/reparto-etapa";
import { dentroDelTope } from "@/lib/topes";
import { conexionFallo, conexionLink, conexionPasa, ESPERA_CONEXION, ESPERA_DIA, linkConfirmarPasa } from "@/lib/link-ip";
import { headers } from "next/headers";
import { actuarLink, mirarLink, verLink, type Lugar, zonaDelLink } from "@/lib/reparto-envios";

/* 9w-11 · Las acciones del link de la otra persona (R-002, Envio-Link.dc.html). SIN SESIÓN: la persona se reconoce por su token y por el dispositivo que lo
   abrió primero (la cookie tl_dev); nada de esto lee ni escribe una cuenta (guardián linkSinSesion). La dirección y la hora valen UNA vez; después el link
   solo sigue el envío. Cada una devuelve las palabras que se enseñan. */
type Bi = { es: string; en: string };
const TOKEN = /^[A-Za-z0-9_-]{22}$/;
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
const FIN = no("Este link ya no sirve.", "This link no longer works.");
/* 9w-12c · Los robots de las vistas previas y de los buscadores (por su user-agent) nunca atan un link. */
const ROBOT = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|twitter|skype|linkedin|embedly|pinterest|vkshare|iframely|outbrain|redditbot|applebot|google-?(?:read|inspection)|yahoo|bingpreview|mastodon|signal|viber|line\/|kakaotalk|snapchat|preview/i;

/* 9w-12c · Abrir el link (atarlo a ESTE dispositivo): solo lo pide el navegador de la persona con la página a la vista (EnvioLink), nunca el GET de la página
   (una vista previa también hace GET: guardián linkVistaPreviaNoAta). Un robot conocido no lo abre.
   9w-12j3 · Cada acción de un link pasa ANTES por el tope de su conexión (lib/link-ip.ts: intentos fallidos en la hora y acciones por minuto) y un link
   que no abre suma un intento fallido a esa conexión. Guardián linkTopePorConexion. */
export async function lkAbrir(token: string): Promise<{ ok: boolean; espera?: Bi }> {
  if (!(await segundaEtapaAbierta())) return { ok: false }; // 9dd-5 · Envíos y Mandao son de la segunda etapa: con la etapa 1 un link no abre (guardián segundaEtapaApagada)
  const disp = await dispositivo(false);
  if (!disp || !TOKEN.test(String(token ?? ""))) return { ok: false };
  if (ROBOT.test((await headers()).get("user-agent") ?? "")) return { ok: false };
  const ip = await conexionLink(), paso = await conexionPasa(ip, true);
  if (paso !== "ok") return { ok: false, espera: ESPERA_CONEXION[paso] };
  const ok = (await verLink(String(token), disp)).ok;
  if (!ok) await conexionFallo(ip);
  return { ok };
}

/* 9w-12h2 (M6) · Confirmar cotiza en el servidor (la ruta de cada tramo): hasta CONFIRMAR_MIN intentos por link en un minuto (la clave es la huella del
   token: topes.ts nunca guarda el dato). Sin cuenta: nada de esto lee una sesión.
   9w-12i3 (LAUNCH «lkConfirmar cuenta el tope por token antes de validarlo») · El tope cuenta solo links que existen: primero el formato y que el link
   esté vivo y atado a ESTE dispositivo (mirarLink «suyo», una lectura por el hash, sin escribir); un token inventado no deja fila en rate_counters.
   Guardián linkValidaAntesDeContar.
   9w-12k1 · Además, hasta link_confirmar_dia «Confirmar» por link en el día (lo cuenta la base, no se purga): guardián linkConfirmarTopeDia. */
const CONFIRMAR_MIN = 10;
export async function lkConfirmar(token: string, d: { calle?: string; apto?: string; zip?: string; notas?: string; lat?: number; lng?: number; dia?: string; hora?: number }): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await segundaEtapaAbierta())) return FIN; // 9dd-5 · segunda etapa
  const disp = await dispositivo(false);
  if (!disp || !TOKEN.test(String(token ?? ""))) return FIN;
  const ip = await conexionLink(), paso = await conexionPasa(ip, true);
  if (paso !== "ok") return { ok: false, msg: ESPERA_CONEXION[paso] };
  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }
  if (!(await dentroDelTope("link_confirmar", `link:${token}`, CONFIRMAR_MIN))) return no("Muchos intentos seguidos. Espera un minuto.", "Too many tries in a row. Wait a minute.");
  // 9w-12k1 · Y el tope del día por link (lib/link-ip.ts › linkConfirmarPasa: Configuración › link_confirmar_dia), que no se purga a los 10 minutos.
  const pasa = await linkConfirmarPasa(String(token));
  if (pasa === null) return FIN;
  if (!pasa) return { ok: false, msg: ESPERA_DIA };
  const lugar: Lugar | null = d.calle && Number.isFinite(d.lat) && Number.isFinite(d.lng)
    ? { calle: String(d.calle).slice(0, 120), apto: d.apto ? String(d.apto).slice(0, 20) : null, zip: String(d.zip ?? ""), notas: d.notas ? String(d.notas).slice(0, 160) : null, punto: { lat: Number(d.lat), lng: Number(d.lng) } } : null;
  const ventana = d.dia ? ventanaISO(String(d.dia), Number(d.hora), 120, await zonaDelLink(String(token))) : null;
  if (d.dia && !ventana) return no("Escoge el día y la hora.", "Pick the day and time.");
  return actuarLink(String(token), disp, { lugar, ventana });
}
/* «Llamar» con el número oculto: el teléfono marca el de To'Latino, nunca el del repartidor ni el de quien pidió. */
export async function lkLlamar(token: string, tramo: string): Promise<{ ok: true; numero: string; pin: string } | { ok: false; msg: Bi }> {
  if (!(await segundaEtapaAbierta())) return FIN; // 9dd-5 · segunda etapa
  const disp = await dispositivo(false);
  if (!disp || !TOKEN.test(String(token ?? "")) || !/^\d{1,18}$/.test(String(tramo ?? ""))) return FIN;
  const ip = await conexionLink(), paso = await conexionPasa(ip, true);
  if (paso !== "ok") return { ok: false, msg: ESPERA_CONEXION[paso] };
  if ((await mirarLink(String(token), disp)) !== "suyo") { await conexionFallo(ip); return FIN; }
  const r = await pedirLlamadaDesdeLink(String(token), disp, String(tramo));
  return r.ok ? { ok: true, numero: r.numero, pin: r.pin } : r;
}
