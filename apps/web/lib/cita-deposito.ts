import "server-only";
import { soloCobros } from "./aviso-dinero";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { depositoCobrado, pagoDicho } from "./deposito-comun";
import { usd } from "./dinero-comun";

/* 24 dic (dinero) · Lo que se le dice a cada quien del depósito de una cita que se confirmó. La cita sigue confirmada pase lo que pase con el cobro.
   Quien confirma (el negocio, o la cita que se confirma sola) deja la marca details.depPorDecir en la MISMA transacción: 'nuevo'. Después de intentar el cobro llama a decirDeposito, que mira el
   cobro en la base (nunca lo que contestó una llamada suelta: otro pudo cobrarlo a la vez) y dice una de tres cosas:
     · se cobró → «confirmada, depósito cobrado» y se quita la marca;
     · no se sabe o se va a reintentar → «confirmada», sin decir cobrado, y la marca queda en 'espera';
     · ya no se puede cobrar → a la persona, que no se le cobró nada y paga el total con el negocio; al negocio, que la cita quedó sin depósito. Y se quita la marca.
   Aceptar la otra hora también confirma: la base deja la marca 'espera' (0795) y se dice al momento (si no se pudo, el barrido), sin repetirle a la persona que su cita está confirmada (la acaba de aceptar).
   barrerDepositos vuelve a mirar las que esperan: cuando el reintento cobra (o ya no puede), se dice una sola vez. Cada aviso va con su llave (notif_once) y la marca se quita después de mandarlo:
   si el proceso se corta entre las dos cosas, el siguiente barrido no lo repite. Las citas de antes no tienen marca: nadie recibe un aviso atrasado. Prueba: pruebas/e2e/deposito-y-llave.cjs. */
type Fila = { id: string; st: string; marca: string | null; dep: number; pago: string | null; monto: number | null; codigo: string | null };
export type EstadoDeposito = "cobrado" | "despues" | "nunca" | "sin" | "no_aplica";
export function estadoDeposito(o: Pick<Fila, "st" | "pago" | "codigo">): EstadoDeposito {
  if (o.st !== "confirmed" && o.st !== "done") return "no_aplica";
  const p = pagoDicho(o.st, o.pago, o.codigo);
  return !p ? "sin" : depositoCobrado(p) ? "cobrado" : p === "held" ? "despues" : "nunca";
}
const leer = async (numero: string): Promise<Fila | null> => (await qAcceso<Fila>({ sistema: "cobros" },
  `select o.id::text, o.status as st, o.details->>'depPorDecir' as marca, o.deposit_cents as dep, p.status as pago, p.amount_cents as monto, p.failure_code as codigo
     from operations o left join payments p on p.operation_id = o.id and p.kind = 'deposit' where o.number = $1 and o.kind = 'appointment' order by p.id desc nulls last limit 1`, [numero])).rows[0] ?? null;
/* La marca se quita (o pasa a 'espera') solo si a la persona ya le quedó el aviso con esa llave; si no quedó, sigue y el barrido lo manda. */
const anotar = (id: string, llave: string, marca: "espera" | null) => db().query(
  `update operations set details = case when $3::text is null then details - 'depPorDecir' else details || jsonb_build_object('depPorDecir', $3::text) end
    where id = $1::bigint and details ? 'depPorDecir' and exists (select 1 from notif_once where key = left($2::text || ':' || user_id::text, 200))`, [id, llave, marca]);
/* Lo que ya no se cobró se quita solo cuando le quedó a cada quien: a la persona ($3, si se le dice) y a cada dueño del negocio, salvo que haya apagado los avisos de sus citas. */
const anotarNunca = (id: string, llave: string, persona: boolean) => db().query(
  `update operations o set details = o.details - 'depPorDecir'
    where o.id = $1::bigint and o.details ? 'depPorDecir' and (not $3::boolean or exists (select 1 from notif_once where key = left($2::text || ':' || o.user_id::text, 200)))
      and (exists (select 1 from business_notif_prefs p where p.business_id = o.business_id and p.pref = 'citas' and p.off)
        or not exists (select 1 from business_members m where m.business_id = o.business_id and m.status = 'active' and m.kind = 'owner'
                          and not exists (select 1 from notif_once n where n.key = left($2::text || ':' || m.user_id::text, 200))))`, [id, llave, persona]);
const quitar = (id: string) => db().query(`update operations set details = details - 'depPorDecir' where id = $1::bigint and details ? 'depPorDecir'`, [id]);

export async function decirDeposito(numero: string): Promise<void> {
  const o = await leer(numero);
  if (!o?.marca) return;
  // `cerrada`: ya se atendió o se marcó «No llegó»; nada dice «confirmada» ni qué pagar al llegar.
  const e = estadoDeposito(o), cerrada = o.st === "done", nuevo = o.marca === "nuevo" && !cerrada, ok = `cita_ok:${o.id}`, dep = `cita_dep:${o.id}`;
  // Se canceló o cambió mientras tanto: su salida ya dice qué pasó con el dinero.
  if (e === "no_aplica") { await db().query(`update operations set details = details - 'depPorDecir' where id = $1::bigint and details ? 'depPorDecir' and status not in ('confirmed', 'done', 'pending', 'change_proposed')`, [o.id]); return; }
  const { AVISOS } = await import("./citas-flujo");
  if (e === "despues" || e === "sin") {
    if (nuevo) { await AVISOS.cliente(numero, "cita_ok", {}, { unaVez: ok }); await anotar(o.id, ok, e === "sin" ? null : "espera"); }
    else if (cerrada && e === "sin") await quitar(o.id);
    return;
  }
  const monto = usd(e === "cobrado" ? o.monto ?? o.dep : o.dep);
  if (e === "cobrado") { await AVISOS.cliente(numero, nuevo ? "cita_ok_dep" : "cita_dep_cobrado", { dep: monto }, { unaVez: dep }); await anotar(o.id, dep, null); return; }
  // Con la cita ya cerrada, la persona lo ve en su cita (nada se le cobró ni tiene que hacer); al negocio sí se le dice, porque contaba con ese dinero.
  if (!cerrada) await AVISOS.cliente(numero, "cita_dep_no", { dep: monto }, { unaVez: dep });
  await AVISOS.negocio(numero, "biz_cita_dep_no", { dep: soloCobros(monto, { es: "la cita", en: "booking" }), sigue: cerrada ? { es: "La cita ya está cerrada y ese dinero no te va a llegar.", en: "The booking is already closed and that money won’t reach you.", sin: { es: "La cita ya está cerrada.", en: "The booking is already closed." } }
    : { es: "La cita sigue confirmada: cobra el total cuando lo atiendas.", en: "The booking is still confirmed: collect the full amount at the appointment." } }, { unaVez: dep });
  await anotarNunca(o.id, dep, !cerrada);
}

/* Las que se quedaron por decir: minutos después de confirmar (quien confirmó tiene su turno primero), hasta 30 días. */
export async function barrerDepositos(): Promise<void> {
  const L = (await db().query<{ n: string }>(
    `select number as n from operations where details ? 'depPorDecir' and kind = 'appointment' and status not in ('pending', 'change_proposed')
        and coalesce(confirmed_at, updated_at) between now() - interval '30 days' and now() - interval '2 minutes' order by coalesce(confirmed_at, updated_at) limit 100`)).rows;
  const B = new (await import("./barrido-uno")).Fallos("citas.depositos");
  await B.cada(L, (x) => x.n, (x) => decirDeposito(x.n));
  B.fin();
}
