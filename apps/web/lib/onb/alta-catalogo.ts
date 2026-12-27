import "server-only";
import type { PoolClient } from "pg";
import { db } from "@/lib/db";
import { perfilesDe, SIN_ABOGADO, type Perfil } from "@/lib/catalogo-sub";
import { kindsDe, type Modulo } from "@/lib/catalogo-kinds";
import type { AttrsPlantilla } from "@/lib/attrs-plantilla";
import { FE } from "@/lib/cobro/fe";
import { conCiudad } from "./ciudad-plantilla";
import { editorDe } from "@/lib/modulos-editor";
import { tienePrecio, wPorPerfil, type Attrs } from "@/lib/oficios";
import { limpiarBell, limpiarFe, limpiarFiesta, limpiarInsc, limpiarNoche, limpiarSP, limpiarTrans, rubroSvc } from "@/lib/servicios";
import { permisoNombre, permisosDe } from "@/lib/permisos-negocio";
import { claveSug, POR_SUB, sinRepetir, TOPE_ALTA, type AutoAlta, type Sigue } from "./alta-auto-comun";
import { PLANTILLA_MENSUAL } from "../visible-publico";

/* CA-5 (plan docs/diseno/plan/catalogo-abierto.md, pieza CA-5 y cambios 1, 2, 16 y 18 de su revisión) · El alta del catálogo COMÚN: lo que hacía
   solo Auto (lib/onb/alta-auto.ts) para cualquier categoría con categories.catalog_on. Los sugeridos salen de service_templates de sus subcategorías
   y al publicar se crean FILAS REALES en items (subcategory_id y template_id): servicios por el validador del motor de su categoría (Auto y Hogar por
   oficios; Salud y Profesionales limpiarSP; Fiestas, Transporte, Noche, Educación/Niños/Deporte e Iglesias, el suyo), platos y productos con su
   unidad y shop_kind. TODO sin precio y sin vender (price_cents = 0, sell = false) hasta que el dueño lo pone: CON_PRECIO_CATALOGO, PLATO_VIVO,
   PRODUCTO_MERCADO_VIVO y el disparador de la 0519 ya lo ocultan. Las categorías apagadas no pasan por aquí (siguen con datos.ts y el JSON).
   El servidor nunca toma lo que dice la pantalla: solo ids de plantilla que vengan de la base, encendidas y de las subcategorías del negocio.
   Comparado (regla 4): Fresha (alta del salón con un menú de plantillas por tipo, sin precio impuesto), Square y Toast (alta por tipo con artículos
   sugeridos y su unidad) y RepairPal/Angi (servicios marcados en el alta, el precio después). */
type Q = Pick<PoolClient, "query">;
type Bi = { es: string; en: string };
/* CA-7a, porción C (C-a; ca7a-c.md, reglas 3 a 8) · Lo que un plato o producto sugerido trae y su fila hereda tal cual: la edad, «solo en la tienda», tabaco, EBT
   y sus tallas. Sus marcas (alérgenos, picante, vegetariano, sin gluten) NO: la fila nace sin ninguna, el editor las sugiere (menu.ts MTpl.marcas) y la ficha no dice
   nada hasta que el dueño las marca (un alérgeno es una declaración suya, no de la lista). Las demás opciones NO se copian: las ofrece el editor (acciones-menu.ts) y el dueño pone el precio
   de cada una. La clase de impuesto tampoco: sin una propia, la efectiva es la de su plantilla. */
export type ReglasTpl = { edad: number; tienda: boolean; restr: string | null; ebt: boolean; tallas: string[]; label: Bi | null };
type OptTpl = { t: Bi; o: { n: Bi }[]; ob?: boolean; talla?: boolean };
/* Cómo se llama la talla: la primera palabra de su grupo («Número», «Medida del cinturón» → «Medida»). Todas las tallas del sugerido, sin repetir. */
export function tallasDeTpl(opts: unknown): { tallas: string[]; label: Bi | null } {
  const G = (Array.isArray(opts) ? (opts as OptTpl[]) : []).filter((g) => g.talla === true);
  const tallas = [...new Set(G.flatMap((g) => g.o.map((o) => o.n.es.slice(0, 16))))].slice(0, 20);
  return { tallas, label: tallas.length ? { es: (G[0]!.t.es.split(" ")[0] || "Talla").slice(0, 12), en: "Size" } : null };
}
const ID = /^\d{1,18}$/;

/* ¿La categoría tiene el catálogo encendido? Dentro de publicar (y del panel) con «for share»: orden de bloqueos categoría → … → plantilla (cambio 7). */
export async function catalogoOn(c: Q, cat: string, compartir = false): Promise<boolean> {
  if (!/^NEG-[A-Z]+$/.test(String(cat))) return false;
  return (await c.query<{ on: boolean }>(`select catalog_on as on from categories where id = $1${compartir ? " for share" : ""}`, [cat])).rows[0]?.on === true;
}

