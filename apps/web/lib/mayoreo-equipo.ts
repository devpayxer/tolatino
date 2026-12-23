import "server-only";
import { db } from "./db";
import { auditar, type Staff } from "./admin";
import { avisar, avisarNegocio } from "./avisos";
import { contar, dineroAlCancelar, dineroAlCancelarVarios, sinDevoluciones } from "./devolucion-cancelar";
import { cancelarEncargoNegocio } from "./encargos";
import { errorMayoreo } from "./mayoreo";
import { leerMotivoCxEq, motivoCxNegTexto } from "./pedido-cancelar-comun";
import type { ResCxNeg } from "./pedido-cancelar";
import { esSuNegocio, esSuPersona } from "./su-persona";

/* P-3 · El equipo de To'Latino cancela un pedido al por mayor ya aceptado (Transacciones › Cancelar pedido). La misma puerta que Comida y Mercados (pedido-cancelar › puedeEquipo): el
   permiso de dinero (tx:aprobar), la ciudad de su rol, nunca lo suyo ni lo de su negocio, el motivo y la auditoría en la misma transacción. Sirve con el mayorista suspendido o que
   se fue, y con una entrega que salió y no se pudo hacer: el pedido todavía no está entregado. El dinero y las cajas los mueve el motor de los encargos (cancelarEncargoNegocio, llave
   ccx-<op>): vuelve todo, una vez, lo cancele quien lo cancele. No cuenta en la tasa de cancelaciones del negocio. Guardián mayoreoPrecioDeLaBase. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export const esPedidoMayoreo = async (numero: string) => /^(?:M-)?\d{1,12}$/.test(numero) && !!(await db().query(`select 1 from operations where number = $1 and mayoreo`, [numero])).rowCount;
export async function cancelarMayoreoEquipo(s: Staff, x: { numero: string; motivo: unknown; texto?: unknown }): Promise<ResCxNeg> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela pedidos aceptados (es el permiso de dinero).", "Your role does not cancel accepted orders (it's the money permission).");
  const o = (await db().query<{ id: string; status: string; stage: string | null; ciudad: string; uid: string; bid: string; negocio: string }>(
    `select o.id::text, o.status, o.stage, o.city_id as ciudad, o.user_id::text as uid, o.business_id as bid, b.name as negocio from operations o join businesses b on b.id = o.business_id
      where o.number = $1 and o.mayoreo and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [x.numero, s.ciudadesRol])).rows[0];
  if (!o) return no("Ese pedido no existe o no es de tus ciudades.", "That order does not exist or is not in your cities.");
  if (await esSuPersona(db(), s.id, o.uid)) return no("Ese pedido es de tu cuenta, o de una que se juntó con la tuya: lo cancela otra persona del equipo.", "That order belongs to your account, or one merged with yours: another team member cancels it.");
  if (await esSuNegocio(db(), s.id, o.bid)) return no("Ese pedido es de un negocio tuyo: lo cancela otra persona del equipo.", "That order belongs to a business of yours: another team member cancels it.");
  const mo = leerMotivoCxEq(x.motivo, x.texto);
  if (!mo.ok) return { ok: false, msg: mo.msg };
  if (o.status === "pending") return no("El negocio todavía no acepta este pedido: si no contesta, vence solo.", "The business has not accepted this order yet: if it does not answer, it expires on its own.");
  if (o.status === "done") return no("Este pedido ya se entregó: ya no se cancela. Si hubo un problema, devuelve el dinero desde Transacciones.", "This order was already delivered: it can no longer be cancelled. If there was a problem, refund from Transactions.");
  const m = motivoCxNegTexto(mo.m, mo.t);
  let r: Awaited<ReturnType<typeof cancelarEncargoNegocio>>;
  try {
    r = await cancelarEncargoNegocio({ negocio: o.bid, numero: x.numero, actorId: s.id, motivo: m.es, equipo: { m: mo.m, t: mo.t, nota: { es: `Cancelado por el equipo de To'Latino: ${m.es}`, en: `Cancelled by the To'Latino team: ${m.en}` } },
      alGuardar: (c) => auditar(c, { actor: s.id, action: "pedido.cancelar_equipo", targetKind: "operation", targetId: o.id, city: o.ciudad, before: { pedido: x.numero, estado: o.stage ?? "accepted" },
        after: { pedido: x.numero, estado: "cancelado", motivo: mo.m, texto: mo.t, mayoreo: true }, reason: m.es }) });
  } catch (e) { const t: Bi | null = errorMayoreo(e); if (t) return { ok: false, msg: t }; throw e; }
  if (!r.ok) return r;
  // Los avisos llevan el motivo de la lista; lo escrito a mano queda en su pedido. Una vez cada uno, también si el segundo toque termina lo que faltaba.
  const din = dineroAlCancelar(r.devolucion), dinNeg = dineroAlCancelarVarios([r.devolucion], "negocio"), motivo = motivoCxNegTexto(mo.m, null), ref: [string, string] = ["order", x.numero];
  await avisar(o.uid, "cx_equipo", { negocio: o.negocio, num: x.numero, motivo, dinero: { es: ` ${din.es}`, en: ` ${din.en}` } }, { href: `/mercado/${x.numero}`, ref, unaVez: `cx_equipo:${o.id}` }).catch(() => undefined);
  await avisarNegocio(o.bid, "biz_cx_equipo", { num: x.numero, motivo, dinero: dinNeg }, { href: `/panel/${o.bid}/hoy?det=merc:${x.numero}`, ref, unaVez: `biz_cx_equipo:${o.id}` }).catch(() => undefined);
  return { ok: true, ...(r.ya ? { ya: true as const } : {}), devolucion: [r.devolucion].reduce(contar, sinDevoluciones()) };
}
