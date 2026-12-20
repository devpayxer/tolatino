"use server";
/* Servicios de Auto y Hogar y Tu herramienta desde el panel (Lo que vendes). Mismo sitio, miembro activo con acceso a
   «Lo que vendes» (parte cat), datos limpios en el servidor (lib/oficios.ts limpiarOficio), una línea en la auditoría y
   los filtros de la categoría recalculados (nunca se editan a mano). Nada se borra. Mostrar, quitar y ordenar un servicio
   usan las acciones de Servicios (acciones-servicios.ts), que valen para cualquier negocio con servicios. */
import type { PoolClient } from "pg";
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { fotosDeCatalogoOk } from "@/lib/fotos-catalogo";
import { especialidadesVivas, limpiarOficio, recalcularFiltros, rubroDe, wPorPerfil, type Attrs } from "@/lib/oficios";
import { perfilesDe } from "@/lib/catalogo-sub";
import { ESP, ESP_GUARDA, MARCAS_TALLER, TIPOS_VEH_IDS, VEH_COMPAT } from "@/lib/catalogo-sub-comun";
import { accesoPanel, type Acceso } from "@/lib/panel";
import type { Res } from "./acciones";

const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const ID = /^\d{1,18}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
import { usd } from "@/lib/dinero-comun";

async function hacer(id: string, fn: (c: PoolClient, a: Acceso, cat: string) => Promise<Res | null>): Promise<Res & { id?: string }> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  const a = typeof id === "string" ? await accesoPanel(id, "cat") : null;
  if (!a) return SIN_ACCESO;
  return tx(async (c) => {
    const cat = (await c.query<{ cat: string }>(`select category_id as cat from businesses where id = $1`, [a.negocio.id])).rows[0]?.cat ?? "";
    if (!rubroDe(cat)) return no("Esto es para talleres y servicios del hogar.", "This is for auto shops and home services.");
    const r = await fn(c, a, cat);
    if (!r || r.ok) await recalcularFiltros(c, a.negocio.id);
    return r ?? { ok: true };
  });
}
async function auditar(c: PoolClient, a: Acceso, action: string, before: unknown, after: unknown) {
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, $5::jsonb, $6::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(before ?? null), JSON.stringify(after ?? null)]);
}

/* ── Un servicio (dash2-asv asvDet · Hogar con sus formas de cobrar) ── */
export type OficioForm = { name: string; en: string; desc: string; descEn: string; sec: string; newSec: string; k: string; cents: number; dur: number | null; a: Attrs; foto: string | null; visible: boolean;
  /* De qué subcategoría del negocio y de qué servicio sugerido sale (0484). Sin el campo, al editar se conserva lo que tenía; null lo quita. */
  subcategory_id?: string | null; template_id?: string | null };
