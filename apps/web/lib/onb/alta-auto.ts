import "server-only";
import type { PoolClient } from "pg";
import { db } from "@/lib/db";
import { gruaSinMarcarVale, marcasU } from "@/lib/solicitudes";
import { perfilesDe } from "@/lib/catalogo-sub";
import { ESP_GUARDA } from "@/lib/catalogo-auto-comun";
import { espAplicar, herramientaAplicar, recalcularFiltros, tienePrecio, type Attrs, type HerramientaIn } from "@/lib/oficios";
import { CHIP_ESP, GARANTIAS, PREG_ESP, TOPE_ALTA, zonaAuto, type AutoAlta, type Sigue } from "./alta-auto-comun";
import { datosAltaCat, dondeOficio, insertarFilas, nombreIgual, pedidasDe, plantillasCat, porEscoger, type FilaCat } from "./alta-catalogo";

/* E-1 · Alta de un taller de Auto (servidor). La pantalla manda solo ids de plantilla, nombres de servicios propios y las respuestas del perfil; aquí
   se vuelve a leer TODO del Catálogo (service_templates encendidas de sus subcategorías vivas o fusionadas en ellas, subcategory_profiles) y se
   aplican las MISMAS reglas que el panel (oficioGuardar: forma de cobrar del perfil, wPorPerfil; espAplicar y herramientaAplicar). Todo corre dentro
   de la transacción de publicar() (app/(app)/publica/acciones.ts): si algo falla, no se publica nada. */
type Q = Pick<PoolClient, "query">;

/* Lo que la pantalla necesita para el alta de Auto: las subcategorías vivas con perfil y sus plantillas encendidas (sin precio: nunca se sugiere uno).
   CA-5 · Sale del alta común (lib/onb/alta-catalogo.ts datosAltaCat), igual que las demás categorías encendidas. */
export async function datosAlta(): Promise<AutoAlta> {
  return (await datosAltaCat("NEG-AUTO"))!;
}

export type EntradaAlta = { negocio: string; ciudad: string; actor: string; op: string; zona: number | null; tpls: unknown; cust: { n: string }[]; esp: unknown; tool: unknown; tiene: string[] };
/* Un alta que no se puede hacer: se LANZA (deshace toda la transacción de publicar, que ya creó el negocio) y publicar() la vuelve «no» con su paso. */
export class AltaAutoNo extends Error { constructor(readonly es: string, readonly en: string, readonly paso: string) { super(es); } }
/* Crea, dentro de la transacción de publicar: una sección por especialidad, los servicios (sin precio y sin vender: price_cents = 0, sell = false),
   trade_settings y booking_policies, las preguntas del perfil (esp y Tu herramienta, con las funciones del panel) y recalcula los filtros. */
export async function altaAuto(c: PoolClient, x: EntradaAlta): Promise<number> {
  const no = (es: string, en: string, paso: string): never => { throw new AltaAutoNo(es, en, paso); };
  const vivas = (await c.query<{ id: string; es: string; en: string }>(
    `select s.id, s.name->>'es' as es, coalesce(nullif(s.name->>'en', ''), s.name->>'es') as en
       from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id where b.id = $1 order by u.n`, [x.negocio])).rows;
  const perfiles = await perfilesDe(vivas.map((v) => v.id), c);
  const conPerfil = vivas.filter((v) => perfiles.has(v.id));
  if (!conPerfil.length) no("Elige qué hace tu taller.", "Pick what your shop does.", "B1");
  // Los servicios: SOLO plantillas encendidas de sus especialidades; los ids que manda la pantalla y no son de ahí no se crean (CA-5: las piezas del
  // alta común, lib/onb/alta-catalogo.ts, con la misma conducta de siempre).
  const T = await plantillasCat("NEG-AUTO", conPerfil.map((v) => v.id), c), porId = new Map(T.map((t) => [t.id, t]));
  const filas: FilaCat[] = [];
  for (const id of pedidasDe(T, conPerfil.map((v) => v.id), x.tpls)) {
    if (filas.length >= TOPE_ALTA) break;
    const t = porId.get(id)!, p = perfiles.get(t.sub);
    if (!p || !p.kinds.includes(t.k)) continue; // una forma de cobrar que el perfil ya no admite no se crea
    const a = dondeOficio(p, x.op, t.k, t.a);
    if (!a) continue;
    filas.push({ sub: t.sub, tpl: t.id, mod: "svc", name: t.name, desc: t.desc ?? { es: "", en: "" }, k: t.k, dur: t.k === "grua" ? null : t.dur ?? 60, a, unit: null, sk: null });
  }
  // Lo que agregó él (sin plantilla): de su primera especialidad, con la forma de cobrar más simple que su perfil admite; también sin precio.
  const p0 = perfiles.get(conPerfil[0]!.id)!, k0 = p0.kinds.includes("fijo") ? "fijo" : p0.kinds.find((k) => k !== "grua") ?? p0.kinds[0]!;
  const sinSub = !!x.cust.length && (await porEscoger(c, x.negocio)); // S-91
  const yaEsta = new Set(filas.flatMap((f) => [nombreIgual(f.name.es), nombreIgual(f.name.en)]));
  for (const cu of x.cust) {
    if (filas.length >= TOPE_ALTA) break;
    const nm = nombreIgual(cu.n);
    if (yaEsta.has(nm)) continue; // AUT-66 · ya está marcado de la lista, o lo escribió dos veces
    yaEsta.add(nm);
    const a = dondeOficio(p0, x.op, k0, {});
    if (a) filas.push({ sinSub, sub: conPerfil[0]!.id, tpl: null, mod: "svc", name: { es: cu.n, en: "" }, desc: { es: "", en: "" }, k: k0, dur: k0 === "grua" ? null : 60, a, unit: null, sk: null });
  }
  if (!filas.length) no("Marca al menos un servicio.", "Check at least one service.", "D1");
  // Una sección por especialidad que tiene servicios (sin sección el panel no los lista).
  await insertarFilas(c, x.negocio, filas, new Map(conPerfil.map((v) => [v.id, { es: v.es, en: v.en }])));
  // Las preguntas del perfil, con las funciones del panel (lib/oficios.ts): solo lo que piden sus especialidades; lo demás que mande la pantalla se ignora.
  const piden = new Set([...perfiles.values()].flatMap((p) => p.biz));
  const e0 = x.esp && typeof x.esp === "object" && !Array.isArray(x.esp) ? (x.esp as Record<string, unknown>) : {}, esp: Record<string, unknown> = {};
  for (const k of PREG_ESP) if (piden.has(k) && e0[k] !== undefined) esp[k] = e0[k];
  for (const [chip, k] of Object.entries(CHIP_ESP)) if (piden.has(k) && ESP_GUARDA.includes(k)) esp[k] = x.tiene.includes(chip);
  if (Object.keys(esp).length) { const r = await espAplicar(c, x.negocio, esp); if (!r.ok) no(r.es, r.en, "C1"); }
  const t0 = x.tool && typeof x.tool === "object" && !Array.isArray(x.tool) ? (x.tool as Record<string, unknown>) : {}, tool: HerramientaIn = {};
  if (piden.has("h24") && typeof t0.h24 === "boolean") tool.h24 = t0.h24;
  if (piden.has("zona") && (x.zona != null || t0.zone != null)) tool.zone = zonaAuto(x.zona ?? t0.zone);
  if (piden.has("garantia") && Array.isArray(t0.warr)) { const w = GARANTIAS.find((g) => g[0] === Number((t0.warr as unknown[])[0])); if (w) tool.warr = w; }
  if (Object.keys(tool).length) { const r = await herramientaAplicar(c, x.negocio, "NEG-AUTO", tool, x.actor); if (!r.ok) no(r.es, r.en, "C1"); }
  await c.query(`insert into trade_settings (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);
  await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);
  await recalcularFiltros(c, x.negocio);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'alta.servicios', 'business', $2, $3, $4::jsonb)`,
    [x.actor, x.negocio, x.ciudad, JSON.stringify({ via: "publica", servicios: filas.length, sugeridos: filas.filter((f) => f.tpl).length, especialidades: conPerfil.map((v) => v.id), sin_precio: true })]);
  return filas.length;
}

