import "server-only";
import type { PoolClient } from "pg";
import { db } from "@/lib/db";
import { perfilesDe } from "@/lib/catalogo-sub";
import { ESP_GUARDA } from "@/lib/catalogo-auto-comun";
import { espAplicar, herramientaAplicar, recalcularFiltros, tienePrecio, wPorPerfil, type Attrs, type HerramientaIn } from "@/lib/oficios";
import { CHIP_ESP, GARANTIAS, PREG_ESP, TOPE_ALTA, POR_SUB, zonaAuto, type AutoAlta, type Sigue } from "./alta-auto-comun";

/* E-1 · Alta de un taller de Auto (servidor). La pantalla manda solo ids de plantilla, nombres de servicios propios y las respuestas del perfil; aquí
   se vuelve a leer TODO del Catálogo (service_templates encendidas de sus subcategorías vivas o fusionadas en ellas, subcategory_profiles) y se
   aplican las MISMAS reglas que el panel (oficioGuardar: forma de cobrar del perfil, wPorPerfil; espAplicar y herramientaAplicar). Todo corre dentro
   de la transacción de publicar() (app/(app)/publica/acciones.ts): si algo falla, no se publica nada. */
type Q = Pick<PoolClient, "query">;
const ID = /^\d{1,18}$/;

