import "server-only";
import { qAcceso } from "./acceso-db";
import { NO_ENTREGUES, retencionMuerta, SIN_CONFIRMAR } from "./cobro-dicho";
import { db } from "./db";
import { CAPTURA_TERMINAL, pagoDicho } from "./deposito-comun";
import { usd } from "./dinero-comun";

/* 25 dic (dinero) · Un pedido aceptado cuya tarjeta ya no se deja cobrar sigue en pie, y lo saben los dos: quien pidió (no se le cobró nada) y el negocio (que se ponga de acuerdo o lo
   cancele). Antes solo lo sabía el equipo de dinero. Lo que se dice sale de la base (pagoDicho), nunca de lo que contestó una llamada suelta: otro pudo cobrarlo a la vez.
   Un encargo tiene los suyos (encargos-ciclo › terminarAceptar) y no pasa por aquí. Cada aviso va con su llave (notif_once, una por retención: si la otra tarjeta tampoco se deja, se dice de nuevo) y, cuando les quedó a los dos, se anota ord_sin_cobro_dicho:<operación>:<retención>;
   si algo falló, barrerSinCobro lo vuelve a mandar solo a quien le falta. Prueba: pruebas/e2e/pedido-cobro-dicho.cjs. */
const DICHO = "ord_sin_cobro_dicho:";
export async function decirSinCobro(opId: string): Promise<boolean> {
  try {
    const o = (await qAcceso<{ num: string; st: string; camino: boolean; uid: string; biz: string; negocio: string; pago: string; pi: string; codigo: string | null; monto: number }>({ sistema: "cobros" },
      `select o.number as num, o.status as st, coalesce(o.stage, '') = 'on_the_way' as camino, o.user_id::text as uid, b.id as biz, b.name as negocio, p.status as pago, p.stripe_payment_intent as pi, p.failure_code as codigo, p.amount_cents as monto
         from operations o join businesses b on b.id = o.business_id join payments p on p.operation_id = o.id and p.kind = 'full'
        where o.id = $1::bigint and o.kind = 'order' and not exists (select 1 from operation_encargos e where e.operation_id = o.id) order by p.id desc limit 1`, [opId])).rows[0];
    if (!o || pagoDicho(o.st, o.pago, o.codigo) !== "failed") return true;
    const A = await import("./avisos"), v = { num: o.num, negocio: o.negocio, monto: usd(o.monto) }, ref: [string, string] = ["order", o.num];
    const cliente = await A.avisar(o.uid, "ord_sin_cobro", { ...v, sigue: o.st === "done" ? { es: `Ponte de acuerdo con ${o.negocio} para el pago.`, en: `Work out payment with ${o.negocio}.` }
      : o.camino ? { es: "Ya va en camino: págalo con otra tarjeta desde tu pedido.", en: "It is on its way: pay with another card from your order." }
      : { es: "Para que te lo entreguen, elige otra tarjeta en tu pedido.", en: "To get it, choose another card in your order." } }, { href: `/pedido/${o.num}`, ref, unaVez: `ord_sin_cobro:${opId}:${o.pi}` });
    const sigue = o.st === "done" ? { es: "Ya se entregó: ponte de acuerdo con el cliente para cobrarle.", en: "It was already delivered: work out payment with the customer." }
      : o.camino ? { es: "Va en camino: le pedimos otra tarjeta al cliente.", en: "It is on its way: we asked the customer for another card." }
      : { es: "No lo entregues todavía: le pedimos otra tarjeta al cliente. Si no la pone, cancélalo.", en: "Do not hand it over yet: we asked the customer for another card. If they do not add one, cancel it." };
    const negocio = await A.avisarNegocio(o.biz, "biz_ord_sin_cobro", { num: o.num, dice: { es: `la tarjeta no se dejó cobrar (${v.monto}). ${sigue.es}`, en: `the card could not be charged (${v.monto}). ${sigue.en}`, sin: o.st === "confirmed" && !o.camino ? NO_ENTREGUES : SIN_CONFIRMAR } }, { href: `/panel/${o.biz}/hoy?det=ped:${o.num}`, ref, unaVez: `biz_ord_sin_cobro:${opId}:${o.pi}` });
    if (cliente === false || !negocio) return false;
    await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${DICHO}${opId}:${o.pi}`]);
    return true;
  } catch (e) { console.error(`[sin cobro] operación ${opId}: no se pudo avisar (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; }
}
/* El barrido (lib/barrido.ts): los de los últimos dos días a los que les falta un aviso. */
export async function barrerSinCobro(): Promise<number> {
  const L = (await qAcceso<{ op: string }>({ sistema: "cobros" },
    `select o.id::text as op from payments p join operations o on o.id = p.operation_id
      where p.status in ('held', 'released') and p.kind = 'full' and p.failure_code = any($1::text[]) and p.updated_at > now() - interval '2 days' and o.kind = 'order' and o.status in ('confirmed', 'done')
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id) and not exists (select 1 from notif_once n where n.key = $2 || o.id::text || ':' || p.stripe_payment_intent)
      order by p.updated_at, p.id limit 50`, [[...CAPTURA_TERMINAL], DICHO])).rows;
  let n = 0;
  for (const x of L) if (await decirSinCobro(x.op)) n++;
  return n;
}

/* Las puertas por donde sale un pedido de comida pagado con tarjeta: el restaurante lo marca en camino o entregado, el repartidor lo recoge, se le pide a DoorDash. Con un «no» claro del
   banco no sale (null = puede); si solo no contesta, sí: el barrido lo cobra. Lo que ya va en camino se termina, y lo que un Dasher ya recogió es un hecho: solo se avisa. Se pregunta
   antes de tomar los candados. Un encargo tiene las suyas (encargo-salida.ts), el mercado y el apartado también (cobro-dicho › retencionMuerta).
   Prueba: pedido-cobro-dicho.cjs (O). */
type Quien = { op: string } | { negocio: string; numero: string } | { repartidor: string; numero: string };
export async function noSaleSinCobro(q: Quien): Promise<{ es: string; en: string } | null> {
  const rep = "repartidor" in q;
  const o = (await qAcceso<{ id: string; suelto: boolean }>({ sistema: "cobros" },
    `select o.id::text, p.status = 'released' as suelto from operations o join payments p on p.operation_id = o.id and p.kind = 'full'
      where ${"op" in q ? "o.id = $1::bigint" : rep ? "o.number = $1 and exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.user_id::text = $3 and d.status = 'active')" : "o.number = $1 and o.business_id = $3"}
        and o.kind = 'order' and o.status = 'confirmed' and o.pay_mode = 'app' and coalesce(o.stage, '') <> 'on_the_way' and (p.status = 'held' or p.status = 'released' and p.failure_code = any($2::text[]))
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id) order by p.id desc limit 1`, "op" in q ? [q.op, [...CAPTURA_TERMINAL]] : [q.numero, [...CAPTURA_TERMINAL], rep ? q.repartidor : q.negocio])).rows[0];
  if (!o || !(o.suelto || (await retencionMuerta(o.id)).muerta)) return null;
  return rep ? { es: "El negocio todavía no puede entregarte este pedido: falta confirmar el pago. Pregúntale.", en: "The business cannot hand you this order yet: the payment is not confirmed. Ask them." }
    : { es: "El pago no está confirmado: no lo entregues ni lo envíes todavía. Ya le pedimos otra tarjeta al cliente; si no la pone, cancélalo.", en: "The payment is not confirmed: do not hand it over or send it yet. We already asked the client for another card; if they do not add one, cancel it." };
}
