import "server-only";
import { sinEnvioMerc } from "./lugar-pedido";
import { qAcceso } from "./acceso-db";
import { ALERGENOS } from "./unidad-venta";
import { db } from "./db";
import { AGOTADO_SQL } from "./menu";
import { herramientaRetail } from "./retail";
import type { HerrMerc } from "./retail-comun";
import { populares, ventasSqlDe, type Ventas30 } from "./menu-ventas";
import { CONTROL_OK, PRODUCTO_MERCADO_VIVO } from "./visible-publico";
import { platosGuardadosDe } from "./platos-guardados";
import { GRUPOS_MERC_SQL, gruposMerc, opcVieja, sinOpciones, type GrupoMerc } from "./merc-opciones";
import { alcoholOkSql, esAlcoholSql, VENTA_NEGOCIO_SQL } from "./alcohol-venta";

/* La ficha de un mercado (4o · fase4-mercados-tiendas.md §4o, prototipo neg-merc-listing.js): los productos por sección con su
   precio (por libra se dice «/lb · SE COBRA LO QUE PESE»), corte, punto y demás opciones (todos sus grupos: lib/merc-opciones.ts), lo que se acabó hoy, lo de 21+
   o solo en la tienda (no se pide) y si toma pedidos (Pro + pickup o envío + módulo encendido y sin pausa del Super Admin).
   El carrito vive en el teléfono; el servidor lo vuelve a revisar todo al pedir (4p).
   9n · Ofertas de Novedades: `cents` es el precio de la oferta en vivo para esta persona (oferta_precio, el mismo que cobra el pedido: lib/mercado.ts) y
   `was` el del catálogo (items.price_cents) solo cuando la oferta lo baja: sale tachado, como en Comida. Nunca un «antes» escrito a mano.
   9al-5 (BQ, plan alcohol §4.5) · Lo que es alcohol (de 21+, con clase o marcado alcohol: lib/alcohol-venta.ts › esAlcoholSql, el predicado de la base)
   ya no es siempre «solo en la tienda»: si la base deja venderlo (alcohol_negocio_venta una vez por consulta: candado, interruptor de la ciudad, licencia
   verificada y vigente, el negocio lo encendió; y alcohol_articulo_ok por fila: artículo clasificado) se puede pedir (`alcohol`); el carrito, la hora, la
   edad y la dirección los decide alcohol_puede_vender al pedir (lib/mercado.ts). Tabaco, vape y el alcohol que no se puede vender siguen «en la tienda». */
type Bi = { es: string; en: string };
export type ProdMerc = { id: string; sec: string | null; name: Bi; desc: Bi; foto: string | null; cents: number; was: number | null; k: "peso" | "unid" | "plato"; ebt: boolean; edad: number;
  tienda: boolean; ago: boolean; opc: { t: Bi; o: Bi[] } | null; alcohol: boolean;
  grp: GrupoMerc[]; nota: boolean; tags: string[] /* porción C · lo que puede contener; vacío mientras el catálogo no esté encendido y no venga de un sugerido */ }; // P-1 · todos sus grupos (opc = el de la pantalla de antes) y si ofrece «Nota para el mostrador» (con opciones o por libra)
export type MercPublico = {
  negocio: { id: string; nombre: string; direccion: string | null; alConfirmar: boolean; telefono: string | null; foto: string | null };
  pro: boolean; ord: boolean; lleno: boolean /* Gratis que llegó a su tope del mes: los productos se ven y se dice que no toma más pedidos */; secciones: { id: string; name: Bi }[]; prods: ProdMerc[]; h: HerrMerc; edad21: boolean;
  /* C-008 · «Lo más pedido»: los que el mercado fija y los más pedidos en 30 días (pedidos terminados), como en el menú de Comida. */
  pop: string[];
  tarjeta?: boolean; // A-2 · este mercado cobra con tarjeta (lo pone la página de la ficha: no se dice «tarjeta» ni «en el local» sin mirarlo)
  may?: import("./mayoreo").CatalogoMayoreo | null; // P-3 · lo que este negocio vende al por mayor (lo pone la página)
  guardados: string[]; // 9t · los productos de este mercado que la persona guardó (lib/platos-guardados.ts)
};

/* Si este mercado toma pedidos en To’Latino: la ficha y la tarjeta de las listas (lib/pide-en-app.ts). */
/* `cupo`: Pro, o Gratis con pedidos de su mes todavía (FK 6). */
export function mercRecibe(x: { cupo: boolean; pk: boolean; env: boolean; mods: string[] | null; off: Record<string, unknown> | null }) {
  return x.cupo && (x.pk || x.env) && (x.mods ?? []).includes("pedidos") && !(x.off ?? {}).pedidos;
}

