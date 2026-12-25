"use server";
/* CA-7a, porción P (P3 y P6; decisiones DG y DH) · Lo que decide qué se comprueba: las reglas por estado (license_rules) y el control de una subcategoría entera
   (subcategory_controls, 0570). Solo quien enciende categorías (cat:encender), con motivo y auditoría en la misma transacción; el servidor comprueba que la clase, el estado y la
   licencia existan y casen. Nada se borra: una regla se apaga (y apagada en un estado, allí nadie lo ofrece). El licor no se toca aquí: tiene su motor y su paso de dos personas. */
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { auditar, staff, type Staff } from "@/lib/admin";
import { fechaIso } from "@/lib/admin-alcohol-comun";
import { modulosDe, type Modulo } from "@/lib/catalogo-kinds";
import { perfilesDe } from "@/lib/catalogo-sub";
import { PERMISO_ETIQ } from "@/lib/catalogo-sub-comun";
import { tx } from "@/lib/db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS, estadoDeKind, estadoNombre } from "@/lib/estados";
import { idioma } from "@/lib/idioma";
import { CLASE_INSPECCION, diaReal, esInspeccion, KIND_SIN_PROGRAMA } from "@/lib/licencias-comun";
import type { ResAdm } from "./acciones-colas";
import { NO_EXISTE } from "@/lib/fecha-real";

type EF = (es: string, en: string) => string;
const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const limpio = (m: unknown, max = 500) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const claseOk = (x: unknown): x is string => typeof x === "string" && x !== "licor" && Object.hasOwn(PERMISO_ETIQ, x);
const scopeOk = (x: unknown): x is string => typeof x === "string" && (x === "US" || Object.hasOwn(ESTADOS, x));

type Cuenta = { hechos: number; quedan: number }; // lo que cambió, para decirlo en el mensaje
async function hacer(motivo: unknown, fn: (c: PoolClient, s: Staff, E2: EF, m: string, n: Cuenta) => Promise<string | null>, ok: (E2: EF, n: Cuenta) => string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2: EF = (a, b) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("cat", "editar") || !s.puede("cat", "encender")) return no(E2("Tu rol no cambia qué permiso se comprueba.", "Your role can’t change which permit is checked."));
  const m = limpio(motivo);
  if (!m) return no(E2("Escribe el motivo.", "Write the reason."));
  const n: Cuenta = { hechos: 0, quedan: 0 }, r = await tx((c) => fn(c, s, E2, m, n));
  if (r) return no(r);
  revalidatePath("/admin/catalogo");
  return { ok: true, mensaje: ok(E2, n) };
}

/* Agregar una regla: en este estado (o en todo EE. UU.), esta licencia cumple este permiso. */
export async function reglaAgregar(clase: string, scope: string, kind: string, motivo: string): Promise<ResAdm> {
  return hacer(motivo, async (c, s, E2, m) => {
    if (!claseOk(clase)) return E2("Elige qué permiso.", "Choose which permit.");
    if (!scopeOk(scope)) return E2("Ese estado no existe. Escribe sus dos letras.", "That state does not exist. Type its two letters.");
    const k = typeof kind === "string" ? (await c.query<{ es: string; alcohol: boolean }>(`select title->>'es' as es, alcohol from license_kinds where key = $1 for share`, [kind])).rows[0] : undefined;
    if (!k || k.alcohol) return E2("Esa licencia no existe.", "That license does not exist.");
    const e = estadoDeKind(kind);
    if (e && e !== scope) return E2(`Esa licencia la da ${estadoNombre(e).es}: solo sirve para ese estado.`, `That license is issued by ${estadoNombre(e).en}: it only works for that state.`);
    // 0792 · La inspección del estado se cumple con su etiqueta, o con que el estado no tenga programa (nunca para todo el país); esas dos no sirven para otro permiso.
    if ((clase === CLASE_INSPECCION) !== esInspeccion(kind)) return E2("Esa licencia no es la de este permiso.", "That license is not the one for this permit.");
    if (kind === KIND_SIN_PROGRAMA && scope === "US") return E2("«No tiene programa» se dice estado por estado, no para todo el país.", "“No program” is set state by state, not for the whole country.");
    const n = await c.query(`insert into license_rules (license_class, scope, kind, status, updated_by) values ($1, $2, $3, 'on', $4) on conflict do nothing`, [clase, scope, kind, s.id]);
    if (!n.rowCount) return E2("Esa regla ya existe: enciéndela en la lista.", "That rule already exists: turn it on in the list.");
    await auditar(c, { actor: s.id, action: "catalogo.permiso.regla_agregar", targetKind: "license_rule", targetId: `${clase}:${scope}:${kind}`, before: { permiso: PERMISO_ETIQ[clase]!.es, estado: estadoNombre(scope).es, licencia: "—" }, after: { licencia: k.es, regla: "encendida" }, reason: m });
    return null;
  }, (E2) => E2("Regla agregada. Vale desde ahora.", "Rule added. It applies from now on."));
}

