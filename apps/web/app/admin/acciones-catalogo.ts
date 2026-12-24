"use server";
/* Acciones del Catálogo (ADM-CAT). Permiso cat:editar; cada cambio queda en la auditoría con lo que afecta
   («afecta a N negocios»). Nada se borra: una subcategoría quitada, un sinónimo o un filtro apagado vuelven con un toque.
   Lo leen la página de categoría (al instante) y Buscar (en menos de un minuto: tiene 60 s de memoria). */
import { pendientesDe } from "@/lib/encendido-pendiente";
import { quitarProfesionalTras } from "@/lib/equipo-permisos";
import { cambiarConfig } from "@/lib/config";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { db, tx } from "@/lib/db";
import { mismoOrigen } from "@/lib/cuenta";
import { FORZADOS, LIMITES_PLAN, MODULOS_POR_CIUDAD, PIDEN, SIN_REGLA, type ClaseSinRegla, type DiaPlantilla, type SubPide } from "@/lib/admin-catalogo";
import { PERMISO_ETIQ } from "@/lib/catalogo-sub-comun";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { rubroDe } from "@/lib/oficios";
import { errorDelCatalogo } from "@/lib/catalogo-errores";
import { cambioDeTipo } from "@/lib/tipo-cambio";
import { leerDolares, type CambioPrecio } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max = 500) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const sinAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const CAT = /^NEG-[A-Z]+$/, SUB = /^NEG-[A-Z]+-\d{2,3}$/;
const listo = () => { revalidatePath("/admin/catalogo"); };

/* CA-4 · `encender` = cat:encender (0523, solo Admin): encender o apagar la experiencia de una categoría y cambiar el tipo de una subcategoría. Una regla
   de la base (check_violation: familia en uso, tipo apagado…) o una clave repetida (unique_violation) vuelve en claro y en el idioma de quien mira
   (lib/catalogo-errores.ts: nunca el texto de Postgres); lo demás sigue subiendo. */
/* 22 dic (hallazgo D) · Un «no» que se sabe DESPUÉS de haber escrito (cambia el tipo de negocios activos y su rol no enciende): se lanza, así la
   transacción entera se deshace y no queda nada a medias. */
class SinEncender extends Error {}
async function hacer(fn: (c: PoolClient, s: Staff) => Promise<string | null>, ok: string | (() => string), accion: "editar" | "encender" = "editar"): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return no(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  if (accion === "encender" && !s.puede("cat", "encender")) return no(E2("Tu rol no enciende el catálogo ni cambia el tipo de negocio: lo hace un Admin.", "Your role can’t turn the catalog on or change the business type: an Admin does it."));
  let r: string | null;
  try { r = await tx((c) => fn(c, s)); } catch (e) {
    if (e instanceof SinEncender) return no(e.message);
    const claro = errorDelCatalogo(e, es);
    if (claro) return no(claro);
    throw e;
  }
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: typeof ok === "function" ? ok() : ok };
}
/* 22 dic (hallazgos C y D) · Todo cambio del catálogo que puede cambiar el TIPO de negocios publicados pasa por aquí (quitar o restaurar, mover, fusionar,
   separar y el tipo mismo): se compara el tipo de cada negocio activo antes y después, dentro de la transacción (lib/tipo-cambio.ts). Si cambia al menos
   uno, el rol necesita cat:encender (si no, se deshace todo); si no cambia ninguno, basta cat:editar. Los que cambian quedan marcados para que el barrido de
   cada minuto rehaga su tarjeta y sus filtros. Devuelve cuántos cambian, para la auditoría. Guardián tipoCambiaConPermiso. */
async function conTipo<T>(c: PoolClient, s: Staff, E2: (a: string, b: string) => string, sub: string, de: "negocios" | "fusion", aplicar: () => Promise<T>): Promise<{ r: T; cambian: number; con: number }> {
  const x = await cambioDeTipo(c, sub, de, aplicar);
  if (x.cambian && !s.puede("cat", "encender")) throw new SinEncender(E2(
    `Esto cambia el tipo (y el flujo) de ${negociosTxt(x.cambian)}: lo hace un Admin. No se cambió nada.`,
    `This changes the type (and the flow) of ${x.cambian} ${x.cambian === 1 ? "business" : "businesses"}: an Admin does it. Nothing was changed.`));
  return x;
}
const deTipo = (n: number) => `${negociosTxt(n)} ${n === 1 ? "cambia" : "cambian"} de flujo`;

/* Agregar subcategoría: «Nombre en español / Name in English». Entra al final de su categoría con el código siguiente
   (NEG-<CAT>-<NN>) y Buscar la conoce. */
export async function subAgregar(cat: string, nombres: string, motivo: string, tipo?: string | null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  const [nomEs, nomEn] = limpio(nombres, 120).split("/").map((x) => x.trim());
  const m = limpio(motivo);
  if (!nomEs || nomEs.length < 2 || nomEs.length > 60) return no(E2("Escribe el nombre en español (2 a 60 letras).", "Write the name in Spanish (2 to 60 letters)."));
  if (nomEn !== undefined && (nomEn.length < 2 || nomEn.length > 60)) return no(E2("El nombre en inglés va después de «/» (2 a 60 letras).", "The English name goes after “/” (2 to 60 letters)."));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ id: string }>(`select id from categories where id = $1 for update`, [cat])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    // CA-4 · Si la categoría tiene tipos de negocio, la subcategoría nueva nace con el que se eligió (encendido; bloqueado en el orden del plan:
    // categoría → tipos → subcategoría). Su rango es el que ya tiene ese tipo en la categoría (el por defecto, 1000: como una sin tipo propio).
    const tipos = (await c.query<{ key: string; es: string; defecto: boolean; rango: number }>(
      `select t.key, t.name->>'es' as es, t.is_default as defecto,
              coalesce((select min(s.business_type_rank) from subcategories s where s.category_id = t.category_id and s.business_type = t.key and s.business_type_rank < 1000), 1000)::int as rango
         from catalog_business_types t where t.category_id = $1 and t.status = 'on' order by t.sort for share`, [cat])).rows;
    const t = tipos.length ? tipos.find((x) => x.key === tipo) : null;
    if (tipos.length && !t) return E2("Elige el tipo de negocio de la subcategoría.", "Pick the subcategory’s business type.");
    const ya = (await c.query(`select 1 from subcategories where category_id = $1 and (lower(unaccent(name->>'es')) = lower(unaccent($2)) or lower(unaccent(name->>'en')) = lower(unaccent($3)))`, [cat, nomEs, nomEn ?? nomEs])).rowCount;
    if (ya) return E2("Ya existe una subcategoría con ese nombre en esta categoría.", "A subcategory with that name already exists in this category.");
    // 9n · El número sigue al más alto de los códigos de esta categoría, estén donde estén: una subcategoría movida conserva su código
    // (NEG-FOOD-10 en Mercados) y el siguiente de Comida nunca lo repite.
    const sig = (await c.query<{ n: number; sort: number }>(
      `select coalesce((select max(substring(id from '-(\\d+)$')::int) from subcategories where id like $1 || '-%'), 0) + 1 as n,
              coalesce((select max(sort) from subcategories where category_id = $1), 0) + 1 as sort`, [cat])).rows[0]!;
    const id = `${cat}-${String(sig.n).padStart(2, "0")}`;
    await c.query(`insert into subcategories (id, category_id, sort, name, created_by, business_type, business_type_rank) values ($1, $2, $3, $4::jsonb, $5, $6, $7)`,
      [id, cat, sig.sort, JSON.stringify({ es: nomEs, en: nomEn || nomEs }), s.id, t?.key ?? null, t && !t.defecto ? t.rango : 1000]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.agregar", targetKind: "subcategory", targetId: id, before: { subcategoria: "—" }, after: { subcategoria: nomEs, ...(t ? { tipo: t.es } : {}) }, reason: m });
    return null;
  }, E2("Agregada. Buscar la conoce en menos de un minuto.", "Added. Search knows it in under a minute."));
}

