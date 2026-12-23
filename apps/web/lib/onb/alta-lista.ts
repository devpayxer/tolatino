/* Alta · «Lo que vendes» (paso 3) de una categoría que todavía no usa el catálogo por subcategoría: lo que el dueño marca se crea como filas REALES de items, que
   su panel edita y su página enseña. Antes quedaba en category_attrs.items, un JSON que nadie leía.
   El precio es solo el que él escribió. Sale a la venta si tiene precio (o es gratis de verdad) y su motor acepta la forma de cobrar tal cual; si le falta un dato que
   el alta no pregunta (las semanas de un curso, las personas de una mesa…), nace oculto con su precio y se completa en su panel. Nada se rellena por él.
   Una categoría con catalog_on va por ./alta-catalogo.ts y Auto por ./alta-auto.ts. */
import "server-only";
import type { PoolClient } from "pg";
import { editorDe } from "@/lib/modulos-editor";
import { puedeGratis } from "@/lib/oficios-texto";
import { rubroSvc } from "@/lib/servicios";
import { AltaCatNo, verMotor } from "./alta-catalogo";

export type FilaAlta = { n: [string, string]; u: string; p: number; dur: number; desc: string; cust: boolean };
type Forma = { k: string; forma?: string; a?: Record<string, unknown> };
/* La unidad de la lista del alta → la forma de cobrar del motor de su categoría. Una unidad sin forma igual no se adivina: la fila nace oculta. */
const FORMA: Record<string, Record<string, Forma>> = {
  "NEG-BELL": { fijo: { k: "fijo" }, desde: { k: "desde" }, gratis: { k: "cons" } },
  "NEG-NOCHE": { fijo: { k: "cover" }, gratis: { k: "lista", a: { until: 660 } } },
  "NEG-FIESTA": { fijo: { k: "fijo" }, desde: { k: "cotiza" }, hora: { k: "hora" } },
  "NEG-SALUD": { fijo: { k: "proc" }, desde: { k: "proc" }, gratis: { k: "cons" } },
  "NEG-PRO": { fijo: { k: "fijo" }, desde: { k: "cotiza" }, gratis: { k: "cons" } },
  "NEG-TRANS": { u: { k: "caja" }, desde: { k: "cotiza" } },
  "NEG-EDU": { mes: { k: "mes" }, hora: { k: "hora" }, clase: { k: "clase" }, gratis: { k: "clase" } },
  "NEG-NINOS": { semana: { k: "semana" }, mes: { k: "mes" }, clase: { k: "clase" }, gratis: { k: "clase" } },
  "NEG-DEPORTE": { mes: { k: "mes" }, dia: { k: "clase" }, clase: { k: "clase" }, hora: { k: "hora" } },
  "NEG-FE": { gratis: { k: "clase", forma: "gratis" }, don: { k: "clase", forma: "don" }, desde: { k: "fijo", forma: "tot" } },
};
type Fila = { mod: "svc" | "menu" | "shop"; name: { es: string; en: string }; descr: { es: string; en: string }; cents: number; dur: number | null; desde: boolean; k: string | null; a: Record<string, unknown>; unit: string; sk: string | null; sell: boolean; gratis: boolean };

/* Qué fila sale de cada cosa marcada (pura: la prueban las pruebas de una pieza). */
export function filasDeLista(cat: string, its: readonly FilaAlta[], resp: Record<string, unknown>): Fila[] {
  const ed = editorDe(cat);
  return its.map((it) => {
    const cents = Math.max(0, Math.min(10_000_000, Math.round(it.p * 100))), libre = it.u === "gratis";
    const base = { name: { es: it.n[0].slice(0, 60), en: it.cust ? "" : it.n[1].slice(0, 60) }, descr: { es: it.desc, en: "" }, desde: it.u === "desde" };
    if (ed) { // plato o producto
      const lb = it.u === "lb";
      return { ...base, mod: ed, cents, dur: null, k: null, a: {}, unit: lb ? "lb" : "u", sk: ed === "shop" ? (lb ? "peso" : "unid") : null, sell: cents > 0, gratis: false };
    }
    const f = FORMA[cat]?.[it.u], svc = { ...base, mod: "svc" as const, cents, dur: Math.max(5, Math.min(480, it.dur || 30)), unit: "u", sk: null };
    const a = { ...(f?.a ?? {}), ...(cat === "NEG-DEPORTE" && resp.g1 === true && (it.u === "mes" || it.u === "dia") ? { g1: true } : {}) };
    const g = libre && !!f && puedeGratis(rubroSvc(cat) ?? (cat === "NEG-BELL" ? "bell" : "gen"), f.k);
    const v = f && (cents > 0 || g || f.k === "cover") ? verMotor(cat, f.k, a as never, f.forma ?? null)?.(g ? (f.forma === "gratis" ? 0 : 100) : cents) : null;
    if (!v || !v.ok) return { ...svc, desde: false, k: null, a: {}, sell: false, gratis: false };
    return { ...svc, desde: base.desde, k: v.k, a: v.a as Record<string, unknown>, cents: g ? 0 : cents, sell: true, gratis: g };
  });
}

/* Dentro de la transacción de publicar(). Devuelve cuántas creó. */
export async function altaLista(c: PoolClient, x: { cat: string; negocio: string; ciudad: string; actor: string; its: readonly FilaAlta[]; resp: Record<string, unknown> }): Promise<number> {
  const F = filasDeLista(x.cat, x.its, x.resp);
  if (!F.length) return 0;
  const sub = (await c.query<{ id: string; name: { es: string; en: string } }>(
    `select s.id, s.name from businesses b cross join lateral unnest(b.subcategory_ids) with ordinality u(id, n) join subcategorias_vivas s on s.id = u.id where b.id = $1 order by u.n limit 1`, [x.negocio])).rows[0];
  if (!sub) throw new AltaCatNo("Elige qué hace tu negocio.", "Pick what your business does.", "B1");
  const mod = F[0]!.mod; // una categoría es de un solo módulo: el de su editor, o servicios
  const sec = (await c.query<{ id: string }>(`insert into item_sections (business_id, module, name, sort) values ($1, $2, $3::jsonb, 0) returning id::text`,
    [x.negocio, mod, JSON.stringify({ es: sub.name.es.slice(0, 30), en: (sub.name.en || sub.name.es).slice(0, 30) })])).rows[0]!.id;
  // Con su subcategoría puesta, el candado de la base (items_plantilla_sin_precio) y CON_PRECIO_CATALOGO valen también aquí: sin precio no se vende ni sale.
  await c.query(
    `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, unit, shop_kind, sell, is_free, sort, subcategory_id)
     select $1, r.mod, $2::bigint, r.name, r.descr, r.cents, r.dur, r.desde, r.k, r.a, r.unit, r.sk, r.sell, r.gratis, r.n - 1, $3
       from jsonb_to_recordset($4::jsonb) as r(mod text, name jsonb, descr jsonb, cents int, dur int, desde boolean, k text, a jsonb, unit text, sk text, sell boolean, gratis boolean, n int)`,
    [x.negocio, sec, sub.id, JSON.stringify(F.map((f, i) => ({ ...f, n: i + 1 })))]);
  if (mod === "svc") await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'alta.lista', 'business', $2, $3, $4::jsonb)`,
    [x.actor, x.negocio, x.ciudad, JSON.stringify({ via: "publica", categoria: x.cat, filas: F.length, a_la_venta: F.filter((f) => f.sell).length })]);
  return F.length;
}
