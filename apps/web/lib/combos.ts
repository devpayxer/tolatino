import "server-only";
import type { Pool, PoolClient } from "pg";
import { AGOTADO_SQL, QUEDAN_SQL } from "./menu";
import { PLATO_VIVO, SECCION_MENU_VISIBLE } from "./visible-publico";
import { POR_QUE_NO, revisarHuecos, seLlena, type Bi, type Combo, type HuecoCombo, type MalCombo } from "./combo-grupos";

/* C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, regla 10) · Los combos en la base (0853): leerlos, guardarlos y quitarlos. Quién puede y si tiene Pro lo comprueba la acción del
   panel; aquí se vuelve a decir si se vende (lib/combo-grupos.ts › estadoCombo) con lo que hay AHORA. Las partes van por su clase de impuesto (tax_class, combo_clase), nunca por el
   porcentaje. */
type Q = Pick<Pool | PoolClient, "query">;

/* El interruptor de C-6 (Super Admin › Sistema › Flags). Todo o nada; sin su fila, apagado. */
export async function menuCompleto(c: Q): Promise<boolean> {
  return (await c.query<{ on: boolean }>(`select enabled as on from feature_flags where key = 'menu_completo'`)).rows[0]?.on === true;
}
export async function esProNegocio(c: Q, negocio: string): Promise<boolean> {
  return (await c.query<{ plan: string }>(`select plan from business_stats_cache where business_id = $1`, [negocio])).rows[0]?.plan === "pro";
}

type Fila = {
  combo: string; cname: Bi; cgrp: string[]; on: boolean; pro: boolean; cviva: boolean; cpide: boolean; cago: boolean; ctasa: boolean; cmal: MalCombo | null; hueco: string; hname: Bi; req: boolean; min: number; max: number;
  pid: string | null; name: Bi; extra: number; veces: number; grp: string[]; img: string | null; dieta: unknown; viva: boolean; pide: boolean; ch: string[]; ago: boolean; quedan: number | null; mal: MalCombo | null;
};
/* Todos los combos de un negocio (o uno), en UNA consulta. Para cobrar se llama dentro de la transacción y con los platos ya bloqueados. */
export async function leerCombos(c: Q, negocio: string, item: string | null = null): Promise<Record<string, Combo>> {
  const tz = `(select z.timezone from cities z join businesses n on n.city_id = z.id where n.id = $1)`;
  const F = (await c.query<Fila>(
    `with k as materialized (
       select i.id, i.name, array(select x::text from unnest(i.group_ids) x) as grp, i.sell and not i.in_store_only as pide, ${PLATO_VIVO("i")} and coalesce((select ${SECCION_MENU_VISIBLE("v")} from item_sections v where v.id = i.section_id), false) as viva,
              ${AGOTADO_SQL("i", tz)} or (i.stock_mode <> 'none' and ${QUEDAN_SQL("i", tz)} <= 0) as ago, tasa_articulo_o_nula(i.id, (select n.city_id from businesses n where n.id = i.business_id)) is not null as tasa, combo_mal(i.id) as mal
         from items i where i.business_id = $1 and i.removed_at is null and ($2::bigint is null or i.id = $2::bigint) and exists (select 1 from combo_slots s where s.item_id = i.id and s.removed_at is null))
     select k.id::text as combo, k.name as cname, k.grp as cgrp, coalesce((select f.enabled from feature_flags f where f.key = 'menu_completo'), false) as on,
            coalesce((select b.plan = 'pro' from business_stats_cache b where b.business_id = $1), false) as pro, k.viva as cviva, k.pide as cpide, k.ago as cago, k.tasa as ctasa, k.mal as cmal,
            s.id::text as hueco, s.name as hname, s.required as req, s.min_pick::int as min, s.max_pick::int as max,
            p.id::text as pid, p.name, x.extra_cents as extra, x.max_times::int as veces, array(select g::text from unnest(p.group_ids) g) as grp, p.photos[1] as img, p.dietary as dieta,
            ${PLATO_VIVO("p")} and coalesce((select ${SECCION_MENU_VISIBLE("v")} from item_sections v where v.id = p.section_id), false) as viva, p.sell and not p.in_store_only as pide, p.channels as ch,
            ${AGOTADO_SQL("p", tz)} as ago, case when p.stock_mode <> 'none' then ${QUEDAN_SQL("p", tz)} end as quedan, combo_parte_mal(k.id, p.id) as mal
       from k join combo_slots s on s.item_id = k.id and s.removed_at is null
       left join combo_slot_items x on x.slot_id = s.id and x.removed_at is null
       left join items p on p.id = x.item_id
      order by k.id, s.position, s.id, x.position, x.id`, [negocio, item])).rows;
  const r: Record<string, Combo> = {};
  for (const f of F) {
    const k = (r[f.combo] ??= { id: f.combo, name: f.cname, grp: f.cgrp, on: f.on, pro: f.pro, viva: f.cviva, pide: f.cpide, ago: f.cago, tasa: f.ctasa, mal: f.cmal, huecos: [] });
    let h: HuecoCombo | undefined = k.huecos[k.huecos.length - 1];
    if (h?.id !== f.hueco) k.huecos.push((h = { id: f.hueco, name: f.hname, req: f.req, min: f.min, max: f.max, partes: [] }));
    if (f.pid) h.partes.push({ id: f.pid, name: f.name, extra: f.extra, max: f.veces, grp: f.grp, img: f.img, dieta: f.dieta, viva: f.viva, pide: f.pide, ch: f.ch, ago: f.ago, quedan: f.quedan === null ? null : Math.max(0, f.quedan), mal: f.mal });
  }
  return r;
}