/* «Lo que sigue» por familia (cambio 10), leído de la base: lo que le falta a ESTE taller para recibir clientes de cada familia que hace. */
export async function loQueSigue(negocio: string, c: Q = db()): Promise<Sigue[]> {
  const b = (await c.query<{ cat: string; subs: string[]; punto: boolean; h24: boolean; pro: boolean }>(
    `select b.category_id as cat, b.subcategory_ids as subs, b.geo_publico is not null as punto, coalesce(t.h24, false) as h24, coalesce(s.plan, 'free') = 'pro' as pro
       from businesses b left join trade_settings t on t.business_id = b.id left join business_stats_cache s on s.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-AUTO") return [];
  const perfiles = await perfilesDe(b.subs ?? [], c);
  const I = (await c.query<{ id: string; tpl: string | null; k: string; cents: number; dur: number | null; a: Attrs; sub: string | null; sell: boolean }>(
    `select id::text, template_id::text as tpl, coalesce(svc_kind, 'fijo') as k, price_cents as cents, duration_min as dur, svc_attrs as a, subcategory_id as sub, sell and status = 'live' as sell
       from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra`, [negocio])).rows;
  const vivo = (i: (typeof I)[number]) => i.sell && tienePrecio("NEG-AUTO", i.k, i.cents, i.dur, i.a);
  const fam = new Set([...perfiles.values()].map((p) => p.familia)), base = `/panel/${negocio}`, svc = `${base}/vendes/servicios`;
  // 24 dic · Quien va donde está el carro necesita su punto en el mapa, sea cual sea su especialidad (o sin ninguna): sin él no se le reserva a domicilio.
  const urg = fam.has("urgencia"), aDom = I.some((i) => i.a?.w === "dom"), punto: Sigue = { k: "punto", ok: b.punto, href: `${base}/pagina/dir`, ...(aDom && !urg ? { dom: "auto" as const } : {}) };
  if (!perfiles.size) return aDom ? [punto] : [];
  const sinPrecio = I.filter((i) => i.sub && !tienePrecio("NEG-AUTO", i.k, i.cents, i.dur, i.a)).length;
  const G = I.filter((i) => i.k === "grua" && vivo(i)); // AUT-75 · cuenta la que recibe alguna urgencia: marcada, o la única que no hace falta marcar
  const out: Sigue[] = [{ k: "precio", ok: sinPrecio === 0 && I.some(vivo), n: sinPrecio, href: svc }];
  if (urg) out.push({ k: "h24", ok: b.h24, href: `${base}/vendes/herramienta` }, { k: "pro", ok: b.pro, href: `${base}/cobros/plan` }, punto,
    { k: "grua", ok: G.some((i) => marcasU(i.a).length > 0 || gruaSinMarcarVale(i, G)), href: svc });
  else if (aDom) out.push(punto);
  const cot = new Set([...perfiles.values()].filter((p) => ["cotiza", "piezas", "flota"].includes(p.familia)).map((p) => p.sub));
  if (cot.size) out.push({ k: "cotiza", ok: I.some((i) => i.sub != null && cot.has(i.sub) && vivo(i)), href: svc });
  if (fam.has("llantas")) out.push({ k: "medida", ok: I.some((i) => i.a?.pm === true), href: svc });
  return out;
}
