import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { Sharp } from "sharp";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { anotarVeredicto } from "./fotos-revision";
import { abrirImagenSubida } from "./formato-imagen";
import { canonica, firma } from "./huella-foto";
import { leerObjeto } from "./medios";
import type { CasoLegal, Levantada, Retenida } from "./retencion-decidir";
import { abrirDatos, conservar, contenidoRetenido, datosDePapeles } from "./retencion-legal";
import { demasiadasCalladas, rechazoPorHuella } from "./retencion-subida";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* Seguridad · S-47 · Los papeles del repartidor (licencia, seguro, registro) y las constancias RAMP, en la misma protección de menores que las fotos y los
   videos (1130):
   - Un contenido retenido no se acepta: la respuesta es la de un archivo que no se pudo leer, y queda retenido otra vez con quien lo subió.
   - Uno apartado (retencion_papeles) se guarda como cualquiera, en revisión, y lo mira un Admin antes que el equipo: quien lo subió lee lo mismo que con
     cualquier otro. El Admin lo confirma (queda retenido, con su copia aparte) o lo levanta (sigue su revisión normal).
   - Quien revisa los papeles puede retener uno desde su cola, como una foto; lo decide un Admin.
   Guardián retenidoSeConserva (10); al revés alrevesRetenido; prueba papel-retenido. */
type Q = Pick<PoolClient, "query">;
export type Clase = "documento" | "constancia";
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const unicas = (L: string[]) => [...new Set(L)];
const NOTA = "No cumple las reglas de To'Latino.";
type Bi = { es: string; en: string };
const no = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });

/* Una imagen que la app ya guardó: su forma canónica y su firma. */
async function abierta(b: Buffer): Promise<Sharp> {
  const ab = await abrirImagenSubida(b);
  if (!ab.ok) throw new Error("la imagen guardada no abre");
  return ab.img;
}
const canonicaGuardada = async (b: Buffer): Promise<Buffer> => canonica(await abierta(b)).toBuffer();
export const firmaDeImagen = async (b: Buffer): Promise<string | null> => { const img = await abierta(b).catch(() => null); return img && firma(img); };

/* Lo que se sabe del contenido de un papel que llega. `crudo`: el archivo tal como llegó. */
export type Papel = { huellas: string[]; firma: string | null; datos: Buffer; pdf: boolean };
export async function prepararPapel(x: { crudo: Buffer; pdf: Buffer | null; img: Sharp | null; foto: Buffer | null }): Promise<Papel> {
  if (x.pdf || !x.img || !x.foto) return { huellas: [sha(x.crudo)], firma: null, datos: x.crudo, pdf: true };
  const c = await canonica(x.img).toBuffer();
  return { huellas: unicas([sha(c), sha(x.foto), sha(x.crudo)]), firma: await firmaDeImagen(c), datos: c, pdf: false };
}
const candados = (c: Q, H: string[]) => c.query(`select retencion_candados($1::text[])`, [H]);
const grupoDe = async (c: Q, H: string[]) => (await c.query<{ sha: string | null }>(`select sha from retencion_grupo($1::text[])`, [H])).rows[0]?.sha ?? null;
async function algunaRetenida(H: string[], c: Q = db()): Promise<boolean> {
  for (const h of H) if (await contenidoRetenido(h, c)) return true;
  return false;
}

/* ¿No se acepta? Retenido, o su última revisión fue un rechazo grave. Queda anotado; quien llama contesta lo de un archivo que no se pudo leer. */
/* `repartidor`: el de la constancia (su negocio y él son parte del caso). */
export async function papelNoSeAcepta(p: Papel, userId: string, repartidor?: string): Promise<boolean> {
  if (await algunaRetenida(p.huellas)) { await retenerSubido(p, userId, repartidor); return true; }
  return p.pdf ? false : (await rechazoPorHuella({ datos: p.datos, userId })) !== null;
}
/* En la transacción que guarda el papel, antes de su fila: espera a quien esté reteniendo ese contenido y lo vuelve a mirar. */
export async function antesDeGuardar(c: Q, p: Papel): Promise<void> {
  await candados(c, p.huellas);
  if (await algunaRetenida(p.huellas, c)) throw Object.assign(new Error("esa foto está retenida"), { hint: "foto_retenida" });
}
/* Y después de su fila. No dice nada: lo que decida la base no se le cuenta a quien sube. */
export async function despuesDeGuardar(c: Q, userId: string, clase: Clase, id: string, p: Papel): Promise<void> {
  await c.query(`select retencion_papel_anotar($1::uuid, $2, $3::bigint, $4::text[], $5)`, [userId, clase, id, p.huellas, p.firma]);
}
/* El contenido retenido que se volvió a subir: otra retención con quien lo subió, en el mismo caso, con su copia. */
export async function retenerSubido(p: Papel, userId: string, repartidor?: string): Promise<void> {
  await txAcceso({ sistema: "retencion" }, async (c) => {
    await candados(c, p.huellas);
    const grupo = await grupoDe(c, p.huellas);
    if (!grupo || (await demasiadasCalladas(grupo, userId, c))) return;
    await retenerArchivo(c, { dueno: `${repartidor ? `repartidor/${repartidor}` : "subida"}/${randomUUID()}.${p.pdf ? "pdf" : "jpg"}`, url: "privado/borrada", grupo, huellas: p.huellas, quien: userId, staff: null, datos: p.datos });
  });
}