/* Lo que el editor necesita: el combo como está y cada plato del menú con el motivo si no puede ir. El servidor decide quién puede; la pantalla solo lo enseña. */
export type PiezaCombo = { id: string; sec: string | null; name: Bi; cents: number; img: string | null; abre: boolean; mal: MalCombo | null };
export type ComboPanel = { item: string; name: Bi; cents: number; on: boolean; pro: boolean; mal: MalCombo | null; combo: Combo | null; piezas: PiezaCombo[] };
export async function comboPanel(c: Q, negocio: string, item: string): Promise<ComboPanel | null> {
  const y = (await c.query<{ name: Bi; cents: number; mal: MalCombo | null }>(`select i.name, i.price_cents as cents, combo_mal(i.id) as mal from items i where i.id = $2::bigint and i.business_id = $1 and i.module = 'menu' and i.removed_at is null`, [negocio, item])).rows[0];
  if (!y) return null;
  const piezas = (await c.query<PiezaCombo>(
    `select i.id::text, i.section_id::text as sec, i.name, i.price_cents as cents, i.photos[1] as img, exists (select 1 from option_groups g where g.id = any(i.group_ids) and g.removed_at is null) as abre, combo_parte_mal($2::bigint, i.id) as mal
       from items i where i.business_id = $1 and i.module = 'menu' and i.removed_at is null and i.id <> $2::bigint order by i.sort, i.id`, [negocio, item])).rows;
  return { item, name: y.name, cents: y.cents, on: await menuCompleto(c), pro: await esProNegocio(c, negocio), mal: y.mal, combo: (await leerCombos(c, negocio, item))[item] ?? null, piezas };
}

type Mal = { ok: false; msg: Bi };
export type Guardado = { ok: true; name: Bi; antes: unknown; despues: unknown } | Mal;
const no = (es: string, en: string): Mal => ({ ok: false, msg: { es, en } });
const NO_ESTA = no("Ese plato ya no está en tu menú.", "That item is no longer on your menu.");
/* Los combos de un negocio cambian de uno en uno (el mismo candado que los disparadores de la 0853). */
const candado = (c: PoolClient, negocio: string) => c.query(`select pg_advisory_xact_lock(hashtextextended('combos:' || $1::text, 0))`, [negocio]);
const resumen = (k: Combo | undefined) => (k ? k.huecos.map((h) => ({ parte: h.name.es, min: h.min, max: h.max, platos: h.partes.map((p) => ({ plato: p.name.es, suma: p.extra, veces: p.max })) })) : null);