export type TplCat = { id: string; sub: string; name: Bi; desc: Bi | null; mod: Modulo; k: string; forma: string | null; dur: number | null; a: AttrsPlantilla; unit: string | null; sk: string | null; sort: number; permiso: string | null /* CA-7a · la clase de permiso que pide (la suya o la de su subcategoría entera) */; alc: string | null /* su clase de alcohol */; reglas: ReglasTpl; sec: Bi | null };
/* Plantillas ENCENDIDAS de subcategorías vivas de la categoría (o de una fusionada en una viva: cuentan como de la viva), en el orden del Catálogo.
   Sin las que nunca tendrían precio, así que ni se sugieren ni se crean (alta y panel): una forma de cobrar que solo puede ser gratis (formaCobrable) y un
   plato o producto que el panel de la categoría no sabe editar (editorDe, lib/modulos-editor.ts; hallazgo G, 22 dic).
   Porción C, regla 4 · Lo que lleva alcohol no sale de aquí (ni el alta ni la lista lo agregan): se pide aparte (alcohol = true) y solo lo crea el editor de alcohol
   (app/panel/acciones-alcohol.ts alcSugerido), con una clase. Lo que está en espera (hold_reason) no se agrega por ningún lado. */
export async function plantillasCat(cat: string, subIds: string[] | null, c: Q, alcohol = false, ciudad: string | null = null): Promise<TplCat[]> {
  const T = (await c.query<Omit<TplCat, "reglas"> & Omit<ReglasTpl, "tallas" | "label"> & { opts: unknown }>(
    `select t.id::text, v.id as sub, t.name, t.descr as desc, t.module as mod, coalesce(t.svc_kind, '') as k, t.form as forma, t.duration_min as dur, coalesce(t.attrs, '{}'::jsonb) as a,
            t.unit, t.shop_kind as sk, t.sort, t.alcohol_class as alc, t.age_min as edad, t.in_store_only as tienda, t.restricted as restr, t.ebt, t.opts, t.section as sec,
            case when t.control = 'permiso' then t.license_need else (select p.license_need from subcategorias_piden_permiso p where p.subcategory_id = v.id) end as permiso
       from service_templates t
       join subcategorias_vivas v on v.category_id = $1 and (v.id = t.subcategory_id
            or exists (select 1 from subcategory_merges m where m.from_id = t.subcategory_id and m.into_id = v.id and m.undone_at is null))
      where t.status = 'on' and ${PLANTILLA_MENSUAL("t")} and t.hold_reason is null and (case when $3::boolean then t.alcohol_class is not null else t.alcohol_class is null and t.restricted is distinct from 'alcohol' end) and ($2::text[] is null or v.id = any($2::text[])) and ${SIN_ABOGADO("v.id")}
      order by v.sort, v.id, t.sort, t.id`, [cat, subIds, alcohol])).rows.filter((t) => (t.mod === "svc" ? formaCobrable(cat, t.k, t.a, t.forma) : t.mod === editorDe(cat)));
  // TR-2 · «{ciudad} → Nueva York» sale con la ciudad del negocio, y no se sugiere una ruta a la propia ciudad.
  const nom = ciudad && T.some((t) => t.name.es.includes("{ciudad}")) ? (await c.query<{ n: string }>(`select name as n from cities where id = $1`, [ciudad])).rows[0]?.n ?? null : null;
  return conCiudad(T, nom).map(({ edad, tienda, restr, ebt, opts, ...t }) => ({ ...t, reglas: { edad, tienda, restr, ebt, ...tallasDeTpl(opts) } }));
}

/* Lo que la pantalla de Publica necesita (subcategorías con perfil y sus sugeridos, sin precio). null = la categoría no tiene el catálogo encendido. */
export async function datosAltaCat(cat: string, ciudad: string | null = null): Promise<AutoAlta | null> {
  const c = db();
  if (cat !== "NEG-AUTO" && !(await catalogoOn(c, cat))) return null;
  const S = await c.query<AutoAlta["subs"][number]>(
    `select s.id, s.name->>'es' as es, coalesce(nullif(s.name->>'en', ''), s.name->>'es') as en, p.family as familia, p.biz_fields as biz, p.ask->>'ubic' as ubic
       from subcategorias_vivas s join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = $1 and ${SIN_ABOGADO("s.id")} order by s.sort, s.id`, [cat]);
  const T = await plantillasCat(cat, null, c, false, ciudad);
  return { cat, subs: S.rows, tpl: T.map((t) => ({ id: t.id, sub: t.sub, n: [t.name.es, t.name.en || t.name.es], k: t.k, dur: t.dur, mod: t.mod, u: t.unit, ...(t.mod === "svc" ? {} : { v: ventaTpl(t) }), ...(t.permiso ? { permiso: [permisoNombre(t.permiso).es, permisoNombre(t.permiso).en] as [string, string] } : {}) })) };
}