/* Quitar / restaurar una subcategoría: los negocios pierden (o recuperan) la etiqueta, no la ficha. */
export async function subEstado(id: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ status: string; es: string }>(`select status, name->>'es' as es from subcategories where id = $1 for update`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (x.status === "merged") return E2("Está fusionada: usa «Separar».", "It is merged: use “Split”.");
    if ((x.status === "on") === encender) return encender ? E2("Ya está en la página.", "It is already on the page.") : E2("Ya está quitada.", "It is already removed.");
    const { cambian } = await conTipo(c, s, E2, id, "negocios", () => c.query(`update subcategories set status = $2, status_reason = $3, status_at = now(), updated_at = now() where id = $1`, [id, encender ? "on" : "off", encender ? null : m]));
    const n = (await c.query<{ n: number }>(`select catalogo_refrescar_docs($1) as n`, [id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.restaurar" : "catalogo.sub.quitar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, estado: encender ? "quitada" : "en la página" }, after: { estado: encender ? "en la página" : "quitada", negocios: `${n} ${n === 1 ? "negocio" : "negocios"}`, ...(cambian ? { tipo: deTipo(cambian) } : {}) }, reason: m });
    return null;
  }, encender ? E2("Restaurada.", "Restored.") : E2("Quitada. Los negocios conservan su ficha.", "Removed. The businesses keep their listing."));
}

/* ── 9n · Catálogo completo (LAUNCH L214) ── Toda edición dice a cuántos negocios afecta (la pantalla lo muestra antes de confirmar y la
   auditoría lo guarda), pide motivo y escribe su renglón de audit_entries con el cliente de la misma transacción. */
const negociosTxt = (n: number) => `${n} ${n === 1 ? "negocio" : "negocios"}`;
/* «Nombre en español / Name in English» (el inglés es opcional: si falta, se usa el español). */
function dosNombres(t: unknown, E2: (a: string, b: string) => string, max = 60): { es: string; en: string } | string {
  const [es, en, ...resto] = limpio(t, 2 * max + 10).split("/").map((x) => x.trim());
  if (resto.length) return E2("Escribe el nombre en español y, después de una sola «/», en inglés.", "Write the name in Spanish and, after a single “/”, in English.");
  if (!es || es.length < 2 || es.length > max) return E2(`Escribe el nombre en español (2 a ${max} letras).`, `Write the name in Spanish (2 to ${max} letters).`);
  if (en !== undefined && (en.length < 2 || en.length > max)) return E2(`El nombre en inglés va después de «/» (2 a ${max} letras).`, `The English name goes after “/” (2 to ${max} letters).`);
  return { es, en: en || es };
}

/* Cambiar el nombre (ES/EN) de una subcategoría: el mismo código; la página, la ficha, Buscar y Publica tu negocio la llaman distinto al
   momento (los documentos de búsqueda de sus negocios se recalculan en la misma transacción). */
export async function subNombre(id: string, nombres: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const n2 = dosNombres(nombres, E2), m = limpio(motivo);
  if (typeof n2 === "string") return no(n2);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ cat: string; es: string; en: string; status: string }>(`select category_id as cat, name->>'es' as es, coalesce(name->>'en', name->>'es') as en, status from subcategories where id = $1 for update`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (x.status === "merged") return E2("Está fusionada: sepárala antes de cambiarle el nombre.", "It is merged: split it before renaming it.");
    if (x.es === n2.es && x.en === n2.en) return E2("Ya tiene ese nombre.", "It already has that name.");
    const ya = (await c.query(`select 1 from subcategories where category_id = $1 and id <> $2 and status <> 'merged' and (lower(unaccent(name->>'es')) = lower(unaccent($3)) or lower(unaccent(name->>'en')) = lower(unaccent($4)))`, [x.cat, id, n2.es, n2.en])).rowCount;
    if (ya) return E2("Ya existe una subcategoría con ese nombre en esta categoría.", "A subcategory with that name already exists in this category.");
    await c.query(`update subcategories set name = $2::jsonb, updated_at = now() where id = $1`, [id, JSON.stringify(n2)]);
    const n = (await c.query<{ n: number }>(`select catalogo_refrescar_docs($1) as n`, [id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.sub.nombre", targetKind: "subcategory", targetId: id,
      before: { subcategoria: `${x.es} / ${x.en}` }, after: { subcategoria: `${n2.es} / ${n2.en}`, negocios: negociosTxt(n) }, reason: m });
    return null;
  }, E2("Nombre cambiado. Buscar lo usa en menos de un minuto.", "Name changed. Search uses it in under a minute."));
}

/* Mover una subcategoría a otra categoría. El código NO cambia (los negocios, los sinónimos y la página la nombran por código): solo su
   categoría. Los negocios que la tienen conservan la etiqueta y su propia categoría; la subcategoría sale en la nueva (al final). */
