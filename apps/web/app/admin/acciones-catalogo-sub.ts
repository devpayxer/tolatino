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
import { ASK_ETIQ, DONDE_ETIQ, PERMISO_ETIQ, kindEtiqueta, type Control } from "@/lib/catalogo-sub-comun";
import { espEtiqueta } from "@/lib/catalogo-auto-comun";
import { EMER_AUTO } from "@/lib/solicitudes";
import type { ResAdm } from "./acciones-colas";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max = 500) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const SUB = /^NEG-[A-Z]+-\d{2,3}$/, ID = /^\d{1,18}$/;
type Datos = Record<string, unknown>;
/* AUT-75 · La marca de urgencia de un sugerido: solo en grúa de Auto y solo un tipo que existe (la misma regla que oficioGuardar). */
const urgOk = (sub: string, k: string, sym: unknown): boolean => sym === undefined || (Array.isArray(sym) && sym.length <= 8 && new Set(sym).size === sym.length
  && sym.every((z) => typeof z === "string" && /^[a-z]:[a-z0-9]{2,12}$/.test(z) && (!z.startsWith("u:") || (sub.startsWith("NEG-AUTO-") && k === "grua" && Object.hasOwn(EMER_AUTO, z)))));
const urgTxt = (sym: unknown) => (Array.isArray(sym) ? sym.map((z) => EMER_AUTO[String(z)]?.[0]).filter(Boolean).join(", ") : "") || "—";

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
const SIN_ENCENDER = (E2: (a: string, b: string) => string) => E2("Tu rol no cambia el control de un servicio ni enciende lo que revisa un abogado.", "Your role can’t change a service’s control or turn on what a lawyer reviews.");
const CONTROL_TXT = (k: Control, need: string | null) => (k === "normal" ? "normal" : k === "abogado" ? "abogado" : `permiso: ${PERMISO_ETIQ[need ?? ""]?.es ?? need ?? "—"}`);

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
    if (antes && eq({ familia: antes.familia, cta: antes.cta, kinds: antes.kinds, ask: antes.ask, biz: antes.biz, equipo: antes.equipo, camino: antes.camino ?? null }) === eq(v.v)) return E2("No cambió nada.", "Nothing changed.");
    await c.query(
      `insert into subcategory_profiles (subcategory_id, family, cta, kinds, ask, biz_fields, staff_label, updated_by, path) values ($1, $2, $3, $4::text[], $5::jsonb, $6::text[], $7::jsonb, $8, $9)
       on conflict (subcategory_id) do update set family = excluded.family, cta = excluded.cta, kinds = excluded.kinds, ask = excluded.ask, biz_fields = excluded.biz_fields,
         staff_label = excluded.staff_label, path = excluded.path, updated_at = now(), updated_by = excluded.updated_by`,
      [sub, v.v.familia, v.v.cta, v.v.kinds, JSON.stringify(v.v.ask), v.v.biz, v.v.equipo ? JSON.stringify(v.v.equipo) : null, s.id, v.v.camino ?? null]);
    const claro = (p: { familia: string; cta: string; kinds: string[]; ask: Ask; biz: string[]; equipo: { es: string } | null; camino?: string | null }) =>
      ({ familia: p.familia, boton: p.cta, cobra: cobraTxt(p.kinds), pide_al_cliente: askTxt(p.ask), datos_del_negocio: bizTxt(p.biz), equipo: p.equipo?.es ?? "—", ...(p.camino ? { camino: p.camino } : {}) });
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
    if (!urgOk(sub, v.v.k, v.v.a.sym)) return E2("Esa urgencia no va en este servicio.", "That emergency does not go with this service.");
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
    const x = (await c.query<{ sub: string; key: string; name: { es: string; en: string }; descr: { es?: string; en?: string } | null; k: string; dur: number | null; a: { w?: unknown; sym?: unknown } | null; q: { es: string }[] | null; coordina: boolean; mod: Modulo; unit: string | null; sk: string | null; forma: string | null }>(
      `select subcategory_id as sub, key, name, descr, form as forma, coalesce(svc_kind, '') as k, duration_min as dur, attrs as a, questions as q, coordina, module as mod, unit, shop_kind as sk from service_templates where id = $1 for update`, [id])).rows[0];
    if (!x || x.sub !== de.sub) return E2("Ese servicio no existe.", "That service does not exist.");
    const p = (await perfilesDe([x.sub], c)).get(x.sub);
    if (!p) return E2("Esta subcategoría no tiene experiencia propia.", "This subcategory has no experience of its own.");
    // La clase de una plantilla (servicio, plato o producto) no cambia al editarla: los negocios que la usan la crearon así.
    const v = validarPlantilla({ kinds: p.kinds, modulos: ab.modulos }, { mod: x.mod, ...datos, key: x.key });
    if (v.ok && v.v.mod !== x.mod) return E2("Un servicio sugerido no cambia de clase: crea otro.", "A suggested item does not change kind: create a new one.");
    if (!v.ok) return es ? v.es : v.en;
    if (!urgOk(x.sub, v.v.k, v.v.a.sym)) return E2("Esa urgencia no va en este servicio.", "That emergency does not go with this service.");
    const w = v.v.mod === "svc" ? wPlantilla(p.ask.ubic, v.v.a.w) : ({ ok: true } as const); // un producto no tiene lugar
    if (!w.ok) return es ? w.es : w.en;
    const t = v.v;
    // P-0 (Iglesias, 0528) · La forma (gratis, donativo, total, curso) manda cómo se cobra: cambiar una sin la otra lo dejaría sin sugerirse nunca (verMotor).
    if (x.forma && t.k !== x.k) return E2("La forma de cobrar de este sugerido no se cambia: si ya no va, apágalo.", "This suggestion’s way to charge can’t be changed: if it no longer applies, turn it off.");
    if (eq([x.name, x.descr, x.k, x.dur, x.a, x.q, x.coordina, x.unit, x.sk]) === eq([t.name, t.desc, t.k, t.dur, t.a, t.preguntas, t.coordina, t.unit, t.sk])) return E2("No cambió nada.", "Nothing changed.");
    await c.query(`update service_templates set name = $2::jsonb, descr = $3::jsonb, svc_kind = $4, duration_min = $5, attrs = $6::jsonb, questions = $7::jsonb, coordina = $8, updated_at = now(), updated_by = $9, unit = $10, shop_kind = $11 where id = $1`,
      [id, JSON.stringify(t.name), JSON.stringify(t.desc), t.mod === "svc" ? t.k : null, t.dur, JSON.stringify(t.a), JSON.stringify(t.preguntas), t.coordina, s.id, t.unit, t.sk]);
    const claro = (p: { name: { es: string; en?: string }; desc: { es?: string } | null; k: string; dur: number | null; a: { w?: unknown; sym?: unknown } | null; q: { es: string }[] | null; coordina: boolean }) => ({
      servicio: p.name.es, nombre_en: p.name.en || "—", descripcion: p.desc?.es || "—", cobra: kindEtiqueta(p.k), minutos: p.dur ?? "—", donde: dondeTxt(p.a?.w ?? ""), ...(p.k === "grua" ? { urgencias: urgTxt(p.a?.sym) } : {}),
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
    const x = (await c.query<{ sub: string; es: string; status: string; k: string; mod: Modulo; control: Control; need: string | null; edad: boolean }>(`select subcategory_id as sub, name->>'es' as es, status, coalesce(svc_kind, '') as k, module as mod, control, license_need as need, age_min > 0 and not exists (select 1 from catalog_age_ready r where r.category_id = $2) as edad from service_templates where id = $1 for update`, [id, ab.cat])).rows[0];
    if (!x || x.sub !== de.sub) return E2("Ese servicio no existe.", "That service does not exist.");
    if ((x.status === "on") === (encender === true)) return encender ? E2("Ya está encendido.", "It is already on.") : E2("Ya está apagado.", "It is already off.");
    // CA-7a, P6 (0533) · Lo de permiso se enciende si su clase tiene una regla (sin regla nadie lo cumple); lo de abogado, solo quien enciende categorías. La base repite las dos.
    if (encender && x.control === "abogado" && !s.puede("cat", "encender")) return SIN_ENCENDER(E2);
    if (encender && x.control === "permiso" && !(await c.query(`select 1 from license_rules where license_class = $1 and status = 'on' limit 1`, [x.need])).rowCount) return E2("Pide un permiso que To’Latino todavía no sabe comprobar en ningún estado: sigue apagado.", "It needs a permit To’Latino can’t check in any state yet: it stays off.");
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
      before: { servicio: x.es, estado: x.status === "on" ? "sugerido" : "apagado", plantilla: id }, after: { ...(x.control === "normal" ? {} : { control: CONTROL_TXT(x.control, x.need) }), estado: encender ? "sugerido" : "apagado", negocios: `${n} ${n === 1 ? "negocio lo usa" : "negocios lo usan"}` }, reason: m });
    return null;
  }, encender ? E2("Encendido: vuelve a sugerirse.", "On: it is suggested again.") : E2("Apagado: ya no se sugiere. Lo que los negocios ya crearon se queda.", "Off: no longer suggested. What businesses already created stays."));
}

