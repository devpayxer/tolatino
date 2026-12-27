import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { Fallos } from "./barrido-uno";
import { encolarBorde, purgarBordeYa } from "./borde";
import { db, tx } from "./db";
import { borrarObjeto, copiarObjeto, infoObjeto, listarObjetos, mediosListos, ORIGINAL_VIDEO, shaObjeto } from "./medios";

/* Seguridad · S-47 · Los archivos del video de presentación. La regla: un video está en su dirección pública (v/) mientras se ve en la página; su original (el
   MP4 procesado y su portada, siempre juntos) vive en privado/v/ y no lo borra nadie. Subir escribe solo el original; lo público es una copia que se pone y se
   quita aquí, y en ningún otro sitio:
   - conciliarVideo(id): si alguna fila con esa dirección se ve (video_se_ve, 1128) → copia dentro del almacén, comprobada (tamaño y ETag, o sha por partes), y
     recién entonces publico_at: la página nunca apunta a un archivo que no está. Si ninguna se ve → sale de v/ y del borde, siempre: lo que haya se guarda
     antes en privado/v/ (si el original no es ese, aparte, con su huella en el nombre). Nada se pierde y nada se queda a la vista.
   - El aprobado de antes sale cuando el nuevo ya está puesto.
   - Lo que no tiene original todavía (los de antes, y lo que suba la app anterior durante un despliegue) se copia sin dejar de mostrarse.
   - barrerVideos: la diferencia entre lo que debe verse y lo que está (videos_por_conciliar), y la revisión del almacén: lo que no tiene fila no se borra.
   Quien cambia algo (aprobar, quitar, ocultar, el estado del negocio, el plan) llama a conciliar justo después; si algo falla, lo termina el barrido.
   Un cambio a la vez por video: candado de su uuid → sus filas por id. Quien lo encuentra tomado no espera: «cambio».
   Guardián videoEnSuSitio; al revés alrevesVideoOculto; prueba video-oculto. */
const S = { sistema: "barrido" } as const;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const DE_URL = new RegExp(`^/medios/v/(${UUID})\\.mp4$`), DE_CLAVE = new RegExp(`^(?:privado/)?v/(${UUID})\\.(mp4|jpg)$`);
const TIPO = { mp4: "video/mp4", jpg: "image/jpeg" } as const, EXTS = ["mp4", "jpg"] as const;
export type ExtVideo = keyof typeof TIPO;
export const claveOriginal = (uuid: string, ext: ExtVideo) => `${ORIGINAL_VIDEO}${uuid}.${ext}`;
const clavePublica = (uuid: string, ext: ExtVideo) => `v/${uuid}.${ext}`;
export const uuidDeVideo = (url: string) => DE_URL.exec(url)?.[1] ?? null;

type Info = { bytes: number; etag: string | null } | null;
/* La copia vale si es la misma: tamaño y ETag; si el almacén les puso ETag distintos, el sha de las dos, leídas por partes. */
async function misma(a: string, b: string, ia: Info, ib: Info): Promise<boolean> {
  if (!ia || !ib || ia.bytes <= 0 || ia.bytes !== ib.bytes) return false;
  if (ia.etag && ia.etag === ib.etag) return true;
  const [x, y] = [await shaObjeto(a), await shaObjeto(b)];
  return !!x && x === y;
}
/* Copia `de` en `a` si no está ya igual, y dice si quedó igual. */
async function copiar(de: string, a: string, tipo: string): Promise<boolean> {
  const i = await infoObjeto(de);
  if (!i?.bytes) return false;
  if (await misma(de, a, i, await infoObjeto(a))) return true;
  await copiarObjeto(de, a, tipo);
  return misma(de, a, i, await infoObjeto(a));
}

export type VideoConciliado = "puesto" | "sacado" | "en_su_sitio" | "cambio" | "sin_copia" | "no_esta";
type Fila = { id: string; business_id: string; se: boolean; publico: boolean; copia: boolean; privado: boolean; huellas: boolean; cerrado: boolean; mp4: string | null; jpg: string | null };
const FILAS = `select v.id::text, v.business_id, video_se_ve(v.id) as se, v.publico_at is not null as publico, v.copia_publica_at is not null as copia,
                      v.privado_at is not null as privado, v.sha_mp4 is not null and v.sha_portada is not null as huellas,
                      v.status in ('rechazado', 'quitado', 'reemplazado') as cerrado, v.sha_mp4 as mp4, v.sha_portada as jpg from business_videos v where v.url = $1 order by v.id`;