/* La fila de media de un papel retenido (nace aquí, quitada y sin nadie en uploaded_by), su veredicto (la base abre su retención y su caso), sus huellas y su
   copia aparte, antes de confirmar. `antes`: lo que puede no salir en la base, antes de escribir nada en el almacén. `falta`: su archivo no está (queda anotado).
   `cuenta`: los datos de la cuenta que se guardaron al apartarlo. */
async function retenerArchivo(c: PoolClient, x: { dueno: string; url: string; grupo: string; huellas: string[]; quien: string | null; staff: string | null; datos?: Buffer; falta?: boolean; cuenta?: Buffer | null; antes?: (media: string) => Promise<void> }): Promise<string> {
  const id = randomUUID();
  await c.query(`insert into media (id, owner_kind, owner_id, url, status, removed_reason, removed_at, private, sha256) values ($1::uuid, 'papel', $2, $3, 'removed', 'revision', now(), true, $4)`, [id, x.dueno, x.url, x.grupo]);
  await anotarVeredicto(c, { mediaId: id, sha: x.grupo, uploader: x.quien, capa: x.staff ? "persona" : "memoria", decision: "rechazar", motivo: "menores", staffId: x.staff });
  await c.query(`select retencion_anotar_video($1::uuid, $2::text[], null)`, [id, x.huellas]);
  if (x.antes) await x.antes(id);
  await conservar(c, id, { datos: x.datos, cuenta: x.cuenta, exigir: !x.falta });
  return id;
}

/* Los papeles que ya estaban y cuyo contenido se retuvo después: apartados, cada uno con su caso (lib/barrido.ts › barrerRetenciones). */
export async function repasarPapeles(max: number): Promise<number> {
  const n = (await qAcceso<{ n: number }>({ sistema: "retencion" }, `select retencion_papeles_repasar($1::int) as n`, [max])).rows[0]?.n ?? 0;
  await txAcceso({ sistema: "retencion" }, (c) => datosDePapeles(c, null, max)); // y los datos de la cuenta de los que esperan
  await avisarAdmins();
  return n;
}

/* Un caso que tiene a alguien sin recibir pedidos: un aviso a cada Admin de su ciudad, una vez por caso, y nunca a la persona de quien es. */
async function avisarAdmins(): Promise<void> {
  const L = await qAcceso<{ caso: string; quien: string; admin: string }>({ sistema: "retencion" },
    `select distinct q.id::text as caso, r.de_quien::text as quien, m.user_id::text as admin from retencion_papeles r join driver_documents d on r.clase = 'documento' and d.id = r.papel_id and d.status = 'approved'
       join driver_profiles p on p.user_id = r.de_quien and p.indep_status = 'paused' and p.updated_at >= r.puesta_at
       join retencion_papeles o on o.sha256 = r.sha256 join queue_items q on q.status = 'open' and q.queue = 'medios' and q.subject_kind = 'retencion_legal' and q.subject_id = o.id::text
       join staff_members m on m.status = 'active' and m.role = 'admin' and (cardinality(coalesce(m.cities, '{}'::text[])) = 0 or r.city_id = any (m.cities))
      where r.estado = 'espera' and not exists (select 1 from notifications n where n.user_id = m.user_id and n.tpl = 'adm_caso_espera' and n.ref_kind = 'queue_item' and n.ref_id = q.id::text)`);
  for (const x of L.rows) await avisarCaso(x);
}
async function avisarCaso(x: { caso: string; quien: string; admin: string }): Promise<void> {
  if (await esSuPersona(db(), x.admin, x.quien)) return;
  await (await import("./avisos")).avisar(x.admin, "adm_caso_espera", {}, { href: "/admin/colas?cola=medios", ref: ["queue_item", x.caso], unaVez: `adm_caso:${x.caso}` });
}

