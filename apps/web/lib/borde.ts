import "server-only";
import { db } from "./db";
import { llave } from "./llaves-proveedores";
import { origenDePruebas } from "./origen-pruebas";

/* Encargo s1 (0311; LAUNCH «Una foto borrada sigue en el borde de Cloudflare» y «La foto oculta por reportes sigue en el borde de Cloudflare») ·
   LA purga del borde. Cloudflare guarda /medios/n/ hasta un año (nginx manda «public, max-age=31536000, immutable» a la maestra y a cada variante real;
   la regla de caché de la zona lo respeta): sacar el archivo del almacén no basta, el borde lo sigue dando a quien tenga la dirección.
   Todo camino que saca (o pasa a privado) un archivo público del almacén hace, en el mismo paso:
     const borde = await encolarBorde([maestra, ...variantes], motivo);   // ANTES de borrar: la cola es durable (si el proceso se corta, el barrido sigue)
     await borrarObjeto(...);                                              // el almacén
     purgarBordeYa(borde);                                                 // DESPUÉS de borrar: pedirle a Cloudflare que lo suelte ya (sin esperar)
   El orden importa: purgar ANTES de borrar dejaría que el borde volviera a guardar (un año) el archivo que todavía estaba. Lo anotado nace con su primer
   intento 2 minutos adelante (el tiempo de borrar); purgarBordeYa lo intenta al momento y, si no se pudo, el barrido (tarea bordePurga) reintenta.
   Guardián bordeSueltaLoBorrado (todo borrarObjeto de un archivo que puede ser público va entre encolarBorde y purgarBordeYa); al revés alrevesPurgaBorde;
   prueba de punta a punta fot-purga (contra el simulador de la API de Cloudflare de las pruebas).
   - Purga por URL (POST /client/v4/zones/{zona}/purge_cache con «files»): hasta LOTE_CF direcciones por pedido (100 en todos los planes; la cuenta
     admite 800 por segundo en el plan gratis: a lo más PEDIDOS_POR_VUELTA pedidos seguidos por vuelta). Cada ruta se pide en cada servidor por el que se
     sirve la foto (servidoresDelBorde: el de TOLATINO_URL y, si es el dominio raíz, también su www: nginx sirve los dos y Cloudflare los guarda aparte).
   - La zona y el token llegan del llavero (Super Admin › Sistema › Integraciones › Proveedores › Cloudflare; Paquete 8-0) o del entorno, por el ÚNICO
     lector (llaves-proveedores.ts). Sin alguna de las dos, NADA se gasta: la cola queda pendiente y Sistema › Salud lo dice (no se pierde).
   - Idempotente: una dirección tiene a lo más una pendiente (índice único parcial; anotarla otra vez la reusa) y purgar lo que ya no está es inocuo.
   - Reintento: cada fallo suma un intento y espera 2^intentos minutos (tope 60); a TOPE_INTENTOS queda «agotada» y se avisa a los Admins una vez
     (borde_sin_purgar). El límite de Cloudflare (429) no gasta intento: se espera un minuto. Nunca se escribe el token (ni en un error ni en la base).
   En pruebas, CLOUDFLARE_API_BASE (PROHIBIDA en producción; solo con TOLATINO_ENTORNO=pruebas y local: origenDePruebas) cambia SOLO el origen. */
export const LOTE_CF = 100;
export const TOPE_INTENTOS = 8;
export const PEDIDOS_POR_VUELTA = 10;
const PRIMER_INTENTO_S = 120;
const TANDA = 500;
export type MotivoBorde = "cuenta" | "ocultar" | "privada" | "huerfana" | "variante";
const API_CF = () => origenDePruebas(process.env.CLOUDFLARE_API_BASE)?.origin ?? "https://api.cloudflare.com";
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
// Lo único que el borde guarda de las fotos: lo público de n/ (la maestra y sus variantes). Lo privado (privado/…) nunca se sirve por /medios/.
const PUBLICA = new RegExp(`^n/${UUID}\\.(?:jpg|w[0-9]{1,5}\\.webp)$`);

