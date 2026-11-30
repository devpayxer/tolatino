"use server";
/* Acciones del Catálogo (ADM-CAT). Permiso cat:editar; cada cambio queda en la auditoría con lo que afecta
   («afecta a N negocios»). Nada se borra: una subcategoría quitada, un sinónimo o un filtro apagado vuelven con un toque.
   Lo leen la página de categoría (al instante) y Buscar (en menos de un minuto: tiene 60 s de memoria). */
import { cambiarConfig } from "@/lib/config";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { db, tx } from "@/lib/db";
import { mismoOrigen } from "@/lib/cuenta";
import { LIMITES_PLAN, MODULOS_POR_CIUDAD, type DiaPlantilla } from "@/lib/admin-catalogo";
import { recalcularFiltrosSP } from "@/lib/salud-pro";
import { claveMosaico, mosaicosConFoto, type Pagina } from "@/lib/categoria";
import type { ResAdm } from "./acciones-colas";
import { esSuNegocio } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max = 500) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const sinAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const CAT = /^NEG-[A-Z]+$/, SUB = /^NEG-[A-Z]+-\d{2,3}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
class FotoNoAdjunta extends Error {} // lanzada dentro de la transacción: deshace todo el pedido (ni la portada ni la auditoría)
const listo = () => { revalidatePath("/admin/catalogo"); };

