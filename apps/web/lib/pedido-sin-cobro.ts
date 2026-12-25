import "server-only";
import { qAcceso } from "./acceso-db";
import { NO_ENTREGUES, SIN_CONFIRMAR } from "./cobro-dicho";
import { db } from "./db";
import { pagoDicho } from "./deposito-comun";
import { usd } from "./dinero-comun";

/* 25 dic (dinero) · Un pedido aceptado cuya tarjeta ya no se deja cobrar sigue en pie, y lo saben los dos: quien pidió (no se le cobró nada) y el negocio (que se ponga de acuerdo o lo
   cancele). Antes solo lo sabía el equipo de dinero. Lo que se dice sale de la base (pagoDicho), nunca de lo que contestó una llamada suelta: otro pudo cobrarlo a la vez.
   Un encargo tiene los suyos (encargos-ciclo › terminarAceptar) y no pasa por aquí. Cada aviso va con su llave (notif_once) y, cuando les quedó a los dos, se anota ord_sin_cobro_dicho:<operación>;
   si algo falló, barrerSinCobro lo vuelve a mandar solo a quien le falta. Prueba: pruebas/e2e/pedido-cobro-dicho.cjs. */
const DICHO = "ord_sin_cobro_dicho:";
export async function decirSinCobro(opId: string): Promise<boolean> {
  try {
    const o = (await qAcceso<{ num: string; st: string; camino: boolean; uid: string; biz: string; negocio: string; pago: string; codigo: string | null; monto: number }>({ sistema: "cobros" },
      `select o.number as num, o.status as st, coalesce(o.stage, '') = 'on_the_way' as camino, o.user_id::text as uid, b.id as biz, b.name as negocio, p.status as pago, p.failure_code as codigo, p.amount_cents as monto
         from operations o join businesses b on b.id = o.business_id join payments p on p.operation_id = o.id and p.kind = 'full'
        where o.id = $1::bigint and o.kind = 'order' and not exists (select 1 from operation_encargos e where e.operation_id = o.id) order by p.id desc limit 1`, [opId])).rows[0];
    if (!o || pagoDicho(o.st, o.pago, o.codigo) !== "failed") return true;
    const A = await import("./avisos"), v = { num: o.num, negocio: o.negocio, monto: usd(o.monto) }, ref: [string, string] = ["order", o.num];
    const cliente = await A.avisar(o.uid, "ord_sin_cobro", { ...v, sigue: o.st === "done" ? "" : { es: "El pedido sigue en pie. ", en: "The order still stands. " } }, { href: `/pedido/${o.num}`, ref, unaVez: `ord_sin_cobro:${opId}` });
    const sigue = o.st === "done" ? { es: "Ya se entregó: ponte de acuerdo con el cliente para cobrarle.", en: "It was already delivered: work out payment with the customer." }
      : o.camino ? { es: "Va en camino: ponte de acuerdo con el cliente para cobrarle.", en: "It is on its way: work out payment with the customer." }
      : { es: "Sigue en pie: ponte de acuerdo con el cliente para cobrarle, o cancélalo.", en: "It still stands: work out payment with the customer, or cancel it." };
    const negocio = await A.avisarNegocio(o.biz, "biz_ord_sin_cobro", { num: o.num, dice: { es: `la tarjeta no se dejó cobrar (${v.monto}). ${sigue.es}`, en: `the card could not be charged (${v.monto}). ${sigue.en}`, sin: o.st === "confirmed" && !o.camino ? NO_ENTREGUES : SIN_CONFIRMAR } }, { href: `/panel/${o.biz}/hoy?det=ped:${o.num}`, ref, unaVez: `biz_ord_sin_cobro:${opId}` });
    if (cliente === false || !negocio) return false;
    await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [DICHO + opId]);
    return true;
  } catch (e) { console.error(`[sin cobro] operación ${opId}: no se pudo avisar (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; }
}
/* El barrido (lib/barrido.ts): los de los últimos dos días a los que les falta un aviso. */
export async function barrerSinCobro(): Promise<number> {
  const { CAPTURA_TERMINAL } = await import("./deposito-comun");
  const L = (await qAcceso<{ op: string }>({ sistema: "cobros" },
    `select o.id::text as op from payments p join operations o on o.id = p.operation_id
      where p.status in ('held', 'released') and p.kind = 'full' and p.failure_code = any($1::text[]) and p.updated_at > now() - interval '2 days' and o.kind = 'order' and o.status in ('confirmed', 'done')
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id) and not exists (select 1 from notif_once n where n.key = $2 || o.id::text)
      order by p.updated_at, p.id limit 50`, [[...CAPTURA_TERMINAL], DICHO])).rows;
  let n = 0;
  for (const x of L) if (await decirSinCobro(x.op)) n++;
  return n;
}
