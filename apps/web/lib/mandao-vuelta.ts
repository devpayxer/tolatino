import "server-only";
import { db } from "./db";

/* 9w-12k2 · «Nadie lo tomó» con ida y vuelta: la ida ya se soltó, pero la vuelta (tramo 2, programado) sigue retenida hasta que el barrido la suelta (a los 2
   minutos: soltarVueltaSinIda). Mientras tanto el seguimiento no puede decir «No te cobramos: lo que se retuvo se soltó»: dice que se está soltando. Solo de lo
   de quien pide (su Mandao); pendiente o retenido cuentan como retenido. Lo lee la página del seguimiento y se lo pasa a vistaSeg. */
export async function vueltaRetenida(userId: string, numero: string): Promise<boolean> {
  if (!/^MD-\d{1,12}$/.test(numero)) return false;
  return (await db().query<{ x: boolean }>(
    `select exists (select 1 from operations o join shipments sh on sh.operation_id = o.id join delivery_legs l on l.operation_id = o.id and l.seq > 1
                      join leg_charges c on c.leg_id = l.id
                     where o.number = $1 and sh.requested_by = $2::uuid and sh.service = 'mandao' and c.status in ('pending', 'held')) as x`, [numero, userId])).rows[0]?.x === true;
}