/* ── ¿Está apartado? ── del equipo, mientras lo mira un Admin o si quedó retenido; de su dueño, solo si su contenido está retenido. */
export async function papelApartado(clase: Clase, id: string, dueno = false, c: Q = db()): Promise<boolean> {
  return (await c.query<{ v: boolean }>(dueno ? `select papel_retenido($1, $2::bigint) as v` : `select papel_apartado($1, $2::bigint) as v`, [clase, id])).rows[0]?.v !== false;
}
/* Quien va a borrar su archivo, en su transacción y antes de borrarlo: toma la fila del papel y vuelve a mirar si espera a un Admin (se queda). */
export async function archivoSeQueda(c: Q, clase: Clase, id: string): Promise<boolean> {
  return (await c.query<{ v: boolean }>(`select papel_tomar($1, $2::bigint) as v`, [clase, id])).rows[0]?.v !== false;
}

/* Un papel por dentro (su archivo y su estado), de quien lo guarda. */
export type PorDentro = { clave: string | null; abierto: boolean; vigente: boolean; ciudad: string; subio: string; deQuien: string; negocio: string | null };
const porDentro = async (c: PoolClient, staffId: string, clase: Clase, id: string): Promise<PorDentro | null> => {
  await ponerAcceso(c, { equipo: staffId });
  return clase === "documento" ? (await import("./repartidor-papeles")).documentoPorDentro(c, id) : (await import("./alcohol-ramp")).rampPorDentro(c, id);
};
/* Sacarlo por el mismo paso que cualquier otro: uno por revisar, rechazado con un motivo de su lista (true: con su aviso); un documento ya aprobado, reemplazado, como
   al cambiar de vehículo; una constancia aprobada, revocada. Uno que ya no vale no cambia. */
async function sacar(c: PoolClient, staffId: string, clase: Clase, id: string, d: PorDentro): Promise<boolean> {
  if (d.vigente) await c.query(clase === "constancia" ? `select alcohol_ramp_revocar($2::uuid, $1::bigint)` : `update driver_documents set status = 'replaced' where id = $1::bigint and status = 'approved' and $2::uuid is not null`, [id, staffId]);
  if (!d.abierto) return false;
  if (clase === "constancia") return (await c.query<{ ok: boolean }>(`select (alcohol_ramp_revisar($1::uuid, $2::bigint, false, 'otro_documento')->>'ok')::boolean as ok`, [staffId, id])).rows[0]?.ok === true;
  return !!(await c.query(`update driver_documents set status = 'rejected', reviewed_by = $2::uuid, reject_code = 'otro_documento' where id = $1::bigint and status = 'pending'`, [id, staffId])).rowCount;
}

/* ── El caso del Admin ── */
export async function casoPapel(staffId: string, id: string): Promise<CasoLegal | null> {
  const r = (await qAcceso<{ id: string; estado: "espera" | "retenida" | "levantada"; puesta: string; clase: Clase; subio: string | null; quien: string | null; cuentas: number; filas: number }>({ equipo: staffId },
    `select r.id::text, r.estado, r.clase, to_char(r.puesta_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as puesta, r.quien_subio::text as subio,
            (select nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') from users u where u.id = r.quien_subio) as quien,
            (select count(distinct o.quien_subio)::int from retencion_papeles o where o.sha256 = r.sha256 and o.estado = r.estado) as cuentas,
            (select count(*)::int from retencion_papeles o where o.sha256 = r.sha256 and o.estado = r.estado) as filas
       from retencion_papeles r where r.id = $1::uuid`, [id])).rows[0];
  return r ? { id: r.id, estado: r.estado === "espera" ? "sin_confirmar" : r.estado === "retenida" ? "confirmada" : "levantada", origen: "modelo", puesta: r.puesta, copiada: false, sinArchivo: false, datos: false, donde: "papel", tipo: "foto", papel: r.clase,
    otras: [], subio: r.subio, quien: r.quien, cuentas: r.cuentas, filas: r.filas, nota: null, apelaciones: [] } : null;
}
/* Para la ruta: el archivo de un papel que espera, y de quién es. */
export async function archivoDelCaso(staffId: string, id: string): Promise<{ clave: string; cuentas: string[]; negocios: string[] } | null> {
  return txAcceso({ equipo: staffId }, async (c) => {
    const r = (await c.query<{ clase: Clase; papel: string; cuentas: string[]; negocios: string[] }>(`select r.clase, r.papel_id::text as papel, p.cuentas::text[] as cuentas, p.negocios from retencion_papeles r cross join lateral retencion_papel_partes(r.id) p where r.id = $1::uuid and r.estado = 'espera'`, [id])).rows[0];
    const d = r ? await porDentro(c, staffId, r.clase, r.papel) : null;
    return r && d?.clave ? { clave: d.clave, cuentas: r.cuentas, negocios: r.negocios } : null;
  });
}
type Fila = { id: string; clase: Clase; papel: string; sha: string; huellas: string[]; quien: string | null; datos: Buffer | null };
/* Los documentos antes que lo demás: el orden del barrido (documento, y después el estado de su persona). */
async function documentosPrimero(c: Q, sha256: string): Promise<void> {
  await c.query(`select d.id from driver_documents d where d.id in (select r.papel_id from retencion_papeles r where r.clase = 'documento' and r.sha256 = $1) order by d.id for update`, [sha256]);
}
const enEspera = async (c: Q, id: string): Promise<Fila[]> => {
  const r = (await c.query<{ sha: string; huellas: string[] }>(`select sha256 as sha, huellas from retencion_papeles where id = $1::uuid and estado = 'espera'`, [id])).rows[0];
  if (!r) return [];
  await candados(c, r.huellas);
  await documentosPrimero(c, r.sha);
  return (await c.query<Fila>(`select id::text, clase, papel_id::text as papel, sha256 as sha, huellas, quien_subio::text as quien, datos_cifrados as datos from retencion_papeles where sha256 = $1 and estado = 'espera' order by retencion_papeles.id for update`, [r.sha])).rows;
};
const bytesDe = async (clave: string | null | undefined): Promise<Buffer | null> => {
  try { return clave ? await leerObjeto(clave) : null; } catch (e) { if (/^almacenamiento 404\b/.test(String((e as Error)?.message ?? e))) return null; throw e; }
};
/* Confirmar: cada papel con ese contenido queda retenido, con su copia antes de confirmar, y rechazado con un motivo de su lista. Uno cuyo
   archivo ya no está queda anotado así y no frena a los demás. En la transacción del Admin. */
