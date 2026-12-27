import "server-only";
import type { Pool, PoolClient } from "pg";
import type { CosaD } from "./derechos-comun";

/* 24 dic (carril Confianza, pieza 2; 1227) · La marca de retención de un aviso de derechos de autor. Lo ocultado por un aviso solo vuelve por el cierre del
   aviso o por la contranotificación (lib/derechos-vuelta.ts). Todo lo que vuelve a mostrar algo pregunta aquí antes y lo dice; la base lo vuelve a exigir con sus
   disparadores (derechos_retencion). Guardián derechosDeAutor. */
type Q = Pool | PoolClient | Pick<PoolClient, "query">;
type BiD = { es: string; en: string };
export async function retenidoPor(c: Q, kind: string, id: string): Promise<string | null> {
  return ((await (c as PoolClient).query<{ n: string | null }>(`select derechos_retenido($1, $2) as n`, [kind, id])).rows[0]?.n) ?? null;
}
/* «Oculto por un aviso» y «oculto por otra causa» se distinguen por el motivo que guarda cada tabla (1227, derechos_oculto_por). */
export const SOLO_AVISO = "^Aviso de derechos de autor DA-[0-9]+$";
/* ¿Lo tiene oculto SOLO un aviso? Entonces quien quiera ocultarlo por otra causa puede: su motivo reemplaza al del aviso y, al soltarlo, sigue oculto. */
export async function soloPorAviso(c: Q, kind: CosaD, id: string): Promise<boolean> {
  return !!(await (c as PoolClient).query<{ v: boolean }>(`select derechos_retenido($1, $2) is not null and derechos_oculto_por($1, $2) = 'aviso' as v`, [kind, id])).rows[0]?.v;
}
/* Anota la otra causa de algo que ya ocultaba un aviso (quien oculta solo lo visible no encuentra qué cambiar). false: no lo oculta un aviso. */
export async function otraCausa(c: Q, kind: CosaD, id: string, motivo: string): Promise<boolean> {
  return !!(await (c as PoolClient).query<{ v: boolean }>(`select derechos_otra_causa($1, $2, $3) as v`, [kind, id, motivo])).rows[0]?.v;
}
/* El texto para el equipo, o null si nada lo retiene. Se llama al resolver a favor lo que lo tenía oculto: eso queda resuelto y sigue oculto solo por el aviso, así que vuelve cuando se suelte. */
export async function noVuelve(c: Q, kind: CosaD, id: string, E2: (a: string, b: string) => string): Promise<string | null> {
  const n = await retenidoPor(c, kind, id);
  if (n) await (c as PoolClient).query(`select derechos_queda_por_aviso($1, $2)`, [kind, id]);
  return n ? E2(`Lo oculta el aviso de derechos de autor ${n}: vuelve solo cuando ese aviso se levante o con la respuesta de quien lo publicó.`, `Copyright notice ${n} keeps it hidden: it comes back on its own only when that notice is lifted or with the answer of whoever posted it.`) : null;
}
/* 24 dic · Lo mismo, dicho al negocio en su panel: volver a encenderlo no lo muestra, así que no se le dice «listo». null si nada lo retiene. */
export const AVISO_PANEL = { es: "Está oculto por un aviso de derechos de autor. Contéstalo en Mi cuenta › Moderación.", en: "It’s hidden by a copyright notice. Answer it in My account › Moderation." };
export async function avisoPanel(c: Q, kind: CosaD, id: string): Promise<{ es: string; en: string } | null> {
  return (await retenidoPor(c, kind, id)) ? AVISO_PANEL : null;
}
/* 24 dic · Los candados de las cosas de un aviso. Quien suelta, retiene o acepta los toma TODOS de una vez, siempre en el mismo orden, después de los del aviso y
   sus renglones y ANTES de mirar o cambiar una marca: con dos avisos sobre lo mismo a la vez, el segundo ya ve lo que hizo el primero (antes cada uno veía la
   marca del otro, todavía sin confirmar, y ninguno volvía a mostrar). Se sueltan solos al terminar la transacción. */
export async function candadoCosas(c: PoolClient, L: readonly { kind: string; target_id: string | null }[]): Promise<void> {
  const K = [...new Set(L.filter((x) => x.kind !== "page" && x.target_id).map((x) => `derechos:${x.kind}:${x.target_id}`))].sort();
  if (K.length) await c.query(`select pg_advisory_xact_lock(hashtextextended(x.k, 0)) from unnest($1::text[]) with ordinality as x(k, n) order by x.n`, [K]);
}
/* 24 dic · LA regla de las copias: lo que oculta un aviso no se copia ni se vuelve a crear desde su fila. Toda vía que crea algo a partir de algo que ya existe
   (duplicar, repetir, usar una foto que ya estaba) pregunta aquí. `cosa`: el texto si el origen está retenido. `fotos`: las direcciones retenidas de las que se
   quieren usar; se mira la imagen, no la fila (la misma puede estar en la galería y en una novedad). `faltan`: el texto de una copia que salió sin ellas.
   Guardián derechosDeAutor. */
export async function noSeCopia(c: Q, x: { kind?: CosaD; id?: string | null; fotos?: readonly string[] }): Promise<{ cosa: BiD | null; fotos: string[]; faltan?: BiD }> {
  const cosa = x.kind && x.id && /^[0-9a-f-]{1,36}$/.test(x.id) ? await avisoPanel(c, x.kind, x.id) : null;
  const U = [...new Set(x.fotos ?? [])], ids = U.map((u) => /^\/medios\/n\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jpg$/.exec(u)?.[1]).filter((i): i is string => !!i);
  // Por el id de la dirección (llave primaria) o, si es una copia, por su índice propio (0250).
  const fotos = ids.length ? (await (c as PoolClient).query<{ url: string }>(`select distinct m.url from media m where m.url = any ($1::text[]) and (m.id = any ($2::uuid[]) or (m.url like '/medios/%' and strpos(m.url, m.id::text) = 0))
    and derechos_retenido('media', m.id::text) is not null`, [U, ids])).rows.map((r) => r.url) : [];
  const n = fotos.length;
  return { cosa, fotos, ...(n ? { faltan: { es: `No se copiaron: ${n}. ${AVISO_PANEL.es}`, en: `Not copied: ${n}. ${AVISO_PANEL.en}` } } : {}) };
}
/* Los avisos de siempre («Puedes apelar») se callan: ya sale el del aviso de derechos. */
/* Con el motivo de un aviso se callan siempre: si el «no procede» entró a mitad de la aceptación, la marca ya no está y nada queda oculto. */
export async function calla(kind: string, id: string, motivo: string): Promise<boolean> {
  if (new RegExp(SOLO_AVISO).test(motivo.trim())) return true;
  const { db } = await import("./db");
  return !!(await retenidoPor(db(), kind, id).catch(() => null));
}
export const RAZON = (numero: string) => `Aviso de derechos de autor ${numero}`;
