import "server-only";
import { esAlcoholSql } from "./alcohol-comun";
import { db } from "./db";
import { ctaTienda } from "./catalogo-sub-comun";
import { ARTICULO_TIENDA_VIVO, PRODUCTO_MERCADO_VIVO, SUBS_A_LA_VISTA } from "./visible-publico";

/* TIE-0 (S2, S5 y S6 de docs/diseno/plan/tiendas-completa.md; decisión FL) · Lo que la página de una tienda enseña y NO se aparta: lo de 21+, lo de «solo en la
   tienda», lo que el dueño dejó como catálogo («Se pide en línea» apagado) y lo que va en plan con el plan de pagos apagado. Sale con su precio y «se compra en la
   tienda», que es lo que el editor promete. Va aparte de tiendaVenta (lib/apartados.ts) a propósito: de aquella lista se aparta y se paga; de esta, nunca. Es justo
   lo que PRODUCTO_MERCADO_VIVO enseña y ARTICULO_TIENDA_VIVO no vende: un artículo no puede estar en las dos. Guardián tiendaSeVeComoEs. */
type Bi = { es: string; en: string };
export type ArticuloLocal = { id: string; n: Bi; d: Bi; precio: number; foto: string | null; edad: boolean; serv: boolean };
export type VitrinaTienda = { arts: ArticuloLocal[]; cambios: number | null; cta: "llamar" | "ver" | null };

/* TIE-1 · cta: el botón de la ficha, el de su subcategoría principal (la primera viva, como la tarjeta de la lista: lib/categoria.ts, EXTRAS). null con la experiencia de la
   categoría apagada (categories.catalog_on) o sin perfil: la ficha queda como estaba. */
/* cambios: los días de cambio con el recibo que puso la tienda ; null si nunca abrió Tu herramienta. El 0 es también lo que queda al guardar cualquier otro ajuste, así que no prueba que la tienda no
   acepte cambios: la página manda a preguntar, nunca dice «no acepta» en su nombre. */
export async function vitrinaTienda(negocio: string, conPlan: boolean): Promise<VitrinaTienda> {
  const [A, R, C] = await Promise.all([
    db().query<ArticuloLocal>(
      `select i.id::text, i.name as n, i.descr as d, i.price_cents as precio, i.photos[1] as foto,
              coalesce(i.age_min > 0 or ${esAlcoholSql("i")} or i.restricted = 'tabaco', false) as edad, coalesce(i.shop_kind = 'serv', false) as serv
         from items i join businesses b on b.id = i.business_id
        where i.business_id = $1 and ${PRODUCTO_MERCADO_VIVO("i")} and i.price_cents > 0
          and not coalesce(${ARTICULO_TIENDA_VIVO("i")} and ($2::boolean or i.shop_kind is distinct from 'plan'), false)
          and b.status = 'active' and b.category_id = 'NEG-TIENDA' and 'shop' = any(b.modules_on) and not (coalesce(b.modules_off, '{}'::jsonb) ? 'shop')
        order by i.sort, i.id limit 120`, [negocio, conPlan]),
    db().query<{ d: number }>(`select returns_days::int as d from retail_settings where business_id = $1`, [negocio]),
    db().query<{ cta: string | null; tel: boolean }>(
      `select b.phone is not null as tel, case when k.catalog_on then (select p.cta from unnest(${SUBS_A_LA_VISTA("b")}) with ordinality u(id, n) join subcategorias_vivas sv on sv.id = u.id
                left join subcategory_profiles p on p.subcategory_id = sv.id order by u.n limit 1) end as cta
         from businesses b join categories k on k.id = b.category_id where b.id = $1 and b.category_id = 'NEG-TIENDA'`, [negocio]),
  ]);
  const cta = ctaTienda(C.rows[0]?.cta, !!C.rows[0]?.tel); // la cita, si la recibe, tiene su propia barra (FichaNueva)
  return { arts: A.rows.map((x) => ({ ...x, d: { es: x.d?.es ?? "", en: x.d?.en ?? "" } })), cambios: R.rows[0]?.d ?? null, cta: cta === "reservar" ? "ver" : cta };
}

/* 30 dic (MG) · Los nombres de las secciones de una tienda, para los filtros de su vitrina en la página nueva (cliente.limpio). Los artículos ya traen su sección. */
export const seccionesTienda = async (negocio: string) => (await db().query<{ id: string; name: Bi }>("select id::text, name from item_sections where business_id = $1 and module = 'shop' and removed_at is null and visible order by sort, item_sections.id limit 40", [negocio])).rows;
