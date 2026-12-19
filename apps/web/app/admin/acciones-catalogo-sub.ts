"use server";
/* Acciones del Catálogo por subcategoría (A2 · «Experiencia y servicios»). Permiso cat:editar; todo con motivo, validado en el servidor
   (validarPerfil / validarPlantilla: las formas de cobrar salen de KINDS del rubro de la categoría) y con su renglón de auditoría (antes y después)
   en la misma transacción. Nada se borra: una plantilla se apaga y se enciende. La clave de una plantilla sale de su nombre en español al crearla
   y NO cambia al renombrar (los servicios de los negocios la conocen por su id y por su clave). */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { KINDS, rubroDe } from "@/lib/oficios";
import { perfilesDe, validarPerfil, validarPlantilla } from "@/lib/catalogo-sub";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max = 500) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const SUB = /^NEG-[A-Z]+-\d{2,3}$/, ID = /^\d{1,18}$/;
type Datos = Record<string, unknown>;

async function hacer(fn: (c: PoolClient, s: Staff, E2: (a: string, b: string) => string) => Promise<string | null>, ok: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar")) return no(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog."));
  const r = await tx((c) => fn(c, s, E2));
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: ok };
}
const claveDe = (es: string) => es.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
const verK = (c: PoolClient, sub: string) => c.query<{ cat: string; es: string }>(`select category_id as cat, name->>'es' as es from subcategories where id = $1 for update`, [sub]);
const eq = (a: unknown) => JSON.stringify(a);

/* Guardar (o crear) el perfil: cómo se comporta la subcategoría. */
export async function perfilGuardar(sub: string, datos: Datos, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof sub !== "string" || !SUB.test(sub)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await verK(c, sub)).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    const rubro = rubroDe(x.cat);
    if (!rubro) return E2("Esta categoría todavía no tiene servicios sugeridos.", "This category does not have suggested services yet.");
    const v = validarPerfil(KINDS[rubro], datos ?? {});
    if (!v.ok) return es ? v.es : v.en;
    const antes = (await perfilesDe([sub], c)).get(sub) ?? null;
    // Quitar una forma de cobrar que alguna plantilla usa dejaría la plantilla sin salida: primero se cambia la plantilla.
    const huerfanas = (await c.query<{ n: number }>(`select count(*)::int as n from service_templates where subcategory_id = $1 and status = 'on' and not (svc_kind = any($2::text[]))`, [sub, v.v.kinds])).rows[0]!.n;
    if (huerfanas) return E2(`${huerfanas} servicio(s) sugerido(s) usan una forma de cobrar que quitaste: cámbialos primero.`, `${huerfanas} suggested service(s) use a way to charge you removed: change them first.`);
    if (antes && eq({ familia: antes.familia, cta: antes.cta, kinds: antes.kinds, ask: antes.ask, biz: antes.biz, equipo: antes.equipo }) === eq(v.v)) return E2("No cambió nada.", "Nothing changed.");
    await c.query(
      `insert into subcategory_profiles (subcategory_id, family, cta, kinds, ask, biz_fields, staff_label, updated_by) values ($1, $2, $3, $4::text[], $5::jsonb, $6::text[], $7::jsonb, $8)
       on conflict (subcategory_id) do update set family = excluded.family, cta = excluded.cta, kinds = excluded.kinds, ask = excluded.ask, biz_fields = excluded.biz_fields,
         staff_label = excluded.staff_label, updated_at = now(), updated_by = excluded.updated_by`,
      [sub, v.v.familia, v.v.cta, v.v.kinds, JSON.stringify(v.v.ask), v.v.biz, v.v.equipo ? JSON.stringify(v.v.equipo) : null, s.id]);
    await auditar(c, { actor: s.id, action: antes ? "catalogo.sub.perfil" : "catalogo.sub.perfil_crear", targetKind: "subcategory", targetId: sub,
      before: antes ? { familia: antes.familia, boton: antes.cta, cobra: antes.kinds.join(", "), equipo: antes.equipo?.es ?? "—" } : { perfil: "—" },
      after: { familia: v.v.familia, boton: v.v.cta, cobra: v.v.kinds.join(", "), equipo: v.v.equipo?.es ?? "—" }, reason: m });
    return null;
  }, E2("Guardado. La página y el panel lo leen al instante.", "Saved. The page and the panel read it right away."));
}