export async function confirmarPapel(c: PoolClient, staffId: string, id: string): Promise<{ retenidas: Retenida[]; medias: string[]; apelaciones: [] } | null> {
  const L = await enEspera(c, id);
  if (!L.length) return null;
  const grupo = (await grupoDe(c, unicas(L.flatMap((x) => x.huellas)))) ?? L[0]!.sha, out: Retenida[] = [];
  for (const x of L) {
    const d = await porDentro(c, staffId, x.clase, x.papel);
    const datos = await bytesDe(d?.clave);
    const media = await retenerArchivo(c, { dueno: `${x.clase}/${x.papel}.${d?.clave?.endsWith(".pdf") ? "pdf" : "jpg"}`, url: d?.clave ?? "privado/borrada", grupo, huellas: x.huellas, quien: x.quien ?? d?.subio ?? null, staff: staffId,
      datos: datos ?? undefined, falta: !datos, cuenta: x.datos ? abrirDatos(x.datos, x.id) : null });
    await c.query(`update retencion_papeles set estado = 'retenida', media_id = $2::uuid, decidida_por = $3::uuid, decidida_at = now() where id = $1::uuid`, [x.id, media, staffId]);
    const rechazado = !!d && (await sacar(c, staffId, x.clase, x.papel, d));
    out.push({ id: media, owner_kind: "papel", subio: null, seVeia: false, papel: rechazado ? { clase: x.clase, id: x.papel } : undefined });
  }
  // Lo decide el mismo Admin: su retención queda confirmada y el caso que acaba de abrir la base, cerrado.
  const r = (await c.query<{ id: string }>(`select id::text from retencion_legal where media_id = $1::uuid and estado <> 'levantada'`, [out[0]!.id])).rows[0]!;
  const M = (await c.query<{ m: string }>(`select x::text as m from retencion_confirmar($1::uuid, $2::uuid) x`, [r.id, staffId])).rows.map((x) => x.m);
  await c.query(`update queue_items q set status = 'decided', decision = 'confirmada', reason = $2, decided_by = $3::uuid, decided_at = now()
     where q.status = 'open' and q.queue = 'medios' and q.subject_kind = 'retencion_legal' and q.subject_id in (select l.id::text from retencion_legal l where l.sha256 = $1)`, [grupo, NOTA, staffId]);
  return { retenidas: out, medias: M, apelaciones: [] };
}
/* Levantar: sigue su revisión normal, como si acabara de llegar a la cola del equipo; los datos guardados de la cuenta se borran (la base). */
export async function levantarPapel(c: PoolClient, staffId: string, id: string): Promise<Levantada | null> {
  const L = await enEspera(c, id);
  if (!L.length) return null;
  const U = unicas(L.flatMap((x) => (x.quien && x.clase === "documento" ? [x.quien] : [])));
  const enPausa = (await c.query<{ u: string }>(`select user_id::text as u from driver_profiles where user_id = any ($1::uuid[]) and indep_status in ('applying', 'review', 'paused')`, [U])).rows.map((x) => x.u);
  await c.query(`update retencion_papeles set estado = 'levantada', decidida_por = $2::uuid, decidida_at = now() where id = any ($1::uuid[])`, [L.map((x) => x.id), staffId]);
  // Quien no recibía y ahora sí (la base lo activa sola): se le avisa después de confirmar.
  const activos = (await c.query<{ u: string }>(`select user_id::text as u from driver_profiles where user_id = any ($1::uuid[]) and indep_status = 'active'`, [enPausa])).rows.map((x) => ({ u: x.u, caso: id }));
  return { papel: true, retenciones: [], medias: [], publicadas: [], apelaciones: [], activos };
}
/* La retención de un papel que ya estaba confirmado se levantó: deja de estar apartado (su revisión no cambia). */
export async function soltarPapeles(c: Q, staffId: string, medias: string[]): Promise<void> {
  await c.query(`update retencion_papeles set estado = 'levantada', decidida_por = $2::uuid, decidida_at = now() where media_id = any ($1::uuid[]) and estado = 'retenida'`, [medias, staffId]);
}
/* Después de confirmar: el aviso de cualquier papel que no se aprobó. */
export async function avisarPapel(x: { clase: Clase; id: string }): Promise<void> {
  if (x.clase === "documento") await (await import("./repartidor-papeles")).avisarNoAprobado(x.id);
}