const ventaTpl = (t: TplCat) => (t.mod === "svc" ? "" : `${t.unit ?? ""},${t.sk ?? ""},${t.reglas.tienda ? 1 : 0}`);
const claveTpl = (t: TplCat) => claveSug(t.name.es, t.mod, t.k, !!t.permiso, ventaTpl(t));
/* Los ids que se crean, sin repetir el mismo servicio de dos subcategorías (BEL-22): SOLO de las plantillas leídas de la base (los demás se ignoran); sin lista, los primeros POR_SUB de cada subcategoría. El tope
   (TOPE_ALTA) lo pone quien crea las filas, contando solo las que su motor admite. */
export function pedidasDe(T: readonly TplCat[], subs: readonly string[], tpls: unknown): string[] {
  const porId = new Map(T.map((t) => [t.id, t]));
  if (Array.isArray(tpls)) return sinRepetir([...new Set(tpls.map(String))].filter((i) => ID.test(i) && porId.has(i)), (i) => claveTpl(porId.get(i)!));
  const U = sinRepetir(subs.flatMap((s) => T.filter((t) => t.sub === s)), claveTpl);
  return (subs.flatMap((s) => U.filter((t) => t.sub === s).filter((t) => !t.permiso).slice(0, POR_SUB).map((t) => t.id))); // CA-7a · lo que pide permiso no sale marcado de fábrica
}

/* Auto y Hogar (oficios): dónde se hace según el perfil (wPorPerfil); la grúa se llama. La misma regla del alta de Auto. */
export function dondeOficio(p: Perfil | undefined, op: string, k: string, a0: AttrsPlantilla): Attrs | null {
  const a = { ...a0 } as Attrs, ubic = p?.ask.ubic;
  if (k === "grua") a.w = "call";
  else { if (op === "casa" && ubic !== "no") a.w = "dom"; if (!a.w || !["espera", "deja", "ambos", "dom"].includes(a.w)) a.w = "espera"; }
  return wPorPerfil(ubic, a).ok ? a : null;
}

/* La forma de cobrar y sus datos por el validador del MOTOR de la categoría (acciones-servicios.ts servicioGuardar), sin precio: el precio no cuenta
   aquí (si el motor pide uno para esa forma, se comprueba con los precios de MUESTRA y la fila se guarda igual a $0, sin vender). Iglesias guarda
   clase/fijo/curso y su validador recibe la forma que dice la plantilla (service_templates.form: gratis, don, tot, curso; P8 de ca7a.md): «clase» puede ser
   gratis o con donativo, así que sin forma, o con una que se guarda de otra manera, no se adivina: no vale. */
const MUESTRA = [1000, 10000, 100000];
type VerMotor = (cents: number) => { ok: true; k: string; a: unknown; cents: number } | { ok: false; es: string; en: string };
export function verMotor(cat: string, k: string, a0: AttrsPlantilla, forma: string | null): VerMotor | null {
  if (cat === "NEG-BELL") return (cents: number) => limpiarBell(k, cents, a0 as Attrs);
  const rub = rubroSvc(cat);
  if (!rub || (rub === "fe" && (FE.formas as Record<string, string>)[forma ?? ""] !== k)) return null;
  return (cents: number) => rub === "fe" ? limpiarFe(forma, cents, a0, forma === "tot") : rub === "fiesta" ? limpiarFiesta(k, cents, a0) : rub === "trans" ? limpiarTrans(k, cents, a0)
    : rub === "noche" ? limpiarNoche(k, cents, a0) : rub === "edu" || rub === "ninos" || rub === "dep" ? limpiarInsc(k, cents, a0, rub) : limpiarSP(rub, k, cents, a0);
}
/* Arreglo de CA-5 (hallazgo 3 de su revisión) · ¿La forma puede llevar precio? «Sin precio no sale» (tienePrecio, CON_PRECIO_CATALOGO, servicioGuardar)
   exige un precio mayor que $0, y una forma que el motor solo admite gratis (Salud: la consulta gratis, «free») no lo tendría
   nunca: quedaría oculta para siempre y «Pon el precio» no se podría cumplir. Esas plantillas no se sugieren ni se crean (en el alta ni en el panel)
   mientras el fundador no decida si «gratis» cuenta como precio (cambiaría CON_PRECIO_CATALOGO y su guardián). La entrada de Noche (cover) toma su
   precio de «Esta noche». Auto y Hogar (oficios): todas sus formas llevan precio. Iglesias (P8): lo gratis sí se sugiere; se crea sin vender y sin marcar, y
   sale cuando el negocio lo marca «Gratis» o le pone un donativo. */
export function formaCobrable(cat: string, k: string, a0: AttrsPlantilla, forma: string | null = null): boolean {
  if (cat === "NEG-AUTO" || cat === "NEG-HOGAR") return true;
  const ver = verMotor(cat, k, a0, forma);
  if (!ver) return false;
  if (rubroSvc(cat) === "noche" && k === "cover") return true;
  if (rubroSvc(cat) === "fe" && forma === "gratis") return ver(0).ok;
  return MUESTRA.some((cents) => { const v = ver(cents); return v.ok && v.k === k && v.cents > 0; });
}
export function motorSvc(cat: string, p: Perfil | undefined, op: string, k: string, a0: AttrsPlantilla, forma: string | null = null): { k: string; a: Attrs } | null {
  if (!p || !p.kinds.includes(k) || !kindsDe(cat).includes(k)) return null; // una forma que el perfil o la categoría ya no admiten no se crea
  if (cat === "NEG-AUTO" || cat === "NEG-HOGAR") { const a = dondeOficio(p, op, k, a0); return a ? { k, a } : null; }
  const ver = verMotor(cat, k, a0, forma);
  if (!ver || !formaCobrable(cat, k, a0, forma)) return null; // una forma que solo puede ser gratis no se crea: nunca saldría
  for (const cents of [0, ...MUESTRA]) { const v = ver(cents); if (v.ok && v.k === k) return { k: v.k, a: v.a as Attrs }; }
  return null;
}