/* El original en su sitio privado, con sus huellas. Una fila sin privado_at tiene sus archivos en v/. Lo que hay en privado/v/ nunca se escribe encima. */
async function asegurarOriginal(uuid: string, url: string, F: Fila[]): Promise<"listo" | "sin_copia" | "no_esta"> {
  if (F.every((f) => f.privado && f.huellas)) return "listo";
  let faltan = 0;
  for (const e of EXTS) {
    const priv = claveOriginal(uuid, e), pub = clavePublica(uuid, e);
    if ((await infoObjeto(priv))?.bytes) { const p = await infoObjeto(pub); if (p && !(await misma(priv, pub, await infoObjeto(priv), p))) return "sin_copia"; continue; }
    if (!(await infoObjeto(pub))?.bytes) { faltan++; continue; }
    if (!(await copiar(pub, priv, TIPO[e]))) return "sin_copia";
  }
  if (faltan) return faltan === EXTS.length ? "no_esta" : "sin_copia";
  const [mp4, jpg] = [await shaObjeto(claveOriginal(uuid, "mp4")), await shaObjeto(claveOriginal(uuid, "jpg"))];
  if (!mp4 || !jpg) return "sin_copia";
  await db().query(`update business_videos set copia_publica_at = case when privado_at is null then coalesce(copia_publica_at, created_at) else copia_publica_at end,
                           privado_at = coalesce(privado_at, now()), sha_mp4 = coalesce(sha_mp4, $2), sha_portada = coalesce(sha_portada, $3) where url = $1`, [url, mp4, jpg]);
  return "listo";
}

/* Las filas de una dirección dejan de estar puestas. Un aprobado que sale teniendo otro por publicar queda reemplazado. */
const SACAR = `update business_videos v set publico_at = null, copia_publica_at = null,
         status = case when x.otro then 'reemplazado' else v.status end, ended_at = case when x.otro then now() else v.ended_at end
    from (select a.id, a.status = 'aprobado' and a.publico_at is not null and exists (select 1 from business_videos n where n.business_id = a.business_id and n.id <> a.id and n.status = 'aprobado') as otro
            from business_videos a where a.url = $1) x where v.id = x.id`;

/* Nada de esta dirección se ve: cada archivo queda guardado en privado/v/ antes de salir. false: no se pudo comprobar, y no se toca nada. */
async function guardarAntesDeSacar(uuid: string, e: ExtVideo, huella: string | null): Promise<boolean> {
  const priv = claveOriginal(uuid, e), pub = clavePublica(uuid, e), p = await infoObjeto(pub), o = await infoObjeto(priv);
  if (!p?.bytes) return true; // no hay nada que sacar
  if (!o?.bytes) return copiar(pub, priv, TIPO[e]);
  if ((await misma(priv, pub, o, p)) || (!!huella && (await shaObjeto(priv)) === huella)) return true;
  // El original es otro: el que estaba a la vista se guarda al lado. No tiene fila: la revisión del almacén lo da por «sin explicar» y avisa.
  const x = await shaObjeto(pub);
  return !!x && copiar(pub, `${ORIGINAL_VIDEO}${uuid}.${x.slice(0, 16)}.${e}`, TIPO[e]);
}

