import "server-only";
import type { PoolClient } from "pg";
import { qAcceso, txAcceso } from "./acceso-db";
import { Fallos } from "./barrido-uno";
import { encolarBorde, purgarBordeYa } from "./borde";
import { db } from "./db";
import { candadoCopia, llaveRevision, sirveLoPublico, volverEnUso } from "./fotos-revision-copia";
import { anchoDeMaestra, clavesVariantes, leerSiHay } from "./fotos-variantes";
import { borrarObjeto, guardarObjeto, infoObjeto, leerObjeto, mediosListos } from "./medios";
import { candadoRetencion } from "./retencion-legal";

/* Seguridad · S-84 · Un archivo está en su dirección pública (n/) mientras algo visible lo usa. Quién lo usa y si se ve lo dice la base (1127,
   archivo_en_uso); aquí se hace lo que ella no puede:
   - conciliar(clave): «sobra» → su copia privada (privado/rev/<uuid>.jpg, la llave de siempre, SIN escribir rev_llave: nadie la rechazó) comprobada por tamaño
     y ETag, y recién entonces salen las variantes y la maestra, también del borde de Cloudflare. «en_uso» y no está → volverEnUso (prepararVuelta), con todos sus bloqueos:
     lo rechazado, retenido u oculto por la revisión no vuelve por aquí. Las variantes son las de todos los anchos posibles: con el ancho sin anotar se lee de la
     foto (anchoDeMaestra), y la clave por la que preguntó el barrido (`vista`) sale siempre. Sin maestra ni copia, lo que quede son variantes sin su
     original: salen, queda anotado en la auditoría (foto.sin_original) y la fila se cierra.
   - barrerArchivos: la cola archivos_por_conciliar (por dueño, por tandas, con su cursor; lo que sale va antes que lo que vuelve).
   - leerMovida: los bytes de una foto que ya no está en n/, para quien los necesita (conservar lo retenido, pasarla a su destino privado).
   - permisoArchivo: quién la sigue viendo cuando no es pública (la ruta /api/medios/fuera/…).
   Candados, en este orden: retención → filas (sin esperar) → copia (el de lib/fotos-revision-copia.ts). Si algo cambia a la vez, el disparador de quien
   cambió deja su fila en la cola y la vuelta siguiente lo pone donde va. Guardián loOcultoNoQuedaAbierto; al revés alrevesArchivoOculto; prueba archivo-oculto. */
const S = { sistema: "barrido" } as const;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const DE_CLAVE = new RegExp(`^n/(${UUID})\\.jpg$`), DE_URL = new RegExp(`^/medios/n/(${UUID})\\.jpg$`);
export const NOMBRE_PUBLICO = new RegExp(`^(${UUID})\\.(?:jpg|w[1-9][0-9]{0,4}\\.webp)$`);

export type Conciliada = "sale" | "ya_fuera" | "vuelve" | "en_su_sitio" | "no_vuelve" | "no_tocar" | "cambio" | "sin_copia";
type Fila = { id: string; url: string; status: string; rev_llave: string | null; purgada: boolean; w: number | null; var_widths: number[] | null };
const misma = (a: { bytes: number; etag: string | null } | null, b: { bytes: number; etag: string | null } | null) => !!a && !!b && a.bytes > 0 && a.bytes === b.bytes && !!a.etag && a.etag === b.etag;