/* Encender o apagar una regla. Apagada, quien solo tenía esa licencia deja de ofrecer lo que pide el permiso en ese estado; la regla federal no la sustituye. */
export async function reglaEstado(clase: string, scope: string, kind: string, encender: boolean, motivo: string): Promise<ResAdm> {
  return hacer(motivo, async (c, s, E2, m) => {
    if (!claseOk(clase) || !scopeOk(scope) || typeof kind !== "string") return E2("Esa regla no existe.", "That rule does not exist.");
    const x = (await c.query<{ status: string; es: string }>(`select r.status, k.title->>'es' as es from license_rules r join license_kinds k on k.key = r.kind where r.license_class = $1 and r.scope = $2 and r.kind = $3 for update of r`, [clase, scope, kind])).rows[0];
    if (!x) return E2("Esa regla no existe.", "That rule does not exist.");
    if ((x.status === "on") === (encender === true)) return encender === true ? E2("Esa regla ya está encendida.", "That rule is already on.") : E2("Esa regla ya está apagada.", "That rule is already off.");
    await c.query(`update license_rules set status = $4, updated_at = now(), updated_by = $5 where license_class = $1 and scope = $2 and kind = $3`, [clase, scope, kind, encender === true ? "on" : "off", s.id]);
    await auditar(c, { actor: s.id, action: encender === true ? "catalogo.permiso.regla_encender" : "catalogo.permiso.regla_apagar", targetKind: "license_rule", targetId: `${clase}:${scope}:${kind}`,
      before: { permiso: PERMISO_ETIQ[clase]!.es, estado: estadoNombre(scope).es, licencia: x.es, regla: x.status === "on" ? "encendida" : "apagada" }, after: { regla: encender === true ? "encendida" : "apagada" }, reason: m });
    return null;
  }, (E2) => encender === true ? E2("Encendida: vale desde ahora.", "On: it applies from now on.") : E2("Apagada: en ese estado ya no cuenta.", "Off: it no longer counts in that state."));
}

/* GN (TR-2) · Encender o apagar de una vez los sugeridos de UNA categoría que piden UN permiso ya decidido (los que trae apagados una lista nueva). Nunca lo que revisa un abogado, ni otra clase.
   `vistos` es cuántos enseñaba la pantalla: si ya no son esos, no cambia nada. Encender pide su categoría encendida y una regla viva; lo que no se puede encender (edad que la app no exige,
   forma de cobrar que su subcategoría ya no tiene) se queda apagado y el mensaje lo cuenta. Orden de bloqueos del catálogo: categoría → subcategorías → sugeridos. */