async function unaVuelta(id: string): Promise<{ r: VideoConciliado; tambien: string[] }> {
  const nada = (r: VideoConciliado) => ({ r, tambien: [] as string[] });
  const url = (await db().query<{ url: string }>(`select url from business_videos where id = $1::bigint`, [id])).rows[0]?.url, uuid = url ? uuidDeVideo(url) : null;
  if (!url || !uuid || !mediosListos()) return nada("no_esta");
  const cv = clavePublica(uuid, "mp4"), cp = clavePublica(uuid, "jpg");
  return tx(async (c) => {
    if (!(await c.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok`, [`video:${uuid}`])).rows[0]?.ok) return nada("cambio");
    let F = (await c.query<Fila>(FILAS, [url])).rows;
    const o = await asegurarOriginal(uuid, url, F);
    F = (await c.query<Fila>(FILAS, [url])).rows;
    if (o === "no_esta") await c.query(SACAR, [url]); // no hay nada que mostrar ni que sacar
    // Uno que ya terminó y no tiene sus dos archivos no los va a tener: no se vuelve a mirar (si aparece algo en v/, lo encuentra la revisión del almacén).
    const sinRemedio = async () => { if (o === "listo" || !F.every((f) => f.cerrado)) return false; await c.query(`update business_videos set sin_original_at = coalesce(sin_original_at, now()), conciliar_fallos = 0 where url = $1 and privado_at is null`, [url]); return true; };
    if (o === "no_esta" || (o === "sin_copia" && F.some((f) => f.se))) return nada((await sinRemedio()) ? "en_su_sitio" : o);
    if (F.some((f) => f.se)) {
      const [m, p] = [await infoObjeto(cv), await infoObjeto(cp)];
      if (m && p && F.every((f) => !f.se || f.publico)) {
        // Otra fila con la misma dirección que ya no se ve: el archivo se queda por la que sí; ella deja de estar puesta.
        if (F.some((f) => !f.se && (f.publico || f.copia))) await c.query(`update business_videos set publico_at = null, copia_publica_at = null where url = $1 and not video_se_ve(id) and (publico_at is not null or copia_publica_at is not null)`, [url]);
        return nada("en_su_sitio");
      }
      // Anotado (y guardado) antes de copiar: si esto se corta, el barrido sabe que puede haber una copia en v/.
      await db().query(`update business_videos set copia_publica_at = now() where url = $1 and copia_publica_at is null`, [url]);
      const borde = await encolarBorde([cv, cp], "ocultar"); // el borde pudo guardar el 404 de cuando no estaba
      if (!(await copiar(claveOriginal(uuid, "jpg"), cp, TIPO.jpg)) || !(await copiar(claveOriginal(uuid, "mp4"), cv, TIPO.mp4))) return nada("sin_copia");
      // Con las filas tomadas se vuelve a mirar: lo que cambió mientras se copiaba manda.
      const R = await tomarFilas(c, url);
      if (R.some((f) => f.se)) {
        const tambien: string[] = [];
        for (const f of R.filter((x) => x.se && !x.publico)) {
          // El que estaba puesto sale ahora que este ya tiene su copia; sus archivos, en su propia vuelta.
          tambien.push(...(await c.query<{ id: string }>(`update business_videos set status = 'reemplazado', ended_at = now() where business_id = $1 and status = 'aprobado' and publico_at is not null and id <> $2::bigint returning id::text`, [f.business_id, f.id])).rows.map((x) => x.id));
          await c.query(`update business_videos set publico_at = now(), conciliar_fallos = 0, conciliar_desde = now() where id = $1::bigint`, [f.id]);
        }
        purgarBordeYa(borde);
        return { r: "puesto" as const, tambien };
      }
      F = R;
    } else {
      F = await tomarFilas(c, url);
      if (F.some((f) => f.se)) return nada("cambio");
      if (F.every((f) => !f.publico && !f.copia)) return nada(o === "listo" || (await sinRemedio()) ? "en_su_sitio" : "sin_copia");
    }
    // Ninguna se ve: sale. Antes, cada archivo queda guardado en lo privado.
    for (const e of EXTS) if (!(await guardarAntesDeSacar(uuid, e, F[0]?.[e] ?? null))) return nada("sin_copia");
    const borde = await encolarBorde([cv, cp], "ocultar");
    await borrarObjeto(cv);
    await borrarObjeto(cp);
    purgarBordeYa(borde);
    await c.query(`update business_videos set conciliar_fallos = 0, conciliar_desde = now() where url = $1`, [url]);
    await c.query(SACAR, [url]);
    return nada("sacado");
  });
}
/* Las filas de esa dirección y los aprobados de sus negocios, tomados por id; devuelve las de esa dirección, como están ahora. */
async function tomarFilas(c: PoolClient, url: string): Promise<Fila[]> {
  await c.query(`select id from business_videos where url = $1 or (status = 'aprobado' and business_id in (select business_id from business_videos where url = $1)) order by id for update`, [url]);
  return (await c.query<Fila>(FILAS, [url])).rows;
}

export async function conciliarVideo(id: string, o: { intentos?: number } = {}): Promise<VideoConciliado> {
  for (let i = o.intentos ?? 4; ; i--) {
    const { r, tambien } = await unaVuelta(id);
    for (const x of tambien) await conciliarVideo(x).catch((e) => console.error(`[videos] ${x}: lo retoma el barrido: ${String((e as Error)?.message ?? e).slice(0, 160)}`));
    if (r !== "cambio" || i <= 1) return r;
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
/* Después de guardar un cambio: nunca lanza (lo que falle, lo termina el barrido). */
export async function conciliarYa(...ids: string[]): Promise<VideoConciliado | null> {
  let r: VideoConciliado | null = null;
  for (const id of ids) r = await conciliarVideo(id).catch((e) => { console.error(`[videos] ${id}: lo retoma el barrido: ${String((e as Error)?.message ?? e).slice(0, 160)}`); return null; });
  return r;
}
/* Cambió el estado o el plan de un negocio: sus videos puestos y sus aprobados. */
export async function conciliarNegocio(negocio: string): Promise<void> {
  const L = (await db().query<{ id: string }>(`select id::text from business_videos where business_id = $1 and (status = 'aprobado' or publico_at is not null or copia_publica_at is not null) order by business_videos.id`, [negocio]).catch(() => ({ rows: [] as { id: string }[] }))).rows;
  await conciliarYa(...L.map((x) => x.id));
}
/* El plan cambia dentro de la transacción de quien cobra: se mira un momento después, sin hacer esperar a nadie. */
export function conciliarPronto(negocio: string): void {
  setTimeout(() => { void conciliarNegocio(negocio); }, 2000).unref?.();
}

/* ── El barrido ── */
const TANDA = 25, PRESUPUESTO_MS = 20_000, PASADA_CADA_MIN = 60, MARGEN_MS = 60 * 60_000;
export type ResVideos = { vistos: number; puestos: number; sacados: number; sinExplicar: number };
export async function barrerVideos(o: { presupuestoMs?: number; ahora?: number } = {}): Promise<ResVideos> {
  const out: ResVideos = { vistos: 0, puestos: 0, sacados: 0, sinExplicar: 0 };
  if (!mediosListos()) return out;
  const t0 = Date.now(), tope = o.presupuestoMs ?? PRESUPUESTO_MS, B = new Fallos("videos"), vistos = new Set<string>();
  while (Date.now() - t0 < tope) {
    const L = (await db().query<{ id: string }>(`select id::text from videos_por_conciliar($1::int)`, [TANDA])).rows.map((x) => x.id).filter((x) => !vistos.has(x));
    if (!L.length) break;
    for (const id of L) {
      if (Date.now() - t0 >= tope) break;
      vistos.add(id);
      const r = await B.uno(id, async () => {
        const x = await conciliarVideo(id, { intentos: 1 });
        if (x === "sin_copia") throw new Error("su original no está entero: no se movió nada");
        return x;
      });
      // Lo que no se pudo (o no tiene archivos) se mira más tarde, cada vez más espaciado, hasta una hora: nunca se deja de intentar.
      if (r === undefined || r === "no_esta") await db().query(`update business_videos set conciliar_fallos = conciliar_fallos + 1, conciliar_desde = now() + least(60, power(2, least(conciliar_fallos, 6))::int) * interval '1 minute' where id = $1::bigint`, [id]);
      else if (r === "puesto") out.puestos++;
      else if (r === "sacado") out.sacados++;
      out.vistos++;
    }
  }
  if (Date.now() - t0 < tope) await B.uno("almacen", async () => { out.sinExplicar = await revisarAlmacen(t0 + tope, o.ahora ?? Date.now()); });
  await B.uno("aviso", () => avisarSinExplicar());
  B.fin();
  return out;
}

/* Cada archivo de v/ y de privado/v/ con su fila, por tandas y con su cursor (como mucho una pasada por hora). Uno de v/ cuya fila no se ve sale por
   conciliarVideo; uno sin fila no se borra: queda «sin explicar» y se avisa. Los recién escritos (una hora) no se miran: pueden estar a mitad de una subida. */
const PREFIJOS = ["v/", ORIGINAL_VIDEO] as const;
type Pasada = { id: string; prefijo: string; despues: string | null };
async function revisarAlmacen(hasta: number, ahora: number): Promise<number> {
  const abierta = async () => (await qAcceso<Pasada>(S, `select id::text, prefijo, despues from video_pasadas where termino_at is null`)).rows[0];
  let p = await abierta(), n = 0;
  if (!p) {
    await qAcceso(S, `insert into video_pasadas (prefijo) select $1 where not exists (select 1 from video_pasadas where empezo_at > now() - make_interval(mins => $2::int)) on conflict ((true)) where termino_at is null do nothing`, [PREFIJOS[0], PASADA_CADA_MIN]);
    p = await abierta();
  }
  while (p && Date.now() < hasta) {
    const L = await listarObjetos({ prefijo: p.prefijo, despuesDe: p.despues, max: 500 }), viejos = L.objetos.filter((x) => ahora - x.fecha.getTime() >= MARGEN_MS);
    const urlDe = (k: string) => { const m = DE_CLAVE.exec(k); return m ? `/medios/v/${m[1]}.mp4` : null; };
    const filas = new Map((await db().query<{ url: string; id: string; se: boolean }>(`select v.url, min(v.id)::text as id, bool_or(video_se_ve(v.id)) as se from business_videos v where v.url = any ($1::text[]) group by v.url`,
      [[...new Set(viejos.map((x) => urlDe(x.clave)).filter(Boolean))]])).rows.map((x) => [x.url, x]));
    // Lo que se conserva por protección de menores tiene su fila en media (lib/retencion-video.ts): está explicado.
    const suyos = new Set((await db().query<{ url: string }>(`select url from media where owner_kind = 'video' and url = any ($1::text[])`, [[...new Set(viejos.flatMap((x) => [x.clave, urlDe(x.clave)]).filter(Boolean))]])).rows.map((x) => x.url));
    const sin: { k: string; b: number }[] = [], con: string[] = [];
    for (const x of viejos) {
      const f = filas.get(urlDe(x.clave) ?? "");
      if (!f && (suyos.has(x.clave) || suyos.has(urlDe(x.clave) ?? ""))) { con.push(x.clave); continue; }
      if (!f) { sin.push({ k: x.clave, b: x.bytes }); continue; }
      con.push(x.clave);
      if (p.prefijo === "v/" && !f.se) {
        await db().query(`update business_videos set copia_publica_at = now() where url = $1 and copia_publica_at is null`, [f.url]);
        await conciliarYa(f.id);
      }
    }
    if (sin.length) await qAcceso(S, `insert into video_sin_explicar (clave, bytes, pasada_id) select k, b, $1 from unnest ($2::text[], $3::bigint[]) x (k, b)
      on conflict (clave) do update set bytes = excluded.bytes, pasada_id = excluded.pasada_id, resuelto_at = null`, [p.id, sin.map((x) => x.k), sin.map((x) => x.b)]);
    if (con.length) await qAcceso(S, `update video_sin_explicar set resuelto_at = now() where clave = any ($1::text[]) and resuelto_at is null`, [con]);
    n += sin.length;
    const acabo = !L.truncada || !L.objetos.length, sig: string | null = acabo ? PREFIJOS[PREFIJOS.indexOf(p.prefijo as (typeof PREFIJOS)[number]) + 1] ?? null : p.prefijo;
    const despues: string | null = acabo ? null : L.objetos[L.objetos.length - 1]!.clave;
    await qAcceso(S, `update video_pasadas set prefijo = $2, despues = $3, vistos = vistos + $4::int, sin_explicar = sin_explicar + $5::int, termino_at = case when $6 then now() end where id = $1::bigint and termino_at is null`,
      [p.id, sig ?? p.prefijo, despues, L.objetos.length, sin.length, sig === null]);
    if (sig === null) { // lo que esta pasada entera no volvió a ver ya no está
      await qAcceso(S, `update video_sin_explicar set resuelto_at = now() where resuelto_at is null and pasada_id < $1::bigint`, [p.id]);
      break;
    }
    p = { id: p.id, prefijo: sig, despues };
  }
  return n;
}
const cuantos = (n: number) => ({ es: n === 1 ? "1 archivo de video" : `${n} archivos de video`, en: n === 1 ? "1 video file" : `${n} video files` });
/* Una vez por archivo sin explicar nuevo (el más reciente da la llave), a los Admins. */
async function avisarSinExplicar(): Promise<void> {
  const P = (await qAcceso<{ id: string; n: number }>(S, `select id::text, sin_explicar as n from video_pasadas where termino_at is not null and sin_explicar > 0 and aviso_at is null order by video_pasadas.id desc limit 1`)).rows[0];
  if (!P) return;
  const nuevos = (await qAcceso<{ k: string }>(S, `select clave as k from video_sin_explicar where resuelto_at is null order by visto_at desc, clave limit 1`)).rows[0]?.k;
  if (nuevos) {
    const equipo = (await db().query<{ id: string }>(`select user_id::text as id from staff_members where role = 'admin' and status = 'active' order by user_id`)).rows;
    if (!equipo.length) throw new Error("almacen_sin_explicar: no hay ningún Admin activo a quien avisar; se reintenta en la vuelta siguiente");
    const { avisar } = await import("./avisos");
    let malos = 0;
    for (const u of equipo) if ((await avisar(u.id, "almacen_sin_explicar", { archivos: cuantos(P.n) }, { href: "/admin/sistema/salud", ref: ["video_pasada", P.id], unaVez: `video_sin_explicar:${nuevos}` })) === false) malos++;
    if (malos) throw new Error(`almacen_sin_explicar: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);
  }
  await qAcceso(S, `update video_pasadas set aviso_at = now() where aviso_at is null and termino_at is not null and id <= $1::bigint`, [P.id]);
}

/* Sistema › Salud: cuántos archivos de video siguen sin explicar y cuántos videos esperan ponerse o salir. */
export type VideosAdmin = { sinExplicar: number; pendientes: number };
export async function videosAdmin(): Promise<VideosAdmin> {
  const [a, b] = [await qAcceso<{ n: number }>(S, `select count(*)::int as n from video_sin_explicar where resuelto_at is null`),
    await db().query<{ n: number }>(`select count(*)::int as n from business_videos where conciliar_fallos > 0 and ((privado_at is null and sin_original_at is null) or (status = 'aprobado' and publico_at is null) or copia_publica_at is not null)`)];
  return { sinExplicar: a.rows[0]?.n ?? 0, pendientes: b.rows[0]?.n ?? 0 };
}

/* ── Quién ve un video que no es público ── (la ruta /api/medios/video/…)
   El dueño y su equipo con «Tu página»: el suyo, en revisión o aprobado (también con el negocio cerrado). El equipo de To'Latino, además, el que ocultó; lo decide la
   ruta con su permiso y su ciudad. Rechazado, quitado o reemplazado: nadie por aquí. */
export type VideoGuardado = { id: string; uuid: string; negocio: string; ciudad: string; subio: string; duenoLoVe: boolean };
export async function videoGuardado(id: string): Promise<VideoGuardado | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const v = (await db().query<{ url: string; negocio: string; ciudad: string; subio: string; status: string }>(
    `select v.url, v.business_id as negocio, b.city_id as ciudad, v.uploaded_by::text as subio, v.status from business_videos v join businesses b on b.id = v.business_id
      where v.id = $1::bigint and v.status in ('revision', 'aprobado', 'oculto')`, [id])).rows[0], uuid = v ? uuidDeVideo(v.url) : null;
  return v && uuid ? { id, uuid, negocio: v.negocio, ciudad: v.ciudad, subio: v.subio, duenoLoVe: v.status !== "oculto" } : null;
}
/* La dirección privada de un video para el panel y el equipo. */
export const verVideo = (id: string) => ({ src: `/api/medios/video/${id}/mp4`, poster: `/api/medios/video/${id}/jpg` });
/* La auditoría del equipo: un renglón por persona, video y hora, pida los trozos que pida. */
export async function anotarVista(actor: string, v: VideoGuardado): Promise<void> {
  const { auditar } = await import("./admin");
  await tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`video-vista:${actor}:${v.id}`]);
    const ya = (await c.query(`select 1 from audit_entries where actor_kind = 'staff' and actor_id = $1 and at > now() - interval '1 hour' and action = 'negocio.video.ver' and after->>'video' = $2 limit 1`, [actor, v.id])).rowCount;
    if (!ya) await auditar(c, { actor, action: "negocio.video.ver", targetKind: "business", targetId: v.negocio, city: v.ciudad, after: { video: v.id } });
  });
}