/* ── Quien lo revisa lo retiene desde su cola ── con el permiso, la ciudad y lo suyo de cualquier revisión; lo decide un Admin. */
export async function retenerDesdeCola(s: Staff, clase: Clase, id: string, nota: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const NO = () => no("Ese papel ya no está.", "That document is no longer there.");
  const SUYO = () => no("Ese papel es tuyo o de un negocio tuyo: lo revisa otra persona del equipo.", "That document is yours or from a business of yours: another team member reviews it.");
  const YA = () => no("Ese papel ya se decidió.", "That document was already decided.");
  if (!s.puede("dlv", "aprobar") || !/^\d{1,18}$/.test(id)) return NO();
  const r = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    const d = await porDentro(c, s.id, clase, id);
    if (!d || (s.cities.length && !s.cities.includes(d.ciudad)) || (await papelApartado(clase, id, false, c))) return NO();
    if (await esSuPersona(c, s.id, d.subio, d.deQuien)) return SUYO();
    if (await esSuNegocio(c, s.id, d.negocio)) return SUYO();
    if (!d.abierto) return YA();
    if (!d.clave) return NO();
    const b = await leerObjeto(d.clave), pdf = d.clave.endsWith(".pdf");
    // Las de lo que se guardó y las que se anotaron cuando llegó.
    const suyas = (await c.query<{ h: string[] }>(`select retencion_papel_huellas($1, $2::bigint, $3::uuid) as h`, [clase, id, s.id])).rows[0]?.h ?? [];
    const H = unicas(pdf ? [sha(b), ...suyas] : [sha(await canonicaGuardada(b)), sha(b), ...suyas]);
    await candados(c, H);
    await retenerArchivo(c, { dueno: `${clase}/${id}.${pdf ? "pdf" : "jpg"}`, url: d.clave, grupo: (await grupoDe(c, H)) ?? H[0]!, huellas: H, quien: d.subio, staff: s.id, datos: b, antes: async (media) => {
      await c.query(`select retencion_papel_retener($1, $2::bigint, $3::uuid, $4::uuid, $5::text[])`, [clase, id, media, s.id, H]);
      await c.query(`select retencion_anotar_nota($1::uuid, $2::uuid, $3)`, [media, s.id, nota]);
      if (!(await sacar(c, s.id, clase, id, d))) throw Object.assign(new Error("ese papel ya se decidió"), { hint: "papel_decidido" });
    } });
    await auditar(c, { actor: s.id, action: "fotos.caso.abrir", targetKind: "media", targetId: null, city: d.ciudad, after: null });
    return { ok: true as const };
  }).catch((e) => { if ((e as { hint?: string } | null)?.hint === "papel_decidido") return YA(); if (/almacenamiento|ECONN|timeout/i.test(String((e as Error)?.message ?? e))) return no("El almacén no respondió. No cambió nada: prueba otra vez en un momento.", "The file store did not respond. Nothing changed: try again in a moment."); throw e; });
  if (r.ok) await avisarPapel({ clase, id }).catch(() => undefined);
  return r;
}