export async function subMover(id: string, cat: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let tipoFinal: { es: string; perdido: string | null } | null = null;
  return hacer(async (c, s) => {
    const x = (await c.query<{ cat: string; es: string; en: string; status: string; desde: string }>(
      `select s.category_id as cat, s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en, s.status, k.name->>'es' as desde
         from subcategories s join categories k on k.id = s.category_id where s.id = $1 for update of s`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (x.status === "merged") return E2("Está fusionada: sepárala antes de moverla.", "It is merged: split it before moving it.");
    if (x.cat === cat) return E2("Ya está en esa categoría.", "It is already in that category.");
    // Una subcategoría con perfil (sus servicios sugeridos y formas de cobrar, 0484) solo se mueve dentro de su rubro: en otro, sus formas de cobrar no existen.
    const perfil = (await c.query(`select 1 from subcategory_profiles where subcategory_id = $1`, [id])).rowCount;
    if (perfil && rubroDe(cat) !== rubroDe(x.cat)) return E2("Tiene servicios sugeridos y formas de cobrar de su rubro: solo se mueve a una categoría del mismo rubro.", "It has suggested services and ways to charge from its trade: it can only move to a category of the same trade.");
    const d = (await c.query<{ es: string }>(`select name->>'es' as es from categories where id = $1 for update`, [cat])).rows[0];
    if (!d) return E2("Esa categoría no existe.", "That category does not exist.");
    const ya = (await c.query(`select 1 from subcategories where category_id = $1 and status <> 'merged' and (lower(unaccent(name->>'es')) = lower(unaccent($2)) or lower(unaccent(name->>'en')) = lower(unaccent($3)))`, [cat, x.es, x.en])).rowCount;
    if (ya) return `${d.es} ya tiene una subcategoría con ese nombre: fusiónalas en vez de moverla.`;
    // El tipo que tenía aquí queda recordado y, si ya estuvo en la nueva, recupera el que tenía allí (0524, subcategories_tipo). Antes → después, a la vista.
    const tipoAhora = async () => (await c.query<{ es: string | null; previo: string | null }>(
      `select t.name->>'es' as es, (select p.name->>'es' from catalog_business_types p where p.category_id = s.category_id and p.key = s.business_type_prev->s.category_id->>'tipo') as previo
         from subcategories s left join catalog_business_types t on t.category_id = s.category_id and t.key = s.business_type where s.id = $1`, [id])).rows[0]!;
    const t0 = await tipoAhora();
    const { cambian } = await conTipo(c, s, E2, id, "negocios", () => c.query(`update subcategories set category_id = $2, sort = (select coalesce(max(sort), 0) + 1 from subcategories where category_id = $2), updated_at = now() where id = $1`, [id, cat]));
    const t1 = await tipoAhora();
    if (t1.es) tipoFinal = { es: t1.es, perdido: t1.previo && t1.previo !== t1.es ? t1.previo : null };
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from businesses where subcategory_ids @> array[$1] and status = 'active'`, [id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.sub.mover", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, categoria: x.desde, ...(t0.es ? { tipo: t0.es } : {}) },
      after: { categoria: d.es, negocios: negociosTxt(n), ...(t1.es ? { tipo: t1.es } : {}), ...(tipoFinal?.perdido ? { tipo_anterior_apagado: tipoFinal.perdido } : {}), ...(cambian ? { cambian: deTipo(cambian) } : {}) }, reason: m });
    return null;
  }, () => `${E2("Movida. Sale en su categoría nueva; los negocios conservan la etiqueta.", "Moved. It shows in its new category; the businesses keep the tag.")}${tipoFinal
    ? ` ${E2(`Su tipo de negocio: «${tipoFinal.es}».`, `Its business type: “${tipoFinal.es}”.`)}${tipoFinal.perdido ? ` ${E2(`Antes era «${tipoFinal.perdido}», que está apagado.`, `It used to be “${tipoFinal.perdido}”, which is off.`)}` : ""}` : ""}`);
}

async function avisarDelEquipo(L: Awaited<ReturnType<typeof quitarProfesionalTras>>["avisos"]) {
  if (!L.length) return;
  const { avisar } = await import("@/lib/avisos");
  for (const a of L) await avisar(a.uid, a.tpl, a.vars, { href: a.href, ref: a.ref }).catch(() => undefined);
}

/* Fusionar A en B (de la misma categoría): los negocios con A pasan a B, los sinónimos de A llevan a B y el nombre de A queda como sinónimo
   de B. A queda «fusionada» (nada se borra) y «Separar» lo devuelve todo (catalogo_fusionar / catalogo_separar, 0179). */
export async function subFusionar(id: string, destino: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id) || typeof destino !== "string" || !SUB.test(destino)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  if (id === destino) return no(E2("Elige otra subcategoría.", "Pick another subcategory."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let avisos: Awaited<ReturnType<typeof quitarProfesionalTras>>["avisos"] = [];
  const r = await hacer(async (c, s) => {
    const r = (await c.query<{ id: string; cat: string; es: string; status: string }>(
      `select id, category_id as cat, name->>'es' as es, status from subcategories where id = any($1::text[]) order by id for update`, [[id, destino]])).rows;
    const a = r.find((x) => x.id === id), b = r.find((x) => x.id === destino);
    if (!a || !b) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (a.status === "merged") return E2("Ya está fusionada.", "It is already merged.");
    if (b.status !== "on") return `«${b.es}» no está en la página: restáurala antes de fusionar.`;
    if (a.cat !== b.cat) return E2("Solo se fusiona con una de su misma categoría (muévela antes).", "It only merges with one in its own category (move it first).");
    const suyos = (await c.query<{ id: string }>(`select id from businesses where subcategory_ids @> array[$1::text] order by id`, [id])).rows.map((x) => x.id);
    const { r: { r: fr, cambian }, avisos: av } = await quitarProfesionalTras(c, suyos, async () => await conTipo(c, s, E2, id, "negocios", () => c.query<{ id: string }>(`select catalogo_fusionar($1, $2, $3::uuid, $4)::text as id`, [id, destino, s.id, m])));
    avisos = av; // JT · si la otra especialidad no admite «Profesional», quien lo tenía lo pierde ahora
    const fid = fr.rows[0]!.id;
    const f = (await c.query<{ n: number; syn: number }>(`select cardinality(business_ids) as n, cardinality(syn_new) as syn from subcategory_merges where id = $1::bigint`, [fid])).rows[0]!;
    await auditar(c, { actor: s.id, action: "catalogo.sub.fusionar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: a.es, negocios: negociosTxt(f.n) }, after: { fusionada_en: b.es, sinonimos: `${f.syn} nuevos`, ...(cambian ? { tipo: deTipo(cambian) } : {}) }, reason: m });
    return null;
  }, E2("Fusionada. Sus negocios ya salen en la otra; «Separar» la devuelve.", "Merged. Its businesses now show under the other one; “Split” brings it back."));
  if (r.ok) await avisarDelEquipo(avisos);
  return r;
}

/* Separar: deshace la fusión viva de A (A vuelve a sus negocios; los sinónimos vuelven como estaban). */
export async function subSeparar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  let avisos: Awaited<ReturnType<typeof quitarProfesionalTras>>["avisos"] = [];
  const r = await hacer(async (c, s) => {
    const x = (await c.query<{ es: string; into_es: string | null; viva: boolean; destino_fusionado: boolean }>(
      `select s.name->>'es' as es, d.name->>'es' as into_es, exists (select 1 from subcategory_merges m where m.from_id = s.id and m.undone_at is null) as viva,
              coalesce(d.status = 'merged', false) as destino_fusionado
         from subcategories s left join subcategories d on d.id = s.merged_into where s.id = $1 for update of s`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (!x.viva) return E2("No está fusionada.", "It is not merged.");
    // Su destino también está fusionado en otra: separar esta primero dejaría sus servicios en la subcategoría equivocada (catalogo_separar lo repite).
    if (x.destino_fusionado) return E2(`«${x.into_es ?? "La otra"}» también está fusionada: separa primero la otra.`, `“${x.into_es ?? "The other one"}” is merged too: split the other one first.`);
    const suyos = (await c.query<{ ids: string[] }>(`select business_ids as ids from subcategory_merges where from_id = $1 and undone_at is null`, [id])).rows[0]?.ids ?? [];
    const { r: { r: sr, cambian }, avisos: av } = await quitarProfesionalTras(c, suyos, async () => await conTipo(c, s, E2, id, "fusion", () => c.query<{ n: number }>(`select catalogo_separar($1, $2::uuid, $3) as n`, [id, s.id, m])));
    avisos = av;
    const n = sr.rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.sub.separar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, estado: `fusionada en ${x.into_es ?? "otra"}` }, after: { estado: "en la página", negocios: negociosTxt(n), ...(cambian ? { tipo: deTipo(cambian) } : {}) }, reason: m });
    return null;
  }, E2("Separada. Vuelve a sus negocios.", "Split. Its businesses come back."));
  if (r.ok) await avisarDelEquipo(avisos);
  return r;
}

/* Categoría activa por ciudad: apagada, no se ofrece en esa ciudad (página de la categoría, Negocios, Buscar y Publica tu negocio); las fichas
   de sus negocios se conservan y vuelven a salir al encenderla. */
export async function catCiudad(cat: string, ciudad: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (typeof ciudad !== "string" || !/^[a-z]{2,6}$/.test(ciudad)) return no(E2("Esa ciudad no existe.", "That city does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; off: string[] }>(`select name->>'es' as es, off_cities as off from categories where id = $1 for update`, [cat])).rows[0];
    const ci = (await c.query<{ name: string }>(`select name from cities where id = $1`, [ciudad])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (!ci) return E2("Esa ciudad no existe.", "That city does not exist.");
    if (!k.off.includes(ciudad) === encender) return encender ? E2("Ya está activa en esa ciudad.", "It is already active in that city.") : E2("Ya está apagada en esa ciudad.", "It is already off in that city.");
    await c.query(`update categories set off_cities = case when $3 then array_remove(off_cities, $2) else array(select distinct x from unnest(off_cities || array[$2]) x order by 1) end, updated_at = now() where id = $1`, [cat, ciudad, encender]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from businesses where category_id = $1 and city_id = $2 and status = 'active'`, [cat, ciudad])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: encender ? "catalogo.cat.ciudad_encender" : "catalogo.cat.ciudad_apagar", targetKind: "category", targetId: cat, city: ciudad,
      before: { categoria: k.es, ciudad: ci.name, estado: encender ? "apagada" : "activa" }, after: { estado: encender ? "activa" : "apagada", negocios: negociosTxt(n) }, reason: m });
    return null;
  }, encender ? E2("Activa otra vez en esa ciudad.", "Active again in that city.") : E2("Apagada en esa ciudad. Las fichas de sus negocios se conservan.", "Turned off in that city. Its businesses’ listings are kept."));
}

/* Módulo activo por ciudad: apagado, sus negocios de esa ciudad lo tienen en pausa (la misma pausa de Negocios 360°, con su marca de ciudad)
   y los que lleguen después también; encenderlo quita solo esa pausa. */