export async function mercPublico(negocio: string, userId: string | null = null): Promise<MercPublico | null> {
  const b = (await db().query<{ id: string; name: string; address: string | null; alConfirmar: boolean; phone: string | null; foto: string | null; mods: string[]; off: Record<string, unknown> | null; cat: string; pro: boolean; tz: string; mes: string; punto: boolean }>(
    `select b.id, b.name, case when b.works_from_home then null else b.address end as address, (b.works_from_home and b.address is not null) as "alConfirmar", b.phone, (select m.url from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible' order by m.sort limit 1) as foto,
            b.modules_on as mods, b.modules_off as off, b.category_id as cat, coalesce(s.plan, 'free') = 'pro' as pro, ci.timezone as tz, to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes, b.geo is not null as punto
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache s on s.business_id = b.id where b.id = $1 and b.status = 'active'`, [negocio])).rows[0];
  if (!b || b.cat !== "NEG-MERC" || (b.off ?? {}).menu) return null;
  const h = (await herramientaRetail(negocio)) as HerrMerc | null;
  if (!h) return null;
  const [S, I, V, F, G] = await Promise.all([
    db().query<{ id: string; name: Bi }>(`select id::text, name from item_sections where business_id = $1 and module = 'shop' and visible and removed_at is null order by sort, item_sections.id`, [negocio]),
    db().query<ProdMerc & { base: number; g: unknown }>(
      `select i.id::text, i.section_id::text as sec, i.name, ('{"es":"","en":""}'::jsonb || coalesce(i.descr, '{}')) as desc, i.photos[1] as foto,
              coalesce(oferta_precio(i.id, $3::uuid), i.price_cents) as cents, i.price_cents as base,
              coalesce(i.shop_kind, 'unid') as k, i.ebt, i.age_min as edad, (${esAlcoholSql("i")} and ao.ok) as alcohol,
              i.in_store_only or not i.sell or not ao.ok or tasa_articulo_o_nula(i.id, (select nb.city_id from businesses nb where nb.id = i.business_id)) is null as tienda, -- sin tasa se ve y no se pide (porción C)
              ${AGOTADO_SQL("i", "$2")} as ago,
              case when i.template_id is not null or (select k.catalog_on from categories k where k.id = 'NEG-MERC') then i.tags else array(select t from unnest(i.tags) with ordinality x(t, n) where t = any($4::text[]) order by n) end as tags, -- lo que puede contener (salud) sale siempre
              ${GRUPOS_MERC_SQL("i")} as g
         from items i ${VENTA_NEGOCIO_SQL("$1")} cross join lateral (select ${alcoholOkSql("i")} as ok offset 0) ao
        where i.business_id = $1 and ${PRODUCTO_MERCADO_VIVO("i")} order by i.sort, i.id limit 200`, [negocio, b.tz, userId, [...ALERGENOS]]),
    db().query<{ id: string; pedidos: number; uds: number; cents: number }>(ventasSqlDe("market_order"), [negocio]),
    db().query<{ id: string }>(`select id::text from items where business_id = $1 and module = 'shop' and featured and removed_at is null and status = 'live' and ${CONTROL_OK("items")} order by items.sort, items.id`, [negocio]),
    platosGuardadosDe(userId, negocio), // 9t · lo que la persona guardó de este mercado (el corazón de la hoja; una consulta)
  ]);
  const prods = I.rows.map(({ g, base, ...x }) => { const grp = gruposMerc(g), k = (["peso", "unid", "plato"].includes(x.k) ? x.k : "unid") as ProdMerc["k"];
    return { ...x, was: base > x.cents ? base : null, k, desc: { es: x.desc?.es ?? "", en: x.desc?.en ?? "" }, ago: x.ago || sinOpciones(grp), opc: opcVieja(grp), grp, nota: k === "peso" || grp.length > 0 }; });
  const T = await (await import("./cobros")).tarjetaDe(negocio), t = b.pro ? null : await (await import("./pedir")).topeFree(db(), b.id, b.mes, "market_order");
  h.env = h.env && !sinEnvioMerc({ delivery: h.env, tarjeta: T.on, punto: b.punto });
  const cupo = !t || t.usados < t.cap, recibe = mercRecibe({ cupo: true, pk: h.pk, env: h.env, mods: b.mods, off: b.off }), ord = cupo && recibe, lleno = !cupo && recibe;
  const ventas: Ventas30 = Object.fromEntries(V.rows.map((r) => [r.id, { pedidos: r.pedidos, uds: r.uds, cents: r.cents }]));
  const vende = (id: string) => prods.some((p) => p.id === id && !p.ago && !p.tienda);
  // CA-7a, P1 · La lista de la herramienta es del dueño (sin el control): a la página pública van solo las opciones.
  return { negocio: { id: b.id, nombre: b.name, direccion: b.address, alConfirmar: b.alConfirmar, telefono: b.phone, foto: b.foto }, pro: b.pro, ord, lleno, secciones: S.rows, prods, h: { ...h, prods: [] }, edad21: prods.some((p) => p.edad === 21),
    pop: populares(ventas, F.rows.map((r) => r.id).filter(vende), vende), guardados: G };
}
/* Para el panel: por qué el envío encendido de este mercado no sale en su página (la misma regla que la página y el servidor). */
export async function sinEnvioDe(negocio: string): Promise<"tarjeta" | "punto" | null> {
  const r = (await qAcceso<{ delivery: boolean; tarjeta: boolean; punto: boolean }>({ negocio },
    `select coalesce(ds.delivery, false) as delivery, coalesce(ds.pay_card, false) and coalesce(sa.charges_enabled, false) as tarjeta, b.geo is not null as punto
       from businesses b left join delivery_settings ds on ds.business_id = b.id left join stripe_accounts sa on sa.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return r ? sinEnvioMerc(r) : null;
}
