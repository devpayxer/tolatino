import "server-only";
import type { PoolClient } from "pg";
import { valor } from "./config";
import { ANUNCIO_EN, ANUNCIO_ES, lenguaDe, motivoNegocioSql } from "./motivo-seguridad";
import { db } from "./db";
import { cuentaActiva, depositoVisible } from "./cuenta-activa";
import { perfilesDe, perfilesEncendidosDe, plantillasDe, sinAbogado, type Perfil, type Plantilla } from "./catalogo-sub";
import { ESP, ESP_FILTRO, ESP_GUARDA, MARCAS_TALLER, TIPOS_VEH_IDS, VEH_COMPAT, VEH_FILTRO } from "./catalogo-auto-comun";
import { EMER_AUTO, gruaSinMarcarVale, marcasU } from "./solicitudes";
import { rotulosEsp } from "./esp-etiquetas";
import { AUTO } from "./cobro/auto";
import { HOGAR } from "./cobro/hogar";
import { CONTROL_OK, PLAN_MENSUAL, PLAN_OFRECIDO } from "./visible-publico";
import { TARIFA_FABRICA, dondePermitido, type Ubic } from "./oficios-texto";
import { leerCentavos, usd } from "./dinero-comun";

/* Servicios de Auto y Hogar (Fase 4 · 4a). Diseño: dash2-asv.js (Servicios de Auto, una sola lista para panel, ficha,
   Booking y Super Admin), neg-hogar-listing.js / neg-hogar-book.js (Hogar), dash2-cat.js blocksB (Tu herramienta).
   Cada servicio es un `items` (module 'svc') con su forma de cobrar (svc_kind) y los datos propios de esa forma en
   svc_attrs, que se validan AQUÍ (el cliente solo muestra). Plan: docs/diseno/plan/fase4-hogar-auto.md §2 y §4a. */
export type Bi = { es: string; en: string };
export type Rubro = "auto" | "hogar";
/* Las formas de cobro viven en lib/cobro/auto.ts y hogar.ts (guardián formaConMotor); una nueva trae aquí su regla de precio, en limpiarOficio. */
export const KINDS: Record<Rubro, readonly string[]> = { auto: AUTO.kinds, hogar: HOGAR.kinds };
export type Extra = { n: Bi; p: number; m: number };
export type Attrs = {
  rng?: [number, number]; sz?: [number, number, number]; days?: [number, number]; w?: "espera" | "deja" | "ambos" | "dom" | "call"; walk?: boolean;
  per?: "eje" | "goma" | "sensor"; cred?: boolean; alt?: number; free?: boolean; mh?: number; u?: (typeof HOGAR.unidades)[number]; min?: number; sur?: number;
  fr?: "mes" | "temp" | "semana" | "quincena" | "nevada"; cls?: string; sym?: string[]; inc?: Bi[]; no?: Bi[]; x?: Extra[];
  /* C-2b · «precio según la medida»: un servicio por llanta cuyo precio depende de la medida (llantas nuevas o usadas instaladas). No se reserva
     directo: se pregunta el precio (lib/solicitudes.ts, pieza con forma de llanta) o se reserva con un pre-estimado o presupuesto de ese servicio. */
  pm?: boolean;
};
export type Oficio = {
  id: string; sec: string | null; name: Bi; desc: Bi; k: string; cents: number; dur: number | null; a: Attrs; opts: { t: Bi; o: { n: Bi; p: number; m: number }[] }[];
  foto: string | null; oculto: boolean; adm: string | null; sort: number;
  /* De qué subcategoría del negocio y de qué servicio sugerido sale (0484); null en los propios y en Hogar. */
  sub: string | null; tpl: string | null;
  /* H-2 · Marcas informativas de su plantilla (solo Hogar; lib/marcas-cliente.ts). */
  marcas?: string[] | null;
  /* E-1, CA-2a · Ligado a una subcategoría o plantilla del catálogo y sin precio (tienePrecio): no se muestra hasta que el dueño lo pone («Pon el precio»). */
  sinPrecio?: boolean;
  /* H-1b (P3) · Un plan que no es de una vez al mes (ni «por temporada»): no sale en la página ni se contrata hasta H-5 (PLAN_OFRECIDO). */
  fuera?: boolean;
  /* AUT-75 · Un servicio de grúa que escribió el negocio, a la vista y sin marcar para qué urgencia es: no recibe ninguna hasta que lo marque. */
  sinUrg?: boolean;
  /* CZ (0531) · El negocio lo marcó «Gratis»: a $0 sí sale y se reserva. */
  gratis?: boolean;
  /* GUA-1 · ask.ubic del perfil de SU subcategoría, el mismo que oficioGuardar aplica: el editor no ofrece dónde hacerlo que no se vaya a guardar. */
  ubic?: Ubic;
};
export type Herramienta = { rate: number; warrM: number | null; warrMi: number | null; cut: number | null; zone: number | null; h24: boolean; noche?: boolean; eta: number; bays: number | null };
export type PolOficio = { auto: boolean; resp: number; dep: number; cxh: number; pick: boolean; exp: number; kinds: string[]; bigOver: number | null; big: number | null; min: number | null };
/* Un sugerido de Auto u Hogar: sus datos son los de su motor (Attrs), sin los que solo lleva una plantilla de otra categoría (lib/attrs-plantilla.ts). */
export type SugOficio = Omit<Plantilla, "a"> & { a: Attrs };
export type OfiPanel = {
  rubro: Rubro; secciones: { id: string; name: Bi; sort: number }[]; servicios: Oficio[]; tool: Herramienta; pol: PolOficio; plazoMin: number; on: boolean; // plazoMin · en un plazo de 24 h o más, las horas que siempre tiene con el local abierto (Configuración)
  off: { svc: string | null; citas: string | null }; model: string;
  rentas: { id: string; n: Bi; p: number; dep: number; on: boolean; quedan: number }[];
  /* Especialidades del negocio (en el orden de businesses.subcategory_ids), sus perfiles y sus servicios sugeridos encendidos. Solo hay algo si alguna subcategoría tiene perfil. */
  espec: { id: string; name: Bi }[]; perfiles: Record<string, Perfil>; sug: SugOficio[];
  /* «Datos de tu especialidad»: lo que el negocio guardó en category_attrs.esp (interruptores true/false y listas cerradas). */
  esp: Record<string, unknown>;
  /* ASE, inspector y seguros: lo que el negocio declaró (category_attrs.declarado) y lo que To’Latino ya verificó (claves de filter_values). */
  declarado: Record<string, boolean>; verificadas: string[];
  /* 24 dic · Todavía no puso su punto en el mapa (Dirección y mapa): Auto no se reserva a domicilio sin él. */
  sinPunto: boolean;
  /* Nombre de toda subcategoría a la que está ligado algún servicio del negocio (aunque ya no sea una de sus especialidades vivas): la pantalla nunca muestra el id. */
  subNombres: Record<string, Bi>;
  /* Los tipos de auxilio que el motor de urgencias de Auto sabe avisar (una sola fuente: EMER_AUTO); el panel los muestra en el servicio de grúa. Vacío en Hogar. */
  urgAuto: { k: string; es: string; en: string }[];
  /* Revisión E · El rótulo vigente de ASE, inspector de PA y seguros (Catálogo › Etiquetas de Auto, una lectura por petición). Vacío en Hogar. */
  etq: Record<string, Bi>;
};
export const rubroDe = (cat: string): Rubro | null => (cat === "NEG-AUTO" ? "auto" : cat === "NEG-HOGAR" ? "hogar" : null);
/* Especialidades VIVAS del negocio (subcategoría y categoría encendidas), en el orden de businesses.subcategory_ids. Una apagada en el catálogo no pide ni
   acepta datos: los perfiles que cuentan son solo los de estas. Una consulta. */