export async function oficioGuardar(negocio: string, itemId: string, p: OficioForm): Promise<Res & { id?: string }> {
  let nuevoId: string | undefined;
  const r = await hacer(negocio, async (c, a, cat) => {
    const name = txt(p?.name, 50), en = txt(p?.en, 50), desc = txt(p?.desc, 140), descEn = txt(p?.descEn, 140);
    if (name.length < 2) return no("Escribe el nombre del servicio.", "Type the service name.");
    const v = limpiarOficio(rubroDe(cat)!, { k: p?.k, cents: p?.cents, dur: p?.dur, a: p?.a });
    if (!v.ok) return no(v.es, v.en);
    // De qué subcategoría y plantilla sale: la subcategoría es del negocio y la plantilla, de esa subcategoría (y encendida si es nueva).
    const SUBID = /^NEG-[A-Z]+-\d{2,3}$/;
    const antes = itemId === "new" ? null : ID.test(itemId)
      ? (await c.query<{ k: string | null; sub: string | null; tpl: string | null; w: string | null }>(`select svc_kind as k, subcategory_id as sub, template_id::text as tpl, svc_attrs->>'w' as w from items where id = $1 and business_id = $2 and module = 'svc' and removed_at is null for update`, [itemId, a.negocio.id])).rows[0] ?? null
      : null;
    if (itemId !== "new" && !antes) return no("Ese servicio ya no está.", "That service is gone.");
    let sub: string | null = p?.subcategory_id === undefined ? antes?.sub ?? null : p.subcategory_id === null ? null : String(p.subcategory_id);
    let tpl: string | null = p?.template_id === undefined ? antes?.tpl ?? null : p.template_id === null ? null : String(p.template_id);
    if (sub !== null && !SUBID.test(sub)) return no("Esa subcategoría no existe.", "That subcategory does not exist.");
    if (tpl !== null && !ID.test(tpl)) return no("Ese servicio sugerido no existe.", "That suggested service does not exist.");
    if (tpl !== null && tpl !== antes?.tpl) {
      // Una plantilla NUEVA tiene que estar encendida y ser de la especialidad elegida o de una fusionada en ella. La que el servicio ya tenía se conserva
      // tal cual (aunque el Super Admin la haya apagado o su subcategoría se haya fusionado en otra después): no se vuelve a comparar.
      const t = (await c.query<{ sub: string; on: boolean; fusionada: boolean }>(
        `select t.subcategory_id as sub, t.status = 'on' as on,
                exists (select 1 from subcategory_merges m where m.from_id = t.subcategory_id and m.into_id = $2 and m.undone_at is null) as fusionada
           from service_templates t where t.id = $1`, [tpl, sub])).rows[0];
      if (!t || !t.on || (p?.subcategory_id != null && t.sub !== sub && !t.fusionada)) return no("Ese servicio sugerido no es de esta especialidad.", "That suggested service is not from this specialty.");
      if (p?.subcategory_id == null) sub = t.sub;
    }
    if (sub !== null && sub !== antes?.sub) {
      const es = (await c.query(`select 1 from businesses where id = $1 and subcategory_ids @> array[$2]`, [a.negocio.id, sub])).rowCount;
      if (!es) return no("Tu negocio no tiene esa especialidad.", "Your business does not have that specialty.");
      // Y que siga encendida en el catálogo (se lee «for share»: nadie la apaga ni la fusiona mientras se guarda).
      if (!(await c.query(`select 1 from subcategorias_vivas where id = $1 for share`, [sub])).rowCount) return no("Esa especialidad ya no está disponible.", "That specialty is no longer available.");
    }
    if (tpl !== null && sub === null) tpl = null;
    // La forma de cobrar sale de las de la subcategoría, solo al crear o al cambiarla y solo si la subcategoría tiene perfil (Hogar y lo ya creado siguen igual).
    if (sub !== null && (itemId === "new" || antes?.k !== v.v.k)) {
      const perfil = (await perfilesDe([sub], c)).get(sub);
      if (perfil && !perfil.kinds.includes(v.v.k)) return no("Esa forma de cobrar no va con esta especialidad.", "That way to charge does not fit this specialty.");
    }
    // Auto C1 · Dónde se hace (a domicilio o no) lo manda el perfil de la subcategoría, al crear el servicio o al cambiar dónde se hace (lib/oficios.ts wPorPerfil).
    if (cat === "NEG-AUTO" && sub !== null && (itemId === "new" || (antes?.w ?? null) !== (v.v.a.w ?? null))) {
      const w = wPorPerfil((await perfilesDe([sub], c)).get(sub)?.ask.ubic, v.v.a);
      if (!w.ok) return no(w.es, w.en);
    }
    // Un servicio que nace de un servicio sugerido trae su precio (el sugerido no lo tiene: lo pone el negocio).
    if (itemId === "new" && tpl !== null && ["fijo", "insp", "goma", "grua"].includes(v.v.k) && !(v.v.cents > 0)) return no("Ponle tu precio.", "Set your price.");
    const foto = typeof p?.foto === "string" && /^(https?:\/\/|\/)[^\s"']{1,500}$/.test(p.foto) ? p.foto : null;
    // F3 · Una foto nueva: de media, visible, no privada (lib/fotos-catalogo.ts; el mismo criterio que los demás destinos públicos).
    if (!(await fotosDeCatalogoOk(c, { negocio: a.negocio.id, userId: a.yo.id, itemId: itemId === "new" ? null : itemId, fotos: foto ? [foto] : [] }))) return no("Vuelve a subir la foto.", "Upload the photo again.");
    let sec: string | null = ID.test(String(p?.sec ?? "")) ? String(p.sec) : null;
    if (sec && !(await c.query(`select 1 from item_sections where id = $1 and business_id = $2 and module = 'svc' and removed_at is null`, [sec, a.negocio.id])).rowCount) sec = null;
    const nueva = txt(p?.newSec, 30);
    if (!sec && nueva) sec = (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', $2::jsonb, (select coalesce(max(sort), -1) + 1 from item_sections where business_id = $1 and module = 'svc')) returning id::text`,
      [a.negocio.id, JSON.stringify({ es: nueva, en: nueva })])).rows[0]!.id;
    if (!sec) return no("Elige la sección.", "Pick the section.");
    const x = v.v, vals = [a.negocio.id, sec, JSON.stringify({ es: name, en }), JSON.stringify({ es: desc, en: descEn }), x.cents, x.dur, ["desde", "cotiza", "pres"].includes(x.k), x.k, JSON.stringify(x.a), foto ? [foto] : [], p?.visible !== false];
    if (itemId === "new") {
      nuevoId = (await c.query<{ id: string }>(
        `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, photos, sell, sort, subcategory_id, template_id)
         values ($1, 'svc', $2, $3::jsonb, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10, $11, (select coalesce(max(sort), -1) + 1 from items where business_id = $1 and module = 'svc'), $12, $13) returning id::text`, [...vals, sub, tpl])).rows[0]!.id;
    } else {
      const u = await c.query(`update items set section_id = $2, name = $3::jsonb, descr = $4::jsonb, price_cents = $5, duration_min = $6, price_from = $7, svc_kind = $8, svc_attrs = $9::jsonb, photos = $10, sell = $11,
                                 subcategory_id = $13, template_id = $14, updated_at = now()
                               where id = $12 and business_id = $1 and module = 'svc' and removed_at is null`, [...vals, itemId, sub, tpl]);
      if (!u.rowCount) return no("Ese servicio ya no está.", "That service is gone.");
    }
    await auditar(c, a, itemId === "new" ? "servicio.crear" : "servicio.editar", null, { servicio: name, cobra: x.k, precio: usd(x.cents), dura: x.a.days ? `${x.a.days[0]}–${x.a.days[1]} días` : x.dur ? `${x.dur} min` : "—", ...(sub ? { especialidad: sub } : {}) });
    return null;
  });
  return { ...r, id: nuevoId };
}

