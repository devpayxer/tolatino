import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { candadoRetencion, noSeSabe, soltarSuelta, type Retenida } from "./cobros";
import { db } from "./db";
import { cerrarAlertaSola } from "./dinero-alertas";

/* 25 dic (dinero) · UNA sola forma de guardar algo con dinero retenido, para todos los motores. La retención se hace dentro de la transacción y puede quedar suelta de tres maneras:
     · no se llegó a pedir el commit: se vuelve al savepoint, se suelta con el candado todavía puesto (el doble toque que espera ese candado retiene de nuevo) y después se deshace;
     · se pidió el commit y falló su respuesta: no se adivina. Se le pregunta a la base cómo acabó esa transacción (pg_xact_status), también si el commit entró tarde: si no quedó, se suelta;
       si quedó, no se toca; si no hay forma de saberlo, no se suelta y queda la alerta;
     · la pasarela no contesta al soltar: soltarSuelta gasta la llave y deja su alerta, y esta se cierra sola cuando ya no hace falta.
   Uso con begin/commit a mano: tomar() justo después de retener, deshacer() en cada salida con «no», guardar() en vez del commit y fallo() en el catch. Con tx: txConRetencion.
   Prueba: pruebas/e2e/pedido-cobro-dicho.cjs. Guardián: pedidoCobroDicho. */
export type Guardia = { tomar(r: Retenida): Promise<void>; deshacer(): Promise<void>; guardar(): Promise<void>; fallo(): Promise<void> };

const ESPERAS = [0, 200, 400, 800, 1600, 2000, 2000]; // unos 7 s: un commit que entra tarde
type Fin = "guardada" | "no" | "no_se_sabe";
async function comoAcabo(xid: string): Promise<Fin> {
  for (const ms of ESPERAS) {
    if (ms) await new Promise((r) => setTimeout(r, ms));
    try {
      const st = (await db().query<{ st: string | null }>(`select pg_xact_status($1::text::xid8) as st`, [xid])).rows[0]?.st;
      if (st === "committed") return "guardada";
      if (st === "aborted") return "no";
    } catch (e) { console.error(`[guardia] no se pudo preguntar cómo acabó la transacción ${xid}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); }
  }
  return "no_se_sabe";
}
const GUARDADA = { es: "Esa retención ya es de una operación guardada: no hay que soltarla.", en: "That hold now belongs to a saved operation: it must not be released." };
const SOLTADA = { es: "Se soltó: no queda nada retenido.", en: "It was released: nothing is held." };
const cierra = (pi: string, nota: { es: string; en: string }) => cerrarAlertaSola("hold_stuck", `suelta:${pi}`, nota).catch((e) => { console.error(`[guardia] ${pi}: su alerta no se cerró: ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; });
// Lo que no se guardó no existe: se suelta aunque la base no conteste.
async function suelta(L: Retenida[]): Promise<void> {
  for (const r of L) if ((await soltarSuelta(r.pi, { ...r, sinGuardar: true })).e === "liberada") await cierra(r.pi, SOLTADA);
}

export function guardia(c: PoolClient): Guardia {
  let L: Retenida[] = [], xid: string | null = null, pedido = false;
  return {
    async tomar(r) {
      L.push(r); // primero se anota: si el savepoint falla, se suelta igual
      if (L.length === 1) await c.query("savepoint guardia_retencion");
    },
    async deshacer() {
      if (L.length) {
        await c.query("rollback to savepoint guardia_retencion").catch(() => undefined);
        const mias = L; L = [];
        await suelta(mias);
      }
      await c.query("rollback").catch(() => undefined);
    },
    async guardar() {
      // El doble toque comparte la retención: si el otro envío ya gastó su llave para soltarla, esta operación no se guarda con ella (quien toque de nuevo retiene otra).
      for (const r of L) {
        await c.query("select pg_advisory_xact_lock(hashtext($1))", [candadoRetencion(r.pi)]);
        if ((await c.query(`select 1 from payment_actions where pi = $1::text and status = 'soltada'`, [r.pi])).rowCount) throw new Error(`la retención ${r.pi} se está soltando: no se guarda con ella`);
      }
      if (L.length) xid = (await c.query<{ x: string }>("select pg_current_xact_id()::text as x")).rows[0]!.x;
      pedido = true;
      await c.query("commit");
      const mias = L; L = [];
      for (const r of mias) await cierra(r.pi, GUARDADA);
    },
    async fallo() {
      if (!pedido) return this.deshacer();
      await c.query("rollback").catch(() => undefined);
      const mias = L; L = [];
      if (!mias.length || !xid) return;
      const fin = await comoAcabo(xid);
      if (fin === "no") return suelta(mias);
      for (const r of mias) if (fin === "guardada") await cierra(r.pi, GUARDADA); else await noSeSabe(r.pi, r);
    },
  };
}

/* Como tx(), para lo que retiene dentro: si fn tira, o devuelve { ok: false } con algo ya retenido, nada se guarda y la retención se suelta antes de dejar los candados. Sin nada retenido,
   igual que tx(). La acción que quiera guardar algo además del «no» lo hace aparte. */
export async function txConRetencion<T>(fn: (c: PoolClient, g: Pick<Guardia, "tomar">) => Promise<T>): Promise<T> {
  const c = await db().connect(), g = guardia(c);
  let tomo = false;
  try {
    await c.query("begin");
    const r = await fn(c, { tomar: (x) => { tomo = true; return g.tomar(x); } });
    if (tomo && r && typeof r === "object" && (r as { ok?: unknown }).ok === false) await g.deshacer(); else await g.guardar();
    return r;
  } catch (e) { await g.fallo(); throw e; } finally { c.release(); }
}

/* El barrido (lib/barrido.ts): una alerta «suéltala» cuya retención ya es de una operación guardada y viva se cierra sola: seguirla dejaría esa operación sin cobrar. Solo la que se anotó
   después de la alerta (o a la vez: el commit que entró tarde); la de una operación que se quiere soltar (failure_code liberar:) no es esto. */
export async function cerrarSueltasGuardadas(): Promise<number> {
  const L = (await qAcceso<{ pi: string }>({ sistema: "cobros" }, `select p.stripe_payment_intent as pi from money_alerts a join payments p on p.stripe_payment_intent = substr(a.subject_id, 8) join operations o on o.id = p.operation_id
     where a.kind = 'hold_stuck' and a.subject_id like 'suelta:%' and a.at > now() - interval '10 days' and p.kind in ('full', 'deposit') and p.status in ('held', 'captured') and p.held_at > a.at - interval '2 minutes'
       and coalesce(p.failure_code, '') not like 'liberar:%' and o.status in ('pending', 'change_proposed', 'confirmed', 'done')
       and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano') limit 50`)).rows;
  let n = 0;
  for (const x of L) if (await cierra(x.pi, GUARDADA)) n++;
  return n;
}
