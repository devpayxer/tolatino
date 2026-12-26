import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { auditar, type Staff } from "./admin";
import { devolverTodo } from "./fiestas-devolver";
import { db, tx } from "./db";
import { dineroAlCancelar, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { recalcularFiltrosFiesta } from "./fiestas";
import { puedeTerminar } from "./fiestas-dia";
import { diasDe, pierdeDeposito, razonCancelar } from "./fiestas-politica";
import { avisarCliente, avisarNeg, leerFiesta, marcarTerminada } from "./fiestas-reservas";
import { vigilarCancelan } from "./fiestas-vigilar";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* FI-1a, P3 · Super Admin › Transacciones: el equipo cancela o cierra una fiesta.
   «falla»: el negocio falló; vuelve todo y le cuenta. «todo»: vuelve todo, sin culpa de nadie. «politica»: como si cancelara el cliente, con la política que aceptó. «cerrar»: ya se dio.
   Permiso tx:aprobar, en sus ciudades, nunca lo suyo ni lo de su negocio, con motivo, y la auditoría en la misma transacción. Con un caso abierto se decide el caso, en Colas. */
type Bi = { es: string; en: string };
export type QueEquipo = "falla" | "todo" | "politica" | "cerrar";
export const QUE_EQUIPO: readonly QueEquipo[] = ["falla", "todo", "politica", "cerrar"];
export type ResEq = { ok: true; dev: DevCancelar | null; pierde: boolean } | { ok: false; msg: Bi };
const no = (es: string, en: string): ResEq & { ok: false } => ({ ok: false, msg: { es, en } });
const NUM = /^F-\d{1,12}$/, NADA = ["Esa fiesta no existe o no es de tus ciudades.", "That party does not exist or is not in your cities."] as const;

export async function equipoFiesta(s: Staff, numero: string, que: QueEquipo, motivo: string): Promise<ResEq> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela ni cierra fiestas (es el permiso de dinero).", "Your role does not cancel or close parties (it's the money permission).");
  if (!NUM.test(numero) || !QUE_EQUIPO.includes(que)) return no(...NADA);
  const mot = motivo.replace(/[\u0000-\u001F\u007F]/g, " ").trim().replace(/\.+$/, "");
  if (mot.length < 4 || mot.length > 200) return no("Escribe el motivo, hasta 200 letras: lo leen los dos.", "Write the reason, up to 200 letters: both of them read it.");
  type Hecho = { id: string; biz: string; pay: string | null; pid: string | null; amount: number | null; refunded: number | null; pierde: boolean; queda: number };
  const r = await tx(async (c): Promise<(ResEq & { ok: false }) | Hecho> => {
    await ponerAcceso(c, { equipo: s.id });
    const W = "o.number = $1 and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))", V = [numero, s.cities];
    const o0 = await leerFiesta(c, W, V);
    if (!o0) return no(...NADA);
    if (await esSuPersona(c, s.id, o0.uid)) return no("Esa fiesta es de tu cuenta, o de una que se juntó con la tuya: la decide otra persona del equipo.", "That party belongs to your account, or one merged with yours: another team member decides it.");
    if (await esSuNegocio(c, s.id, o0.biz)) return no("Esa fiesta es de un negocio tuyo: la decide otra persona del equipo.", "That party belongs to a business of yours: another team member decides it.");
    await c.query(`select pg_advisory_xact_lock(hashtext('fiesta:' || $1 || ':' || $2))`, [o0.biz, o0.ymd]);
    const o = await leerFiesta(c, W, V, true);
    if (!o || o.ymd !== o0.ymd || !["pending", "change_proposed", "confirmed"].includes(o.status)) return no("Esta fiesta ya cambió. Actualiza la pantalla.", "This party already changed. Refresh the screen.");
    if ((await c.query(`select 1 from help_requests where operation_id = $1::bigint and status <> 'resolved'`, [o.id])).rowCount) return no("Esta fiesta tiene un caso abierto: decídelo en Colas › Ayuda.", "This party has an open case: decide it in Queues › Help.");
    if (que === "falla" && o.status !== "confirmed") return no("El negocio todavía no la había confirmado: no se le cuenta. Cancélala sin culpa de nadie.", "The business had not confirmed it yet: it does not count against it. Cancel it as nobody’s fault.");
    const queda = o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, (o.amount ?? 0) - (o.refunded ?? 0)) : 0, usd = `$${(queda / 100).toFixed(2)}`; /* dinero fijo: super admin */
    const nota = (es: string, en: string) => c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, 'system', $3, $4::jsonb)`, [o.id, que === "cerrar" ? "done" : "cancelled", s.id, JSON.stringify({ es, en })]);
    if (que === "cerrar") {
      if (o.status !== "confirmed" || !(await puedeTerminar(c, o.id))) return no("Todavía no se puede cerrar: la fiesta no ha terminado o hay algo pendiente de ese día.", "It can’t be closed yet: the party is not over or something from that day is still pending.");
      await marcarTerminada(c, o.id);
      await nota("El equipo de To'Latino la cerró", "The To'Latino team closed it");
      await auditar(c, { actor: s.id, action: "fiestas.cerrar", targetKind: "operation", targetId: o.id, city: o.city, before: { estado: "confirmada" }, after: { fiesta: numero, estado: "terminada" }, reason: mot });
      return { ...o, pierde: false, queda };
    }
    const antes = o.status === "confirmed" ? "confirmada" : "por confirmar";
    const terms = o.det.terms as Parameters<typeof diasDe>[0], razon = razonCancelar({ status: o.status, pasada: o.past, diasFaltan: o.days_to, minConfirmada: o.conf_min, terms });
    const pierde = que === "politica" && queda > 0 && (razon === "empezo" ? diasDe(terms) > 0 : pierdeDeposito(razon));
    await c.query(`update operations set status = 'cancelled', cancelled_by = 'admin', cancelled_at = now(), cancel_reason = $2, details = (details - 'datosFuera') || $3::jsonb, updated_at = now() where id = $1::bigint`,
      [o.id, que === "falla" ? "negocio" : "equipo", JSON.stringify({ perdio: pierde, motivoEq: mot })]);
    await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [o.id]);
    await c.query(`update party_days set removed_at = now() where operation_id = $1::bigint and removed_at is null`, [o.id]);
    await nota("El equipo de To'Latino la canceló", "The To'Latino team cancelled it");
    if (que === "falla") await vigilarCancelan(c, o.biz, o.id);
    await auditar(c, { actor: s.id, action: "fiestas.cancelar", targetKind: "operation", targetId: o.id, city: o.city, before: { estado: antes }, after: { fiesta: numero, como: que, deposito: pierde ? `${usd} se queda con el negocio` : queda ? `${usd} vuelve al cliente` : "nada cobrado" }, reason: mot });
    return { ...o, pierde, queda };
  });
  if ("ok" in r) return r;
  if (que === "cerrar") { await avisarCliente(numero, "fiesta_done"); return { ok: true, dev: null, pierde: false }; }
  // El dinero, después de guardar y con la llave de siempre. Si el proceso muere aquí, lo termina barrerDia.
  const d = r.pierde ? null : await devolverTodo({ id: r.id, pay: r.pay, pid: r.pid, amount: r.amount, refunded: r.refunded }, { actorId: s.id, motivo: que === "falla" ? "El negocio falló: la canceló el equipo" : "La canceló el equipo de To'Latino", idem: que === "falla" ? `fbx-${numero}` : `fcx-${numero}`, por: que === "falla" ? "business" : "policy" });
  const usd = `$${(r.queda / 100).toLocaleString("en-US")}`;
  await avisarCliente(numero, "fiesta_eq_cx", { dinero: d ? dineroAlCancelar(d) : { es: `El depósito de ${usd} se queda con el negocio, por su política.`, en: `The business keeps the ${usd} deposit, under its policy.` } });
  await avisarNeg(numero, "biz_fiesta_eq_cx", { dinero: soloCobros(d ? dineroAlNegocio(d) : { es: ` El depósito de ${usd} se queda contigo.`, en: ` You keep the ${usd} deposit.` }) });
  await recalcularFiltrosFiesta(db(), r.biz);
  return { ok: true, dev: d, pierde: r.pierde };
}