/* Lo que la pantalla necesita para el alta de Auto: las subcategorías vivas con perfil y sus plantillas encendidas (sin precio: nunca se sugiere uno). */
export async function datosAlta(): Promise<AutoAlta> {
  const c = db();
  const S = await c.query<{ id: string; es: string; en: string; familia: string; biz: string[]; ubic: "req" | "opt" | "no" | null }>(
      `select s.id, s.name->>'es' as es, coalesce(nullif(s.name->>'en', ''), s.name->>'es') as en, p.family as familia, p.biz_fields as biz, p.ask->>'ubic' as ubic
         from subcategorias_vivas s join subcategory_profiles p on p.subcategory_id = s.id where s.category_id = 'NEG-AUTO' order by s.sort, s.id`);
  const T = await plantillasAlta(null, c);
  return { subs: S.rows, tpl: T.map((t) => ({ id: t.id, sub: t.sub, n: [t.name.es, t.name.en || t.name.es], k: t.k, dur: t.dur })) };
}
type TplAlta = { id: string; sub: string; name: { es: string; en: string }; desc: { es: string; en: string } | null; k: string; dur: number | null; a: Attrs; sort: number };
/* Plantillas ENCENDIDAS de subcategorías vivas de Auto (o de una fusionada en una viva: cuentan como de la viva), en el orden del Catálogo. */
async function plantillasAlta(subIds: string[] | null, c: Q): Promise<TplAlta[]> {
  return (await c.query<TplAlta>(
    `select t.id::text, v.id as sub, t.name, t.descr as desc, t.svc_kind as k, t.duration_min as dur, coalesce(t.attrs, '{}'::jsonb) as a, t.sort
       from service_templates t
       join subcategorias_vivas v on v.category_id = 'NEG-AUTO' and (v.id = t.subcategory_id
            or exists (select 1 from subcategory_merges m where m.from_id = t.subcategory_id and m.into_id = v.id and m.undone_at is null))
      where t.status = 'on' and ($1::text[] is null or v.id = any($1::text[]))
      order by v.sort, v.id, t.sort, t.id`, [subIds])).rows;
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
  // Los servicios: SOLO plantillas encendidas de sus especialidades; los ids que manda la pantalla y no son de ahí no se crean.
  const T = await plantillasAlta(conPerfil.map((v) => v.id), c), porId = new Map(T.map((t) => [t.id, t]));
  const pedidas = Array.isArray(x.tpls) ? [...new Set(x.tpls.map(String))].filter((i) => ID.test(i) && porId.has(i))
    : conPerfil.flatMap((v) => T.filter((t) => t.sub === v.id).slice(0, POR_SUB).map((t) => t.id));
  type Fila = { sub: string; tpl: string | null; name: { es: string; en: string }; desc: { es: string; en: string }; k: string; dur: number | null; a: Attrs };
  const filas: Fila[] = [];
  const donde = (sub: string, k: string, a0: Attrs): Attrs | null => {
    const a: Attrs = { ...a0 }, ubic = perfiles.get(sub)?.ask.ubic;
    if (k === "grua") a.w = "call";
    else { if (x.op === "casa" && ubic !== "no") a.w = "dom"; if (!a.w || !["espera", "deja", "ambos", "dom"].includes(a.w)) a.w = "espera"; }
    return wPorPerfil(ubic, a).ok ? a : null;
  };
  for (const id of pedidas) {
    if (filas.length >= TOPE_ALTA) break;
    const t = porId.get(id)!, p = perfiles.get(t.sub);
    if (!p || !p.kinds.includes(t.k)) continue; // una forma de cobrar que el perfil ya no admite no se crea
    const a = donde(t.sub, t.k, t.a);
    if (!a) continue;
    filas.push({ sub: t.sub, tpl: t.id, name: t.name, desc: t.desc ?? { es: "", en: "" }, k: t.k, dur: t.k === "grua" ? null : t.dur ?? 60, a });
  }
  // Lo que agregó él (sin plantilla): de su primera especialidad, con la forma de cobrar más simple que su perfil admite; también sin precio.
  const p0 = perfiles.get(conPerfil[0]!.id)!, k0 = p0.kinds.includes("fijo") ? "fijo" : p0.kinds.find((k) => k !== "grua") ?? p0.kinds[0]!;
  for (const cu of x.cust) {
    if (filas.length >= TOPE_ALTA) break;
    const a = donde(conPerfil[0]!.id, k0, {});
    if (a) filas.push({ sub: conPerfil[0]!.id, tpl: null, name: { es: cu.n, en: "" }, desc: { es: "", en: "" }, k: k0, dur: k0 === "grua" ? null : 60, a });
  }
  if (!filas.length) no("Marca al menos un servicio.", "Check at least one service.", "D1");
  // Una sección por especialidad que tiene servicios (sin sección el panel no los lista).
  const sec = new Map<string, string>();
  for (const [i, v] of conPerfil.filter((v) => filas.some((f) => f.sub === v.id)).entries())
    sec.set(v.id, (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, 'svc', $2::jsonb, $3) returning id::text`,
      [x.negocio, JSON.stringify({ es: v.es.slice(0, 30), en: v.en.slice(0, 30) }), i])).rows[0]!.id);
  await c.query(
    `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, sell, sort, subcategory_id, template_id)
     select $1, 'svc', r.sec::bigint, r.name, r.descr, 0, r.dur, r.k in ('desde', 'cotiza'), r.k, r.a, false, r.n - 1, r.sub, r.tpl::bigint
       from jsonb_to_recordset($2::jsonb) as r(sec text, name jsonb, descr jsonb, dur int, k text, a jsonb, sub text, tpl text, n int)`,
    [x.negocio, JSON.stringify(filas.map((f, i) => ({ sec: sec.get(f.sub), name: f.name, descr: f.desc, dur: f.dur, k: f.k, a: f.a, sub: f.sub, tpl: f.tpl, n: i + 1 })))]);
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
  if (!perfiles.size) return [];
  const I = (await c.query<{ k: string; cents: number; dur: number | null; a: Attrs; sub: string | null; sell: boolean }>(
    `select coalesce(svc_kind, 'fijo') as k, price_cents as cents, duration_min as dur, svc_attrs as a, subcategory_id as sub, sell and status = 'live' as sell
       from items where business_id = $1 and module = 'svc' and removed_at is null and not is_extra`, [negocio])).rows;
  const vivo = (i: (typeof I)[number]) => i.sell && tienePrecio(i.k, i.cents, i.dur, i.a);
  const fam = new Set([...perfiles.values()].map((p) => p.familia)), base = `/panel/${negocio}`, svc = `${base}/vendes/servicios`;
  const sinPrecio = I.filter((i) => i.sub && !tienePrecio(i.k, i.cents, i.dur, i.a)).length;
  const out: Sigue[] = [{ k: "precio", ok: sinPrecio === 0 && I.some(vivo), n: sinPrecio, href: svc }];
  if (fam.has("urgencia")) out.push({ k: "h24", ok: b.h24, href: `${base}/vendes/herramienta` }, { k: "pro", ok: b.pro, href: `${base}/cobros` }, { k: "punto", ok: b.punto, href: `${base}/pagina` },
    { k: "grua", ok: I.some((i) => i.k === "grua" && vivo(i)), href: svc });
  const cot = new Set([...perfiles.values()].filter((p) => ["cotiza", "piezas", "flota"].includes(p.familia)).map((p) => p.sub));
  if (cot.size) out.push({ k: "cotiza", ok: I.some((i) => i.sub != null && cot.has(i.sub) && vivo(i)), href: svc });
  if (fam.has("llantas")) out.push({ k: "medida", ok: I.some((i) => i.a?.pm === true), href: svc });
  return out;
}