/* Guarda los huecos de un combo, dentro de la transacción de quien llama (que ya comprobó permiso, Pro e interruptor). Lo que no llega se quita (removed_at). */
export async function guardarCombo(c: PoolClient, negocio: string, item: string, entra: unknown): Promise<Guardado> {
  const R = revisarHuecos(entra);
  if (!R.ok) return R;
  const H = R.huecos, ids = [...new Set(H.flatMap((h) => h.p.map((p) => p.id)))];
  await candado(c, negocio);
  // En el orden en que un pedido bloquea el menú (lib/pedir.ts › filas): el que llegue segundo espera, no se cruzan. Nadie cambia una parte mientras se revisa.
  await c.query(`select i.id from items i left join item_sections s on s.id = i.section_id where i.business_id = $1 and i.id = any($2::bigint[]) order by s.sort, s.id, i.sort, i.id for update of i`, [negocio, [item, ...ids]]);
  const y = (await c.query<{ name: Bi; mal: MalCombo | null }>(`select i.name, combo_mal(i.id) as mal from items i where i.id = $2::bigint and i.business_id = $1 and i.module = 'menu' and i.removed_at is null`, [negocio, item])).rows[0];
  if (!y) return NO_ESTA;
  if (y.mal) return no(`«${y.name.es}» no puede ser un combo. ${POR_QUE_NO[y.mal].es}`, `“${y.name.en || y.name.es}” cannot be a combo. ${POR_QUE_NO[y.mal].en}`);
  // Solo platos de ESTE negocio: el nombre de uno ajeno no sale ni en el mensaje.
  const P = new Map((await c.query<{ id: string; name: Bi; abre: boolean; mal: MalCombo | null }>(
    `select i.id::text, i.name, exists (select 1 from option_groups g where g.id = any(i.group_ids) and g.removed_at is null) as abre, combo_parte_mal($2::bigint, i.id) as mal from items i where i.business_id = $1 and i.id = any($3::bigint[])`, [negocio, item, ids])).rows.map((x) => [x.id, x]));
  for (const h of H) {
    for (const p of h.p) {
      const q = P.get(p.id);
      if (!q) return no("Uno de esos platos no está en tu menú.", "One of those items is not on your menu.");
      if (q.mal) return no(`«${q.name.es}» no puede ir en este combo. ${POR_QUE_NO[q.mal].es}`, `“${q.name.en || q.name.es}” cannot go in this combo. ${POR_QUE_NO[q.mal].en}`);
      if (q.abre && p.max > 1) return no(`«${q.name.es}» tiene sus propias opciones: se elige una sola vez.`, `“${q.name.en || q.name.es}” has its own options: it can be picked only once.`);
    }
    if (!seLlena(h, h.p.map((p) => ({ max: p.max, abre: P.get(p.id)!.abre })))) return no(`En «${h.name.es}» no hay platos para elegir ${h.min}. Agrega otro o deja repetir.`, `“${h.name.es}” does not have enough items to pick ${h.min}. Add another or allow repeats.`);
  }
  const antes = resumen((await leerCombos(c, negocio, item))[item]);
  const vivos = new Set((await c.query<{ id: string }>(`select id::text from combo_slots where item_id = $1::bigint and removed_at is null`, [item])).rows.map((x) => x.id));
  if (H.some((h) => h.id && !vivos.has(h.id))) return no("Este combo cambió mientras lo editabas. Vuelve a abrirlo.", "This combo changed while you were editing it. Open it again.");
  await c.query(`update combo_slots set removed_at = now(), updated_at = now() where item_id = $1::bigint and removed_at is null and id <> all($2::bigint[])`, [item, H.flatMap((h) => (h.id ? [h.id] : []))]);
  for (const [i, h] of H.entries()) {
    const v = [item, JSON.stringify(h.name), i, h.req, h.min, h.max];
    const id = h.id
      ? (await c.query<{ id: string }>(`update combo_slots set name = $2::jsonb, position = $3, required = $4, min_pick = $5, max_pick = $6, updated_at = now() where item_id = $1::bigint and id = $7::bigint and removed_at is null returning id::text`, [...v, h.id])).rows[0]!.id
      : (await c.query<{ id: string }>(`insert into combo_slots (item_id, business_id, name, position, required, min_pick, max_pick) select i.id, i.business_id, $2::jsonb, $3, $4, $5, $6 from items i where i.id = $1::bigint returning id::text`, v)).rows[0]!.id;
    await c.query(`update combo_slot_items set removed_at = now(), updated_at = now() where slot_id = $1::bigint and removed_at is null and item_id <> all($2::bigint[])`, [id, h.p.map((p) => p.id)]);
    await c.query(
      `insert into combo_slot_items (slot_id, item_id, extra_cents, max_times, position)
       select $1::bigint, u.item, u.extra, u.veces, u.n::int - 1 from unnest($2::bigint[], $3::int[], $4::int[]) with ordinality u(item, extra, veces, n)
       on conflict (slot_id, item_id) where removed_at is null do update set extra_cents = excluded.extra_cents, max_times = excluded.max_times, position = excluded.position, updated_at = now()`,
      [id, h.p.map((p) => p.id), h.p.map((p) => p.extra), h.p.map((p) => p.max)]);
  }
  return { ok: true, name: y.name, antes, despues: resumen((await leerCombos(c, negocio, item))[item]) };
}

/* Deja de ser combo: el plato sigue en el menú con su precio, sin partes. */
export async function quitarCombo(c: PoolClient, negocio: string, item: string): Promise<Guardado> {
  await candado(c, negocio);
  const y = (await c.query<{ name: Bi }>(`select name from items where id = $2::bigint and business_id = $1 and module = 'menu' and removed_at is null for update`, [negocio, item])).rows[0];
  if (!y) return NO_ESTA;
  const antes = resumen((await leerCombos(c, negocio, item))[item]);
  if (!antes) return no("Ese plato ya no es un combo.", "That item is no longer a combo.");
  await c.query(`update combo_slots set removed_at = now(), updated_at = now() where item_id = $1::bigint and removed_at is null`, [item]);
  return { ok: true, name: y.name, antes, despues: null };
}