/* ── Tu herramienta (dash2-cat.js blocksB): cada toque se guarda (como el diseño). ── */
export type HerramientaIn = { rate?: number; warr?: [number, number]; cut?: number; zone?: number; h24?: boolean };
export async function herramientaGuardar(negocio: string, p: HerramientaIn): Promise<Res> {
  return hacer(negocio, async (c, a, cat) => {
    const auto = cat === "NEG-AUTO", set: string[] = [], vals: unknown[] = [a.negocio.id], after: Record<string, string> = {};
    // Auto: la zona y las 24 horas solo se aceptan si alguna especialidad viva del negocio las pide (biz_fields). Hogar sigue igual.
    if (auto && (p?.zone !== undefined || p?.h24 !== undefined)) {
      const pide = new Set([...(await perfilesDe((await especialidadesVivas(a.negocio.id, c)).map((e) => e.id), c)).values()].flatMap((x) => x.biz));
      if (p?.zone !== undefined && !pide.has("zona")) return no("Tu especialidad no pide la zona que cubres.", "Your specialty does not ask for the area you cover.");
      if (p?.h24 !== undefined && !pide.has("h24")) return no("Tu especialidad no pide si atiendes las 24 horas.", "Your specialty does not ask whether you are open 24 hours.");
    }
    const put = (col: string, v: unknown, l: string, txtV: string) => { vals.push(v); set.push(`${col} = $${vals.length}`); after[l] = txtV; };
    if (p?.rate !== undefined) { const r = Math.round(Number(p.rate)); if (!(r >= 4000 && r <= 25000 && r % 500 === 0)) return no("La tarifa va de $40 a $250, de 5 en 5.", "The rate goes from $40 to $250, in steps of 5."); put("labor_rate_cents", r, "tarifa", `$${r / 100}/h`); }
    if (auto && p?.warr !== undefined) { const w = Array.isArray(p.warr) ? [Number(p.warr[0]), Number(p.warr[1])] : []; if (![[3, 3000], [12, 12000], [24, 24000]].some((x) => x[0] === w[0] && x[1] === w[1])) return no("Elige la garantía.", "Pick the warranty."); put("warranty_months", w[0], "garantia", `${w[0]} meses · ${w[1]} mi`); vals.push(w[1]); set.push(`warranty_miles = $${vals.length}`); }
    if (auto && p?.cut !== undefined) { const h = Number(p.cut); if (![11, 12, 14, 15].includes(h)) return no("Elige la hora.", "Pick the time."); put("same_day_cutoff_h", h, "mismo_dia_antes_de", `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`); }
    if (p?.h24 !== undefined) put("h24", !!p.h24, "emergencias_24h", p.h24 ? "sí" : "no");
    if (p?.zone !== undefined) {
      const z = Number(p.zone); if (![10, 15, 20, 30].includes(z)) return no("Elige hasta dónde vas.", "Pick how far you go.");
      await c.query(`update businesses set service_radius_mi = $2, updated_at = now() where id = $1`, [a.negocio.id, z]); after.zona = `${z} mi`;
    }
    await c.query(`insert into trade_settings (business_id) values ($1) on conflict (business_id) do nothing`, [a.negocio.id]);
    // nosemgrep: tolatino-sql-con-texto-interpolado — set lo arma put() con columnas fijas de esta función; los valores van como $n
    if (set.length) await c.query(`update trade_settings set ${set.join(", ")}, updated_by = $${vals.length + 1}, updated_at = now() where business_id = $1`, [...vals, a.yo.id]);
    if (!Object.keys(after).length) return no("Nada que guardar.", "Nothing to save.");
    await auditar(c, a, "herramienta.guardar", null, after);
    return null;
  });
}

