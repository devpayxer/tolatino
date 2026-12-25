import "server-only";
import { qAcceso } from "./acceso-db";
import { CAPTURA_TERMINAL } from "./cobros";
import type { CuentaCita } from "./cita-cuenta";
/* 24 dic (HGR-14) · Los números de la cuenta de una cita (lib/cita-cuenta.ts), para quien la pidió o para su negocio. Cerrada: cita_en_persona (0582), la misma de siempre. Abierta: lo que
   esa función daría si se cerrara ahora, con el total que pondría cerrarCita (Auto y Hogar, cita_total_final; lo demás, lo reservado) y cita_deposito; un depósito todavía retenido
   cuenta, porque se cobra antes de cerrar (depositoPendiente), salvo que su cobro ya no se pueda hacer. Nulo en Salud y Profesionales: ahí nada se paga en la app. */
export async function cuentaCita(de: { usuario: string } | { negocio: string }, numero: string): Promise<CuentaCita | null> {
  if (!/^C-\d{1,10}$/.test(numero)) return null;
  const r = (await qAcceso<{ total: number; cobrado: number; devuelto: number; deposito: number; abono: number; banco: number; persona: number; despues: boolean; cero: boolean; gratis: boolean; dep: number }>(de,
    `select x.total, x.cobrado, x.devuelto, x.deposito, x.deposito + x.tarjeta as abono, x.banco, x.cerrada and x.devuelto > x.dep_cobrado - x.deposito - x.banco as despues,
            case when x.cerrada then coalesce(cita_en_persona(x.id), 0) else greatest(0, x.total - x.deposito - x.tarjeta - x.retenido) end as persona,
            x.total = 0 and x.rubro in ('auto', 'hogar') and x.k not in ('cotiza', 'desde') and not x.abierto and not x.plan as cero, x.gratis, case when x.deposito > 0 then x.dep else 0 end as dep
       from (select o.id, o.status = 'done' as cerrada, coalesce(o.details->>'rubro', '') as rubro, coalesce(o.details->>'k', '') as k, o.details ? 'plan' as plan, coalesce(o.details->>'desde', '') = 'true' as abierto /* S-107 · «Se cotiza» en $0 no es una visita sin cargo */, coalesce(o.details->>'gratis' = 'true', false) as gratis, coalesce(o.deposit_cents, 0) as dep,
                    case when o.status <> 'done' and o.details->>'rubro' in ('auto', 'hogar') then f.total else o.total_cents end as total,
                    coalesce(cita_banco(o.id), 0) as banco,
                    cita_deposito(o.id) + case when o.status <> 'done' then coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.kind = 'deposit' and p.status = 'held' and coalesce(p.failure_code, '') <> all($3::text[])), 0)::int else 0 end as deposito,
                    coalesce(sum(p.amount_cents) filter (where p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as dep_cobrado,
                    coalesce(sum(p.amount_cents) filter (where p.kind <> 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as tarjeta,
                    coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.kind <> 'deposit' and p.status = 'held' and coalesce(p.failure_code, '') <> all($3::text[]) and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))), 0)::int as retenido,
                    coalesce(sum(p.amount_cents) filter (where p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as cobrado, coalesce(sum(p.refunded_cents) filter (where p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as devuelto
               from operations o cross join lateral cita_total_final(o.id) f left join payments p on p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra')
              where o.number = $1 and o.kind = 'appointment' and coalesce(o.details->>'rubro', '') in ('', 'auto', 'hogar') and (o.user_id = $2::uuid or o.business_id = $4)
              group by o.id, f.total) x`, [numero, "usuario" in de ? de.usuario : null, [...CAPTURA_TERMINAL], "negocio" in de ? de.negocio : null])).rows[0];
  if (!r) return null;
  const { cero, gratis, dep, ...q } = r;
  return { ...q, visita: cero ? { gratis, dep } : null };
}