export async function modCiudad(key: string, ciudad: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof key !== "string" || !(MODULOS_POR_CIUDAD as readonly string[]).includes(key)) return no(E2("Ese módulo no se apaga por ciudad.", "That module is not turned off by city."));
  if (typeof ciudad !== "string" || !/^[a-z]{2,6}$/.test(ciudad)) return no(E2("Esa ciudad no existe.", "That city does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; off: string[] }>(`select name->>'es' as es, off_cities as off from module_types where key = $1 for update`, [key])).rows[0];
    const ci = (await c.query<{ name: string }>(`select name from cities where id = $1`, [ciudad])).rows[0];
    if (!k) return E2("Ese módulo no existe.", "That module does not exist.");
    if (!ci) return E2("Esa ciudad no existe.", "That city does not exist.");
    if (!k.off.includes(ciudad) === encender) return encender ? E2("Ya está encendido en esa ciudad.", "It is already on in that city.") : E2("Ya está apagado en esa ciudad.", "It is already off in that city.");
    const n = (await c.query<{ n: number }>(`select catalogo_modulo_ciudad($1, $2, $3, $4, $5) as n`, [key, ciudad, !encender, m, s.id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: encender ? "catalogo.modulo.ciudad_encender" : "catalogo.modulo.ciudad_apagar", targetKind: "module_type", targetId: key, city: ciudad,
      before: { modulo: k.es, ciudad: ci.name, estado: encender ? "apagado" : "encendido" }, after: { estado: encender ? "encendido" : "apagado", negocios: negociosTxt(n) }, reason: m });
    return null;
  }, encender ? E2("Encendido otra vez en esa ciudad.", "Turned on again in that city.") : E2("Apagado en esa ciudad. Los negocios ven el motivo en su panel.", "Turned off in that city. The businesses see the reason in their panel."));
}

/* Plantilla de horario de «Publica tu negocio» (lunes primero; media hora; > 24 = pasa de medianoche). Los negocios que ya publicaron no
   cambian: es el horario con el que empieza quien publica. */
const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const hora = (h: number) => { const H = ((h % 24) + 24) % 24, hh = Math.floor(H), mm = Math.round((H - hh) * 60); return `${hh % 12 || 12}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${hh < 12 ? "AM" : "PM"}`; };
const resumenHorario = (d: DiaPlantilla[]) => d.map((x, i) => `${DIAS_CORTOS[i]} ${x.on ? `${hora(x.a)}–${hora(x.b)}` : "cerrado"}`).join(" · ");
export async function catHorario(cat: string, dias: DiaPlantilla[], motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (cat === "NEG-FE") return no(E2("Iglesias no lleva plantilla: su horario sale de los cultos que elige.", "Churches have no template: their schedule comes from the services they choose."));
  const media = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.round(v * 2) === v * 2;
  if (!Array.isArray(dias) || dias.length !== 7 || !dias.every((x) => x && typeof x.on === "boolean" && media(x.a) && media(x.b) && x.a >= 0 && x.a < 24 && x.b >= x.a + 1 && x.b <= Math.min(x.a + 20, 30)))
    return no(E2("El horario no es válido: cada día abre antes de cerrar (media hora, hasta 20 horas seguidas).", "The schedule is not valid: each day opens before it closes (half-hour steps, up to 20 hours in a row)."));
  if (!dias.some((x) => x.on)) return no(E2("Deja al menos un día abierto.", "Leave at least one day open."));
  const d = dias.map((x) => ({ on: x.on, a: x.a, b: x.b }));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; h: DiaPlantilla[] | null }>(`select name->>'es' as es, onb->'horario' as h from categories where id = $1 for update`, [cat])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (k.h && JSON.stringify(k.h.map((x) => ({ on: x.on, a: x.a, b: x.b }))) === JSON.stringify(d)) return E2("Ya tiene ese horario.", "It already has that schedule.");
    await c.query(`update categories set onb = jsonb_set(onb, '{horario}', $2::jsonb), updated_at = now() where id = $1`, [cat, JSON.stringify(d)]);
    await auditar(c, { actor: s.id, action: "catalogo.cat.horario", targetKind: "category", targetId: cat,
      before: { categoria: k.es, horario: k.h ? resumenHorario(k.h) : "—" }, after: { horario: resumenHorario(d) }, reason: m });
    return null;
  }, E2("Plantilla guardada. Quien publique desde ahora empieza con este horario.", "Template saved. Whoever publishes from now on starts with this schedule."));
}

/* Ejemplos (placeholders) de «Publica tu negocio»: el del nombre del negocio y el del nombre de un ítem propio. «español / inglés». */
export async function catEjemplo(cat: string, campo: string, texto: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (campo !== "ph_nombre" && campo !== "ph_item") return no(E2("Ese ejemplo no existe.", "That example does not exist."));
  const t = dosNombres(texto, E2, 48), m = limpio(motivo);
  if (typeof t === "string") return no(t.replace("el nombre", "el ejemplo"));
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; v: { es: string; en: string } | null }>(`select name->>'es' as es, onb->$2 as v from categories where id = $1 for update`, [cat, campo])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (k.v && k.v.es === t.es && k.v.en === t.en) return E2("Ya tiene ese ejemplo.", "It already has that example.");
    await c.query(`update categories set onb = jsonb_set(onb, array[$2], $3::jsonb), updated_at = now() where id = $1`, [cat, campo, JSON.stringify(t)]);
    await auditar(c, { actor: s.id, action: "catalogo.cat.ejemplo", targetKind: "category", targetId: cat,
      before: { categoria: k.es, ejemplo: `${campo === "ph_nombre" ? "Nombre del negocio" : "Ítem propio"}: ${k.v ? `${k.v.es} / ${k.v.en}` : "—"}` }, after: { ejemplo: `${t.es} / ${t.en}` }, reason: m });
    return null;
  }, E2("Ejemplo guardado. Sale en Publica tu negocio desde ahora.", "Example saved. It shows in List your business from now on."));
}

/* Límites Free/Pro por módulo: son valores de Configuración (lib/config.ts, cambiarConfig: límites, auditoría antes → después en la misma
   transacción). Solo un Admin, como en Configuración. Los leen la ficha, los pedidos, el panel y Publica tu negocio. */
export async function limiteCambiar(key: string, valorTxt: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("cat", "editar")) return no(E2("Solo un Admin cambia los límites del plan.", "Only an Admin changes the plan limits."));
  if (!LIMITES_PLAN.some((l) => l.key === key)) return no(E2("Ese límite no existe.", "That limit does not exist."));
  const r = await cambiarConfig(s.id, key, String(valorTxt ?? ""), limpio(motivo, 300), { desde: "/admin/catalogo?tab=mod" });
  if (!r.ok) return no(r.en ? E2(r.msg, r.en) : r.msg);
  listo();
  return { ok: true, mensaje: E2(`Guardado: ${r.v}. Aplica desde ahora en todas las ciudades.`, `Saved: ${r.v}. It applies from now on in every city.`) };
}

/* Sinónimo nuevo: «palabra → sinónimo1, sinónimo2». Sin acentos, en minúsculas. */
export async function sinAgregar(texto: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const t = limpio(texto, 300), partes = t.split(/→|->|=>/), m = limpio(motivo, 300);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (partes.length !== 2) return no(E2("Usa el formato palabra → sinónimos (ej.: pelado → corte, barberia).", "Use the format word → synonyms (e.g.: pelado → corte, barberia)."));
  const termino = sinAcento(partes[0]!).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const destinos = [...new Set(partes[1]!.split(",").map((x) => sinAcento(x).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()).filter((x) => x.length >= 2 && x.length <= 40))].slice(0, 8);
  if (termino.length < 2 || termino.length > 40 || !destinos.length) return no(E2("Usa el formato palabra → sinónimos (ej.: pelado → corte, barberia).", "Use the format word → synonyms (e.g.: pelado → corte, barberia)."));
  if (destinos.includes(termino)) return no(E2("La palabra y su sinónimo son iguales.", "The word and its synonym are the same."));
  return hacer(async (c, s) => {
    for (const d of destinos) await c.query(
      `insert into synonyms (term, lang, target_kind, target, created_by, updated_at) values ($1, 'es', 'query', $2, $3, now())
       on conflict (term, lang, target_kind, target) do update set active = true, updated_at = now()`, [termino, d, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sinonimo.agregar", targetKind: "synonym", targetId: termino, before: { sinonimo: "—" }, after: { sinonimo: `${termino} → ${destinos.join(", ")}` }, reason: m });
    return null;
  }, E2("Buscar lo entiende en menos de un minuto.", "Search understands it in under a minute."));
}

/* Apagar / encender un sinónimo (todas sus palabras de destino). */
export async function sinActivo(term: string, lang: string, encender: boolean): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof term !== "string" || term.length < 1 || term.length > 60 || !["es", "en"].includes(lang)) return no(E2("Ese sinónimo no existe.", "That synonym does not exist."));
  return hacer(async (c, s) => {
    const n = (await c.query(`update synonyms set active = $3, updated_at = now() where lower(term) = lower($1) and lang = $2 and target_kind in ('query', 'filter') and active <> $3`, [term, lang, encender])).rowCount ?? 0;
    if (!n) return encender ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    await auditar(c, { actor: s.id, action: encender ? "catalogo.sinonimo.encender" : "catalogo.sinonimo.apagar", targetKind: "synonym", targetId: term.toLowerCase(),
      before: { sinonimo: term.toLowerCase(), estado: encender ? "apagado" : "encendido" }, after: { estado: encender ? "encendido" : "apagado" }, reason: encender ? "Encendido desde Catálogo" : "Apagado desde Catálogo" });
    return null;
  }, encender ? E2("Encendido.", "On.") : E2("Apagado. Buscar deja de usarlo en menos de un minuto.", "Turned off. Search stops using it in under a minute."));
}