export async function especialidadesVivas(negocio: string, c: Pick<PoolClient, "query"> = db()): Promise<{ id: string; name: Bi }[]> {
  return (await c.query<{ id: string; name: Bi }>(
    `select s.id, s.name from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id where b.id = $1 order by u.n`, [negocio])).rows;
}
export const TOOL_DEF: Herramienta = { rate: TARIFA_FABRICA, warrM: 12, warrMi: 12000, cut: 14, zone: 20, h24: false, eta: 60, bays: null };

export async function oficiosPanel(negocio: string, cat: string): Promise<OfiPanel | null> {
  const rubro = rubroDe(cat);
  if (!rubro) return null;
  const lang = await lenguaDe();
  const [b, S, I, T, P, R, V, SN] = await Promise.all([
    db().query<{ mods: string[]; off: Record<string, { reason?: string }> | null; zone: number | null; sinPunto: boolean; model: string; esp: Record<string, unknown>; declarado: Record<string, boolean>; fv: string[] | null }>(`select coalesce(category_attrs->'esp', '{}'::jsonb) as esp, coalesce(category_attrs->'declarado', '{}'::jsonb) as declarado, filter_values as fv, modules_on as mods, modules_off as off, service_radius_mi as zone, geo is null as "sinPunto", svc_model as model from businesses where id = $1`, [negocio]),
    db().query<{ id: string; name: Bi; sort: number }>(`select id::text, name, sort from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by sort, item_sections.id`, [negocio]),
    db().query<Oficio & { con?: boolean }>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, coalesce(i.svc_kind, 'fijo') as k, i.price_cents as cents, i.duration_min as dur,
              i.svc_attrs as a, i.svc_opts as opts, i.photos[1] as foto, not i.sell as oculto, case when i.status = 'hidden' then coalesce(${motivoNegocioSql("i.hidden_reason", "i.hidden_cause", lang === "en" ? ANUNCIO_EN : ANUNCIO_ES)}, '') end as adm, i.sort, i.subcategory_id as sub, i.template_id::text as tpl,
              (i.subcategory_id is not null or i.template_id is not null) as con, i.is_free as gratis,
              (select t.marks from service_templates t where t.id = i.template_id and t.subcategory_id = i.subcategory_id) as marcas, not coalesce(${PLAN_OFRECIDO("i")}, false) as "fuera",
              (select sp.ask->>'ubic' from subcategory_profiles sp where sp.subcategory_id = i.subcategory_id) as ubic
         from items i where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and not i.is_extra order by i.sort, i.id`, [negocio]),
    db().query<Herramienta>(`select labor_rate_cents as rate, warranty_months as "warrM", warranty_miles as "warrMi", same_day_cutoff_h as cut, h24, h24_noche_at is not null as noche, emergency_eta_min as eta, bays from trade_settings where business_id = $1`, [negocio]),
    db().query<PolOficio>(
      `select auto_approve as auto, response_min as resp, deposit_cents as dep, cancel_free_h as cxh, staff_pick as pick, expires_h as exp, deposit_kinds as kinds,
              deposit_big_over_cents as "bigOver", deposit_big_cents as big, deposit_min_price_cents as min from booking_policies where business_id = $1`, [negocio]),
    // 4f-2: lo que renta (Tu herramienta › RENTA DE HERRAMIENTA · APARTADA 48 H, encendido por artículo).
    db().query<{ id: string; n: Bi; p: number; dep: number; on: boolean; quedan: number }>(`select id::text, name as n, price_cents as p, deposit_cents as dep, sell as on, stock_left as quedan from items where business_id = $1 and module = 'renta' and removed_at is null order by sort, items.id`, [negocio]),
    especialidadesVivas(negocio),
    // Nombres de las subcategorías VIVAS a las que están ligados sus servicios (aunque ya no sean una de sus especialidades). Una apagada o fusionada no se
    // nombra: la pantalla no muestra nada (guardián subcategoriasVivas: fuera del admin solo se leen las vivas).
    db().query<{ id: string; es: string | null; en: string | null }>(
      `select s.id, s.name->>'es' as es, s.name->>'en' as en from subcategorias_vivas s
        where s.id in (select i.subcategory_id from items i where i.business_id = $1 and i.module = 'svc' and i.removed_at is null and i.subcategory_id is not null)`, [negocio])
      .then((r) => Object.fromEntries(r.rows.filter((z) => z.es).map((z) => [z.id, { es: z.es!, en: z.en || z.es! }]))),
  ]);
  const x = b.rows[0];
  if (!x) return null;
  const off = x.off ?? {};
  // Catálogo por subcategoría: solo las especialidades vivas cuentan. Una consulta de perfiles y, solo si alguna tiene perfil, una de plantillas (sin N+1). Sin perfil, nada cambia.
  // CA-7a (H2) · Solo de una categoría encendida: cargada y apagada, el panel no enseña nada nuevo.
  const perfiles = await perfilesEncendidosDe(cat, V.map((v) => v.id));
  let espec: { id: string; name: Bi }[] = [], sug: SugOficio[] = [];
  // C-0a · Los sugeridos de una especialidad que revisa un abogado no se ofrecen (oficioGuardar lo rechaza igual).
  if (perfiles.size) { sug = (await plantillasDe(await sinAbogado([...perfiles.keys()]))) as SugOficio[]; espec = V; }
  const subNombres = SN;
  // CA-2a, hallazgo E · «Pon el precio» en todo servicio del catálogo (la misma regla que CON_PRECIO_CATALOGO), esté o no encendida la categoría. `con` no sale a la pantalla.
  // H-2 · Las marcas, solo en Hogar y con su categoría encendida (perfiles): apagada, el panel queda como antes.
  const marcasDe = (s: Oficio) => (cat === "NEG-HOGAR" && s.sub && perfiles.has(s.sub) ? s.marcas : null);
  const conPrecio = I.rows.map(({ con, ...s }) => (con && !tienePrecio(cat, s.k, s.cents, s.dur, s.a, s.gratis) ? { ...s, sinPrecio: true } : s));
  const gruas = rubro === "auto" ? conPrecio.filter((s) => s.k === "grua" && !s.oculto && s.adm == null && s.cents > 0) : [];
  const sinUrg = new Set(gruas.filter((s) => !s.tpl && !marcasU(s.a).length && !gruaSinMarcarVale(s, gruas)).map((s) => s.id));
  const servicios: Oficio[] = conPrecio.map((s) => ({ ...s, marcas: marcasDe(s), ...(sinUrg.has(s.id) ? { sinUrg: true } : {}) }));
  return {
    etq: rubro === "auto" ? await rotulosEsp() : {},
    rubro, secciones: S.rows, servicios, model: x.model, esp: x.esp ?? {}, declarado: x.declarado ?? {}, verificadas: x.fv ?? [], sinPunto: x.sinPunto, rentas: R.rows, espec, perfiles: Object.fromEntries(perfiles), sug, subNombres, urgAuto: rubro === "auto" ? Object.entries(EMER_AUTO).map(([k, t]) => ({ k, es: t[0], en: t[1] })) : [],
    tool: { ...TOOL_DEF, ...(rubro === "hogar" ? { warrM: null, warrMi: null, cut: null } : {}), ...(T.rows[0] ?? {}), zone: x.zone ?? (rubro === "hogar" ? 20 : null) },
    pol: P.rows[0] ?? { auto: false, resp: 30, dep: 0, cxh: 2, pick: true, exp: 2, kinds: [], bigOver: null, big: null, min: null }, plazoMin: await valor("plazo_min_abierto_h"),
    on: (x.mods ?? []).includes("citas"), off: { svc: off.svc ? off.svc.reason ?? "" : null, citas: off.citas ? off.citas.reason ?? "" : null },
  };
}

/* Valida y limpia los datos de un servicio según su forma de cobrar (lo único que se guarda). Devuelve el error o los datos. */
const ent = (v: unknown, min: number, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null; };
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const bi = (v: unknown, max: number): Bi | null => { const o = (v ?? {}) as Partial<Bi>; const es = txt(o.es, max); return es ? { es, en: txt(o.en, max) } : null; };
/* Cada cuánto va un plan (svc_attrs.fr). Solo «mes» se ofrece y se contrata; los demás se conservan tal cual en el plan que ya los tenía (oficioGuardar no deja
   ponerlos de nuevo, H-1b). */
export const FR_PLAN = ["mes", "temp", "semana", "quincena", "nevada"] as const;
export type OficioIn = { k: string; cents: number; dur: number | null; a: Attrs };
/* Auto C1 · Dónde se hace un servicio de Auto lo manda el perfil de su subcategoría (ask.ubic): «req» = siempre a domicilio (el servidor guarda
   w = 'dom' sin opción), «no» = nunca a domicilio, «opt» o sin perfil = lo elige el negocio. La grúa (w = 'call') no cambia. Se aplica al crear el
   servicio o al cambiar dónde se hace: lo ya guardado no se rompe. «Solo sin cita» (el cliente llega y espera turno) no va con «a domicilio». */
export function wPorPerfil(ubic: Ubic, a: Attrs): { ok: true } | { ok: false; es: string; en: string } {
  if (a.w === "call") return { ok: true };
  const p = dondePermitido(ubic); // la misma regla que ofrece el panel (lib/oficios-texto.ts)
  if (p.length === 1) { a.w = p[0]; if (a.w === "dom") delete a.walk; return { ok: true }; }
  if (a.w && !p.includes(a.w)) return { ok: false, es: "Esta especialidad no se hace a domicilio.", en: "This specialty is not done at the customer's location." };
  return { ok: true };
}
/* Cada precio de un servicio de Auto u Hogar, con su nombre: para confirmar el que cambia diez veces o más. */
export const preciosOficio = (cents: number, a: Attrs | null | undefined) => [
  { campo: "precio", nombre: { es: "Precio", en: "Price" }, ahora: cents },
  ...(a?.sz ? [{ campo: "sz1", nombre: { es: "SUV o pickup", en: "SUV or pickup" }, ahora: a.sz[1] }, { campo: "sz2", nombre: { es: "Van o 3 filas", en: "Van or 3 rows" }, ahora: a.sz[2] }] : []),
  ...(a?.rng ? [{ campo: "hasta", nombre: { es: "Hasta", en: "Up to" }, ahora: a.rng[1] }] : []),
  ...([["alt", "Si no hace el arreglo contigo", "If they do not do the repair with you"], ["min", "Mínimo", "Minimum"], ["sur", "Recargo", "Surcharge"]] as const).flatMap(([k, es, en]) => (a?.[k] ? [{ campo: k, nombre: { es, en }, ahora: a[k] as number }] : [])),
  ...(a?.x ?? []).map((x) => ({ campo: `extra:${x.n.es}`, nombre: x.n, ahora: x.p }))];
export function limpiarOficio(rubro: Rubro, p: { k?: unknown; cents?: unknown; dur?: unknown; a?: unknown }): { ok: true; v: OficioIn } | { ok: false; es: string; en: string } {
  const k = String(p?.k ?? "");
  if (!KINDS[rubro].includes(k)) return { ok: false, es: "Elige cómo lo cobras.", en: "Pick how you charge." };
  const s = (p?.a ?? {}) as Record<string, unknown>, a: Attrs = {};
  // El dinero llega en centavos ya leídos por la pantalla: lo que no es un número o pasa del tope se dice, nunca se recorta. Sin escribir = 0.
  let mal: Bi | null = null;
  const din = (v: unknown, max: number): number => { if (v == null) return 0; const r = leerCentavos(v, { min: 0, max: max / 100 }); if (r.ok) return r.v; mal ??= r.msg; return 0; };
  // Un precio que pasa del tope se dice, con su nombre; no se guarda recortado. Cada forma de cobrar mira solo los montos que guarda: en «Se cotiza» y en lavado el precio sale del rango y de los tamaños.
  const pasados: { es: string; en: string }[] = [], rg = Array.isArray(s.rng) ? s.rng.slice(0, 2) : [];
  const tope = (max: number, es: string, en: string, ...v: unknown[]) => { if (v.some((z) => Number(z) > max)) pasados.push({ es: `${es} llega hasta ${usd(max)}.`, en: `${en} goes up to ${usd(max)}.` }); };
  const falta = (es: string, en: string) => ({ ok: false as const, ...(pasados.at(0) ?? (mal as Bi | null) ?? { es, en }) }); // si lo escrito se pasó o no se lee, se dice eso; si no está, que falta
  // En «Se cotiza» y en lavado el precio sale del rango y de los tamaños: ahí lo que venga aquí no cuenta.
  const suPrecio = rubro === "hogar" || (k !== "cotiza" && k !== "lav");
  if (suPrecio) tope(2_000_000, "El precio", "The price", p?.cents);
  if (pasados[0]) return { ok: false, ...pasados[0] };
  let cents = suPrecio ? din(p?.cents, 2_000_000) : 0;
  if (mal) return { ok: false, es: (mal as Bi).es, en: (mal as Bi).en };
  const days = Array.isArray(s.days) ? [ent(s.days[0], 1, 30), ent(s.days[1], 1, 30)] : null;
  let dur: number | null = days && days[0] && days[1] ? null : ent(p?.dur, 5, 600);
  if (days && days[0] && days[1] && k !== "grua") a.days = [Math.min(days[0], days[1]), Math.max(days[0], days[1])];
  const L = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.slice(0, n).map((z) => bi(z, max)).filter((z): z is Bi => !!z) : []);
  const inc = L(s.inc, 5, 90), no = L(s.no, 4, 90);
  if (inc.length) a.inc = inc;
  if (no.length) a.no = no;
  if (Array.isArray(s.sym)) {
    // Las claves «u:» (urgencias de Auto) solo valen en el servicio de grúa de Auto y solo si son un tipo que existe; en cualquier otro servicio se quitan.
    const uOk = rubro === "auto" && k === "grua";
    const sym = [...new Set(s.sym.map(String).filter((z) => /^[a-z]:[a-z0-9]{2,12}$/.test(z) && (!z.startsWith("u:") || (uOk && Object.hasOwn(EMER_AUTO, z)))))].slice(0, 8);
    if (sym.length) a.sym = sym;
  }
  if (k !== "grua" && k !== "plan" && Array.isArray(s.x)) {
    const x = s.x.slice(0, 6).map((z) => { const o = (z ?? {}) as Record<string, unknown>, n = bi(o.n, 50); return n ? { n, p: din(o.p, 200000), m: ent(o.m, 0, 240) ?? 0 } : null; }).filter((z): z is Extra => !!z);
    if (x.length) a.x = x;
    for (const z of s.x.slice(0, 6)) { const o = (z ?? {}) as Record<string, unknown>, n = bi(o.n, 50); if (n) tope(200_000, `El extra «${n.es}»`, `The extra “${n.en || n.es}”`, o.p); }
  }
  if (rubro === "auto") {
    if (k === "grua") { a.w = "call"; dur = null; }
    else { const w = String(s.w ?? "espera"); a.w = (["espera", "deja", "ambos", "dom"].includes(w) ? w : "espera") as Attrs["w"]; if (s.walk && a.w !== "dom") a.walk = true; }
    if (k === "cotiza") {
      tope(5_000_000, "El rango", "The range", ...rg);
      const lo = din(Array.isArray(s.rng) ? s.rng[0] : null, 5_000_000), hi = din(Array.isArray(s.rng) ? s.rng[1] : null, 5_000_000);
      if (!lo || !hi || hi < lo) return falta("Pon el rango: desde y hasta.", "Set the range: from and to.");
      a.rng = [lo, hi]; cents = lo;
    } else if (k === "lav") {
      tope(200_000, "El precio de cada tamaño", "The price for each size", ...(Array.isArray(s.sz) ? s.sz : []));
      const z = Array.isArray(s.sz) ? s.sz.map((v) => din(v, 200000)) : [];
      if (z.length !== 3 || !z.every((v) => v > 0)) return falta("Pon el precio de cada tamaño.", "Set the price for each size.");
      a.sz = [z[0]!, z[1]!, z[2]!]; cents = z[0]!;
    } else if (k === "diag") {
      if (cents > 0) a.cred = true; // regla fija (seDescuenta): lo guardado dice lo mismo que se cobra
      else { tope(100_000, "El precio si no hace el arreglo contigo", "The price if they do not repair with you", s.alt); const alt = din(s.alt, 100000); if (!alt) return falta("Pon el precio si no hace el arreglo contigo.", "Set the price if they do not repair with you."); a.alt = alt; }
    } else if (k === "desde" && !cents) return { ok: false, es: "Ponle precio.", en: "Set a price." };
    if (["fijo", "desde", "goma"].includes(k) && ["eje", "goma", "sensor"].includes(String(s.per))) a.per = String(s.per) as Attrs["per"];
    // C-2b · «precio según la medida»: solo en un servicio por llanta (unidad goma); lo demás no lo lleva.
    if (s.pm === true && (k === "goma" ? a.per === undefined || a.per === "goma" : ["fijo", "desde"].includes(k) && a.per === "goma")) a.pm = true;
  } else {
    if (k === "visita") { if (cents > 0) a.cred = true; if (s.free && cents > 0) a.free = true; }
    if (k === "hora") { if (!cents) return { ok: false, es: "Pon el precio por hora.", en: "Set the hourly price." }; a.mh = ent(s.mh, 1, 8) ?? 1; }
    if (k === "area") {
      if (!cents) return { ok: false, es: "Pon el precio por unidad.", en: "Set the price per unit." };
      // H-2 · La unidad la dice el dueño: sin una, o con una que no existe, no se guarda (antes valía pie² sin que nadie lo dijera).
      const u = HOGAR.unidades.find((x) => x === s.u);
      if (!u) return { ok: false, es: "Elige por qué unidad cobras.", en: "Pick the unit you charge by." };
      a.u = u;
      tope(2_000_000, "El mínimo", "The minimum", s.min);
      const min = din(s.min, 2_000_000); if (min) a.min = min;
    }
    if (k === "pres") {
      tope(10_000_000, "El rango", "The range", ...rg);
      const lo = din(Array.isArray(s.rng) ? s.rng[0] : null, 10_000_000), hi = din(Array.isArray(s.rng) ? s.rng[1] : null, 10_000_000);
      // GUA-2 · El rango es opcional, pero entero: con un solo lado se borraba el otro sin avisar.
      if ((lo || hi) && !(lo && hi && hi >= lo)) return falta("Pon el rango: desde y hasta, o deja los dos vacíos.", "Set the range: from and to, or leave both empty.");
      if (lo && hi) a.rng = [lo, hi];
      if (s.cred) a.cred = true;
    }
    if (k === "emer") { if (!cents) return { ok: false, es: "Ponle precio a la salida.", en: "Set the call-out price." }; tope(100_000, "El recargo", "The surcharge", s.sur); const sur = din(s.sur, 100000); if (sur) a.sur = sur; }
    if (k === "plan") { if (!cents) return { ok: false, es: "Ponle precio al plan.", en: "Set the plan price." }; a.fr = FR_PLAN.find((x) => x === s.fr) ?? "mes"; dur = dur ?? 60; }
    if (k === "fijo" && !cents) return { ok: false, es: "Ponle precio.", en: "Set a price." };
  }
  const pasado = pasados.at(0);
  if (pasado) return { ok: false, ...pasado };
  if (mal) return { ok: false, es: (mal as Bi).es, en: (mal as Bi).en };
  if (k !== "grua" && !a.days && !dur) return { ok: false, es: "Pon cuánto dura.", en: "Set how long it takes." };
  return { ok: true, v: { k, cents, dur, a } };
}

/* E-1 (cambio 2 de docs/diseno/plan/auto-e.md) · «Tener precio», la única función del código (22 dic, hallazgo F: con la categoría). Un servicio ligado a una
   subcategoría o plantilla que no lo tiene (el alta lo crea así: price_cents = 0 y sell = false) no se muestra ni se vende hasta que el dueño pone el
   precio: lo hacen cumplir oficioGuardar, servicioGuardar y servicioVisible (acciones-servicios.ts) y, en la base, CON_PRECIO_CATALOGO (lib/visible-publico.ts).
   · Toda categoría: price_cents > 0, el diagnóstico con su precio aparte (alt), o lo que el negocio marcó «Gratis» (CZ: `gratis` es items.is_free, nunca un
     $0 a secas). En Doctores, además, «se cotiza» y «gratis con tu seguro» con algún seguro marcado (decisión KE): dicen «Pregunta el precio». Exactamente la regla de la base.
   · Auto, además, lo que exige limpiarOficio: el rango en «cotiza» (rng), los tres tamaños en «lavado» (sz) y la duración. Solo en Auto: en Transporte y
     Fiestas «cotiza» guarda su «desde» en price_cents, sin rango, y pedírselo lo dejaba sin poder salir nunca.
   Prueba: cat-abierto-precio, parte 6 (cada motor, cada forma, contra la base). */
export function tienePrecio(cat: string, k: string, cents: number, dur: number | null, a: Attrs | null | undefined, gratis = false): boolean {
  const x: Attrs & { seg?: string[] } = a ?? {}, precio = Number(cents) > 0 || gratis === true || (k === "diag" && Number(x.alt) > 0) || (cat === "NEG-SALUD" && (k === "cotiza" || (k === "free" && Array.isArray(x.seg) && x.seg[0] != null)));
  if (cat !== "NEG-AUTO") return precio;
  if (k === "cotiza" && !(Array.isArray(x.rng) && x.rng[0] > 0 && x.rng[1] >= x.rng[0])) return false;
  if (k === "lav" && !(Array.isArray(x.sz) && x.sz.length === 3 && x.sz.every((v) => Number(v) > 0))) return false;
  return precio && (k === "grua" || Array.isArray(x.days) || Number(dur) > 0);
}

/* E-1 (cambio 4) · Las preguntas del perfil se guardan con UNA sola regla, la del panel (Datos de tu especialidad y Tu herramienta) y la del alta
   (Publica tu negocio): solo lo que piden los biz_fields de las especialidades VIVAS del negocio, listas cerradas, mk/veh derivados. Corren dentro de
   la transacción de quien llama (que audita y recalcula los filtros). */
type Fallo = { ok: false; es: string; en: string };
const falla = (es: string, en: string): Fallo => ({ ok: false, es, en });
export async function espAplicar(c: PoolClient, negocio: string, esp: Record<string, unknown>): Promise<Fallo | { ok: true; antes: Record<string, unknown>; out: Record<string, boolean | string[]> }> {
  const e = esp && typeof esp === "object" && !Array.isArray(esp) ? esp : null, ks = e ? Object.keys(e) : [];
  if (!e || !ks.length || ks.length > ESP_GUARDA.length) return falla("No hay nada que guardar.", "Nothing to save.");
  // Solo las especialidades vivas: una apagada en el catálogo no pide ni acepta datos.
  const subs = (await especialidadesVivas(negocio, c)).map((x) => x.id);
  const pedidas = new Set([...(await perfilesDe(subs, c)).values()].flatMap((x) => x.biz));
  const antes = (await c.query<{ e: Record<string, unknown> | null }>(`select category_attrs->'esp' as e from businesses where id = $1`, [negocio])).rows[0]?.e ?? {};
  const out: Record<string, boolean | string[]> = {};
  for (const k of ks) {
    const x = ESP[k], v = e[k];
    if (!x || x.tipo === "otro" || !ESP_GUARDA.includes(k)) return falla("Ese dato no se guarda aquí.", "That field is not saved here.");
    if (!pedidas.has(k)) return falla("Tu especialidad no pide ese dato.", "Your specialty does not ask for that field.");
    if (x.tipo === "interruptor") { if (typeof v !== "boolean") return falla("Ese dato es sí o no.", "That field is yes or no."); out[k] = v; continue; }
    const ok = k === "marcas" ? MARCAS_TALLER.map((m) => m[0]) : TIPOS_VEH_IDS;
    const l = Array.isArray(v) ? [...new Set(v.map(String))] : null;
    if (!l || l.length > ok.length || l.some((y) => !ok.includes(y))) return falla("Elige solo de la lista.", "Pick only from the list.");
    out[k] = ok.filter((y) => l.includes(y));
  }
  /* Una sola regla de compatibilidad: lo que se marca aquí es lo que la ficha y el Booking leen (category_attrs.mk y .veh, lib/visitas.ts y
     lib/solicitudes.ts). Solo si la lista vino en este guardado; vacía = atiende todas (se quita la llave). «rodante» da dos códigos (casa rodante r y tráiler t: 0503). */
  const quitar: string[] = [], poner: Record<string, string[]> = {};
  if (Array.isArray(out.marcas)) { if (out.marcas.length) poner.mk = out.marcas; else quitar.push("mk"); }
  if (Array.isArray(out.tipos_veh)) { const v = [...new Set(out.tipos_veh.flatMap((t) => VEH_COMPAT[t] ?? []))]; if (v.length) poner.veh = v; else quitar.push("veh"); }
  await c.query(`update businesses set category_attrs = (jsonb_set(coalesce(category_attrs, '{}'::jsonb), '{esp}', coalesce(category_attrs->'esp', '{}'::jsonb) || $2::jsonb, true) - $3::text[]) || $4::jsonb, updated_at = now() where id = $1`,
    [negocio, JSON.stringify(out), quitar, JSON.stringify(poner)]);
  return { ok: true, antes, out };
}
export type HerramientaIn = { rate?: number; warr?: [number, number]; cut?: number; zone?: number; h24?: boolean };
export async function herramientaAplicar(c: PoolClient, negocio: string, cat: string, p: HerramientaIn, actor: string): Promise<Fallo | { ok: true; after: Record<string, string> }> {
  const auto = cat === "NEG-AUTO", set: string[] = [], vals: unknown[] = [negocio], after: Record<string, string> = {};
  // Auto: la zona y las 24 horas solo se aceptan si alguna especialidad viva del negocio las pide (biz_fields). Hogar sigue igual.
  if (auto && (p?.zone !== undefined || p?.h24 !== undefined)) {
    const pide = new Set([...(await perfilesDe((await especialidadesVivas(negocio, c)).map((e) => e.id), c)).values()].flatMap((x) => x.biz));
    if (p?.zone !== undefined && !pide.has("zona")) return falla("Tu especialidad no pide la zona que cubres.", "Your specialty does not ask for the area you cover.");
    if (p?.h24 !== undefined && !pide.has("h24")) return falla("Tu especialidad no pide si atiendes las 24 horas.", "Your specialty does not ask whether you are open 24 hours.");
  }
  const put = (col: string, v: unknown, l: string, txtV: string) => { vals.push(v); set.push(`${col} = $${vals.length}`); after[l] = txtV; };
  if (p?.rate !== undefined) { const r = Math.round(Number(p.rate)); if (!(r >= 4000 && r <= 25000 && r % 500 === 0)) return falla("La tarifa va de $40 a $250, de 5 en 5.", "The rate goes from $40 to $250, in steps of 5."); put("labor_rate_cents", r, "tarifa", `$${r / 100}/h`); }
  if (auto && p?.warr !== undefined) { const w = Array.isArray(p.warr) ? [Number(p.warr[0]), Number(p.warr[1])] : []; if (![[3, 3000], [12, 12000], [24, 24000]].some((x) => x[0] === w[0] && x[1] === w[1])) return falla("Elige la garantía.", "Pick the warranty."); put("warranty_months", w[0], "garantia", `${w[0]} meses · ${w[1]} mi`); vals.push(w[1]); set.push(`warranty_miles = $${vals.length}`); }
  if (auto && p?.cut !== undefined) { const h = Number(p.cut); if (![11, 12, 14, 15].includes(h)) return falla("Elige la hora.", "Pick the time."); put("same_day_cutoff_h", h, "mismo_dia_antes_de", `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`); }
  // Encenderlo en la pantalla (que dice antes que sonará de noche) es aceptar el mensaje de texto a cualquier hora (0738 · lib/avisos.ts).
  if (p?.h24 !== undefined) { put("h24", !!p.h24, "emergencias_24h", p.h24 ? "sí" : "no"); set.push(p.h24 ? "h24_noche_at = coalesce(h24_noche_at, now())" : "h24_noche_at = null"); }
  if (p?.zone !== undefined) {
    const z = Number(p.zone); if (![10, 15, 20, 30].includes(z)) return falla("Elige hasta dónde vas.", "Pick how far you go.");
    await c.query(`update businesses set service_radius_mi = $2, updated_at = now() where id = $1`, [negocio, z]); after.zona = `${z} mi`;
  }
  await c.query(`insert into trade_settings (business_id) values ($1) on conflict (business_id) do nothing`, [negocio]);
  // nosemgrep: tolatino-sql-con-texto-interpolado — set lo arma put() con columnas fijas de esta función; los valores van como $n
  if (set.length) await c.query(`update trade_settings set ${set.join(", ")}, updated_by = $${vals.length + 1}, updated_at = now() where business_id = $1`, [...vals, actor]);
  if (!Object.keys(after).length) return falla("Nada que guardar.", "Nothing to save.");
  return { ok: true, after };
}

/* Los filtros que salen de los datos (nunca se editan a mano): se recalculan al guardar servicios o Tu herramienta.
   Auto: walkin · cita · domicilio · diagfree · garantia · h24 · grua · online · deposit. Hogar: cita · h24 · presfree · hora ·
   trabajo · plan · deposit · online · garantia. Las etiquetas que no salen de aquí (lic, seguro, ase…) se conservan.
   Mandato B · Además, las de «Datos de tu especialidad» (category_attrs.esp; ESP_FILTRO y VEH_FILTRO de lib/catalogo-sub-comun.ts): cortesia, tienda,
   financia, espera y veh-moto/diesel/rv/pesado. No van en DERIVADAS (esas se rehacen siempre): se ponen o se quitan solo cuando su clave está EXPLÍCITA
   en esp (true la pone, false la quita, ausente no toca), para no borrar lo que ya traen los negocios. */
const DERIVADAS = ["walkin", "cita", "domicilio", "diagfree", "presfree", "hora", "trabajo", "plan", "h24", "grua", "online", "deposit", "garantia"];
export async function recalcularFiltros(c: PoolClient, negocio: string) {
  const r = (await c.query(
    `select b.category_id as cat, b.filter_values as fv, coalesce(b.category_attrs->'esp', '{}'::jsonb) as esp, b.modules_on as mods, b.geo is not null as punto, coalesce(t.h24, false) as h24, coalesce(t.warranty_months, 0) as warr, coalesce(p.deposit_cents, 0) as dep,
            coalesce((select jsonb_agg(jsonb_build_object('k', i.svc_kind, 'c', i.price_cents, 'a', i.svc_attrs)) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and ${CONTROL_OK("i")} and ${PLAN_MENSUAL("i")}), '[]') as svc
       from businesses b left join trade_settings t on t.business_id = b.id left join booking_policies p on p.business_id = b.id where b.id = $1`, [negocio])).rows[0] as
    { cat: string; fv: string[]; esp: Record<string, unknown>; mods: string[]; punto: boolean; h24: boolean; warr: number; dep: number; svc: { k: string; c: number; a: Attrs }[] } | undefined;
  if (!r || !rubroDe(r.cat)) return;
  const S = r.svc, on = (r.mods ?? []).includes("citas"), F = new Set<string>();
  if (S.some((s) => s.a?.walk)) F.add("walkin");
  if (on && S.some((s) => !s.a?.walk && s.k !== "grua")) { F.add("cita"); F.add("online"); }
  if (S.some((s) => s.a?.w === "dom") && (r.punto || r.cat !== "NEG-AUTO")) F.add("domicilio"); // Auto sin su punto en el mapa todavía no va a domicilio
  if (S.some((s) => s.k === "diag" && !s.c)) F.add("diagfree"); // «Diagnóstico gratis»: descontarse no lo hace gratis (todos se descuentan)
  if (S.some((s) => (s.k === "pres" && !s.c) || (s.k === "visita" && (s.a?.free || !s.c)))) F.add("presfree");
  if (S.some((s) => s.k === "hora")) F.add("hora");
  if (S.some((s) => ["fijo", "area"].includes(s.k)) && r.cat === "NEG-HOGAR") F.add("trabajo");
  if (S.some((s) => s.k === "plan")) F.add("plan");
  if (S.some((s) => s.k === "grua")) F.add("grua");
  if (r.h24 || S.some((s) => s.k === "emer")) F.add("h24");
  if (on && depositoVisible(r.dep, r.dep > 0 && await cuentaActiva(negocio, c)) > 0) F.add("deposit"); // IV (POR-6) · solo el que de verdad se cobra (como filtros_derivados, 1142)
  if (r.warr > 0) F.add("garantia");
  const fv0 = new Set([...(r.fv ?? []).filter((x) => !DERIVADAS.includes(x)), ...F]), e = r.esp && typeof r.esp === "object" && !Array.isArray(r.esp) ? r.esp : {};
  for (const [k, t] of Object.entries(ESP_FILTRO)) { if (e[k] === true) fv0.add(t); else if (e[k] === false) fv0.delete(t); }
  if (Array.isArray(e.tipos_veh)) for (const [k, t] of Object.entries(VEH_FILTRO)) { if ((e.tipos_veh as unknown[]).includes(k)) fv0.add(t); else fv0.delete(t); }
  const fv = [...fv0];
  await c.query(`update businesses set filter_values = $2, updated_at = now() where id = $1`, [negocio, fv]);
}