async function hacer(fn: (c: PoolClient, s: Staff) => Promise<string | null>, ok: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return no(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  const r = await tx((c) => fn(c, s));
  if (r) return no(r);
  listo();
  return { ok: true, mensaje: ok };
}

/* Agregar subcategoría: «Nombre en español / Name in English». Entra al final de su categoría con el código siguiente
   (NEG-<CAT>-<NN>) y Buscar la conoce. */
export async function subAgregar(cat: string, nombres: string, motivo: string): Promise<ResAdm> {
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
    const ya = (await c.query(`select 1 from subcategories where category_id = $1 and (lower(unaccent(name->>'es')) = lower(unaccent($2)) or lower(unaccent(name->>'en')) = lower(unaccent($3)))`, [cat, nomEs, nomEn ?? nomEs])).rowCount;
    if (ya) return E2("Ya existe una subcategoría con ese nombre en esta categoría.", "A subcategory with that name already exists in this category.");
    // 9n · El número sigue al más alto de los códigos de esta categoría, estén donde estén: una subcategoría movida conserva su código
    // (NEG-FOOD-10 en Mercados) y el siguiente de Comida nunca lo repite.
    const sig = (await c.query<{ n: number; sort: number }>(
      `select coalesce((select max(substring(id from '-(\\d+)$')::int) from subcategories where id like $1 || '-%'), 0) + 1 as n,
              coalesce((select max(sort) from subcategories where category_id = $1), 0) + 1 as sort`, [cat])).rows[0]!;
    const id = `${cat}-${String(sig.n).padStart(2, "0")}`;
    await c.query(`insert into subcategories (id, category_id, sort, name, created_by) values ($1, $2, $3, $4::jsonb, $5)`, [id, cat, sig.sort, JSON.stringify({ es: nomEs, en: nomEn || nomEs }), s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.agregar", targetKind: "subcategory", targetId: id, before: { subcategoria: "—" }, after: { subcategoria: nomEs }, reason: m });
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
    await c.query(`update subcategories set status = $2, status_reason = $3, status_at = now(), updated_at = now() where id = $1`, [id, encender ? "on" : "off", encender ? null : m]);
    const n = (await c.query<{ n: number }>(`select catalogo_refrescar_docs($1) as n`, [id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.restaurar" : "catalogo.sub.quitar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, estado: encender ? "quitada" : "en la página" }, after: { estado: encender ? "en la página" : "quitada", negocios: `${n} ${n === 1 ? "negocio" : "negocios"}` }, reason: m });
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
  return hacer(async (c, s) => {
    const x = (await c.query<{ cat: string; es: string; en: string; status: string; desde: string }>(
      `select s.category_id as cat, s.name->>'es' as es, coalesce(s.name->>'en', s.name->>'es') as en, s.status, k.name->>'es' as desde
         from subcategories s join categories k on k.id = s.category_id where s.id = $1 for update of s`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (x.status === "merged") return E2("Está fusionada: sepárala antes de moverla.", "It is merged: split it before moving it.");
    if (x.cat === cat) return E2("Ya está en esa categoría.", "It is already in that category.");
    const d = (await c.query<{ es: string }>(`select name->>'es' as es from categories where id = $1 for update`, [cat])).rows[0];
    if (!d) return E2("Esa categoría no existe.", "That category does not exist.");
    const ya = (await c.query(`select 1 from subcategories where category_id = $1 and status <> 'merged' and (lower(unaccent(name->>'es')) = lower(unaccent($2)) or lower(unaccent(name->>'en')) = lower(unaccent($3)))`, [cat, x.es, x.en])).rowCount;
    if (ya) return `${d.es} ya tiene una subcategoría con ese nombre: fusiónalas en vez de moverla.`;
    await c.query(`update subcategories set category_id = $2, sort = (select coalesce(max(sort), 0) + 1 from subcategories where category_id = $2), updated_at = now() where id = $1`, [id, cat]);
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from businesses where subcategory_ids @> array[$1] and status = 'active'`, [id])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.sub.mover", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, categoria: x.desde }, after: { categoria: d.es, negocios: negociosTxt(n) }, reason: m });
    return null;
  }, E2("Movida. Sale en su categoría nueva; los negocios conservan la etiqueta.", "Moved. It shows in its new category; the businesses keep the tag."));
}

/* Fusionar A en B (de la misma categoría): los negocios con A pasan a B, los sinónimos de A llevan a B y el nombre de A queda como sinónimo
   de B. A queda «fusionada» (nada se borra) y «Separar» lo devuelve todo (catalogo_fusionar / catalogo_separar, 0179). */
export async function subFusionar(id: string, destino: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id) || typeof destino !== "string" || !SUB.test(destino)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  if (id === destino) return no(E2("Elige otra subcategoría.", "Pick another subcategory."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const r = (await c.query<{ id: string; cat: string; es: string; status: string }>(
      `select id, category_id as cat, name->>'es' as es, status from subcategories where id = any($1::text[]) order by id for update`, [[id, destino]])).rows;
    const a = r.find((x) => x.id === id), b = r.find((x) => x.id === destino);
    if (!a || !b) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (a.status === "merged") return E2("Ya está fusionada.", "It is already merged.");
    if (b.status !== "on") return `«${b.es}» no está en la página: restáurala antes de fusionar.`;
    if (a.cat !== b.cat) return E2("Solo se fusiona con una de su misma categoría (muévela antes).", "It only merges with one in its own category (move it first).");
    const fid = (await c.query<{ id: string }>(`select catalogo_fusionar($1, $2, $3::uuid, $4)::text as id`, [id, destino, s.id, m])).rows[0]!.id;
    const f = (await c.query<{ n: number; syn: number }>(`select cardinality(business_ids) as n, cardinality(syn_new) as syn from subcategory_merges where id = $1::bigint`, [fid])).rows[0]!;
    await auditar(c, { actor: s.id, action: "catalogo.sub.fusionar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: a.es, negocios: negociosTxt(f.n) }, after: { fusionada_en: b.es, sinonimos: `${f.syn} nuevos` }, reason: m });
    return null;
  }, E2("Fusionada. Sus negocios ya salen en la otra; «Separar» la devuelve.", "Merged. Its businesses now show under the other one; “Split” brings it back."));
}

/* Separar: deshace la fusión viva de A (A vuelve a sus negocios; los sinónimos vuelven como estaban). */
export async function subSeparar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !SUB.test(id)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ es: string; into_es: string | null; viva: boolean }>(
      `select s.name->>'es' as es, d.name->>'es' as into_es, exists (select 1 from subcategory_merges m where m.from_id = s.id and m.undone_at is null) as viva
         from subcategories s left join subcategories d on d.id = s.merged_into where s.id = $1 for update of s`, [id])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (!x.viva) return E2("No está fusionada.", "It is not merged.");
    const n = (await c.query<{ n: number }>(`select catalogo_separar($1, $2::uuid, $3) as n`, [id, s.id, m])).rows[0]!.n;
    await auditar(c, { actor: s.id, action: "catalogo.sub.separar", targetKind: "subcategory", targetId: id,
      before: { subcategoria: x.es, estado: `fusionada en ${x.into_es ?? "otra"}` }, after: { estado: "en la página", negocios: negociosTxt(n) }, reason: m });
    return null;
  }, E2("Separada. Vuelve a sus negocios.", "Split. Its businesses come back."));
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

/* Portada de la página de una categoría (Catálogo › la categoría › «Portada de la página»): la foto de /c/<categoría>. La foto la sube un Admin por la misma
   ruta de las fotos públicas (/api/medios: pasa por la revisión automática, decisión AJ; una retenida o rechazada no devuelve id y no llega aquí). Aquí se
   PONE: todo o nada dentro de una transacción. La foto pedida tiene que ser de quien la pone, visible, pública y de nuestro almacén (/medios/n/…); si no se
   puede adjuntar (no es suya, ya pasó a privada o a revisión, ya se usó) se lanza y se deshace TODO («Esa foto no existe.», nunca ok sin ella: guardián
   fotosAdjuntarTodoONada). La foto pasa a ser DE LA CATEGORÍA (media.owner_kind 'category', 0214); la anterior queda «removed/replaced» (nada se borra).
   categories.page_admin solo lleva la clave «hero» (lo demás de la página sigue de fábrica; la semilla nunca lo toca) y SOLO se escribe aquí (guardián
   portadaCategoriaDelEquipo). La página lee sin memoria (force-dynamic): el cambio se ve en la siguiente carga. */
export async function catPortada(cat: string, mediaId: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return no(E2("Esa foto no existe.", "That photo does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!(await mismoOrigen())) return no(E2("No permitido.", "Not allowed."));
  try {
    return await hacer(async (c, s) => {
      const k = (await c.query<{ es: string; fab: string | null; ya: string | null }>(
        `select name->>'es' as es, page->>'hero' as fab, page_admin->>'hero' as ya from categories where id = $1 and page ? 'title' for update`, [cat])).rows[0];
      if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
      // 30 nov (0260 · revisión de Fable, M12b, la DECISIÓN TOMADA «Tu negocio») · Ni una foto de su propio negocio (el mismo contenido, sha256, que una
      // foto de un negocio suyo: sus_negocios) en la portada o un mosaico de una categoría: sería destacar su negocio. Guardián equipoNoActuaSobreSuNegocio.
      const suya = (await c.query<{ n: string[] }>(`select array(select distinct x.owner_id from media x where x.owner_kind = 'business' and x.owner_id = any(sus_negocios($2::uuid))
          and x.sha256 = (select y.sha256 from media y where y.id = $1::uuid)) as n`, [mediaId, s.id])).rows[0]?.n ?? [];
      if (await esSuNegocio(c, s.id, ...suya)) return E2("Esa foto es de un negocio tuyo (la misma que tiene un negocio del que eres dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la portada de una categoría la pone otra persona del equipo.", "That photo belongs to a business of yours (the same one a business you own or are on the team of has, or an account merged with yours does): another team member sets a category cover.");
      const f = (await c.query<{ url: string }>(
        `update media set owner_kind = 'category', owner_id = $1, sort = 0 where id = $2::uuid and owner_kind = 'user' and uploaded_by = $3 and owner_id = $3::text
            and status = 'visible' and not rev_sin_c2 and not private and purged_at is null and url like '/medios/n/%' returning url`, [cat, mediaId, s.id])).rows[0];
      if (!f) throw new FotoNoAdjunta();
      await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $3, removed_at = now() where owner_kind = 'category' and owner_id = $1 and status in ('visible', 'review') and id <> $2::uuid`, [cat, mediaId, s.id]);
      await c.query(`update categories set page_admin = jsonb_set(coalesce(page_admin, '{}'::jsonb), '{hero}', to_jsonb($2::text)), updated_at = now() where id = $1`, [cat, f.url]);
      await auditar(c, { actor: s.id, action: "catalogo.cat.portada", targetKind: "category", targetId: cat,
        before: { categoria: k.es, portada: k.ya ? `foto del equipo · ${k.ya}` : "de fábrica" }, after: { portada: `foto del equipo · ${f.url}` }, reason: m });
      return null;
    }, E2("Portada cambiada. Ya se ve en la página de la categoría.", "Cover changed. It now shows on the category page."));
  } catch (e) { if (e instanceof FotoNoAdjunta) return no(E2("Esa foto no existe.", "That photo does not exist.")); throw e; }
}

/* Volver a la portada de fábrica: quita la clave «hero» de page_admin (la página vuelve a categories.page) y deja la foto del equipo «removed/replaced». */
/* 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Solo lectura: si la foto recién subida es la de un negocio suyo (el mismo contenido, sha256, que una
   foto de un negocio suyo), con la MISMA consulta y la misma regla que catPortada y catMosaico. La pantalla no ofrece «Poner de portada» ni «Poner en el
   mosaico» y lo dice; las dos lo vuelven a exigir al guardar. No escribe nada. Guardián equipoNoActuaSobreSuNegocio. */
export async function catFotoSuya(mediaId: string): Promise<boolean> {
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return false;
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return false;
  const n = (await db().query<{ n: string[] }>(`select array(select distinct x.owner_id from media x where x.owner_kind = 'business' and x.owner_id = any(sus_negocios($2::uuid))
      and x.sha256 = (select y.sha256 from media y where y.id = $1::uuid)) as n`, [mediaId, s.id])).rows[0]?.n ?? [];
  const suya = await esSuNegocio(db(), s.id, ...n);
  return suya;
}

export async function catPortadaFabrica(cat: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!(await mismoOrigen())) return no(E2("No permitido.", "Not allowed."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; ya: string | null }>(`select name->>'es' as es, page_admin->>'hero' as ya from categories where id = $1 for update`, [cat])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (!k.ya) return E2("Ya tiene la portada de fábrica.", "It already has the factory cover.");
    await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $2, removed_at = now() where owner_kind = 'category' and owner_id = $1 and status in ('visible', 'review')`, [cat, s.id]);
    await c.query(`update categories set page_admin = coalesce(page_admin, '{}'::jsonb) - 'hero', updated_at = now() where id = $1`, [cat]);
    await auditar(c, { actor: s.id, action: "catalogo.cat.portada_fabrica", targetKind: "category", targetId: cat,
      before: { categoria: k.es, portada: `foto del equipo · ${k.ya}` }, after: { portada: "de fábrica" }, reason: m });
    return null;
  }, E2("Vuelve la portada de fábrica.", "The factory cover is back."));
}

/* Mosaicos de la página de una categoría (Catálogo › la categoría › «Mosaicos de la página», 0217): la foto de cada mosaico de subcategoría de
   /c/<categoría> (filas de fotos y capítulos), incluidos los que salían en gris porque su foto de origen ya no existe. Mismas
   garantías que la portada: la foto la sube un Admin por la ruta de las fotos públicas (revisión automática, AJ) y aquí se PONE, todo o nada; si no
   se puede adjuntar (no es suya, pasó a privada o a revisión, ya se usó) se lanza y se deshace TODO («Esa foto no existe.»). La clave del mosaico
   tiene que ser uno de los mosaicos con foto de ESTA página (la de ?sub=<clave>); la foto pasa a ser DE ESE MOSAICO (media.owner_kind 'category',
   owner_id '<categoría>/<clave>': no la confunde la portada, que es owner_id = la categoría) y la anterior queda «removed/replaced». En
   categories.page_admin solo se toca la clave de ese mosaico dentro de «tiles» (la base lo impone: 0217), SOLO aquí (guardián
   mosaicosCategoriaDelEquipo). La página pinta la del equipo mientras siga visible; si no, la original; sin original, el gris. */
export async function catMosaico(cat: string, clave: string, mediaId: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (!claveMosaico(clave)) return no(E2("Ese mosaico no existe.", "That tile does not exist."));
  if (typeof mediaId !== "string" || !UUID.test(mediaId)) return no(E2("Esa foto no existe.", "That photo does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!(await mismoOrigen())) return no(E2("No permitido.", "Not allowed."));
  try {
    return await hacer(async (c, s) => {
      const k = (await c.query<{ es: string; page: Pagina; ya: string | null }>(
        `select name->>'es' as es, page, page_admin->'tiles'->>$2 as ya from categories where id = $1 and page ? 'title' for update`, [cat, clave])).rows[0];
      if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
      const t = mosaicosConFoto(k.page).find((x) => x.key === clave);
      if (!t) return E2("Ese mosaico no existe.", "That tile does not exist.");
      // 30 nov (0260 · revisión de Fable, M12b, la DECISIÓN TOMADA «Tu negocio») · Ni una foto de su propio negocio (el mismo contenido, sha256, que una
      // foto de un negocio suyo: sus_negocios) en la portada o un mosaico de una categoría: sería destacar su negocio. Guardián equipoNoActuaSobreSuNegocio.
      const suya = (await c.query<{ n: string[] }>(`select array(select distinct x.owner_id from media x where x.owner_kind = 'business' and x.owner_id = any(sus_negocios($2::uuid))
          and x.sha256 = (select y.sha256 from media y where y.id = $1::uuid)) as n`, [mediaId, s.id])).rows[0]?.n ?? [];
      if (await esSuNegocio(c, s.id, ...suya)) return E2("Esa foto es de un negocio tuyo (la misma que tiene un negocio del que eres dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): la portada de una categoría la pone otra persona del equipo.", "That photo belongs to a business of yours (the same one a business you own or are on the team of has, or an account merged with yours does): another team member sets a category cover.");
      const f = (await c.query<{ url: string }>(
        `update media set owner_kind = 'category', owner_id = $1, sort = 0 where id = $2::uuid and owner_kind = 'user' and uploaded_by = $3 and owner_id = $3::text
            and status = 'visible' and not rev_sin_c2 and not private and purged_at is null and url like '/medios/n/%' returning url`, [`${cat}/${clave}`, mediaId, s.id])).rows[0];
      if (!f) throw new FotoNoAdjunta();
      await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $3, removed_at = now() where owner_kind = 'category' and owner_id = $1 and status in ('visible', 'review') and id <> $2::uuid`, [`${cat}/${clave}`, mediaId, s.id]);
      await c.query(`update categories set page_admin = jsonb_set(coalesce(page_admin, '{}'::jsonb), '{tiles}', coalesce(page_admin->'tiles', '{}'::jsonb) || jsonb_build_object($2::text, $3::text)), updated_at = now() where id = $1`, [cat, clave, f.url]);
      await auditar(c, { actor: s.id, action: "catalogo.cat.mosaico", targetKind: "category", targetId: cat,
        before: { categoria: k.es, mosaico: t.label.es, foto: k.ya ? `foto del equipo · ${k.ya}` : t.photo ? "la original" : "sin foto" }, after: { foto: `foto del equipo · ${f.url}` }, reason: m });
      return null;
    }, E2("Mosaico cambiado. Ya se ve en la página de la categoría.", "Tile changed. It now shows on the category page."));
  } catch (e) { if (e instanceof FotoNoAdjunta) return no(E2("Esa foto no existe.", "That photo does not exist.")); throw e; }
}