/* Un filtro de la página de categoría: sale o no sale en la hoja de filtros y en los rápidos. */
export async function filtroActivo(id: string, encender: boolean): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !/^\d{1,18}$/.test(id)) return no(E2("Ese filtro no existe.", "That filter does not exist."));
  return hacer(async (c, s) => {
    const f = (await c.query<{ category_id: string; es: string; active: boolean; cat: string }>(
      `select f.category_id, f.label->>'es' as es, f.active, k.name->>'es' as cat from filter_options f join categories k on k.id = f.category_id where f.id = $1::bigint for update of f`, [id])).rows[0];
    if (!f) return E2("Ese filtro no existe.", "That filter does not exist.");
    if (f.active === encender) return encender ? E2("Ya sale en la página.", "It already shows on the page.") : E2("Ya está apagado.", "It is already off.");
    await c.query(`update filter_options set active = $2 where id = $1::bigint`, [id, encender]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.filtro.encender" : "catalogo.filtro.apagar", targetKind: "filter", targetId: f.category_id,
      before: { filtro: `${f.cat} · ${f.es}`, estado: encender ? "apagado" : "visible" }, after: { estado: encender ? "visible" : "apagado" }, reason: encender ? "Encendido desde Catálogo" : "Apagado desde Catálogo" });
    return null;
  }, encender ? E2("Sale en la página.", "It shows on the page.") : E2("Apagado: ya no sale en la página.", "Turned off: it no longer shows on the page."));
}

export async function filtrosTodos(cat: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  return hacer(async (c, s) => {
    const n = (await c.query(`update filter_options set active = true where category_id = $1 and not active`, [cat])).rowCount ?? 0;
    if (!n) return E2("Ya están todos encendidos.", "They are all already on.");
    await auditar(c, { actor: s.id, action: "catalogo.filtro.encender", targetKind: "filter", targetId: cat, before: { estado: `${n} apagados` }, after: { estado: "todos visibles" }, reason: "Encender todos" });
    return null;
  }, E2("Todos salen en la página.", "All of them show on the page."));
}

/* Catálogo › Seguros: ocultar o volver a mostrar un seguro. Los consultorios que lo tenían lo conservan guardado y vuelve
   solo si se muestra otra vez; sus filtros (medicaid, seguro…) se recalculan ahora. */
export async function seguroVisible(key: string, mostrar: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof key !== "string" || !/^[a-z0-9_]{2,40}$/.test(key)) return no(E2("Ese seguro no existe.", "That insurance does not exist."));
  const m = limpio(motivo, 300);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ es: string; hidden: boolean }>(`select name->>'es' as es, hidden from insurers where key = $1 for update`, [key])).rows[0];
    if (!x) return E2("Ese seguro no existe.", "That insurance does not exist.");
    if (x.hidden === !mostrar) return mostrar ? E2("Ya sale.", "It already shows.") : E2("Ya está oculto.", "It is already hidden.");
    await c.query(`update insurers set hidden = $2, updated_at = now() where key = $1`, [key, !mostrar]);
    const negs = (await c.query<{ id: string }>(`select business_id as id from health_settings where $1 = any(insurers)`, [key])).rows;
    for (const b of negs) await recalcularFiltrosSP(c, b.id);
    await auditar(c, { actor: s.id, action: mostrar ? "catalogo.seguro.mostrar" : "catalogo.seguro.ocultar", targetKind: "insurer", targetId: key,
      before: { seguro: x.es, estado: mostrar ? "oculto" : "visible" }, after: { estado: mostrar ? "visible" : "oculto", consultorios: String(negs.length) }, reason: m });
    return null;
  }, mostrar ? E2("Sale otra vez en Tu herramienta y en las fichas.", "It shows again in Your tool and on the listings.") : E2("Oculto: ya no sale en Tu herramienta ni en las fichas.", "Hidden: it no longer shows in Your tool or on the listings."));
}


/* Catálogo › Vivienda justa (4ib · §3): solo un Admin agrega o apaga frases (cada cambio con su motivo en la auditoría; nada se borra). La
   frase nueva frena los anuncios desde el próximo guardado. Las de fábrica no se apagan (lib/vivienda-justa.ts). */
const SOLO_ADMIN = "Solo un Admin cambia la lista de vivienda justa.";
async function soloAdmin(s: Staff, fn: (c: PoolClient, s: Staff) => Promise<string | null>, ok: string): Promise<ResAdm> {
  const r = await tx((c) => fn(c, s));
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: ok };
}
export async function fraseAgregar(texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(SOLO_ADMIN);
  const t = limpio(texto, 80), m = /^(es|en)\s*[:·-]\s*(.+)$/i.exec(t);
  if (!m) return no(E2("Usa el formato idioma: frase (ej.: es: solo parejas).", "Use the format language: phrase (e.g.: es: solo parejas)."));
  const lang = m[1]!.toLowerCase(), frase = m[2]!.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  if (frase.length < 3 || frase.length > 60 || frase.split(" ").length < 2) return no(E2("La frase va de 2 palabras en adelante y hasta 60 letras.", "The phrase has 2 words or more and up to 60 letters."));
  return soloAdmin(s, async (c, s) => {
    const r = await c.query(`insert into fair_housing_phrases (phrase, lang, created_by, updated_by) values ($1, $2, $3, $3) on conflict do nothing`, [frase, lang, s.id]);
    if (!r.rowCount) return E2("Esa frase ya está en la lista.", "That phrase is already in the list.");
    await auditar(c, { actor: s.id, action: "catalogo.vivienda_justa.agregar", targetKind: "fair_housing", targetId: `${lang}:${frase}`, before: { frase: "—" }, after: { frase, idioma: lang }, reason: "Agregada desde Catálogo" });
    return null;
  }, E2("Agregada: los anuncios con esa frase ya no se guardan.", "Added: ads with that phrase are no longer saved."));
}
export async function fraseActiva(id: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(SOLO_ADMIN);
  if (typeof id !== "string" || !/^\d{1,18}$/.test(id)) return no(E2("Esa frase no existe.", "That phrase does not exist."));
  const m = limpio(motivo, 300);
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  const { esBase } = await import("@/lib/vivienda-justa");
  return soloAdmin(s, async (c, s) => {
    const x = (await c.query<{ phrase: string; lang: string; active: boolean }>(`select phrase, lang, active from fair_housing_phrases where id = $1::bigint for update`, [id])).rows[0];
    if (!x) return E2("Esa frase no existe.", "That phrase does not exist.");
    if (!encender && esBase(x.phrase)) return E2("Es de la lista de fábrica: no se apaga.", "It is on the factory list: it can’t be turned off.");
    if (x.active === encender) return encender ? E2("Ya está encendida.", "It is already on.") : E2("Ya está apagada.", "It is already off.");
    await c.query(`update fair_housing_phrases set active = $2, updated_by = $3, updated_at = now() where id = $1::bigint`, [id, encender, s.id]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.vivienda_justa.encender" : "catalogo.vivienda_justa.apagar", targetKind: "fair_housing", targetId: `${x.lang}:${x.phrase}`,
      before: { frase: x.phrase, estado: encender ? "apagada" : "encendida" }, after: { estado: encender ? "encendida" : "apagada" }, reason: m });
    return null;
  }, encender ? E2("Encendida.", "Turned on.") : E2("Apagada: ya no frena anuncios.", "Turned off: it no longer stops ads."));
}

