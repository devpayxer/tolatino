"use server";
/* Acciones del Catálogo por subcategoría (A2 · «Experiencia y servicios»). Permiso cat:editar; todo con motivo, validado en el servidor
   (validarPerfil / validarPlantilla: las familias encendidas de la categoría, sus formas de cobrar y lo que pide, de lib/catalogo-kinds.ts) y con su
   renglón de auditoría (antes y después) en la misma transacción. CA-2b · Sirve a TODA categoría con la experiencia encendida (categories.catalog_on,
   leído con «for share» dentro de la transacción: nadie la apaga mientras se guarda). Orden único de bloqueos (plan «catalogo-abierto», cambio 7):
   categoría → familias → subcategoría → perfil → plantilla. Nada se borra: una plantilla se apaga y se enciende. La clave de una plantilla sale de su nombre en español al crearla
   y NO cambia al renombrar (los servicios de los negocios la conocen por su id y por su clave). */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { tx } from "@/lib/db";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { modulosDe, reglasDe, type Modulo, type ReglasCat } from "@/lib/catalogo-kinds";
import { perfilesDe, validarPerfil, validarPlantilla, wPlantilla, type Ask } from "@/lib/catalogo-sub";
import { ASK_ETIQ, DONDE_ETIQ, kindEtiqueta } from "@/lib/catalogo-sub-comun";
import { espEtiqueta } from "@/lib/catalogo-auto-comun";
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
/* Abre la subcategoría en el orden de bloqueos del plan: su categoría (catalog_on, módulos; for share), las familias encendidas de la categoría (for share:
   nadie apaga la que se está eligiendo), y la subcategoría (for update). Si alguien la movió de categoría entre la primera lectura y el bloqueo, no sigue. */
type Abierta = { cat: string; es: string; on: boolean; reglas: ReglasCat & { familias: string[] }; modulos: Modulo[] };
async function abrir(c: PoolClient, sub: string): Promise<Abierta | null> {
  const de = (await c.query<{ cat: string }>(`select category_id as cat from subcategories where id = $1`, [sub])).rows[0];
  if (!de) return null;
  const k = (await c.query<{ on: boolean; main: string; mods: unknown }>(`select catalog_on as on, main_module as main, allowed_modules as mods from categories where id = $1 for share`, [de.cat])).rows[0];
  if (!k) return null;
  const familias = (await c.query<{ key: string }>(`select key from catalog_families where category_id = $1 and status = 'on' order by sort, key for share`, [de.cat])).rows.map((f) => f.key);
  const x = (await verK(c, sub)).rows[0];
  if (!x || x.cat !== de.cat) return null;
  const mods = Array.isArray(k.mods) ? k.mods.map(String) : [];
  return { cat: x.cat, es: x.es, on: k.on === true, reglas: { ...reglasDe(x.cat), familias }, modulos: modulosDe(x.cat, k.main, mods) };
}
const eq = (a: unknown) => JSON.stringify(a);
/* La auditoría guarda todo en claro: las formas de cobrar con su etiqueta, lo que se le pide al cliente y los datos del negocio con su nombre. */
const PIDE_TXT: Record<string, string> = { req: "obligatorio", opt: "opcional", no: "no se pide" };
const askTxt = (a: Ask) => Object.entries(a ?? {}).map(([k, v]) => `${ASK_ETIQ[k as keyof typeof ASK_ETIQ]?.es ?? k}: ${typeof v === "boolean" ? (v ? "sí" : "no") : PIDE_TXT[String(v)] ?? String(v)}`).join(", ") || "—";
const bizTxt = (b: string[]) => (b ?? []).map((k) => espEtiqueta(k, false)).join(", ") || "—";
const cobraTxt = (k: string[]) => k.map((x) => kindEtiqueta(x)).join(", ");
const dondeTxt = (w: unknown) => DONDE_ETIQ[typeof w === "string" ? w : ""]?.es ?? String(w);
/* Solo lo que de verdad cambió (más lo que siempre identifica el renglón). */
function cambios(antes: Record<string, unknown>, despues: Record<string, unknown>, siempre: Record<string, unknown> = {}) {
  const b: Record<string, unknown> = { ...siempre }, a: Record<string, unknown> = {};
  for (const k of Object.keys({ ...antes, ...despues })) if (eq(antes[k]) !== eq(despues[k])) { b[k] = antes[k] ?? "—"; a[k] = despues[k] ?? "—"; }
  return { before: b, after: a };
}
const sinExperiencia = (E2: (a: string, b: string) => string) => E2("Esta categoría todavía no tiene experiencia por subcategoría.", "This category does not have a per-subcategory experience yet.");