/* AUT-66 · El mismo nombre no crea dos servicios: se compara sin tildes, mayúsculas ni espacios de más. */
export const nombreIgual = (t: unknown) => String(t ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export type FilaCat = { sinSub?: boolean /* S-91 · lo escribió él y su negocio tiene varias especialidades, alguna con control: la escoge en su panel antes de publicarlo (la sección, la de sub) */; sub: string; tpl: string | null; mod: Modulo; name: Bi; desc: Bi; k: string | null; dur: number | null; a: Attrs; unit: string | null; sk: string | null; reglas?: ReglasTpl; secc?: Bi /* H-2 (pieza 4) · solo Hogar: la sección de su plantilla */;
  alcohol?: { clase: string; ml: number; abv: number | null } }; // solo lo pone el editor de alcohol
/* Inserta las filas: una sección por (módulo, subcategoría) que tiene filas, después de las que ya haya; todas sin precio y sin vender. En Hogar, la de su plantilla
   («Reparaciones», «Instalación»): una por nombre, en el orden en que salen; lo que escribió el negocio va en la de su subcategoría. */
export async function insertarFilas(c: Q, negocio: string, filas: readonly FilaCat[], nombres: ReadonlyMap<string, Bi>): Promise<string[]> {
  // En el orden de sus subcategorías (el del negocio), y en cada una servicio, plato y producto: el mismo orden de secciones que daba el alta de Auto.
  const sec = new Map<string, string>(), subs = [...new Set([...nombres.keys(), ...filas.map((f) => f.sub)])];
  const clave = (f: FilaCat) => (f.secc ? `${f.mod}|=${f.secc.es.trim().toLowerCase()}` : `${f.mod}|${f.sub}`);
  for (const f of subs.flatMap((s) => (["svc", "menu", "shop"] as const).flatMap((m) => filas.filter((x) => x.mod === m && x.sub === s)))) {
    const key = clave(f), n = f.secc ?? nombres.get(f.sub) ?? { es: "Lo que vendes", en: "What you sell" };
    if (sec.has(key)) continue;
    sec.set(key, (await c.query<{ id: string }>(
      `insert into item_sections (business_id, module, name, sort) values ($1, $2, $3::jsonb, (select coalesce(max(sort), -1) + 1 from item_sections where business_id = $1 and module = $2)) returning id::text`,
      [negocio, f.mod, JSON.stringify({ es: n.es.slice(0, 30), en: (n.en || n.es).slice(0, 30) })])).rows[0]!.id);
  }
  return ponerFilas(c, negocio, filas.map((f) => ({ ...f, sec: sec.get(clave(f))! })));
}
/* El ÚNICO insert de lo sugerido (el alta, «Agregar sugerido» y el editor de alcohol): sin precio, sin vender y con las reglas de su plantilla. Las tallas nacen en 0
   (cuántas quedan lo pone el dueño en Tu herramienta), como las que escribe en el editor. */
async function ponerFilas(c: Q, negocio: string, filas: readonly (FilaCat & { sec: string })[]): Promise<string[]> {
  const N = (await c.query<{ id: string; tpl: string | null }>(
    `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, unit, shop_kind, sell, sort, subcategory_id, template_id, is_extra,
                        age_min, in_store_only, restricted, ebt, tags, size_label, alcohol_class, alcohol_ml, alcohol_abv)
     select $1, r.mod, r.sec::bigint, r.name, r.descr, 0, r.dur, coalesce(r.k in ('desde', 'cotiza'), false), r.k, case when r.mod = 'svc' then r.a else '{}'::jsonb end,
            coalesce(r.unit, 'u'), r.sk, false,
            (select coalesce(max(sort), -1) from items where business_id = $1 and module = r.mod) + r.n, r.sub, r.tpl::bigint, coalesce(r.k = 'extra', false),
            coalesce(r.edad, 0), coalesce(r.tienda, false), r.restr, coalesce(r.ebt, false), '{}'::text[], r.label, r.clase, r.ml, r.abv
       from jsonb_to_recordset($2::jsonb) as r(mod text, sec text, name jsonb, descr jsonb, dur int, k text, a jsonb, unit text, sk text, sub text, tpl text, n int,
            edad int, tienda boolean, restr text, ebt boolean, label jsonb, clase text, ml int, abv numeric)
     returning id::text, template_id::text as tpl`,
    [negocio, JSON.stringify(filas.map((f, i) => ({ mod: f.mod, sec: f.sec, name: f.name, descr: f.desc, dur: f.dur, k: f.k, a: f.a, unit: f.unit, sk: f.sk, sub: f.sinSub ? null : f.sub, tpl: f.tpl, n: i + 1,
      edad: f.reglas?.edad, tienda: f.reglas?.tienda, restr: f.reglas?.restr, ebt: f.reglas?.ebt, label: f.reglas?.label ?? undefined, clase: f.alcohol?.clase, ml: f.alcohol?.ml, abv: f.alcohol?.abv })))])).rows;
  const T = N.flatMap((x) => (filas.find((f) => f.tpl === x.tpl && f.tpl)?.reglas?.tallas ?? []).map((l, i) => ({ id: x.id, l, i })));
  if (T.length) await c.query(`insert into item_variants (item_id, business_id, label, sort, stock_left) select r.id::bigint, $1, r.l, r.i, 0 from jsonb_to_recordset($2::jsonb) as r(id text, l text, i int)`, [negocio, JSON.stringify(T)]);
  return N.map((x) => x.id);
}

/* S-91 · ¿Lo que escribe él espera a que diga de qué especialidad es? Con varias y alguna con control. Con una sola, es esa. */
export async function porEscoger(c: Q, negocio: string): Promise<boolean> {
  return !!(await c.query(`select 1 from businesses where id = $1 and cardinality(subcategory_ids) > 1 and subcategory_ids && subcategorias_en_permiso()`, [negocio])).rowCount;
}
/* TR-2 · Transporte: su motor pide las horas de salida, los asientos y el destino, que son del dueño. Para crear lo que él escribió se prueba con esta muestra, que nunca se
   guarda; de una plantilla no pasa la hora de salida (sal): la marca él, y servicioVisible no lo muestra hasta entonces. */
const MUESTRA_TRANS: AttrsPlantilla = { sal: [6], pax: 4, to: { es: "Destino", en: "Destination" }, u: { es: "unidad", en: "unit" } };
const sinHora = (cat: string, a: Attrs): Attrs => { if (cat !== "NEG-TRANS") return a; const { sal: _, ...r } = a as Attrs & { sal?: number[] }; return r; };

/* Una fila de plantilla (o null si el motor no la admite). */
export function filaDe(cat: string, t: TplCat, p: Perfil | undefined, op: string): FilaCat | null {
  const base = { sub: t.sub, tpl: t.id, mod: t.mod, name: t.name, desc: t.desc ?? { es: "", en: "" } };
  if (t.mod !== "svc") return { ...base, k: null, dur: null, a: {}, unit: t.unit, sk: t.sk, reglas: t.reglas };
  const v = motorSvc(cat, p, op, t.k, t.a, t.forma);
  return v ? { ...base, k: v.k, dur: v.k === "grua" ? null : t.dur ?? (cat === "NEG-AUTO" || cat === "NEG-HOGAR" ? 60 : v.k === "extra" ? 5 : 30), a: sinHora(cat, v.a), unit: null, sk: null, ...(cat === "NEG-HOGAR" && t.sec ? { secc: t.sec } : {}) } : null;
}

export class AltaCatNo extends Error { constructor(readonly es: string, readonly en: string, readonly paso: string) { super(es); } }
export type EntradaCat = { cat: string; negocio: string; ciudad: string; actor: string; op: string; tpls: unknown; cust: { n: string; p?: number }[] };
/* El alta de una categoría encendida que no es Auto (Auto: altaAuto, que usa estas mismas piezas y además sus preguntas de taller). Corre dentro de la
   transacción de publicar(): lee catalog_on «for share»; si algo no se puede, LANZA (no se publica nada). Devuelve cuántas filas creó. */
export async function altaCatalogo(c: PoolClient, x: EntradaCat): Promise<number> {
  const no = (es: string, en: string, paso: string): never => { throw new AltaCatNo(es, en, paso); };
  if (!(await catalogoOn(c, x.cat, true))) no("Tu categoría cambió mientras publicabas. Revisa lo que vendes.", "Your category changed while you were publishing. Check what you sell.", "D1");
  const vivas = (await c.query<{ id: string; es: string; en: string }>(
    `select s.id, s.name->>'es' as es, coalesce(nullif(s.name->>'en', ''), s.name->>'es') as en
       from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id
      where b.id = $1 and s.category_id = $2 order by u.n`, [x.negocio, x.cat])).rows;
  const perfiles = await perfilesDe(vivas.map((v) => v.id), c);
  const conPerfil = vivas.filter((v) => perfiles.has(v.id));
  if (!conPerfil.length && !x.cust.length) no("Elige qué hace tu negocio.", "Pick what your business does.", "B1");
  const T = await plantillasCat(x.cat, conPerfil.map((v) => v.id), c, false, x.ciudad), porId = new Map(T.map((t) => [t.id, t]));
  const filas: FilaCat[] = [];
  for (const id of pedidasDe(T, conPerfil.map((v) => v.id), x.tpls)) {
    if (filas.length >= TOPE_ALTA) break;
    const t = porId.get(id)!, f = filaDe(x.cat, t, perfiles.get(t.sub), x.op);
    if (f) filas.push(f);
  }
  // Lo que agregó él (sin plantilla): en el módulo de su categoría (servicio con la forma más simple de su perfil, o plato/producto), también sin precio.
  // Va SIEMPRE con su subcategoría (sub0): sin plantilla, es lo que lo deja oculto y sin vender a $0 (CON_PRECIO_CATALOGO; PLATO_VIVO,
  // PRODUCTO_MERCADO_VIVO y el disparador items_plantilla_sin_precio desde la 0522). Arreglo de CA-5, hallazgos 1 y 2 de su revisión.
  const m = (await c.query<{ mods: string[] }>(`select allowed_modules as mods from categories where id = $1`, [x.cat])).rows[0];
  const sub0 = conPerfil[0]?.id ?? vivas[0]?.id ?? null, p0 = sub0 ? perfiles.get(sub0) : undefined;
  const a1 = x.cat === "NEG-TRANS" ? MUESTRA_TRANS : {};
  const k0 = p0?.kinds.find((k) => motorSvc(x.cat, p0, x.op, k, a1) !== null) ?? null;
  // Hallazgo G (22 dic) · Un plato o producto solo si el panel de la categoría lo sabe editar. Donde no hay forma de cobrar del catálogo ni editor (Belleza sin perfil),
  // lo que escribió se queda como hoy: en category_attrs.items (JSON), con el precio que puso; nunca una fila de tienda a $0 sin dónde ponerle precio.
  const modC: Modulo | null = k0 && (m?.mods ?? []).includes("svc") ? "svc" : editorDe(x.cat);
  const sinSub = modC === "svc" && (await porEscoger(c, x.negocio)); // S-91
  const sueltos = modC ? [] : x.cust.slice(0, TOPE_ALTA - filas.length).map((cu) => ({ name: cu.n, ne: cu.n, price: Number(cu.p) || 0, unit: "fijo", dur: 0, desc: "" }));
  const yaEsta = new Set(filas.flatMap((f) => [nombreIgual(f.name.es), nombreIgual(f.name.en)]));
  for (const cu of sub0 && modC ? x.cust : []) {
    if (filas.length >= TOPE_ALTA) break;
    const nm = nombreIgual(cu.n);
    if (yaEsta.has(nm)) continue; // AUT-66
    yaEsta.add(nm);
    const v = modC === "svc" ? motorSvc(x.cat, p0, x.op, k0!, a1) : null;
    filas.push({ sub: sub0!, tpl: null, mod: modC!, sinSub, name: { es: cu.n, en: "" }, desc: { es: "", en: "" }, k: v?.k ?? null, dur: v ? 30 : null, a: x.cat === "NEG-TRANS" ? {} : v?.a ?? {}, unit: modC === "svc" ? null : "u", sk: null });
  }
  if (!filas.length && !sueltos.length) no("Marca al menos uno de la lista.", "Check at least one item from the list.", "D1");
  if (sueltos.length) await c.query(`update businesses set category_attrs = coalesce(category_attrs, '{}'::jsonb) || jsonb_build_object('items', $2::jsonb) where id = $1`, [x.negocio, JSON.stringify(sueltos)]);
  if (filas.length) await insertarFilas(c, x.negocio, filas.slice(0, TOPE_ALTA), new Map(vivas.map((v) => [v.id, { es: v.es, en: v.en }])));
  if (filas.some((f) => f.mod === "svc")) await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'alta.catalogo', 'business', $2, $3, $4::jsonb)`,
    [x.actor, x.negocio, x.ciudad, JSON.stringify({ via: "publica", categoria: x.cat, filas: Math.min(filas.length, TOPE_ALTA), sugeridos: filas.filter((f) => f.tpl).length, subcategorias: conPerfil.map((v) => v.id), sin_precio: true, ...(sueltos.length ? { propios_en_json: sueltos.length } : {}) })]);
  return Math.min(filas.length, TOPE_ALTA) + sueltos.length;
}

/* CA-7a (P5) · «Lo que sigue» para lo que marcó y pide permiso: se creó sin vender; se le dice qué falta y dónde. Vacío si nada lo pide. */
export async function siguePermiso(negocio: string, c: Q = db()): Promise<Sigue[]> {
  const L = (await permisosDe(negocio, c)).permisos.filter((p) => p.para.length);
  if (!L.length) return [];
  const f = L.filter((p) => p.estado !== "verificada");
  return [{ k: "permiso", ok: !f.length, n: f.length, href: `/panel/${negocio}/pagina/lic`, ...(f[0] ? { que: { es: f[0].t.es, en: f[0].t.en } } : {}) }];
}

/* «Lo que sigue» de una categoría que no es Auto: poner el precio a lo que creó el alta (Auto tiene el suyo por familia: loQueSigue). No mira si la
   categoría sigue encendida (lo creado a $0 no sale hasta tener precio: CON_PRECIO_CATALOGO) y solo manda a una pantalla que lo sabe editar (editorDe). */
export async function sigueCatalogo(negocio: string, c: Q = db()): Promise<Sigue[]> {
  const I = (await c.query<{ alta: boolean; sell: boolean; cat: string; mod: Modulo; k: string; cents: number; dur: number | null; a: Attrs; gratis: boolean }>(
    `select coalesce(i.svc_attrs->>'alta', '') = 'true' as alta, i.sell, b.category_id as cat, i.module as mod, coalesce(i.svc_kind, 'fijo') as k, i.price_cents as cents, i.duration_min as dur, coalesce(i.svc_attrs, '{}'::jsonb) as a, i.is_free as gratis
       from items i join businesses b on b.id = i.business_id
      where i.business_id = $1 and i.removed_at is null and (not i.is_extra or i.svc_kind = 'extra') and (i.template_id is not null or i.subcategory_id is not null or b.category_id = 'NEG-PRO') and i.module in ('svc', 'menu', 'shop')`, [negocio])).rows
    .filter((i) => i.mod === "svc" || i.mod === editorDe(i.cat));
  // 24 dic · Hogar va a la casa del cliente: se le pide su punto en el mapa (como a Auto cuando va a domicilio).
  const h = (await c.query<{ punto: boolean }>(`select b.geo is not null as punto from businesses b where b.id = $1 and b.category_id = 'NEG-HOGAR'`, [negocio])).rows[0];
  const punto: Sigue[] = h ? [{ k: "punto", dom: "hogar", href: `/panel/${negocio}/pagina/dir`, ok: h.punto }] : [];
  if (!I.length) return punto;
  const sin = I.filter((i) => (i.mod === "svc" ? !tienePrecio(i.cat, i.k, i.cents, i.dur, i.a, i.gratis) : i.cents <= 0));
  const mod = (sin[0] ?? I[0])!.mod, base = `/panel/${negocio}/vendes`;
  // PR-2a F · Profesionales: lo que guardó el alta ya trae precio y está sin vender; se revisa y se pone en la página. La marca «alta» se va en cuanto la oficina lo guarda, lo muestra o lo oculta: lo que decidió ocultar no se le recuerda.
  const porSacar = I.filter((i) => i.cat === "NEG-PRO" && !i.sell && i.alta && !sin.includes(i)).length;
  if (porSacar) return [...(sin.length ? [{ k: "precio" as const, ok: false, n: sin.length, href: `${base}/servicios` }] : []), { k: "vender", ok: false, n: porSacar, href: `${base}/servicios` }];
  return [{ k: "precio", ok: sin.length === 0, n: sin.length, ...(mod === "svc" ? {} : { mod: mod as "menu" | "shop" }), href: mod === "svc" ? `${base}/servicios` : mod === "menu" ? `${base}/menu` : `${base}/productos` }, ...punto];
}

/* ── Panel · «Sugeridos para tu negocio» de una categoría encendida que no usa oficios (Auto y Hogar tienen Oficios.tsx) ── */
export type SugPanel = { espec: { id: string; name: Bi }[]; sug: { id: string; sub: string; name: Bi; k: string; dur: number | null; unit: string | null; edad: number; tienda: boolean; ebt: boolean }[]; tiene: string[]; sinPrecio: string[];
  alc: { id: string; sub: string; name: Bi; clase: string }[] }; // los de alcohol: van aparte, los crea el editor de alcohol
export async function sugeridosPanel(negocio: string, mod: Modulo, c: Q = db()): Promise<SugPanel | null> {
  const b = (await c.query<{ cat: string; subs: string[]; city: string }>(`select category_id as cat, subcategory_ids as subs, city_id as city from businesses where id = $1`, [negocio])).rows[0];
  if (!b || b.cat === "NEG-AUTO" || b.cat === "NEG-HOGAR") return null;
  // Hallazgo E (22 dic) · Con la categoría apagada ya no se sugiere nada, pero lo que el dueño ya tiene a $0 sigue marcado «Pon el precio» (sigue sin salir).
  const on = await catalogoOn(c, b.cat);
  const vivas = (await c.query<{ id: string; name: Bi }>(
    `select s.id, s.name from unnest($1::text[]) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id join subcategory_profiles p on p.subcategory_id = s.id
      where s.category_id = $2 order by u.n`, [b.subs ?? [], b.cat])).rows;
  const deMod = async (alcohol: boolean) => (on ? (await plantillasCat(b.cat, vivas.map((v) => v.id), c, alcohol, b.city)).filter((t) => t.mod === mod) : []);
  const T = await deMod(false), A = mod === "svc" ? [] : await deMod(true), bi = (n: Bi): Bi => ({ es: n.es, en: n.en || n.es });
  const I = (await c.query<{ id: string; tpl: string | null; k: string; cents: number; dur: number | null; a: Attrs }>(
    `select id::text, template_id::text as tpl, coalesce(svc_kind, 'fijo') as k, price_cents as cents, duration_min as dur, coalesce(svc_attrs, '{}'::jsonb) as a
       from items where business_id = $1 and module = $2 and removed_at is null and (not is_extra or svc_kind = 'extra') and (template_id is not null or subcategory_id is not null)`, [negocio, mod])).rows;
  const sinPrecio = I.filter((i) => (mod === "svc" ? !tienePrecio(b.cat, i.k, i.cents, i.dur, i.a) : i.cents <= 0)).map((i) => i.id);
  if (!on && !sinPrecio.length) return null;
  // BEL-22 · Lo que ya tiene por una especialidad no se le vuelve a sugerir por la otra.
  const suyas = new Set(I.map((i) => i.tpl).filter((x): x is string => !!x)), claves = new Set([...T, ...A].filter((t) => suyas.has(t.id)).map(claveTpl));
  const tiene = [...new Set([...suyas, ...[...T, ...A].filter((t) => claves.has(claveTpl(t))).map((t) => t.id)])];
  return { espec: vivas.map((v) => ({ id: v.id, name: { es: v.name.es, en: v.name.en || v.name.es } })), sug: T.map((t) => ({ id: t.id, sub: t.sub, name: bi(t.name), k: t.k, dur: t.dur, unit: t.unit, edad: t.reglas.edad, tienda: t.reglas.tienda, ebt: t.reglas.ebt })),
    alc: A.map((t) => ({ id: t.id, sub: t.sub, name: bi(t.name), clase: t.alc! })),
    tiene, sinPrecio };
}

/* Agrega un sugerido desde el panel (dentro de la transacción de la acción): la plantilla tiene que venir de la base, encendida, del módulo pedido y de una
   subcategoría con perfil del negocio; la categoría encendida («for share»). Idempotente: si ya lo ofrece, no crea otra fila. Sin precio y sin vender.
   alcohol (regla 4): solo lo pasa el editor de alcohol (alcSugerido), ya con la licencia vigente y sus mililitros; sin él, un sugerido de alcohol «ya no está». */
export async function agregarSugerido(c: Q, negocio: string, mod: Modulo, tpl: string, alcohol: { ml: number; abv: number | null } | null = null): Promise<{ ok: true; nuevo: boolean; id: string } | { ok: false; es: string; en: string }> {
  const nada = { ok: false as const, es: "Ese sugerido ya no está.", en: "That suggestion is gone." };
  if (!ID.test(String(tpl))) return nada;
  const b = (await c.query<{ cat: string; op: string | null; city: string }>(`select category_id as cat, operation as op, city_id as city from businesses where id = $1`, [negocio])).rows[0];
  if (!b || b.cat === "NEG-AUTO" || b.cat === "NEG-HOGAR" || !(await catalogoOn(c, b.cat, true))) return nada;
  await c.query(`select pg_advisory_xact_lock(hashtext('sugerido:' || $1::text || ':' || $2::text))`, [negocio, tpl]);
  const ya = (await c.query<{ id: string }>(`select id::text from items where business_id = $1 and template_id = $2::bigint and removed_at is null
      and exists (select 1 from service_templates t where t.id = items.template_id and (t.alcohol_class is not null) = $3::boolean) order by items.id limit 1`, [negocio, tpl, alcohol !== null])).rows[0];
  if (ya) return { ok: true, nuevo: false, id: ya.id };
  const vivas = (await c.query<{ id: string; es: string; en: string }>(
    `select s.id, s.name->>'es' as es, coalesce(nullif(s.name->>'en', ''), s.name->>'es') as en from businesses b cross join lateral unnest(b.subcategory_ids) u(id)
       join subcategorias_vivas s on s.id = u.id where b.id = $1 and s.category_id = $2`, [negocio, b.cat])).rows;
  const perfiles = await perfilesDe(vivas.map((v) => v.id), c);
  const t = (await plantillasCat(b.cat, vivas.filter((v) => perfiles.has(v.id)).map((v) => v.id), c, alcohol !== null, b.city)).find((x) => x.id === String(tpl) && x.mod === mod);
  if (!t) return nada;
  const f0 = filaDe(b.cat, t, perfiles.get(t.sub), b.op ?? "local");
  if (!f0) return { ok: false, es: "Ese sugerido ya no se puede agregar.", en: "That suggestion can’t be added anymore." };
  const f: FilaCat = alcohol && t.alc ? { ...f0, reglas: { ...t.reglas, edad: 21, tienda: true, restr: "alcohol", ebt: false }, alcohol: { clase: t.alc, ...alcohol } } : f0;
  // La sección: la primera del módulo, o una nueva con el nombre de la subcategoría.
  const s0 = (await c.query<{ id: string }>(`select id::text from item_sections where business_id = $1 and module = $2 and removed_at is null order by sort, item_sections.id limit 1`, [negocio, mod])).rows[0];
  const v = vivas.find((x) => x.id === f.sub);
  const ids = s0 ? await ponerFilas(c, negocio, [{ ...f, sec: s0.id }]) : await insertarFilas(c, negocio, [f], new Map(v ? [[v.id, { es: v.es, en: v.en }]] : []));
  if (mod === "svc") await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [negocio]);
  return { ok: true, nuevo: true, id: ids[0]! };
}