/* Catálogo › Cargo del dealer (4ic): el tope de PA. Solo un Admin, con motivo y auditoría. Los cargos que pasan bajan al tope en la misma
   transacción (cada dealer queda en la auditoría); después los totales en la puerta de todos los carros se recalculan por lotes. */
export async function topeCargoDealer(dolares: string, motivo: string, confirmado: CambioPrecio[] | null = null): Promise<ResAdm & { confirma?: CambioPrecio[] }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia el tope del cargo del dealer.", "Only an Admin changes the dealer charge cap."));
  const leido = leerDolares(dolares);
  const m = limpio(motivo, 300);
  if (!leido.ok && String(dolares ?? "").trim()) return no(E2(leido.msg.es, leido.msg.en));
  const v = leido.ok ? leido.v / 100 : NaN;
  if (!(v >= 0 && v <= 2000)) return no(E2("Escribe el tope en dólares (de $0 a $2,000).", "Write the cap in dollars ($0 to $2,000)."));
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  const A = await import("@/lib/autos");
  // 5i · El tope es un valor de Configuración: lo escribe cambiarConfig (límites del catálogo, auditoría antes → después); los dealers que
  // pasan bajan en la misma transacción (cada uno queda en la auditoría).
  let bajados: string[] = [];
  const r = await cambiarConfig(s.id, "dealer_doc_fee_cap_cents", v * 100, m, { desde: "/admin/catalogo?tab=dealer", confirmado, tambien: async (c) => {
    const x = await A.cambiarTopeCargo(c, v * 100);
    if (!x) throw new Error("tope inválido");
    bajados = x.bajados;
    for (const b of x.bajados) await auditar(c, { actor: s.id, action: "autos.cargo.bajado_al_tope", targetKind: "business", targetId: b, before: { cargo: "sobre el tope" }, after: { cargo: `$${v}` }, reason: m });
  } });
  if (!r.ok) return { ok: false, mensaje: r.en ? E2(r.msg, r.en) : r.msg, confirma: r.confirma };
  const n = await A.recalcularTodosPorLotes();
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: E2(`Tope guardado: $${v}. ${bajados.length} dealers bajaron su cargo; ${n} negocios recalculados.`, `Cap saved: $${v}. ${bajados.length} dealers lowered their charge; ${n} businesses recalculated.`) };
}

/* Catálogo › Etiquetas de Auto (E-3): el rótulo ES/EN de ASE, inspector de PA y seguros. Permiso cat:editar; la lista de claves es cerrada; antes y después en la
   auditoría. Entrada «es: texto · en: text». */
export async function etiquetaGuardar(clave: string, texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return no(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  const { ETIQUETAS_EDITABLES } = await import("@/lib/esp-etiquetas");
  if (!(ETIQUETAS_EDITABLES as readonly string[]).includes(clave)) return no(E2("Esa etiqueta no existe.", "That tag does not exist."));
  const t = limpio(texto, 160), m = /^es\s*[:·-]\s*(.+?)\s*[·|]\s*en\s*[:·-]\s*(.+)$/i.exec(t);
  if (!m) return no(E2("Usa el formato: es: texto · en: text.", "Use the format: es: texto · en: text."));
  const nes = m[1]!.trim(), nen = m[2]!.trim();
  if (nes.length < 3 || nes.length > 60 || nen.length < 3 || nen.length > 60) return no(E2("Cada texto va de 3 a 60 letras.", "Each text is 3 to 60 letters."));
  const r = await tx(async (c) => {
    const a = (await c.query<{ es: string; en: string }>(`select es, en from esp_etiquetas where clave = $1 for update`, [clave])).rows[0];
    if (a && a.es === nes && a.en === nen) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`insert into esp_etiquetas (clave, es, en, updated_by) values ($1, $2, $3, $4) on conflict (clave) do update set es = excluded.es, en = excluded.en, updated_by = excluded.updated_by, updated_at = now()`, [clave, nes, nen, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.etiqueta_auto", targetKind: "esp_label", targetId: clave, before: a ? { es: a.es, en: a.en } : { es: "—", en: "—" }, after: { es: nes, en: nen }, reason: "Etiqueta de Auto editada desde Catálogo" });
    return null;
  });
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: E2("Guardado. Queda en la auditoría.", "Saved. It is in the audit log.") };
}

/* ── CA-4 · Catálogo abierto: la experiencia por subcategoría de cada categoría, sus familias y sus tipos de negocio ─────────────────────────────
   Plan «catalogo-abierto» (pieza CA-4; cambios 6, 7, 8, 9 y 15 de su revisión). Orden único de bloqueos: categoría → familias/tipos → subcategoría →
   perfil → plantilla. Encender la experiencia y cambiar el tipo de una subcategoría piden cat:encender (0523, solo Admin); lo demás, cat:editar.
   Todo con motivo y su renglón de auditoría (antes → después, con a cuántos negocios afecta). Nada se borra: familias y tipos se apagan. Las claves de
   los tipos no se inventan aquí (los checks de kind_override no las aceptarían): se renombran, se ordenan y se apagan. */
const CLAVE = /^[a-z0-9_]{2,40}$/;
const claveDe = (es: string) => sinAcento(es).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 36);
const negN = (n: number) => `${n} ${n === 1 ? "negocio" : "negocios"}`;

/* Encender o apagar la «Experiencia por subcategoría» de una categoría (categories.catalog_on). Encender exige, con la categoría bloqueada, al menos una
   familia encendida y un perfil que la use; apagar siempre se puede y no borra nada (perfiles, plantillas y servicios se quedan: la página vuelve a lo
   de antes). La auditoría dice a cuántos negocios de la categoría alcanza y cuántos tienen servicios del catálogo. */