/* ── Datos de tu especialidad (category_attrs.esp): solo las claves que piden las subcategorías del negocio, cada valor contra su lista cerrada.
   Las que ya viven en otro lado (zona, 24 h, garantía) se editan en su sitio (Tu herramienta) y aquí se rechazan. No pisa otras claves de category_attrs. ── */
export async function especialidadGuardar(negocio: string, esp: Record<string, unknown>): Promise<Res> {
  return hacer(negocio, async (c, a) => {
    const e = esp && typeof esp === "object" && !Array.isArray(esp) ? esp : null, ks = e ? Object.keys(e) : [];
    if (!e || !ks.length || ks.length > ESP_GUARDA.length) return no("No hay nada que guardar.", "Nothing to save.");
    // Solo las especialidades vivas: una apagada en el catálogo no pide ni acepta datos.
    const subs = (await especialidadesVivas(a.negocio.id, c)).map((x) => x.id);
    const pedidas = new Set([...(await perfilesDe(subs, c)).values()].flatMap((x) => x.biz));
    const previo = (await c.query<{ e: Record<string, unknown> | null }>(`select category_attrs->'esp' as e from businesses where id = $1`, [a.negocio.id])).rows[0]?.e ?? {};
    const out: Record<string, boolean | string[]> = {};
    for (const k of ks) {
      const x = ESP[k], v = e[k];
      if (!x || x.tipo === "otro" || !ESP_GUARDA.includes(k)) return no("Ese dato no se guarda aquí.", "That field is not saved here.");
      if (!pedidas.has(k)) return no("Tu especialidad no pide ese dato.", "Your specialty does not ask for that field.");
      if (x.tipo === "interruptor") { if (typeof v !== "boolean") return no("Ese dato es sí o no.", "That field is yes or no."); out[k] = v; continue; }
      const ok = k === "marcas" ? MARCAS_TALLER.map((m) => m[0]) : TIPOS_VEH_IDS;
      const l = Array.isArray(v) ? [...new Set(v.map(String))] : null;
      if (!l || l.length > ok.length || l.some((y) => !ok.includes(y))) return no("Elige solo de la lista.", "Pick only from the list.");
      out[k] = ok.filter((y) => l.includes(y));
    }
    /* Una sola regla de compatibilidad: lo que se marca aquí es lo que la ficha y el Booking leen (category_attrs.mk y .veh, lib/visitas.ts y
       lib/solicitudes.ts). Solo si la lista vino en este guardado; vacía = atiende todas (se quita la llave). «rodante» no tiene código: solo en esp. */
    const quitar: string[] = [], poner: Record<string, string[]> = {};
    if (Array.isArray(out.marcas)) { if (out.marcas.length) poner.mk = out.marcas; else quitar.push("mk"); }
    if (Array.isArray(out.tipos_veh)) { const v = [...new Set(out.tipos_veh.map((t) => VEH_COMPAT[t]).filter((t): t is string => !!t))]; if (v.length) poner.veh = v; else quitar.push("veh"); }
    await c.query(`update businesses set category_attrs = (jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{esp}', coalesce(category_attrs->'esp', '{}'::jsonb) || $2::jsonb, true) - $3::text[]) || $4::jsonb, updated_at = now() where id = $1`,
      [a.negocio.id, JSON.stringify(out), quitar, JSON.stringify(poner)]);
    const claro = (v: unknown) => (v === undefined || v === null ? "—" : Array.isArray(v) ? v.join(", ") || "—" : v === true ? "sí" : v === false ? "no" : String(v));
    await auditar(c, a, "especialidad.datos", Object.fromEntries(Object.keys(out).map((k) => [k, claro(previo[k])])), Object.fromEntries(Object.entries(out).map(([k, v]) => [k, claro(v)])));
    return null;
  });
}