export async function grupoEstado(clase: string, cat: string, encender: boolean, vistos: number, motivo: string): Promise<ResAdm> {
  return hacer(motivo, async (c, s, E2, m, n) => {
    if (!claseOk(clase) || typeof cat !== "string" || !/^NEG-[A-Z]+$/.test(cat) || typeof encender !== "boolean") return E2("Ese grupo no existe.", "That group does not exist.");
    const k = (await c.query<{ es: string; on: boolean; main: string; mods: unknown }>(`select name->>'es' as es, catalog_on as on, main_module as main, allowed_modules as mods from categories where id = $1 for share`, [cat])).rows[0];
    if (!k) return E2("Ese grupo no existe.", "That group does not exist.");
    if (encender && k.on !== true) return E2("Primero enciende la experiencia por subcategoría de esa categoría.", "First turn on that category’s experience by subcategory.");
    if (encender && !(await c.query(`select 1 from license_rules where license_class = $1 and status = 'on' limit 1 for share`, [clase])).rowCount) return E2("Ese permiso no tiene regla en ningún estado: nadie lo podría cumplir.", "That permit has no rule in any state: no one could meet it.");
    const subs = (await c.query<{ id: string }>(`select id from subcategories where category_id = $1 order by id for update`, [cat])).rows.map((x) => x.id);
    const T = (await c.query<{ id: string; sub: string; k: string; mod: Modulo; edad: boolean }>(`select id::text, subcategory_id as sub, coalesce(svc_kind, '') as k, module as mod, age_min > 0 and not exists (select 1 from catalog_age_ready r where r.category_id = $4) as edad
      from service_templates where subcategory_id = any($1::text[]) and control = 'permiso' and license_need = $2 and status = $3 order by service_templates.id for update`, [subs, clase, encender ? "off" : "on", cat])).rows;
    if (!T.length) return encender ? E2("Ya están todos encendidos.", "They are all on already.") : E2("Ya están todos apagados.", "They are all off already.");
    if (T.length !== vistos) return E2(`Cambió mientras mirabas: ahora son ${T.length}. Vuelve a abrir la pantalla.`, `It changed while you were looking: there are ${T.length} now. Open the screen again.`);
    const perfiles = encender ? await perfilesDe(subs, c) : null, modulos = modulosDe(cat, k.main, Array.isArray(k.mods) ? k.mods.map(String) : []);
    const van = T.filter((x) => { if (!perfiles) return true; const p = perfiles.get(x.sub); return !x.edad && !!p && (x.mod === "svc" ? p.kinds.includes(x.k) : modulos.includes(x.mod)); }).map((x) => x.id);
    if (!van.length) return E2("Ninguno se puede encender todavía: ábrelos uno a uno para ver por qué.", "None can be turned on yet: open them one by one to see why.");
    await c.query(`update service_templates set status = $2, updated_at = now(), updated_by = $3 where id = any($1::bigint[])`, [van, encender ? "on" : "off", s.id]);
    n.hechos = van.length; n.quedan = T.length - van.length;
    await auditar(c, { actor: s.id, action: encender ? "catalogo.permiso.grupo_encender" : "catalogo.permiso.grupo_apagar", targetKind: "license_rule", targetId: `${clase}:${cat}`,
      before: { categoría: k.es, permiso: PERMISO_ETIQ[clase]!.es, estado: encender ? "apagados" : "sugeridos" }, after: { estado: encender ? "sugeridos" : "apagados", cuántos: n.hechos, ...(n.quedan ? { "se quedan apagados": n.quedan } : {}), plantillas: van.join(", ") }, reason: m });
    return null;
  }, (E2, n) => encender ? E2(`Encendidos: ${n.hechos}.${n.quedan ? ` Se quedan apagados ${n.quedan}: ábrelos uno a uno para ver por qué.` : ""} Solo los ofrece quien tenga el permiso.`, `Turned on: ${n.hechos}.${n.quedan ? ` ${n.quedan} stay off: open them one by one to see why.` : ""} Only those with the permit can offer them.`)
    : E2(`Apagados: ${n.hechos}. Lo que los negocios ya crearon se queda.`, `Turned off: ${n.hechos}. What businesses already created stays.`));
}

/* 1235 y 1236 · «No vence»: ningún tipo lo está ni se marca; solo se puede quitar si alguno lo estuviera. Quitarlo da 30 días a las suyas sin fecha que nunca los tuvieron, y abre su caso (lo
   hace la base: license_kinds_no_vence). La que da una autoridad local siempre lleva fecha (0690) y la de licor va por su motor. */