export async function catExperiencia(cat: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof encender !== "boolean") return no(E2("Esa categoría no existe.", "That category does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ on: boolean; es: string }>(`select catalog_on as on, name->>'es' as es from categories where id = $1 for update`, [cat])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (k.on === encender) return encender ? E2("Ya está encendida.", "It is already on.") : E2("Ya está apagada.", "It is already off.");
    const fams = (await c.query<{ key: string }>(`select key from catalog_families where category_id = $1 and status = 'on' order by sort, key for share`, [cat])).rows.map((f) => f.key);
    // Solo cuentan los perfiles de subcategorías encendidas: uno en una subcategoría quitada o fusionada no se ve en ningún lado. En el orden del plan:
    // primero las subcategorías (así nadie las quita mientras tanto) y después sus perfiles.
    const subs = (await c.query<{ id: string }>(
      `select s.id from subcategories s where s.category_id = $1 and s.status = 'on'
          and exists (select 1 from subcategory_profiles p where p.subcategory_id = s.id and p.family = any($2::text[])) order by s.id for share`, [cat, fams])).rows.map((x) => x.id);
    const perfiles = subs.length ? (await c.query<{ sub: string }>(
      `select subcategory_id as sub from subcategory_profiles where subcategory_id = any($1::text[]) and family = any($2::text[]) order by subcategory_id for share`, [subs, fams])).rows.length : 0;
    if (encender && !fams.length) return E2("Para encenderla hace falta al menos una familia encendida.", "Turning it on needs at least one family that is on.");
    if (encender && !perfiles) return E2("Para encenderla hace falta al menos una subcategoría con su experiencia (perfil) que esté encendida.", "Turning it on needs at least one subcategory with its experience (profile) that is on.");
    // S-82 · Con un motor que todavía no cierra su dinero con la función común, la categoría espera.
    const faltan = encender ? pendientesDe(cat) : [];
    if (faltan.length) return E2(`Todavía no se enciende: falta terminar el dinero de ${faltan.length} ${faltan.length === 1 ? "motor" : "motores"} (${faltan.map((x) => x.archivo).join(", ")}).`, `Not yet: the money of ${faltan.length} ${faltan.length === 1 ? "engine" : "engines"} is not finished (${faltan.map((x) => x.archivo).join(", ")}).`);
    const n = (await c.query<{ negocios: number; servicios: number }>(
      `select (select count(*)::int from businesses b where b.category_id = $1 and b.status = 'active') as negocios,
              (select count(distinct i.business_id)::int from items i join subcategories s on s.id = i.subcategory_id where s.category_id = $1 and i.removed_at is null) as servicios`, [cat])).rows[0]!;
    const piden = encender ? (await c.query<SubPide>(PIDEN, [cat])).rows : [];
    const sinRegla = encender ? (await c.query<ClaseSinRegla>(SIN_REGLA, [cat])).rows : [];
    await c.query(`update categories set catalog_on = $2 where id = $1`, [cat, encender]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.cat.experiencia_encender" : "catalogo.cat.experiencia_apagar", targetKind: "category", targetId: cat,
      before: { categoria: k.es, experiencia: k.on ? "encendida" : "apagada" },
      after: { experiencia: encender ? "encendida" : "apagada", familias: fams.length, perfiles, negocios: negN(n.negocios), con_servicios_del_catalogo: negN(n.servicios), ...(piden.length ? { subcategorias_con_permiso: piden.length, sin_regla_en_ningun_estado: piden.filter((x) => x.control === "permiso" && !x.estados.length).length } : {}),
        ...(sinRegla.length ? { permisos_sin_regla: sinRegla.map((x) => `${PERMISO_ETIQ[x.clase]?.es ?? x.clase} (${[x.subs ? `${x.subs} ${x.subs === 1 ? "especialidad" : "especialidades"}` : "", x.sugeridos ? `${x.sugeridos} ${x.sugeridos === 1 ? "sugerido" : "sugeridos"}` : "", x.apagados ? `${x.apagados} ${x.apagados === 1 ? "sugerido apagado" : "sugeridos apagados"}` : ""].filter(Boolean).join(", ")})`).join("; ") } : {}) }, reason: m });
    return null;
  }, encender ? E2("Encendida. La página y el panel usan la experiencia de cada subcategoría.", "On. The page and the panel use each subcategory’s experience.")
    : E2("Apagada. Nada se borró: la página vuelve a lo de antes.", "Off. Nothing was deleted: the page goes back to how it was."), "encender");
}

/* Agregar una familia: «Nombre / Name». La clave sale del nombre en español (^[a-z0-9_]{2,40}$) y no cambia al renombrar. Entra al final. */
export async function famAgregar(cat: string, nombres: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  const nom = dosNombres(nombres, E2, 40), m = limpio(motivo);
  if (typeof nom === "string") return no(nom);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    // La categoría «for update» (no «for share»): dos altas a la vez, aun con cero familias (no hay fila que bloquear), van en fila; la segunda ve la
    // familia de la primera y dice «Ya hay una familia con ese nombre» en vez de chocar con la clave primaria (category_id, key).
    if (!(await c.query(`select 1 from categories where id = $1 for update`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const ya = (await c.query<{ key: string; name: { es: string; en?: string } }>(`select key, name from catalog_families where category_id = $1 for update`, [cat])).rows;
    if (ya.some((f) => sinAcento(f.name.es) === sinAcento(nom.es))) return E2("Ya hay una familia con ese nombre en esta categoría (si está apagada, enciéndela).", "There is already a family with that name in this category (if it is off, turn it on).");
    const base = claveDe(nom.es), usadas = new Set(ya.map((f) => f.key));
    let key = base; for (let i = 2; usadas.has(key); i++) key = `${base}_${i}`;
    if (!CLAVE.test(key)) return E2("El nombre en español necesita al menos dos letras o números.", "The Spanish name needs at least two letters or digits.");
    await c.query(`insert into catalog_families (category_id, key, sort, name, updated_by) values ($1, $2, (select coalesce(max(sort), 0) + 1 from catalog_families where category_id = $1), $3::jsonb, $4)`,
      [cat, key, JSON.stringify(nom), s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.familia.agregar", targetKind: "category", targetId: cat, before: { familia: "—" }, after: { familia: nom.es, nombre_en: nom.en, clave: key }, reason: m });
    return null;
  }, E2("Familia agregada. Ya se puede elegir en la experiencia de cada subcategoría.", "Family added. It can now be picked in each subcategory’s experience."));
}

/* Renombrar una familia (la clave no cambia: los perfiles la conocen por su clave). */
export async function famNombre(cat: string, key: string, nombres: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key)) return no(E2("Esa familia no existe.", "That family does not exist."));
  const nom = dosNombres(nombres, E2, 40), m = limpio(motivo);
  if (typeof nom === "string") return no(nom);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const f = (await c.query<{ name: { es: string; en?: string } }>(`select name from catalog_families where category_id = $1 and key = $2 for update`, [cat, key])).rows[0];
    if (!f) return E2("Esa familia no existe.", "That family does not exist.");
    if (f.name.es === nom.es && (f.name.en || f.name.es) === nom.en) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update catalog_families set name = $3::jsonb, updated_at = now(), updated_by = $4 where category_id = $1 and key = $2`, [cat, key, JSON.stringify(nom), s.id]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = $1 and p.family = $2`, [cat, key])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.familia.nombre", targetKind: "category", targetId: cat, before: { familia: f.name.es, nombre_en: f.name.en || f.name.es, clave: key },
      after: { familia: nom.es, nombre_en: nom.en, perfiles: n }, reason: m });
    return null;
  }, E2("Nombre cambiado. La clave sigue igual.", "Name changed. The key stays the same."));
}

/* Subir o bajar una familia o un tipo un lugar (renumera la categoría entera, sin huecos ni empates). */
export async function famMover(cat: string, key: string, dir: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key) || (dir !== 1 && dir !== -1)) return no(E2("Esa familia no existe.", "That family does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const filas = (await c.query<{ key: string; es: string }>(`select key, name->>'es' as es from catalog_families where category_id = $1 order by sort, key for update`, [cat])).rows;
    const orden = filas.map((f) => f.key), i = orden.indexOf(key), j = i + dir;
    if (i < 0) return E2("Esa familia no existe.", "That family does not exist.");
    if (j < 0 || j >= orden.length) return E2("Ya está en ese extremo.", "It is already at that end.");
    [orden[i], orden[j]] = [orden[j]!, orden[i]!];
    await c.query(`update catalog_families t set sort = o.n::smallint, updated_at = now() from unnest($2::text[]) with ordinality as o(key, n) where t.category_id = $1 and t.key = o.key and t.sort <> o.n`, [cat, orden]);
    await auditar(c, { actor: s.id, action: "catalogo.familia.orden", targetKind: "category", targetId: cat, before: { familia: filas[i]!.es, lugar: i + 1 }, after: { lugar: j + 1 }, reason: m });
    return null;
  }, E2("Orden cambiado.", "Order changed."));
}
export async function tipoMover(cat: string, key: string, dir: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key) || (dir !== 1 && dir !== -1)) return no(E2("Ese tipo no existe.", "That type does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const filas = (await c.query<{ key: string; es: string }>(`select key, name->>'es' as es from catalog_business_types where category_id = $1 order by sort, key for update`, [cat])).rows;
    const orden = filas.map((f) => f.key), i = orden.indexOf(key), j = i + dir;
    if (i < 0) return E2("Ese tipo no existe.", "That type does not exist.");
    if (j < 0 || j >= orden.length) return E2("Ya está en ese extremo.", "It is already at that end.");
    [orden[i], orden[j]] = [orden[j]!, orden[i]!];
    await c.query(`update catalog_business_types t set sort = o.n::smallint, updated_at = now() from unnest($2::text[]) with ordinality as o(key, n) where t.category_id = $1 and t.key = o.key and t.sort <> o.n`, [cat, orden]);
    await auditar(c, { actor: s.id, action: "catalogo.tipo.orden", targetKind: "category", targetId: cat, before: { tipo: filas[i]!.es, lugar: i + 1 }, after: { lugar: j + 1 }, reason: m });
    return null;
  }, E2("Orden cambiado.", "Order changed."));
}