/* La dirección pública (/medios/<llave>) de cada llave del almacén que el borde pudo guardar; las demás (privadas, otras carpetas) no. Sin repetir. */
export function rutasDelBorde(claves: (string | null | undefined)[]): string[] {
  return [...new Set(claves.filter((k): k is string => typeof k === "string" && PUBLICA.test(k)).map((k) => `/medios/${k}`))];
}

/* Los servidores por los que se sirve una foto: el de TOLATINO_URL y, si es un dominio raíz (dos etiquetas: tolatino.com), también www. */
export function servidoresDelBorde(url = process.env.TOLATINO_URL): string[] {
  let u: URL;
  try { u = new URL(String(url ?? "")); } catch { return []; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return [];
  const out = [u.origin];
  const h = u.hostname;
  if (!/^[\d.]+$/.test(h) && h !== "localhost" && h.split(".").length === 2) out.push(`${u.protocol}//www.${u.host}`);
  return out;
}

/* Anota las direcciones ANTES de borrar el archivo (nunca lanza por una llave privada: la deja fuera). Devuelve las filas (para purgarBordeYa).
   Una dirección ya pendiente se reusa (su próximo intento se corre a después de este borrado). Si la base no responde, LANZA: quien llama no borra. */
export async function encolarBorde(claves: (string | null | undefined)[], motivo: MotivoBorde): Promise<string[]> {
  const rutas = rutasDelBorde(claves);
  if (!rutas.length) return [];
  return (await db().query<{ id: string }>(
    `insert into edge_purges (path, reason, next_at) select r, $2, now() + make_interval(secs => $3::int) from unnest($1::text[]) r
     on conflict (path) where state = 'pendiente' do update set next_at = greatest(edge_purges.next_at, excluded.next_at)
     returning id::text`, [rutas, motivo, PRIMER_INTENTO_S])).rows.map((r) => r.id);
}

/* DESPUÉS de borrar: pedirle ya a Cloudflare que suelte esas direcciones. No espera ni lanza (lo que no salga, lo reintenta el barrido). Lo que llega en el
   mismo medio segundo va junto (la purga de una cuenta saca cientos de fotos seguidas: un pedido de 100 direcciones, no uno por foto, y sin pasar del
   límite de la cuenta). El estado vive en globalThis (Next carga el módulo una vez por capa). */
const JUNTAR_MS = 500;
const GB = globalThis as typeof globalThis & { __tlBordeYa?: { ids: Set<string>; t: ReturnType<typeof setTimeout> | null } };
const YA = (GB.__tlBordeYa ??= { ids: new Set(), t: null });
export function purgarBordeYa(ids: string[]): void {
  if (!ids.length) return;
  for (const i of ids) YA.ids.add(i);
  if (YA.t) return;
  YA.t = setTimeout(() => {
    const L = [...YA.ids];
    YA.ids.clear(); YA.t = null;
    void purgarBorde({ ids: L }).catch(() => undefined);
  }, JUNTAR_MS);
}

type Llaves = { token: string; zona: string };
async function llavesCf(): Promise<Llaves | null> {
  const [token, zona] = await Promise.all([llave("CLOUDFLARE_PURGA_TOKEN"), llave("CLOUDFLARE_ZONA_ID")]);
  if (!token || !zona || !/^[0-9a-f]{32}$/.test(zona)) return null;
  return { token, zona };
}

type Respuesta = { ok: true } | { ok: false; limite: boolean; error: string };
/* Un pedido de purga por URL. Nunca devuelve ni anota el token: solo el estado HTTP y el primer código de error de Cloudflare. */
async function pedirPurga(k: Llaves, urls: string[]): Promise<Respuesta> {
  try {
    const r = await fetch(`${API_CF()}/client/v4/zones/${k.zona}/purge_cache`, {
      method: "POST", headers: { authorization: `Bearer ${k.token}`, "content-type": "application/json" }, body: JSON.stringify({ files: urls }),
      signal: AbortSignal.timeout(15_000), cache: "no-store",
    });
    const j = (await r.json().catch(() => null)) as { success?: boolean; errors?: { code?: number }[] } | null;
    if (r.ok && j?.success === true) return { ok: true };
    const codigo = Number(j?.errors?.[0]?.code);
    return { ok: false, limite: r.status === 429, error: `http_${r.status}${Number.isFinite(codigo) && codigo > 0 ? `:${codigo}` : ""}` };
  } catch { return { ok: false, limite: false, error: "sin_conexion" }; }
}

/* «Probar» (Integraciones › Proveedores › Cloudflare): el token y la zona juntos, con una purga de una dirección que nunca existe (purgar lo que no está
   es inocuo; es la única llamada que demuestra que ESE token puede purgar ESA zona: un token de solo «Cache Purge» no lee la zona). */
export async function probarCloudflare(): Promise<{ ok: boolean; resultado: string }> {
  const k = await llavesCf();
  if (!k) return { ok: false, resultado: "falta_par_cf" };
  const s = servidoresDelBorde()[0];
  if (!s) return { ok: false, resultado: "sin_servidor" };
  const r = await pedirPurga(k, [`${s}/medios/n/00000000-0000-4000-8000-000000000000.jpg`]);
  if (r.ok) return { ok: true, resultado: "sirve" };
  return { ok: false, resultado: r.error === "sin_conexion" ? "sin_conexion" : /^http_401\b|^http_403:10000$/.test(r.error) ? "rechazada" : /^http_403\b/.test(r.error) ? "sin_permiso" : /^http_404\b/.test(r.error) ? "zona_no_existe" : r.error.replace(/:.*/, "") };
}

export type VueltaBorde = { sinLlave: boolean; hechas: number; fallidas: number; agotadas: number; limite: boolean; pedidos: number };
/* Una vuelta: toma las pendientes que tocan (o `ids`, las recién anotadas: sin mirar su hora) bajo su candado (skip locked: el barrido y una purga en el
   acto no se pisan), las pide en lotes y anota cada lote. Sin llaves, no toma nada. */
export async function purgarBorde(o: { ids?: string[] } = {}): Promise<VueltaBorde> {
  const out: VueltaBorde = { sinLlave: false, hechas: 0, fallidas: 0, agotadas: 0, limite: false, pedidos: 0 };
  const k = await llavesCf(), S = servidoresDelBorde();
  if (!k || !S.length) { out.sinLlave = true; return out; }
  const porPedido = Math.max(1, Math.floor(LOTE_CF / S.length));
  const filas = (await db().query<{ id: string; path: string }>(
    `update edge_purges e set next_at = now() + interval '2 minutes'
       from (select id from edge_purges where state = 'pendiente' and ($1::bigint[] is null and next_at <= now() or id = any($1::bigint[]))
              order by next_at, id limit $2::int for update skip locked) t
      where e.id = t.id returning e.id::text, e.path`, [o.ids ?? null, Math.min(TANDA, porPedido * PEDIDOS_POR_VUELTA)])).rows;
  for (let i = 0; i < filas.length; i += porPedido) {
    const lote = filas.slice(i, i + porPedido), ids = lote.map((f) => f.id);
    if (out.limite) {
      await db().query(`update edge_purges set next_at = now() + interval '1 minute' where id = any($1::bigint[]) and state = 'pendiente'`, [ids]);
      continue;
    }
    const r = await pedirPurga(k, lote.flatMap((f) => S.map((s) => `${s}${f.path}`)));
    out.pedidos++;
    if (r.ok) {
      out.hechas += (await db().query(`update edge_purges set state = 'hecha', done_at = now(), attempts = attempts + 1, hosts = $2::text[], last_error = null
                                       where id = any($1::bigint[]) and state = 'pendiente'`, [ids, S])).rowCount ?? 0;
    } else if (r.limite) {
      out.limite = true;
      await db().query(`update edge_purges set next_at = now() + interval '1 minute', last_error = $2 where id = any($1::bigint[]) and state = 'pendiente'`, [ids, r.error]);
    } else {
      const x = (await db().query<{ state: string }>(
        `update edge_purges set attempts = attempts + 1, last_error = $2, next_at = now() + make_interval(mins => least(60, power(2, attempts + 1)::int)),
                state = case when attempts + 1 >= $3::int then 'agotada' else 'pendiente' end
          where id = any($1::bigint[]) and state = 'pendiente' returning state`, [ids, r.error, TOPE_INTENTOS])).rows;
      out.fallidas += x.length; out.agotadas += x.filter((y) => y.state === "agotada").length;
    }
  }
  return out;
}

const cuantas = (n: number) => ({ es: n === 1 ? "1 dirección de una foto" : `${n} direcciones de fotos`, en: n === 1 ? "1 photo address" : `${n} photo addresses` });
/* El aviso a los Admins: una vez por tanda de agotadas sin avisar (borde_sin_purgar, con cuántas y el enlace a Sistema › Salud). alert_at solo si quedó a
   TODOS los Admins activos; si no, lanza (la tarea sale fallida) y la vuelta siguiente lo reintenta sin repetirlo a quien ya lo tiene (unaVez). */
export async function avisarAgotadas(): Promise<number> {
  const A = (await db().query<{ id: string }>(`select id::text from edge_purges where state = 'agotada' and alert_at is null order by edge_purges.id limit 1000`)).rows.map((r) => r.id);
  if (!A.length) return 0;
  const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows;
  if (!equipo.length) throw new Error("borde_sin_purgar: no hay ningún Admin activo a quien avisar; se reintenta en la vuelta siguiente");
  const { avisar } = await import("./avisos");
  const ultima = A[A.length - 1]!;
  let malos = 0;
  for (const u of equipo) if ((await avisar(u.id, "borde_sin_purgar", { fotos: cuantas(A.length) }, { href: "/admin/sistema/salud", ref: ["edge_purge", ultima], unaVez: `borde_sin_purgar:${ultima}` })) === false) malos++;
  if (malos) throw new Error(`borde_sin_purgar: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);
  await db().query(`update edge_purges set alert_at = now() where id = any($1::bigint[]) and alert_at is null`, [A]);
  return A.length;
}

/* La tarea del barrido (cada minuto): la vuelta y, después, el aviso de las agotadas. Sin llaves no falla: la cola espera (Sistema › Salud lo dice). */
export async function barrerBorde(): Promise<VueltaBorde & { avisadas: number }> {
  const v = await purgarBorde();
  return { ...v, avisadas: await avisarAgotadas() };
}

/* Sistema › Salud: cuántas esperan (y desde cuándo la más vieja), cuántas se agotaron, cuántas salieron en 24 h, el último error y si hay llaves. Solo
   cifras y rutas de fotos (un uuid): nunca una persona. Cada cifra por su índice parcial. */
export type BordeAdmin = { conLlave: boolean; servidores: string[]; pendientes: number; masVieja: string | null; agotadas: number; agotadasSinAviso: number; hechas24h: number; ultimaHecha: string | null; ultimoError: string | null };
export async function bordeAdmin(): Promise<BordeAdmin> {
  const ISO = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
  const [p, a, h, k] = await Promise.all([
    db().query<{ n: number; vieja: string | null; err: string | null }>(
      `select count(*)::int as n, ${ISO("min(created_at)")} as vieja, (select last_error from edge_purges where state = 'pendiente' and last_error is not null order by next_at desc, id desc limit 1) as err
         from edge_purges where state = 'pendiente'`),
    db().query<{ n: number; sin: number }>(`select count(*)::int as n, count(*) filter (where alert_at is null)::int as sin from edge_purges where state = 'agotada'`),
    db().query<{ n: number; ultima: string | null }>(`select count(*) filter (where done_at > now() - interval '24 hours')::int as n, ${ISO("max(done_at)")} as ultima from edge_purges where state = 'hecha' and done_at > now() - interval '30 days'`),
    llavesCf(),
  ]);
  return {
    conLlave: !!k, servidores: servidoresDelBorde(), pendientes: p.rows[0]?.n ?? 0, masVieja: p.rows[0]?.vieja ?? null, ultimoError: p.rows[0]?.err ?? null,
    agotadas: a.rows[0]?.n ?? 0, agotadasSinAviso: a.rows[0]?.sin ?? 0, hechas24h: h.rows[0]?.n ?? 0, ultimaHecha: h.rows[0]?.ultima ?? null,
  };
}