export async function tipoNoVence(kind: string, noVence: boolean, motivo: string): Promise<ResAdm> {
  return hacer(motivo, async (c, s, E2, m) => {
    const k = typeof kind === "string" ? (await c.query<{ es: string; alcohol: boolean; local: boolean; nv: boolean }>(`select title->>'es' as es, alcohol, local_issuer as local, no_vence as nv from license_kinds where key = $1 for update`, [kind])).rows[0] : undefined;
    if (!k || k.alcohol || typeof noVence !== "boolean") return E2("Esa licencia no existe.", "That license does not exist.");
    if (noVence && k.local) return E2("Esta la da una autoridad local: siempre lleva fecha.", "A local authority issues this one: it always carries a date.");
    if (noVence) return E2("Ningún tipo queda sin fecha. Si un documento no trae vencimiento, se elige al verificarlo y se vuelve a comprobar a los 12 meses.", "No type is left without a date. If a document has no expiration date, you choose that when verifying it and it gets checked again within 12 months."); // 1236 · la base también lo impide
    if (k.nv === noVence) return noVence ? E2("Ya está marcada: no vence.", "It’s already marked: it doesn’t expire.") : E2("Ya pide fecha.", "It already needs a date.");
    const suyas = (await c.query<{ b: string }>(`select distinct business_id as b from licenses l where l.kind = $1 and l.status <> 'withdrawn' and l.expires_on is null`, [kind])).rows;
    await c.query(`update license_kinds set no_vence = $2 where key = $1`, [kind, noVence]);
    // Los filtros de su categoría que salen de una licencia que vale (las marcas de la tarjeta las rehace la base).
    const { recalcularFiltrosNinos } = await import("@/lib/ninos"), { recalcularFiltrosTrans } = await import("@/lib/transporte"), { recalcularFiltrosSP } = await import("@/lib/salud-pro");
    for (const x of suyas) { await recalcularFiltrosNinos(c, x.b); await recalcularFiltrosTrans(c, x.b); await recalcularFiltrosSP(c, x.b); }
    await auditar(c, { actor: s.id, action: noVence ? "catalogo.licencia.no_vence" : "catalogo.licencia.vence", targetKind: "license_kind", targetId: kind, before: { licencia: k.es, vence: k.nv ? "no vence" : "pide fecha" }, after: { vence: noVence ? "no vence" : "pide fecha", negocios: suyas.length }, reason: m });
    return null;
  }, (E2) => noVence ? E2("Guardado: este tipo no vence.", "Saved: this type doesn’t expire.") : E2("Guardado: vuelve a pedir fecha. Las que no la tienen cuentan 30 días más.", "Saved: it needs a date again. Those without one count for 30 more days."));
}

/* El control de una subcategoría entera (P3; C-0a): normal, permiso (con su clase) o abogado (con su motivo ES/EN: nadie la agrega y lo nuevo no sale), con su plazo de gracia. Tenga
   perfil o no. Volver a normal borra su fila (lo que tenía queda en la auditoría). Lo que ya estaba publicado sigue saliendo hasta el plazo (sin fecha, sin límite);
   lo que se cree después sí pide el permiso. `gracia` es MM/DD/AAAA (hasta el final de ese día) o vacío. El plazo se puede cambiar después sin mover desde cuándo se pide. */
