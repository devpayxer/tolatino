/* Alta · «Lo que vendes» (paso 3) de una categoría que todavía no usa el catálogo por subcategoría: lo que el dueño marca se crea como filas REALES de items, que
   su panel edita y su página enseña. Antes quedaba en category_attrs.items, un JSON que nadie leía.
   El precio es solo el que él escribió. Sale a la venta si tiene precio y su motor acepta la forma de cobrar tal cual; si le falta un dato que
   el alta no pregunta (las semanas de un curso, las personas de una mesa…), nace oculto con su precio y se completa en su panel. Lo gratis nace
   sin salir hasta que él lo marca «Gratis» en su panel (esa marca es solo suya: guardián servicioSinPrecioOculto). Nada se rellena por él.
   Una categoría con catalog_on va por ./alta-catalogo.ts y Auto por ./alta-auto.ts. */
import "server-only";
import type { PoolClient } from "pg";
import { editorDe } from "@/lib/modulos-editor";
import { kindsDe } from "@/lib/catalogo-kinds";
import { limpiarOficio } from "@/lib/oficios";
import { AltaCatNo, verMotor } from "./alta-catalogo";

export type FilaAlta = { n: [string, string]; u: string; p: number; dur: number; desc: string; cust: boolean; bind?: string; oc?: boolean; ret?: boolean /* su artículo está retenido en el catálogo: se guarda oculta */ };
type Forma = { k: string; forma?: string; a?: Record<string, unknown> };
/* La unidad de la lista del alta → la forma de cobrar del motor de su categoría: la del mismo nombre si su motor la tiene (lib/cobro), o la que aquí se dice. Una unidad
   sin ninguna no se adivina: la fila nace oculta. */
const OTRA: Record<string, Forma> = { // «categoría unidad»
  "NEG-NOCHE gratis": { k: "lista", a: { until: 660 } },
  "NEG-FIESTA desde": { k: "cotiza" },
  "NEG-SALUD fijo": { k: "proc" }, "NEG-SALUD desde": { k: "proc" },
  "NEG-PRO desde": { k: "cotiza" },
  "NEG-TRANS u": { k: "caja" }, "NEG-TRANS desde": { k: "cotiza" },
  "NEG-DEPORTE dia": { k: "clase" }, "NEG-DEPORTE hora": { k: "hora", a: { per_field: true } }, // la cancha se cobra por la cancha, no por persona
  "NEG-FE don": { k: "clase", forma: "don" }, // «desde» no: el motor solo tiene el precio total por escrito, y un «desde» no lo es
};
/* La entrada de Noche sigue siempre al cover de «Esta noche»: solo es entrada la de la lista, nunca lo que él agrega con otro precio. «oc» en la lista del alta = le falta
   un dato para cobrarse bien (cuántas mesas): nace oculta. */
const formaDe = (cat: string, it: FilaAlta): Forma | undefined => { const u = it.u; return it.oc ? undefined : cat === "NEG-NOCHE" && u === "fijo" ? (it.bind === "cover" ? { k: "cover" } : undefined) : OTRA[`${cat} ${u}`] ?? (cat !== "NEG-FE" && kindsDe(cat).includes(u) ? { k: u } : undefined); };
type Fila = { mod: "svc" | "menu" | "shop"; name: { es: string; en: string }; descr: { es: string; en: string }; cents: number; dur: number | null; desde: boolean; k: string | null; a: Record<string, unknown>; unit: string; sk: string | null; sell: boolean };

/* Qué fila sale de cada cosa marcada (pura: la prueban las pruebas de una pieza). */
export function filasDeLista(cat: string, its: readonly FilaAlta[], resp: Record<string, unknown>): Fila[] {
  const ed = editorDe(cat);
  return its.map((it) => ({ ...filaDe(cat, ed, it, resp), ...(it.ret ? { sell: false } : {}) }));
}
function filaDe(cat: string, ed: ReturnType<typeof editorDe>, it: FilaAlta, resp: Record<string, unknown>): Fila {
  const cents = Math.max(0, Math.min(10_000_000, Math.round(it.p * 100)));
  const base = { name: { es: it.n[0].slice(0, 60), en: it.cust ? "" : it.n[1].slice(0, 60) }, descr: { es: it.desc, en: "" }, desde: it.u === "desde" };
  if (ed) { // plato o producto
    const lb = it.u === "lb";
    return { ...base, mod: ed, cents, dur: null, k: null, a: {}, unit: lb ? "lb" : "u", sk: ed === "shop" ? (lb ? "peso" : "unid") : null, sell: cents > 0 && ["u", "fijo", "lb"].includes(it.u) }; // «desde», por día o al mes: el pedido lo cobraría como precio cerrado
  }
  const f = formaDe(cat, it), svc = { ...base, mod: "svc" as const, cents, dur: Math.max(5, Math.min(480, it.dur || 30)), unit: "u", sk: null };
  const a = { ...(f?.a ?? {}), ...(cat === "NEG-DEPORTE" && resp.g1 === true && (it.u === "mes" || it.u === "dia") ? { g1: true } : {}) };
  if (cat === "NEG-HOGAR") { // su motor es el de los oficios
    const h = f ? limpiarOficio("hogar", { k: f.k, cents, dur: svc.dur, a: {} }) : null;
    return h?.ok && cents > 0 ? { ...svc, k: h.v.k, a: h.v.a as Record<string, unknown>, sell: true } : { ...svc, k: null, a: {}, sell: false };
  }
  const v = f ? verMotor(cat, f.k, a as never, f.forma ?? null)?.(cents) : null;
  if (!v || !v.ok) return { ...svc, k: null, a: {}, sell: false };
  return { ...svc, k: v.k, a: v.a as Record<string, unknown>, cents, sell: cents > 0 };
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
    `insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_kind, svc_attrs, unit, shop_kind, sell, sort, subcategory_id)
     select $1, r.mod, $2::bigint, r.name, r.descr, r.cents, r.dur, r.desde, r.k, r.a, r.unit, r.sk, r.sell, r.n - 1, $3
       from jsonb_to_recordset($4::jsonb) as r(mod text, name jsonb, descr jsonb, cents int, dur int, desde boolean, k text, a jsonb, unit text, sk text, sell boolean, n int)`,
    [x.negocio, sec, sub.id, JSON.stringify(F.map((f, i) => ({ ...f, n: i + 1 })))]);
  if (mod === "svc") await c.query(`insert into booking_policies (business_id) values ($1) on conflict (business_id) do nothing`, [x.negocio]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'alta.lista', 'business', $2, $3, $4::jsonb)`,
    [x.actor, x.negocio, x.ciudad, JSON.stringify({ via: "publica", categoria: x.cat, filas: F.length, a_la_venta: F.filter((f) => f.sell).length })]);
  return F.length;
}