/* Agregar un servicio sugerido al final de la lista. */
export async function plantillaAgregar(sub: string, datos: Datos, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof sub !== "string" || !SUB.test(sub)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const nombre = limpio((datos?.name as { es?: unknown } | undefined)?.es, 80);
  return hacer(async (c, s) => {
    if (!(await verK(c, sub)).rows[0]) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    const p = (await perfilesDe([sub], c)).get(sub);
    if (!p) return E2("Primero crea la experiencia de esta subcategoría.", "First create this subcategory’s experience.");
    // La clave sale del nombre en español; si ya existe en esta subcategoría se le suma un número. No cambia al renombrar.
    const base = claveDe(nombre).slice(0, 36);
    if (base.length < 2) return E2("Escribe el nombre del servicio (2 a 60 letras).", "Type the service name (2 to 60 letters).");
    const usadas = new Set((await c.query<{ key: string }>(`select key from service_templates where subcategory_id = $1`, [sub])).rows.map((r) => r.key));
    let key = base; for (let i = 2; usadas.has(key); i++) key = `${base}_${i}`;
    const v = validarPlantilla(p.kinds, { ...datos, key });
    if (!v.ok) return es ? v.es : v.en;
    const t = v.v;
    const id = (await c.query<{ id: string }>(
      `insert into service_templates (subcategory_id, key, sort, name, descr, svc_kind, duration_min, attrs, questions, coordina, updated_by)
       values ($1, $2, (select coalesce(max(sort), 0) + 1 from service_templates where subcategory_id = $1), $3::jsonb, $4::jsonb, $5, $6, $7::jsonb, $8::jsonb, $9, $10) returning id::text`,
      [sub, t.key, JSON.stringify(t.name), JSON.stringify(t.desc), t.k, t.dur, JSON.stringify(t.a), JSON.stringify(t.preguntas), t.coordina, s.id])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_agregar", targetKind: "subcategory", targetId: sub, before: { servicio: "—" }, after: { servicio: t.name.es, clave: t.key, cobra: t.k, plantilla: id }, reason: m });
    return null;
  }, E2("Servicio agregado. Los negocios lo ven como sugerido.", "Service added. Businesses see it as suggested."));
}

/* Editar un servicio sugerido (la clave no cambia). */
export async function plantillaEditar(id: string, datos: Datos, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !ID.test(id)) return no(E2("Ese servicio no existe.", "That service does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ sub: string; key: string; name: { es: string; en: string }; descr: unknown; k: string; dur: number | null; a: unknown; q: unknown; coordina: boolean }>(
      `select subcategory_id as sub, key, name, descr, svc_kind as k, duration_min as dur, attrs as a, questions as q, coordina from service_templates where id = $1 for update`, [id])).rows[0];
    if (!x) return E2("Ese servicio no existe.", "That service does not exist.");
    const p = (await perfilesDe([x.sub], c)).get(x.sub);
    if (!p) return E2("Esta subcategoría no tiene experiencia propia.", "This subcategory has no experience of its own.");
    const v = validarPlantilla(p.kinds, { ...datos, key: x.key });
    if (!v.ok) return es ? v.es : v.en;
    const t = v.v;
    if (eq([x.name, x.descr, x.k, x.dur, x.a, x.q, x.coordina]) === eq([t.name, t.desc, t.k, t.dur, t.a, t.preguntas, t.coordina])) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update service_templates set name = $2::jsonb, descr = $3::jsonb, svc_kind = $4, duration_min = $5, attrs = $6::jsonb, questions = $7::jsonb, coordina = $8, updated_at = now(), updated_by = $9 where id = $1`,
      [id, JSON.stringify(t.name), JSON.stringify(t.desc), t.k, t.dur, JSON.stringify(t.a), JSON.stringify(t.preguntas), t.coordina, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_editar", targetKind: "subcategory", targetId: x.sub,
      before: { servicio: x.name.es, cobra: x.k, minutos: x.dur ?? "—", plantilla: id }, after: { servicio: t.name.es, cobra: t.k, minutos: t.dur ?? "—", plantilla: id }, reason: m });
    return null;
  }, E2("Guardado. Los servicios que ya creó cada negocio no cambian.", "Saved. The services each business already created don’t change."));
}

/* Apagar / encender un servicio sugerido: deja de sugerirse; los servicios que los negocios ya crearon con él se quedan. */
export async function plantillaEstado(id: string, encender: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !ID.test(id)) return no(E2("Ese servicio no existe.", "That service does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ sub: string; es: string; status: string }>(`select subcategory_id as sub, name->>'es' as es, status from service_templates where id = $1 for update`, [id])).rows[0];
    if (!x) return E2("Ese servicio no existe.", "That service does not exist.");
    if ((x.status === "on") === (encender === true)) return encender ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    const n = (await c.query<{ n: number }>(`select count(*)::int as n from items where template_id = $1`, [id])).rows[0]!.n;
    await c.query(`update service_templates set status = $2, updated_at = now(), updated_by = $3 where id = $1`, [id, encender ? "on" : "off", s.id]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar", targetKind: "subcategory", targetId: x.sub,
      before: { servicio: x.es, estado: x.status === "on" ? "sugerido" : "apagado", plantilla: id }, after: { estado: encender ? "sugerido" : "apagado", negocios: `${n} ${n === 1 ? "servicio de negocio" : "servicios de negocios"}` }, reason: m });
    return null;
  }, encender ? E2("Encendido: vuelve a sugerirse.", "On: it is suggested again.") : E2("Apagado: ya no se sugiere. Lo que los negocios ya crearon se queda.", "Off: no longer suggested. What businesses already created stays."));
}

/* Subir o bajar un servicio un lugar (renumera la subcategoría entera, sin huecos ni empates). */
export async function plantillaMover(id: string, dir: number, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !ID.test(id) || (dir !== 1 && dir !== -1)) return no(E2("Ese servicio no existe.", "That service does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = (await c.query<{ sub: string; es: string }>(`select subcategory_id as sub, name->>'es' as es from service_templates where id = $1`, [id])).rows[0];
    if (!x) return E2("Ese servicio no existe.", "That service does not exist.");
    await verK(c, x.sub);
    const orden = (await c.query<{ id: string }>(`select id::text from service_templates where subcategory_id = $1 order by sort, service_templates.id for update`, [x.sub])).rows.map((r) => r.id);
    const i = orden.indexOf(id), j = i + dir;
    if (j < 0 || j >= orden.length) return E2("Ya está en ese extremo.", "It is already at that end.");
    [orden[i], orden[j]] = [orden[j]!, orden[i]!];
    await c.query(`update service_templates t set sort = o.n::smallint, updated_at = now(), updated_by = $2 from unnest($1::bigint[]) with ordinality as o(id, n) where t.id = o.id and t.sort <> o.n`, [orden, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_orden", targetKind: "subcategory", targetId: x.sub, before: { servicio: x.es, lugar: i + 1 }, after: { lugar: j + 1 }, reason: m });
    return null;
  }, E2("Orden cambiado.", "Order changed."));
}
