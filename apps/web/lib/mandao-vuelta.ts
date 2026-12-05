import "server-only";
import { db } from "./db";

/* 9w-12k2 · «Nadie lo tomó» con ida y vuelta: la ida ya se soltó, pero la vuelta (tramo 2, programado) sigue retenida hasta que el barrido la suelta (a los 2
   minutos: soltarVueltaSinIda). Mientras tanto el seguimiento no puede decir «No te cobramos: lo que se retuvo se soltó». Solo de lo de quien pide (su Mandao).
   «soltando»: lo que el barrido SÍ va a soltar (sus mismas condiciones: cobro del tramo, retenido o pendiente con pago, sin marca o con la marca de reintento).
   «trabada» (revisión Opus de 9w-12k2): lo que el barrido ya no suelta (soltar:dejada, o pendiente sin pago): la alerta de dinero existe y el seguimiento dice
   que el equipo lo revisa, no «en unos minutos queda libre» para siempre. Lo lee la página del seguimiento y se lo pasa a vistaSeg. */
export async function vueltaRetenida(userId: string, numero: string): Promise<"soltando" | "trabada" | null> {
  if (!/^MD-\d{1,12}$/.test(numero)) return null;
  const r = (await db().query<{ suelta: boolean; trabada: boolean }>(
    `select coalesce(bool_or((c.status = 'held' or (c.status = 'pending' and c.pi is not null)) and (c.failure_code is null or c.failure_code = 'soltar:0')), false) as suelta,
            coalesce(bool_or(c.failure_code = 'soltar:dejada' or (c.status = 'pending' and c.pi is null)), false) as trabada
       from operations o join shipments sh on sh.operation_id = o.id join delivery_legs l on l.operation_id = o.id and l.seq > 1
       join leg_charges c on c.leg_id = l.id and c.kind = 'leg' and not c.after_delivery
      where o.number = $1 and sh.requested_by = $2::uuid and sh.service = 'mandao' and c.status in ('pending', 'held')`, [numero, userId])).rows[0];
  return r?.trabada ? "trabada" : r?.suelta ? "soltando" : null;
}