/* Apagar o encender una familia. Apagar una que nombra algún perfil se rechaza (lo dice aquí y, si se colara, el disparador de la 0519). */
export async function famEstado(cat: string, key: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key) || typeof encender !== "boolean") return no(E2("Esa familia no existe.", "That family does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const f = (await c.query<{ es: string; status: string }>(`select name->>'es' as es, status from catalog_families where category_id = $1 and key = $2 for update`, [cat, key])).rows[0];
    if (!f) return E2("Esa familia no existe.", "That family does not exist.");
    if ((f.status === "on") === encender) return encender ? E2("Ya está encendida.", "It is already on.") : E2("Ya está apagada.", "It is already off.");
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from subcategory_profiles p join subcategories s on s.id = p.subcategory_id where s.category_id = $1 and p.family = $2`, [cat, key])).rows[0]!.n;
    if (!encender && n) return E2(`No se puede apagar: la usan ${n} ${n === 1 ? "perfil" : "perfiles"}. Cámbialos de familia primero.`, `It can’t be turned off: ${n} ${n === 1 ? "profile uses" : "profiles use"} it. Move them to another family first.`);
    await c.query(`update catalog_families set status = $3, updated_at = now(), updated_by = $4 where category_id = $1 and key = $2`, [cat, key, encender ? "on" : "off", s.id]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.familia.encender" : "catalogo.familia.apagar", targetKind: "category", targetId: cat,
      before: { familia: f.es, estado: f.status === "on" ? "encendida" : "apagada" }, after: { estado: encender ? "encendida" : "apagada", perfiles: n }, reason: m });
    return null;
  }, encender ? E2("Encendida: ya se puede elegir.", "On: it can be picked.") : E2("Apagada. Nada se borró.", "Off. Nothing was deleted."));
}

/* Renombrar un tipo de negocio (la clave no cambia). */
export async function tipoNombre(cat: string, key: string, nombres: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key)) return no(E2("Ese tipo no existe.", "That type does not exist."));
  const nom = dosNombres(nombres, E2, 60), m = limpio(motivo);
  if (typeof nom === "string") return no(nom);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const t = (await c.query<{ name: { es: string; en: string } }>(`select name from catalog_business_types where category_id = $1 and key = $2 for update`, [cat, key])).rows[0];
    if (!t) return E2("Ese tipo no existe.", "That type does not exist.");
    if (t.name.es === nom.es && t.name.en === nom.en) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update catalog_business_types set name = $3::jsonb, updated_at = now() where category_id = $1 and key = $2`, [cat, key, JSON.stringify(nom)]);
    await auditar(c, { actor: s.id, action: "catalogo.tipo.nombre", targetKind: "category", targetId: cat, before: { tipo: t.name.es, nombre_en: t.name.en, clave: key }, after: { tipo: nom.es, nombre_en: nom.en }, reason: m });
    return null;
  }, E2("Nombre cambiado. El flujo de los negocios no cambia.", "Name changed. Businesses’ flow doesn’t change."));
}

/* Apagar o encender un tipo de negocio. No se apaga el por defecto ni uno en uso (subcategorías que lo tienen o negocios que lo tienen forzado). */
export async function tipoEstado(cat: string, key: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat) || typeof key !== "string" || !CLAVE.test(key) || typeof encender !== "boolean") return no(E2("Ese tipo no existe.", "That type does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const t = (await c.query<{ es: string; status: string; defecto: boolean }>(`select name->>'es' as es, status, is_default as defecto from catalog_business_types where category_id = $1 and key = $2 for update`, [cat, key])).rows[0];
    if (!t) return E2("Ese tipo no existe.", "That type does not exist.");
    if ((t.status === "on") === encender) return encender ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    if (!encender && t.defecto) return E2("Es el tipo por defecto de la categoría: no se apaga.", "It is the category’s default type: it can’t be turned off.");
    const u = (await c.query<{ subs: number; forzados: number }>(
      `select (select count(*)::int from subcategories where category_id = $1 and business_type = $2) as subs,
              (select count(*)::int from (${FORZADOS}) f join businesses b on b.id = f.business_id where b.category_id = $1 and f.kind_override = $2) as forzados`, [cat, key])).rows[0]!;
    if (!encender && (u.subs || u.forzados)) return E2(`No se puede apagar: lo tienen ${u.subs} ${u.subs === 1 ? "subcategoría" : "subcategorías"} y ${negN(u.forzados)} con el tipo forzado. Cámbialos primero.`,
      `It can’t be turned off: ${u.subs} ${u.subs === 1 ? "subcategory has" : "subcategories have"} it and ${u.forzados} ${u.forzados === 1 ? "business has" : "businesses have"} it forced. Change them first.`);
    await c.query(`update catalog_business_types set status = $3, updated_at = now() where category_id = $1 and key = $2`, [cat, key, encender ? "on" : "off"]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.tipo.encender" : "catalogo.tipo.apagar", targetKind: "category", targetId: cat,
      before: { tipo: t.es, estado: t.status === "on" ? "encendido" : "apagado" }, after: { estado: encender ? "encendido" : "apagado" }, reason: m });
    return null;
  }, encender ? E2("Encendido: ya se puede elegir.", "On: it can be picked.") : E2("Apagado. Nada se borró.", "Off. Nothing was deleted."));
}

/* El tipo de negocio de una subcategoría (cat:encender): cambia el flujo de los negocios que la tienen y no lo tienen forzado. La auditoría guarda
   antes → después y cuántos negocios cambian de flujo (el tipo de cada negocio se calcula al leer con tipo_negocio, 0520: antes y después del cambio), y los
   que cambian quedan marcados para rehacer su tarjeta y sus filtros (conTipo; antes nadie los recalculaba: hallazgo C). */
export async function subTipo(id: string, tipo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id) || typeof tipo !== "string" || !CLAVE.test(tipo)) return no(E2("Elige un tipo de negocio de esta categoría.", "Pick a business type from this category."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const de = (await c.query<{ cat: string }>(`select category_id as cat from subcategories where id = $1`, [id])).rows[0];
    if (!de) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (!(await c.query(`select 1 from categories where id = $1 for share`, [de.cat])).rowCount) return E2("Esa categoría no existe.", "That category does not exist.");
    const ts = (await c.query<{ key: string; es: string; defecto: boolean; rango: number }>(
      `select t.key, t.name->>'es' as es, t.is_default as defecto,
              coalesce((select min(s.business_type_rank) from subcategories s where s.category_id = t.category_id and s.business_type = t.key and s.business_type_rank < 1000), 1000)::int as rango
         from catalog_business_types t where t.category_id = $1 order by t.sort for share`, [de.cat])).rows;
    const t = ts.find((x) => x.key === tipo);
    if (!t) return E2("Elige un tipo de negocio de esta categoría.", "Pick a business type from this category.");
    const x = (await c.query<{ cat: string; es: string; tipo: string | null }>(`select category_id as cat, name->>'es' as es, business_type as tipo from subcategories where id = $1 for update`, [id])).rows[0];
    if (!x || x.cat !== de.cat) return E2("Esa subcategoría cambió de categoría: vuelve a abrirla.", "That subcategory changed category: open it again.");
    if (x.tipo === tipo) return E2("Ya tiene ese tipo.", "It already has that type.");
    const { cambian, con } = await conTipo(c, s, E2, id, "negocios", () => c.query(`update subcategories set business_type = $2, business_type_rank = $3 where id = $1`, [id, tipo, t.defecto ? 1000 : t.rango]));
    const antesEs = ts.find((y) => y.key === x.tipo)?.es ?? x.tipo ?? "—";
    await auditar(c, { actor: s.id, action: "catalogo.sub.tipo", targetKind: "subcategory", targetId: id, before: { subcategoria: x.es, tipo: antesEs },
      after: { tipo: t.es, negocios: deTipo(cambian), con_la_subcategoria: negN(con) }, reason: m });
    return null;
  }, E2("Tipo cambiado. Los negocios sin tipo forzado siguen el nuevo al momento.", "Type changed. Businesses without a forced type follow the new one right away."), "encender");
}
