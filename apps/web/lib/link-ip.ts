import "server-only";
import { huella } from "./cifrado";
import { ipCliente } from "./cuenta";
import { db } from "./db";

/* 9w-12j3 (LAUNCH «Límite por IP para abrir y actuar sobre links de Envíos y Mandao») · El tope por CONEXIÓN de los links /envio/<token> (sin cuenta),
   además del tope por link y por dispositivo. Lo cuenta la base (0295 › link_ip_pasa, link_ip_fallo; link_ip_counts):
   - intentos fallidos (token que no existe, vencido, revocado o de otro teléfono) en la última hora: con Configuración › link_ip_fallos_hora lleno, esa
     conexión no abre ni actúa sobre ningún link mientras tanto;
   - acciones (abrir, confirmar, llamar) por minuto: link_ip_acciones_min.
   La IP NUNCA se guarda: solo su huella (HMAC-SHA256 con la llave del entorno, lib/cifrado.ts › huella) y de IPv6 solo la red /64 (una casa o un
   teléfono cambian el resto de la dirección). Se purga a las 2 horas (link_ip_purgar, en el barrido).
   De dónde sale la IP: lib/cuenta.ts › ipCliente (X-Real-IP). En el servidor la pone nginx con la IP real: CF-Connecting-IP SOLO si la conexión viene de
   un rango publicado de Cloudflare (infra/pruebas/deploy.sh › origen_https: set_real_ip_from + real_ip_header), así que nadie la inventa desde fuera.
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

/* La huella de la conexión de esta petición (sin IP: null fuera de producción; en producción, la huella compartida «sin-ip»). */
export async function conexionLink(): Promise<string | null> {
  const ip = await ipCliente(), red = ip ? redDeIp(ip) : null;
  if (!red && process.env.TOLATINO_ENTORNO === "produccion") return huella("link-ip:sin-ip");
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

/* El barrido: lo de más de 2 horas se purga. */
export async function purgarConexiones(): Promise<number> {
  return (await db().query<{ n: number }>(`select link_ip_purgar() as n`)).rows[0]?.n ?? 0;
}