/* ── Citas de un taller o servicio del hogar: el depósito por forma de cobrar, por trabajo grande y con mínimo. ── */
export type CitasOficioIn = { auto: boolean; resp: number; dep: number; cxh: number; pick: boolean; kinds: string[]; bigOver: number | null; big: number | null; min: number | null };
export async function citasOficioGuardar(negocio: string, p: CitasOficioIn): Promise<Res> {
  return hacer(negocio, async (c, a, cat) => {
    const resp = [15, 30, 60, 180].includes(Number(p?.resp)) ? Number(p.resp) : 30, cxh = [2, 4, 12, 24, 72].includes(Number(p?.cxh)) ? Number(p.cxh) : 2;
    const cent = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= max && n % 500 === 0 ? n : null; };
    const dep = cent(p?.dep, 50000) ?? 0, big = cent(p?.big, 100000), bigOver = cent(p?.bigOver, 10_000_000), min = cent(p?.min, 10_000_000);
    const K = cat === "NEG-AUTO" ? ["fijo", "diag", "lav", "goma", "insp"] : ["visita", "fijo", "hora", "area", "pres"];
    const kinds = (Array.isArray(p?.kinds) ? p.kinds : []).map(String).filter((k) => K.includes(k));
    if (big != null && (bigOver == null || bigOver <= 0)) return no("Di desde qué precio es un trabajo grande.", "Say from what price a job is big.");
    await c.query(`insert into booking_policies (business_id, auto_approve, response_min, deposit_cents, cancel_free_h, staff_pick, deposit_kinds, deposit_big_over_cents, deposit_big_cents, deposit_min_price_cents, updated_by, updated_at)
                   values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
                   on conflict (business_id) do update set auto_approve = $2, response_min = $3, deposit_cents = $4, cancel_free_h = $5, staff_pick = $6, deposit_kinds = $7, deposit_big_over_cents = $8,
                     deposit_big_cents = $9, deposit_min_price_cents = $10, updated_by = $11, updated_at = now()`,
      [a.negocio.id, !!p?.auto, resp, dep, cxh, p?.pick !== false, kinds, big != null ? bigOver : null, big, min, a.yo.id]);
    await auditar(c, a, "citas.reglas", null, { al_instante: p?.auto ? "sí" : "no", contesta_en: `${resp} min`, deposito: usd(dep), solo_en: kinds.join(", ") || "todos", trabajo_grande: big != null ? `${usd(big)} desde ${usd(bigOver ?? 0)}` : "—", cancelar_gratis: `${cxh} h` });
    return null;
  });
}

