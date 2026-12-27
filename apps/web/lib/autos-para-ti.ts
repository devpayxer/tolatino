import "server-only";
import { cuentaParaTi, type ParaTi, type ReglaImpuestoCarro } from "./autos-para-ti-comun";
import { db } from "./db";
import { ESTADOS } from "./estados";
import { ANUNCIO_OK, CONTROL_OK } from "./visible-publico";

/* 24 dic (Va-1h; D2 y D3) · Lo que costaría ESTE carro a quien lo registra en su estado y deja su carro a cambio. Estimado: no se guarda, no cambia el total del anuncio ni el orden de la lista.
   La tasa es la del estado que elige (dealer_rules, 'car_tax'); sin ella no hay número y se dice. En el estado del dealer, la misma del anuncio. */
export type RespParaTi = { ok: true; c: ParaTi } | { ok: false; por: "carro" | "estado" | "valor" };
export async function paraTi(item: unknown, st: unknown, cambio: unknown): Promise<RespParaTi> {
  if (typeof item !== "string" || !/^\d{1,18}$/.test(item)) return { ok: false, por: "carro" };
  if (typeof st !== "string" || !Object.hasOwn(ESTADOS, st)) return { ok: false, por: "estado" };
  if (typeof cambio !== "number" || !Number.isInteger(cambio) || cambio < 0 || cambio % 100 !== 0) return { ok: false, por: "valor" };
  const x = (await db().query<{ precio: number; cargo: number; placas: number | null; bp: number; casa: boolean; trade: boolean; r: (ReglaImpuestoCarro & { fuente: string; fecha: string }) | null }>(
    `select v.price_cents as precio, v.doc_fee_cents as cargo, v.tags_cents as placas, v.tax_bp as bp, ci.state = $2 as casa,
            coalesce(s.trade, b.filter_values @> array['tradein']::text[] or b.category_attrs #>> '{onb,tool,trade}' = 'true', false) as trade,
            (select jsonb_build_object('mode', r.mode, 'num', r.num, 'alt', r.alt, 'fuente', r.source, 'fecha', r.as_of) from dealer_rules r where r.scope = $2 and r.topic = 'car_tax'
                and r.as_of <= (now() at time zone ci.timezone)::date and r.expires_on > (now() at time zone ci.timezone)::date order by r.as_of desc, r.id desc limit 1) as r
       from vehicle_listings v join items i on i.id = v.item_id join businesses b on b.id = v.business_id join cities ci on ci.id = b.city_id left join dealer_settings s on s.business_id = b.id
      where v.item_id = $1::bigint and v.status in ('lot', 'pending') and v.otd_cents is not null and i.removed_at is null and i.status = 'live' and i.sell and b.status = 'active' and b.category_id = 'NEG-DEALER' and ${CONTROL_OK("i")} and ${ANUNCIO_OK("v", "auto")}`,
    [item, st])).rows[0];
  if (!x) return { ok: false, por: "carro" };
  if (cambio > x.precio || (cambio > 0 && !x.trade)) return { ok: false, por: "valor" };
  const c = cuentaParaTi(x, x.casa, x.bp, x.r, cambio);
  return c ? { ok: true, c: { ...c, fuente: x.r?.fuente ?? null, fecha: x.r?.fecha ?? null } } : { ok: false, por: "estado" };
}