/* Guardar (o crear) el perfil: cómo se comporta la subcategoría. */
export async function perfilGuardar(sub: string, datos: Datos, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof sub !== "string" || !SUB.test(sub)) return no(E2("Esa subcategoría no existe.", "That subcategory does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  return hacer(async (c, s) => {
    const x = await abrir(c, sub);
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (!x.on) return sinExperiencia(E2);
    const v = validarPerfil(x.reglas, datos ?? {});
    if (!v.ok) return es ? v.es : v.en;
    const antes = (await perfilesDe([sub], c)).get(sub) ?? null;
    // Quitar una forma de cobrar que alguna plantilla usa dejaría la plantilla sin salida: primero se cambia la plantilla.
    const huerfanas = (await c.query<{ n: number }>(`select count(*)::int as n from service_templates where subcategory_id = $1 and status = 'on' and module = 'svc' and not (svc_kind = any($2::text[]))`, [sub, v.v.kinds])).rows[0]!.n;
    if (huerfanas) return E2(`${huerfanas} servicio(s) sugerido(s) usan una forma de cobrar que quitaste: cámbialos primero.`, `${huerfanas} suggested service(s) use a way to charge you removed: change them first.`);
    if (antes && eq({ familia: antes.familia, cta: antes.cta, kinds: antes.kinds, ask: antes.ask, biz: antes.biz, equipo: antes.equipo }) === eq(v.v)) return E2("No cambió nada.", "Nothing changed.");
    await c.query(
      `insert into subcategory_profiles (subcategory_id, family, cta, kinds, ask, biz_fields, staff_label, updated_by) values ($1, $2, $3, $4::text[], $5::jsonb, $6::text[], $7::jsonb, $8)
       on conflict (subcategory_id) do update set family = excluded.family, cta = excluded.cta, kinds = excluded.kinds, ask = excluded.ask, biz_fields = excluded.biz_fields,
         staff_label = excluded.staff_label, updated_at = now(), updated_by = excluded.updated_by`,
      [sub, v.v.familia, v.v.cta, v.v.kinds, JSON.stringify(v.v.ask), v.v.biz, v.v.equipo ? JSON.stringify(v.v.equipo) : null, s.id]);
    const claro = (p: { familia: string; cta: string; kinds: string[]; ask: Ask; biz: string[]; equipo: { es: string } | null }) =>
      ({ familia: p.familia, boton: p.cta, cobra: cobraTxt(p.kinds), pide_al_cliente: askTxt(p.ask), datos_del_negocio: bizTxt(p.biz), equipo: p.equipo?.es ?? "—" });
    const d = antes ? cambios(claro(antes), claro(v.v), { subcategoria: x.es }) : { before: { perfil: "—" }, after: claro(v.v) };
    await auditar(c, { actor: s.id, action: antes ? "catalogo.sub.perfil" : "catalogo.sub.perfil_crear", targetKind: "subcategory", targetId: sub,
      before: d.before, after: d.after, reason: m });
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
    const k = await abrir(c, sub);
    if (!k) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (!k.on) return sinExperiencia(E2);
    const p = (await perfilesDe([sub], c)).get(sub);
    if (!p) return E2("Primero crea la experiencia de esta subcategoría.", "First create this subcategory’s experience.");
    // La clave sale del nombre en español; si ya existe en esta subcategoría se le suma un número. No cambia al renombrar.
    const base = claveDe(nombre).slice(0, 36);
    if (base.length < 2) return E2("Escribe el nombre del servicio (2 a 60 letras).", "Type the service name (2 to 60 letters).");
    const usadas = new Set((await c.query<{ key: string }>(`select key from service_templates where subcategory_id = $1`, [sub])).rows.map((r) => r.key));
    let key = base; for (let i = 2; usadas.has(key); i++) key = `${base}_${i}`;
    const v = validarPlantilla({ kinds: p.kinds, modulos: k.modulos }, { ...datos, key });
    if (!v.ok) return es ? v.es : v.en;
    const w = v.v.mod === "svc" ? wPlantilla(p.ask.ubic, v.v.a.w) : ({ ok: true } as const); // un producto no tiene lugar
    if (!w.ok) return es ? w.es : w.en;
    const t = v.v;
    const id = (await c.query<{ id: string }>(
      `insert into service_templates (subcategory_id, key, sort, name, descr, svc_kind, duration_min, attrs, questions, coordina, updated_by, module, unit, shop_kind)
       values ($1, $2, (select coalesce(max(sort), 0) + 1 from service_templates where subcategory_id = $1), $3::jsonb, $4::jsonb, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13) returning id::text`,
      [sub, t.key, JSON.stringify(t.name), JSON.stringify(t.desc), t.mod === "svc" ? t.k : null, t.dur, JSON.stringify(t.a), JSON.stringify(t.preguntas), t.coordina, s.id, t.mod, t.unit, t.sk])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_agregar", targetKind: "subcategory", targetId: sub, before: { servicio: "—" },
      after: { servicio: t.name.es, clave: t.key, ...(t.mod === "svc" ? { cobra: kindEtiqueta(t.k) } : { producto: t.mod === "menu" ? "plato" : "producto", unidad: t.unit, clase: t.sk ?? "—" }), plantilla: id }, reason: m });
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
    // Primero se bloquea la subcategoría (como al agregar y al mover), después la plantilla.
    const de = (await c.query<{ sub: string }>(`select subcategory_id as sub from service_templates where id = $1`, [id])).rows[0];
    if (!de) return E2("Ese servicio no existe.", "That service does not exist.");
    const ab = await abrir(c, de.sub);
    if (!ab) return E2("Ese servicio no existe.", "That service does not exist.");
    if (!ab.on) return sinExperiencia(E2);
    const x = (await c.query<{ sub: string; key: string; name: { es: string; en: string }; descr: { es?: string; en?: string } | null; k: string; dur: number | null; a: { w?: unknown } | null; q: { es: string }[] | null; coordina: boolean; mod: Modulo; unit: string | null; sk: string | null; forma: string | null }>(
      `select subcategory_id as sub, key, name, descr, form as forma, coalesce(svc_kind, '') as k, duration_min as dur, attrs as a, questions as q, coordina, module as mod, unit, shop_kind as sk from service_templates where id = $1 for update`, [id])).rows[0];
    if (!x || x.sub !== de.sub) return E2("Ese servicio no existe.", "That service does not exist.");
    const p = (await perfilesDe([x.sub], c)).get(x.sub);
    if (!p) return E2("Esta subcategoría no tiene experiencia propia.", "This subcategory has no experience of its own.");
    // La clase de una plantilla (servicio, plato o producto) no cambia al editarla: los negocios que la usan la crearon así.
    const v = validarPlantilla({ kinds: p.kinds, modulos: ab.modulos }, { mod: x.mod, ...datos, key: x.key });
    if (v.ok && v.v.mod !== x.mod) return E2("Un servicio sugerido no cambia de clase: crea otro.", "A suggested item does not change kind: create a new one.");
    if (!v.ok) return es ? v.es : v.en;
    const w = v.v.mod === "svc" ? wPlantilla(p.ask.ubic, v.v.a.w) : ({ ok: true } as const); // un producto no tiene lugar
    if (!w.ok) return es ? w.es : w.en;
    const t = v.v;
    // P-0 (Iglesias, 0528) · La forma (gratis, donativo, total, curso) manda cómo se cobra: cambiar una sin la otra lo dejaría sin sugerirse nunca (verMotor).
    if (x.forma && t.k !== x.k) return E2("La forma de cobrar de este sugerido no se cambia: si ya no va, apágalo.", "This suggestion’s way to charge can’t be changed: if it no longer applies, turn it off.");
    if (eq([x.name, x.descr, x.k, x.dur, x.a, x.q, x.coordina, x.unit, x.sk]) === eq([t.name, t.desc, t.k, t.dur, t.a, t.preguntas, t.coordina, t.unit, t.sk])) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update service_templates set name = $2::jsonb, descr = $3::jsonb, svc_kind = $4, duration_min = $5, attrs = $6::jsonb, questions = $7::jsonb, coordina = $8, updated_at = now(), updated_by = $9, unit = $10, shop_kind = $11 where id = $1`,
      [id, JSON.stringify(t.name), JSON.stringify(t.desc), t.mod === "svc" ? t.k : null, t.dur, JSON.stringify(t.a), JSON.stringify(t.preguntas), t.coordina, s.id, t.unit, t.sk]);
    const claro = (p: { name: { es: string; en?: string }; desc: { es?: string } | null; k: string; dur: number | null; a: { w?: unknown } | null; q: { es: string }[] | null; coordina: boolean }) => ({
      servicio: p.name.es, nombre_en: p.name.en || "—", descripcion: p.desc?.es || "—", cobra: kindEtiqueta(p.k), minutos: p.dur ?? "—", donde: dondeTxt(p.a?.w ?? ""),
      preguntas: (p.q ?? []).map((y) => y.es).join(" · ") || "—", se_coordina: p.coordina ? "sí" : "no" });
    const d = cambios(claro({ name: x.name, desc: x.descr, k: x.k, dur: x.dur, a: x.a, q: x.q, coordina: x.coordina }), claro({ name: t.name, desc: t.desc, k: t.k, dur: t.dur, a: t.a, q: t.preguntas, coordina: t.coordina }),
      { servicio: x.name.es, plantilla: id });
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_editar", targetKind: "subcategory", targetId: x.sub,
      before: d.before, after: d.after, reason: m });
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
    // Primero se bloquea la subcategoría (como al agregar y al mover), después la plantilla.
    const de = (await c.query<{ sub: string }>(`select subcategory_id as sub from service_templates where id = $1`, [id])).rows[0];
    if (!de) return E2("Ese servicio no existe.", "That service does not exist.");
    const ab = await abrir(c, de.sub);
    if (!ab) return E2("Ese servicio no existe.", "That service does not exist.");
    // Apagar siempre se puede; encender, solo con la experiencia de la categoría encendida.
    if (encender && !ab.on) return sinExperiencia(E2);
    const x = (await c.query<{ sub: string; es: string; status: string; k: string; mod: Modulo; control: string; edad: boolean }>(`select subcategory_id as sub, name->>'es' as es, status, coalesce(svc_kind, '') as k, module as mod, control, age_min > 0 and not exists (select 1 from catalog_age_ready r where r.category_id = $2) as edad from service_templates where id = $1 for update`, [id, ab.cat])).rows[0];
    if (!x || x.sub !== de.sub) return E2("Ese servicio no existe.", "That service does not exist.");
    if ((x.status === "on") === (encender === true)) return encender ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    // CA-7a, porción H (0528) · Lo que pide permiso o lo revisa un abogado no se enciende hasta que exista quien lo compruebe (porción P); la base también lo rechaza.
    if (encender && x.control !== "normal") return x.control === "permiso" ? E2("Pide un permiso: sigue apagado hasta que To’Latino pueda comprobarlo.", "It needs a permit: it stays off until To’Latino can check it.") : E2("Lo revisa un abogado: sigue apagado hasta entonces.", "It is under legal review: it stays off until then.");
    // 0535 · Con edad mínima, tampoco mientras el motor de su categoría no la exija (catalog_age_ready); la base también lo rechaza.
    if (encender && x.edad) return E2("Pide edad mínima y la app todavía no la exige: sigue apagado.", "It needs a minimum age and the app doesn’t enforce it yet: it stays off.");
    if (encender) {
      // Al encender, su forma de cobrar tiene que seguir en la experiencia de la subcategoría.
      const p = (await perfilesDe([x.sub], c)).get(x.sub);
      if (!p || (x.mod === "svc" ? !p.kinds.includes(x.k) : !ab.modulos.includes(x.mod))) return E2("Esa forma de cobrar ya no está en la experiencia de esta subcategoría: cambia primero cómo se cobra.", "That way to charge is no longer in this subcategory’s experience: change how it is charged first.");
    }
    // Cuántos negocios lo usan (no cuántos servicios): cada negocio cuenta una vez y lo quitado no cuenta.
    const n = (await c.query<{ n: number }>(`select count(distinct business_id)::int as n from items where template_id = $1 and removed_at is null`, [id])).rows[0]!.n;
    await c.query(`update service_templates set status = $2, updated_at = now(), updated_by = $3 where id = $1`, [id, encender ? "on" : "off", s.id]);
    await auditar(c, { actor: s.id, action: encender ? "catalogo.sub.plantilla_encender" : "catalogo.sub.plantilla_apagar", targetKind: "subcategory", targetId: x.sub,
      before: { servicio: x.es, estado: x.status === "on" ? "sugerido" : "apagado", plantilla: id }, after: { estado: encender ? "sugerido" : "apagado", negocios: `${n} ${n === 1 ? "negocio lo usa" : "negocios lo usan"}` }, reason: m });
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
    // Ordenar no cambia qué se sugiere: se permite con la experiencia apagada, en el mismo orden de bloqueos.
    if (!(await abrir(c, x.sub))) return E2("Ese servicio no existe.", "That service does not exist.");
    const orden = (await c.query<{ id: string }>(`select id::text from service_templates where subcategory_id = $1 order by sort, service_templates.id for update`, [x.sub])).rows.map((r) => r.id);
    const i = orden.indexOf(id), j = i + dir;
    if (j < 0 || j >= orden.length) return E2("Ya está en ese extremo.", "It is already at that end.");
    [orden[i], orden[j]] = [orden[j]!, orden[i]!];
    await c.query(`update service_templates t set sort = o.n::smallint, updated_at = now(), updated_by = $2 from unnest($1::bigint[]) with ordinality as o(id, n) where t.id = o.id and t.sort <> o.n`, [orden, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_orden", targetKind: "subcategory", targetId: x.sub, before: { servicio: x.es, lugar: i + 1 }, after: { lugar: j + 1 }, reason: m });
    return null;
  }, E2("Orden cambiado.", "Order changed."));
}
