import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { huella } from "./cifrado";
import { db } from "./db";
import { entornoActual } from "./entorno";

/* 9w-12j3 (LAUNCH «Límite por IP para abrir y actuar sobre links de Envíos y Mandao») · El tope por CONEXIÓN de los links /envio/<token> (sin cuenta),
   además del tope por link y por dispositivo. Lo cuenta la base (0295 › link_ip_pasa, link_ip_fallo; link_ip_counts):
   - intentos fallidos (token que no existe, vencido, revocado o de otro teléfono) en la última hora: con Configuración › link_ip_fallos_hora lleno, esa
     conexión no abre ni actúa sobre ningún link mientras tanto;
   - acciones (abrir, confirmar, llamar) por minuto: link_ip_acciones_min.
   La IP NUNCA se guarda: solo su huella (HMAC-SHA256 con la llave del entorno, lib/cifrado.ts › huella) y de IPv6 solo la red /64 (una casa o un
   teléfono cambian el resto de la dirección). Se purga a las 2 horas (link_ip_purgar, en el barrido).
   De dónde sale la IP: SOLO de X-Real-IP (ipReal, abajo). En el servidor la pone nginx con la IP real: CF-Connecting-IP SOLO si la conexión viene de
   un rango publicado de Cloudflare (infra/pruebas/deploy.sh › origen_https: set_real_ip_from + real_ip_header), así que nadie la inventa desde fuera.
   9w-12k1 (LAUNCH «ipCliente cae a X-Forwarded-For si falta X-Real-IP») · Nunca X-Forwarded-For: su primer valor lo escribe quien pide (nginx le AGREGA la
   IP real al final) y con él cada intento sería «otra conexión». Sin X-Real-IP es «sin IP» (abajo), nunca la que diga quien pide.
   Sin IP (solo pasa sin nginx delante: desarrollo y pruebas) no hay tope por conexión; los demás topes siguen. En PRODUCCIÓN una petición sin IP (o con una
   que no se entiende: nginx mal puesto, una cabecera rara) no queda sin tope: todas comparten UNA huella («sin-ip») y su tope (revisión de 9w-12j3: lo que
   cuida un tope no se abre porque falte la cabecera). Guardián linkTopePorConexion. */

/* La red de una IP: IPv4 entera; IPv6 su /64 (las cuatro primeras partes); una IPv4 escrita como IPv6 (::ffff:a.b.c.d) es la IPv4. null si no es una IP. */
export function redDeIp(ip: string): string | null {
  const s = String(ip ?? "").trim().toLowerCase();
  const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) { const o = v4.slice(1).map(Number); return o.every((x) => x <= 255) ? `v4:${o.join(".")}` : null; }
  if (!s.includes(":") || !/^[0-9a-f:]+$/.test(s)) return null;
  const partes = s.split("::");
  if (partes.length > 2) return null;
  const izq = partes[0] ? partes[0].split(":") : [], der = partes.length === 2 && partes[1] ? partes[1].split(":") : [];
  const faltan = 8 - izq.length - der.length;
  if (partes.length === 1 ? faltan !== 0 : faltan < 1) return null;
  const g = [...izq, ...Array<string>(partes.length === 2 ? faltan : 0).fill("0"), ...der];
  if (g.length !== 8 || g.some((x) => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  return `v6:${g.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":")}::/64`;
}

/* La IP de esta petición: la que puso nginx en X-Real-IP, y nada más. */
export async function ipReal(): Promise<string | null> {
  const ip = ((await headers()).get("x-real-ip") ?? "").trim();
  return ip && /^[0-9a-fA-F:.]+$/.test(ip) ? ip : null;
}

/* La huella de la conexión de esta petición (sin IP: null fuera de producción; en producción, la huella compartida «sin-ip»). */
export async function conexionLink(): Promise<string | null> {
  const ip = await ipReal(), red = ip ? redDeIp(ip) : null;
  if (!red && entornoActual() === "produccion") return huella("link-ip:sin-ip");
  return red ? huella(`link-ip:${red}`) : null;
}

/* ¿Pasa esta conexión? «accion»: suma una acción al minuto. Si la base no responde, no pasa (cerrado: lo que cuida un tope no se abre porque falte el contador). */
export type PasoConexion = "ok" | "fallos" | "acciones";
export async function conexionPasa(h: string | null, accion: boolean): Promise<PasoConexion> {
  if (!h) return "ok";
  try {
    const r = (await db().query<{ r: PasoConexion }>(`select link_ip_pasa($1, $2) as r`, [h, accion])).rows[0]?.r;
    return r === "ok" || r === "acciones" ? r : "fallos";
  } catch {
    return "fallos";
  }
}

/* Un intento fallido de esta conexión (un link que no abre). Nunca lanza. */
export async function conexionFallo(h: string | null): Promise<void> {
  if (!h) return;
  await db().query(`select link_ip_fallo($1)`, [h]).catch(() => undefined);
}

/* Lo que se dice: con los intentos fallidos llenos, una hora; con muchas acciones seguidas, un minuto. */
export const ESPERA_CONEXION = {
  fallos: { es: "Muchos intentos desde esta conexión. Espera una hora e intenta otra vez.", en: "Too many tries from this connection. Wait an hour and try again." },
  acciones: { es: "Muchos intentos seguidos. Espera un minuto.", en: "Too many tries in a row. Wait a minute." },
} as const;

/* 9w-12k1 (LAUNCH «actuarLink podría usar el tope del día») · El tope de «Confirmar» POR LINK Y DÍA (Configuración › link_confirmar_dia, 30 de fábrica):
   cada «Confirmar» cotiza en el servidor (la ruta de cada tramo) y el tope por minuto (rate_counters, que se purga a los 10 minutos) no frena a quien
   insiste todo el día. Lo cuenta la base en la fila del link (0297 › link_confirmar_pasa: shipment_links.confirm_day/confirm_n, el día de Nueva York; una sola
   sentencia, dos toques a la vez no leen la misma cuenta). No guarda nada de una persona: un número en el link, que vive lo que vive el link (7 días como
   mucho). Solo cuenta un link vivo, de «la otra persona» y sin la acción hecha (lkConfirmar lo pregunta después de saber que es de ESTE teléfono). Lo que se
   pasa también cuenta. Si la base no responde, no pasa (cerrado). Guardián linkConfirmarTopeDia. */
/* true: pasa · false: llegó al tope de hoy (o la base no respondió: cerrado) · null: el link ya no está vivo (ni cuenta). */
export async function linkConfirmarPasa(token: string): Promise<boolean | null> {
  try {
    const ok = (await db().query<{ ok: boolean | null }>(`select link_confirmar_pasa($1) as ok`, [createHash("sha256").update(String(token)).digest("hex")])).rows[0]?.ok;
    return ok === true ? true : ok === null ? null : false;
  } catch {
    return false;
  }
}
export const ESPERA_DIA = { es: "Este link llegó al tope de intentos de hoy. Inténtalo mañana o pide que te lo manden otra vez.",
  en: "This link reached today's limit of tries. Try again tomorrow or ask them to send it to you again." } as const;

/* El barrido: lo de más de 2 horas se purga. */
export async function purgarConexiones(): Promise<number> {
  return (await db().query<{ n: number }>(`select link_ip_purgar() as n`)).rows[0]?.n ?? 0;
}