/* Volver a la foto original de un mosaico: quita SOLO la clave de ese mosaico de page_admin.tiles (sin mosaicos del equipo, la clave «tiles» se va
   y page_admin queda como estaba) y deja su foto del equipo «removed/replaced». Sin original, el mosaico vuelve al gris. */
export async function catMosaicoOriginal(cat: string, clave: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof cat !== "string" || !CAT.test(cat)) return no(E2("Esa categoría no existe.", "That category does not exist."));
  if (!claveMosaico(clave)) return no(E2("Ese mosaico no existe.", "That tile does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  if (!(await mismoOrigen())) return no(E2("No permitido.", "Not allowed."));
  return hacer(async (c, s) => {
    const k = (await c.query<{ es: string; page: Pagina | null; ya: string | null }>(
      `select name->>'es' as es, page, page_admin->'tiles'->>$2 as ya from categories where id = $1 for update`, [cat, clave])).rows[0];
    if (!k) return E2("Esa categoría no existe.", "That category does not exist.");
    if (!k.ya) return E2("Ese mosaico ya tiene su foto original.", "That tile already has its original photo.");
    const t = k.page && "title" in k.page ? mosaicosConFoto(k.page).find((x) => x.key === clave) : undefined;
    await c.query(`update media set status = 'removed', removed_reason = 'replaced', removed_by = $2, removed_at = now() where owner_kind = 'category' and owner_id = $1 and status in ('visible', 'review')`, [`${cat}/${clave}`, s.id]);
    await c.query(`update categories set page_admin = case when (page_admin->'tiles') - $2::text = '{}'::jsonb then page_admin - 'tiles'
                     else jsonb_set(page_admin, '{tiles}', (page_admin->'tiles') - $2::text) end, updated_at = now() where id = $1`, [cat, clave]);
    await auditar(c, { actor: s.id, action: "catalogo.cat.mosaico_original", targetKind: "category", targetId: cat,
      before: { categoria: k.es, mosaico: t?.label.es ?? clave, foto: `foto del equipo · ${k.ya}` }, after: { foto: t?.photo ? "la original" : "sin foto" }, reason: m });
    return null;
  }, E2("Vuelve la foto original del mosaico.", "The tile’s original photo is back."));
}

/* Límites Free/Pro por módulo: son valores de Configuración (lib/config.ts, cambiarConfig: límites, auditoría antes → después en la misma
   transacción). Solo un Admin, como en Configuración. Los leen la ficha, los pedidos, el panel y Publica tu negocio. */
export async function limiteCambiar(key: string, valorTxt: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin" || !s.puede("cat", "editar")) return no(E2("Solo un Admin cambia los límites del plan.", "Only an Admin changes the plan limits."));
  if (!LIMITES_PLAN.some((l) => l.key === key)) return no(E2("Ese límite no existe.", "That limit does not exist."));
  const r = await cambiarConfig(s.id, key, String(valorTxt ?? ""), limpio(motivo, 300), { desde: "/admin/catalogo?tab=mod" });
  if (!r.ok) return no(r.msg);
  listo();
  return { ok: true, mensaje: E2(`Guardado: ${r.v}. Aplica desde ahora en todas las ciudades.`, `Saved: ${r.v}. It applies from now on in every city.`) };
}

/* Sinónimo nuevo: «palabra → sinónimo1, sinónimo2». Sin acentos, en minúsculas. */
export async function sinAgregar(texto: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const t = limpio(texto, 300), partes = t.split(/→|->|=>/);
  if (partes.length !== 2) return no(E2("Usa el formato palabra → sinónimos (ej.: pelado → corte, barberia).", "Use the format word → synonyms (e.g.: pelado → corte, barberia)."));
  const termino = sinAcento(partes[0]!).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const destinos = [...new Set(partes[1]!.split(",").map((x) => sinAcento(x).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()).filter((x) => x.length >= 2 && x.length <= 40))].slice(0, 8);
  if (termino.length < 2 || termino.length > 40 || !destinos.length) return no(E2("Usa el formato palabra → sinónimos (ej.: pelado → corte, barberia).", "Use the format word → synonyms (e.g.: pelado → corte, barberia)."));
  if (destinos.includes(termino)) return no(E2("La palabra y su sinónimo son iguales.", "The word and its synonym are the same."));
  return hacer(async (c, s) => {
    for (const d of destinos) await c.query(
      `insert into synonyms (term, lang, target_kind, target, created_by, updated_at) values ($1, 'es', 'query', $2, $3, now())
       on conflict (term, lang, target_kind, target) do update set active = true, updated_at = now()`, [termino, d, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sinonimo.agregar", targetKind: "synonym", targetId: termino, before: { sinonimo: "—" }, after: { sinonimo: `${termino} → ${destinos.join(", ")}` }, reason: "Agregado desde Catálogo" });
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
export async function topeCargoDealer(dolares: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || s.role !== "admin") return no(E2("Solo un Admin cambia el tope del cargo del dealer.", "Only an Admin changes the dealer charge cap."));
  const v = Math.round(Number(String(dolares ?? "").replace(/[^0-9.]/g, "")));
  const m = limpio(motivo, 300);
  if (!(Number.isFinite(v) && v >= 0 && v <= 2000) || !String(dolares ?? "").trim()) return no(E2("Escribe el tope en dólares (de $0 a $2,000).", "Write the cap in dollars ($0 to $2,000)."));
  if (m.length < 3) return no(E2("Escribe el motivo.", "Write the reason."));
  const A = await import("@/lib/autos");
  // 5i · El tope es un valor de Configuración: lo escribe cambiarConfig (límites del catálogo, auditoría antes → después); los dealers que
  // pasan bajan en la misma transacción (cada uno queda en la auditoría).
  let bajados: string[] = [];
  const r = await cambiarConfig(s.id, "dealer_doc_fee_cap_cents", v * 100, m, { desde: "/admin/catalogo?tab=dealer", tambien: async (c) => {
    const x = await A.cambiarTopeCargo(c, v * 100);
    if (!x) throw new Error("tope inválido");
    bajados = x.bajados;
    for (const b of x.bajados) await auditar(c, { actor: s.id, action: "autos.cargo.bajado_al_tope", targetKind: "business", targetId: b, before: { cargo: "sobre el tope" }, after: { cargo: `$${v}` }, reason: m });
  } });
  if (!r.ok) return no(r.msg);
  const n = await A.recalcularTodosPorLotes();
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: E2(`Tope guardado: $${v}. ${bajados.length} dealers bajaron su cargo; ${n} negocios recalculados.`, `Cap saved: $${v}. ${bajados.length} dealers lowered their charge; ${n} businesses recalculated.`) };
}