export async function conciliar(clave: string, vista?: string): Promise<Conciliada> {
  const uuid = DE_CLAVE.exec(clave)?.[1], suya = vista !== undefined && NOMBRE_PUBLICO.exec(vista.replace(/^n\//, ""))?.[1] === uuid ? [vista] : [];
  if (!uuid || !mediosListos()) return "no_tocar";
  const url = `/medios/${clave}`;
  return txAcceso(S, async (c) => {
    await candadoRetencion(c, uuid);
    // Las filas de esa dirección: la de su nombre y sus copias (media_url_ajena_idx). Una que otro tiene tomada no se espera: «cambio», y se mira después.
    const todas = (await c.query<{ n: number }>(
      `select (select count(*)::int from media where id = $1::uuid) + (select count(*)::int from media where url = $2 and url like '/medios/%' and strpos(url, id::text) = 0) as n`, [uuid, url])).rows[0]?.n ?? 0;
    const a = (await c.query<Fila>(`select id::text, url, status, rev_llave, purged_at is not null as purgada, w, var_widths from media where id = $1::uuid for update skip locked`, [uuid])).rows;
    const b = (await c.query<Fila>(
      `select id::text, url, status, rev_llave, purged_at is not null as purgada, w, var_widths from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 order by media.id for update skip locked`, [url])).rows;
    if (a.length + b.length < todas) return "cambio";
    await candadoCopia(c, uuid);
    const uso = (await c.query<{ u: string }>(`select archivo_en_uso($1) as u`, [clave])).rows[0]?.u, vivas = [...a, ...b].filter((r) => !r.purgada && r.url === url);
    if (uso === "en_uso") {
      if ((await infoObjeto(clave))?.bytes) return "en_su_sitio";
      const f = vivas.find(sirveLoPublico) ?? vivas[0];
      if (!f) return "no_tocar";
      const v = await volverEnUso(c, { id: f.id, url });
      if (v !== "repuesta") return v === "lista" ? "en_su_sitio" : "no_vuelve";
      // Las variantes que falten las hace el barrido de variantes; el borde suelta lo que guardara de esa dirección.
      await c.query(`update media set var_widths = null, var_bytes = null, var_at = null where id = any ($1::uuid[])`, [vivas.map((r) => r.id)]);
      purgarBordeYa(await encolarBorde([clave, ...clavesVariantes(clave, f.w, f.var_widths)], "ocultar"));
      return "vuelve";
    }
    if (uso !== "sobra") return "no_tocar";
    const copia = llaveRevision(uuid);
    const m = await infoObjeto(clave);
    let k = await infoObjeto(copia);
    if (m?.bytes && !misma(m, k)) { await guardarObjeto(llaveRevision(uuid), await leerObjeto(clave), "image/jpeg"); k = await infoObjeto(copia); }
    // Nada sale sin su copia privada entera. Sin original en ningún lado (m y k nulos), solo quedan variantes: no hay qué copiar.
    if (m ? !misma(m, k) : k !== null && !k.bytes) return "sin_copia";
    const ancho = vivas.some((r) => r.w == null) ? await anchoDeMaestra(m ? clave : copia) : null;
    const vars = [...new Set([...vivas.flatMap((r) => clavesVariantes(clave, r.w ?? ancho, r.var_widths)), ...suya.filter((x) => x !== clave)])];
    if (!m) { const quedan = await Promise.all(vars.map((v) => infoObjeto(v))); if (!quedan.some(Boolean)) return "ya_fuera"; }
    const borde = await encolarBorde([clave, ...vars], "ocultar");
    for (const v of vars) await borrarObjeto(v);
    await borrarObjeto(clave);
    purgarBordeYa(borde);
    if (!m && !k) {
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, after) values ('system', null, 'foto.sin_original', 'media', $1, $2::jsonb)`, [uuid, JSON.stringify({ variantes: vars.length })]);
      return "ya_fuera";
    }
    return "sale";
  });
}

/* Los bytes de una foto pública que ya no está en su dirección: los de su copia privada, o null. */
export async function leerMovida(url: string): Promise<Buffer | null> {
  const u = DE_URL.exec(url.startsWith("n/") ? `/medios/${url}` : url)?.[1];
  return u ? leerSiHay(llaveRevision(u)) : null;
}

/* ── La cola ── */
const TANDA = 25, PRESUPUESTO_MS = 20_000;
type Tomada = { id: string; tipo: string; dueno: string; cursor: string | null; gen: number };
export type ResArchivos = { filas: number; vistos: number; salieron: number; volvieron: number; fallidos: number };
export async function barrerArchivos(o: { presupuestoMs?: number; tanda?: number } = {}): Promise<ResArchivos> {
  const out: ResArchivos = { filas: 0, vistos: 0, salieron: 0, volvieron: 0, fallidos: 0 };
  if (!mediosListos()) return out;
  const t0 = Date.now(), tope = o.presupuestoMs ?? PRESUPUESTO_MS, tanda = o.tanda ?? TANDA, B = new Fallos("archivos");
  while (Date.now() - t0 < tope) {
    // Tomada por 5 minutos: si el proceso se corta, otra vuelta la sigue desde su cursor. Lo que sale, primero.
    const t = (await qAcceso<Tomada>(S,
      `update archivos_por_conciliar set proxima = now() + interval '5 minutes' where id = (
         select q.id from archivos_por_conciliar q where q.estado = 'pendiente' and q.proxima <= now() order by q.sentido, q.proxima, q.id limit 1 for update skip locked)
       returning id::text, tipo, dueno, cursor, gen`)).rows[0];
    if (!t) break;
    const L = (await qAcceso<{ clave: string }>(S, `select clave from archivos_del_dueno($1, $2, $3, $4::int)`, [t.tipo, t.dueno, t.cursor, tanda])).rows.map((x) => x.clave);
    let fallos = 0, ultima = t.cursor, vistos = 0;
    for (const k of L) {
      if (Date.now() - t0 >= tope) break;
      const r = await B.uno(k, () => conciliar(k));
      if (r === undefined || r === "cambio" || r === "sin_copia") fallos++;
      else if (r === "sale") out.salieron++;
      else if (r === "vuelve") out.volvieron++;
      ultima = k; vistos++;
    }
    out.vistos += vistos; out.fallidos += fallos;
    const acabo = vistos === L.length && L.length < tanda;
    // Con un fallo en la pasada, empieza otra más tarde (cada vez más espaciada, hasta una hora). `gen`: si se volvió a pedir mientras tanto, manda lo nuevo (su fila ya quedó pendiente, desde el principio y a su hora).
    await qAcceso(S,
      `update archivos_por_conciliar set vistos = vistos + $3::int, fallos = case when $5 then 0 else fallos + $4::int end, cursor = case when $5 then null else $6 end,
              intentos = case when $5 and fallos + $4::int > 0 then intentos + 1 else intentos end,
              estado = case when $5 and fallos + $4::int = 0 then 'hecha' else 'pendiente' end, hecha_at = case when $5 and fallos + $4::int = 0 then now() end,
              proxima = case when $5 and fallos + $4::int > 0 then now() + least(60, power(2, least(intentos, 6))::int) * interval '1 minute' else now() end
        where id = $1::bigint and gen = $2::int and estado = 'pendiente'`, [t.id, t.gen, vistos, fallos, acabo, ultima]);
    out.filas++;
  }
  B.fin();
  return out;
}

/* ── Quién la ve cuando no es pública ──
   Quien la subió y el equipo del negocio que la usa (con esa parte del panel); el equipo de To'Latino lo decide la ruta con su permiso y su ciudad. Lo retenido
   (S-47) y lo que la revisión rechazó u ocultó no sale por aquí para nadie; una quitada, solo para el equipo de To'Latino. */
type Q = Pick<PoolClient, "query">;
export type PermisoArchivo = { ok: boolean; equipo: { negocios: string[]; subio: string[]; ciudades: string[] } } | null;
export async function permisoArchivo(uuid: string, yo: string, q: Q = db()): Promise<PermisoArchivo> {
  if (!new RegExp(`^${UUID}$`).test(uuid)) return null;
  const r = (await q.query<{ hay: boolean; cerrada: boolean; visible: boolean; propia: boolean; panel: boolean; negocios: string[] | null; subio: string[] | null; ciudades: string[] | null; de_quien: string[] | null }>(
    `with f as (
       select id, owner_kind, owner_id, uploaded_by, status, rev_llave from media where id = $1::uuid and url = $3 and purged_at is null
       union all
       select id, owner_kind, owner_id, uploaded_by, status, rev_llave from media where url = $3 and url like '/medios/%' and strpos(url, id::text) = 0 and purged_at is null),
     v as (select * from f where status = 'visible'),
     usos as (
       select f.owner_id as negocio, 'page' as parte, f.status from f where f.owner_kind in ('business', 'logo')
       union all select b.id, 'page', 'visible' from businesses b where b.logo_url = $3
       union all select i.business_id, 'cat', 'visible' from items i where i.photos @> array[$3::text]
       union all select i.business_id, 'cat', f.status from f join items i on f.owner_kind = 'item' and i.id = entero_o_nulo(f.owner_id)
       union all select m.business_id, 'page', 'visible' from business_members m where m.photo_url = $3
       union all select m.business_id, 'page', f.status from f join business_members m on f.owner_kind = 'member' and m.id = uuid_o_nulo(f.owner_id)
       union all select p.business_id, 'page', f.status from f join business_posts p on f.owner_kind = 'post' and p.id = entero_o_nulo(f.owner_id)
       union all select e.business_id, 'evt', f.status from f join events e on f.owner_kind = 'event' and e.id = entero_o_nulo(f.owner_id)),
     resena as (select r.business_id as negocio from f join reviews r on f.owner_kind = 'review' and r.id = entero_o_nulo(f.owner_id))
     select exists (select 1 from f) as hay,
            retencion_viva($1::uuid) or exists (select 1 from f where rev_llave is not null or retencion_viva(f.id)) as cerrada,
            exists (select 1 from v) as visible,
            exists (select 1 from v where uploaded_by = $2::uuid) as propia,
            exists (select 1 from usos x join business_members bm on bm.business_id = x.negocio join businesses b on b.id = bm.business_id
                     where x.status = 'visible' and bm.user_id = $2::uuid and bm.status = 'active' and bm.panel_off_at is null and b.status <> 'merged'
                       and (bm.kind = 'owner' or 'all' = any (bm.panel_access) or x.parte = any (bm.panel_access))) as panel,
            array(select negocio from usos where negocio is not null union select negocio from resena) as negocios,
            array(select uploaded_by::text from f where uploaded_by is not null) as subio,
            array(select b.city_id from businesses b where b.id in (select negocio from usos union select negocio from resena)
                  union select p.city_id from f join com_posts p on f.owner_kind = 'com_post' and p.id = entero_o_nulo(f.owner_id)
                  union select u.home_city_id from users u where u.photo_url = $3 and u.home_city_id is not null) as ciudades,
            array(select u.home_city_id from users u where u.id in (select uploaded_by from f) and u.home_city_id is not null) as de_quien`, [uuid, yo, `/medios/n/${uuid}.jpg`])).rows[0];
  if (!r?.hay || r.cerrada) return null;
  return { ok: r.visible && (r.propia || r.panel), equipo: { negocios: r.negocios ?? [], subio: r.subio ?? [], ciudades: r.ciudades?.length ? r.ciudades : r.de_quien ?? [] } }; // una que ya no usa nadie: la ciudad de quien la subió
}
export const copiaPrivadaDe = (uuid: string) => llaveRevision(uuid);