export async function subControl(sub: string, d: { control: string; need?: string | null; gracia?: string | null; razon?: { es?: string; en?: string } | null }, motivo: string): Promise<ResAdm> {
  return hacer(motivo, async (c, s, E2, m) => {
    if (typeof sub !== "string" || !/^NEG-[A-Z]+-\d{2,3}$/.test(sub)) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    const control = (["normal", "permiso", "abogado"] as const).find((x) => x === d?.control);
    if (!control) return E2("Ese control no existe.", "That control does not exist.");
    const need = control === "permiso" ? String(d.need ?? "") : null;
    if (need !== null && !claseOk(need)) return E2("Elige qué permiso pide.", "Choose which permit it needs.");
    const razon = control === "abogado" ? { es: limpio(d.razon?.es, 300), en: limpio(d.razon?.en, 300) } : null;
    if (razon && (razon.es.length < 5 || razon.en.length < 5)) return E2("Escribe por qué, en español y en inglés.", "Write why, in Spanish and in English.");
    const gTxt = control !== "normal" ? limpio(d.gracia, 10) : "", gIso = gTxt ? fechaIso(gTxt) : null;
    if (gIso && !diaReal(gIso)) return E2(NO_EXISTE.es, NO_EXISTE.en);
    if (gTxt && !diaReal(gIso)) return E2("Escribe el plazo como MM/DD/AAAA, o déjalo vacío.", "Type the deadline as MM/DD/YYYY, or leave it empty.");
    // Orden único de bloqueos del catálogo: categoría → subcategoría → control.
    const de = (await c.query<{ cat: string }>(`select category_id as cat from subcategories where id = $1`, [sub])).rows[0];
    if (!de) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    await c.query(`select 1 from categories where id = $1 for share`, [de.cat]);
    const x = (await c.query<{ es: string }>(`select name->>'es' as es from subcategories where id = $1 and category_id = $2 for update`, [sub, de.cat])).rows[0];
    if (!x) return E2("Esa subcategoría no existe.", "That subcategory does not exist.");
    const p = (await c.query<{ control: string; need: string | null; gracia: string | null; razon: { es?: string; en?: string } | null }>(`select control, license_need as need, reason as razon, (control_grace_until at time zone 'America/New_York')::date::text as gracia from subcategory_controls where subcategory_id = $1 for update`, [sub])).rows[0] ?? { control: "normal", need: null, gracia: null, razon: null };
    if (gIso && gIso !== p.gracia) { // el plazo que ya tenía, aunque esté vencido, no estorba para corregir el motivo o la clase
      const f = (await c.query<{ ok: boolean }>(`select $1::date between (now() at time zone 'America/New_York')::date and (now() at time zone 'America/New_York')::date + 730 as ok`, [gIso])).rows[0]?.ok;
      if (f !== true) return E2("El plazo va de hoy a dos años.", "The deadline must be between today and two years from now.");
    }
    if (p.control === control && p.need === need && (p.gracia ?? null) === gIso && (control !== "abogado" || (p.razon?.es === razon?.es && p.razon?.en === razon?.en))) return E2("Ya tiene ese control.", "It already has that control.");
    const n = (await c.query<{ n: number }>(`select count(distinct business_id)::int as n from items where subcategory_id = $1 and removed_at is null`, [sub])).rows[0]!.n;
    if (control === "normal") await c.query(`delete from subcategory_controls where subcategory_id = $1`, [sub]);
    else await c.query(`insert into subcategory_controls (subcategory_id, control, license_need, reason, control_grace_until) values ($1, $2, $3, $5::jsonb, ($4::date + 1)::timestamp at time zone 'America/New_York' - interval '1 second')
      on conflict (subcategory_id) do update set control = excluded.control, license_need = excluded.license_need, reason = excluded.reason, control_grace_until = excluded.control_grace_until`, [sub, control, need, gIso, razon ? JSON.stringify(razon) : null]);
    const txt = (k: string, q: string | null) => (k === "permiso" ? `permiso: ${PERMISO_ETIQ[q ?? ""]?.es ?? q}` : k), g = (k: string, q: string | null) => (k !== "normal" ? { gracia: q ?? "sin límite para lo ya publicado" } : {});
    await auditar(c, { actor: s.id, action: "catalogo.sub.control", targetKind: "subcategory", targetId: sub, before: { subcategoría: x.es, control: txt(p.control, p.need), ...g(p.control, p.gracia), ...(p.control === "abogado" ? { porque: p.razon?.es ?? "—" } : {}) }, after: { control: txt(control, need), ...g(control, gIso), ...(razon ? { porque: razon.es } : {}), negocios: n }, reason: m });
    return null;
  }, (E2) => E2("Control cambiado. Vale en cuanto su categoría está encendida.", "Control changed. It applies whenever its category is on."));
}
