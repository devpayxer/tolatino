import "server-only";
import { qAcceso } from "./acceso-db";
import type { Staff } from "./admin";

/* P-2 (DB) · Los encargos para el Super Admin (Transacciones): lo cobrado que todavía no se entrega y los encargos vivos de un negocio que ya no está activo
   (hay que atenderlos a mano: el dinero ya se cobró). Solo las ciudades de quien mira. Nunca el texto ni la foto. Quien llama ya exigió la sección. */
export type EncargoAdmin = { numero: string; negocio: string; nombre: string; estadoNegocio: string; fecha: string; modo: "pickup" | "delivery"; hora: string; estado: "pend" | "confirmed"; total: number; cobrado: number; retenido: number };
export type EncargosAdmin = { porEntregar: { n: number; cents: number }; cobroPendiente: { n: number; cents: number }; porContestar: number; atrasados: number; negocioInactivo: { n: number; cents: number; filas: EncargoAdmin[] } };
export async function encargosAdmin(s: Staff, mayoreo = false /* P-3 · los pedidos al por mayor, aparte */, clase: import("./encargos-comun").ClaseEncargo = "encargo" /* F-1 · los pedidos para otro día, aparte */): Promise<EncargosAdmin> {
  const [k, L] = await Promise.all([
    qAcceso<{ n: number; c: string; pn: number; pc: string; esp: number; atr: number; ina: number; inac: string }>({ equipo: s.id },
      `select count(*) filter (where o.status = 'confirmed' and p.cob > 0)::int as n, coalesce(sum(p.cob) filter (where o.status = 'confirmed'), 0)::text as c,
              count(*) filter (where o.status = 'confirmed' and p.ret > 0)::int as pn, coalesce(sum(p.ret) filter (where o.status = 'confirmed'), 0)::text as pc,
              count(*) filter (where o.status <> 'confirmed')::int as esp, count(*) filter (where o.status = 'confirmed' and e.fecha < (now() at time zone c.timezone)::date)::int as atr,
              count(*) filter (where b.status <> 'active')::int as ina, coalesce(sum(p.cob) filter (where b.status <> 'active'), 0)::text as inac from operation_encargos e join operations o on o.id = e.operation_id join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
  left join lateral (select coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0)::int as cob, coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held'), 0)::int as ret
                       from payments p where p.operation_id = o.id) p on true
  where o.status in ('pending', 'change_proposed', 'confirmed') and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[])) and e.mayoreo = $2 and e.clase = $3`, [s.cities, mayoreo, clase]),
    qAcceso<EncargoAdmin>({ equipo: s.id },
      `select o.number as numero, b.id as negocio, b.name as nombre, b.status as "estadoNegocio", e.fecha::text as fecha, e.modo, to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') as hora, case when o.status = 'confirmed' then 'confirmed' else 'pend' end as estado,
              case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end as total, p.cob as cobrado, p.ret as retenido from operation_encargos e join operations o on o.id = e.operation_id join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
  left join lateral (select coalesce(sum(p.amount_cents - p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded')), 0)::int as cob, coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held'), 0)::int as ret
                       from payments p where p.operation_id = o.id) p on true
  where o.status in ('pending', 'change_proposed', 'confirmed') and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[])) and b.status <> 'active' and e.mayoreo = $2 and e.clase = $3 order by e.fecha, o.id limit 100`, [s.cities, mayoreo, clase]),
  ]);
  const x = k.rows[0]!;
  return { porEntregar: { n: x.n, cents: Number(x.c) }, cobroPendiente: { n: x.pn, cents: Number(x.pc) }, porContestar: x.esp, atrasados: x.atr, negocioInactivo: { n: x.ina, cents: Number(x.inac), filas: L.rows } };
}