/* CA-7a, P6 (decisión DH) · Cambiar el control de un sugerido: normal, permiso (con su clase) o abogado. Solo quien enciende categorías (cat:encender), con motivo y auditoría.
   Vale en la siguiente consulta, también para lo que los negocios ya crearon con él (la regla se lee en vivo). A abogado pasa apagado; a permiso sin regla para su clase, también. */
export async function plantillaControl(id: string, d: { control: string; need?: string | null; razon?: { es?: string; en?: string } | null }, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (typeof id !== "string" || !ID.test(id)) return no(E2("Ese servicio no existe.", "That service does not exist."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const control = (["normal", "permiso", "abogado"] as const).find((x) => x === d?.control);
  if (!control) return no(E2("Ese control no existe.", "That control does not exist."));
  const need = control === "permiso" ? String(d.need ?? "") : null, razon = control === "normal" ? null : { es: limpio(d.razon?.es, 300), en: limpio(d.razon?.en, 300) };
  if (need !== null && !Object.hasOwn(PERMISO_ETIQ, need)) return no(E2("Elige qué permiso pide.", "Choose which permit it needs."));
  if (razon && (razon.es.length < 5 || razon.en.length < 5)) return no(E2("Escribe por qué, en español y en inglés.", "Write why, in Spanish and in English."));
  return hacer(async (c, s) => {
    if (!s.puede("cat", "encender")) return SIN_ENCENDER(E2);
    const de = (await c.query<{ sub: string }>(`select subcategory_id as sub from service_templates where id = $1`, [id])).rows[0];
    if (!de || !(await abrir(c, de.sub))) return E2("Ese servicio no existe.", "That service does not exist.");
    const x = (await c.query<{ sub: string; es: string; status: string; control: Control; need: string | null; razon: { es?: string; en?: string } | null }>(
      `select subcategory_id as sub, name->>'es' as es, status, control, license_need as need, control_reason as razon from service_templates where id = $1 for update`, [id])).rows[0];
    if (!x || x.sub !== de.sub) return E2("Ese servicio no existe.", "That service does not exist.");
    if (x.control === control && x.need === need && (x.razon?.es ?? null) === (razon?.es ?? null) && (x.razon?.en ?? null) === (razon?.en ?? null)) return E2("Ya tiene ese control.", "It already has that control.");
    const regla = control !== "permiso" || !!(await c.query(`select 1 from license_rules where license_class = $1 and status = 'on' limit 1`, [need])).rowCount;
    const estado = (control === "abogado" && x.control !== "abogado") || !regla ? "off" : x.status;
    const n = (await c.query<{ n: number }>(`select count(distinct business_id)::int as n from items where template_id = $1 and removed_at is null`, [id])).rows[0]!.n;
    await c.query(`update service_templates set control = $2, license_need = $3, control_reason = $4::jsonb, status = $5, updated_at = now(), updated_by = $6 where id = $1`, [id, control, need, razon ? JSON.stringify(razon) : null, estado, s.id]);
    await auditar(c, { actor: s.id, action: "catalogo.sub.plantilla_control", targetKind: "subcategory", targetId: x.sub,
      before: { servicio: x.es, control: CONTROL_TXT(x.control, x.need), porque: x.razon?.es ?? "—", estado: x.status === "on" ? "sugerido" : "apagado", plantilla: id },
      after: { control: CONTROL_TXT(control, need), porque: razon?.es ?? "—", estado: estado === "on" ? "sugerido" : "apagado", negocios: `${n} ${n === 1 ? "negocio lo usa" : "negocios lo usan"}` }, reason: m });
    return null;
  }, E2("Control cambiado. Vale desde ahora en todas las páginas.", "Control changed. It applies now on every page."));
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
