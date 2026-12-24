import "server-only";
import { db, tx } from "./db";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { anotarDevolucionPago } from "./cobros";
import { contar, dineroAlCancelar, dineroAlCancelarVarios, sinDevoluciones, type DevCancelar } from "./devolucion-cancelar";
import { cajasVuelven, devolverEncargo, encargoDicho, porDevolver, tomarCobro } from "./encargos";
import { DISPUTA_VIVA } from "./mercado";
import type { ResCxNeg } from "./pedido-cancelar";
import { AYUDA_VIVA_SQL, CLIENTE_CANCELA_SQL, MOTIVO_TARDE_L, MOTIVO_TARDE_SQL, SE_CANCELA_SOLO_SQL, SE_CIERRA_SQL, SIN_RECOGER_SQL, type MotivoTarde } from "./pedido-tarde-comun";

/* S-89 en mayoreo (docs/diseno/plan/s89-mayoreo.md) · La única función que cierra un pedido por caja aceptado que pasó su hora:
   - sin armar (o sin salir): lo cancela quien lo pidió, o el reloj si nadie contestó. Cuándo, lo dice pedido-tarde-comun, el mismo reloj del pedido y del encargo.
   - armado y nadie lo recogió: el reloj, o el mayorista con «Nadie lo recogió». Aquí también vuelve TODO (Walmart, Instacart): las cajas no se prepararon, vuelven a venderse.
   Candados, en el orden del proyecto: el cobro por id → el pedido → releer estado, reloj, disputa y ayuda → las cajas al inventario → la devolución anotada (llave ccx-<op>, la de los
   encargos: una sola, lo cancele quien lo cancele) → commit → pasarela → avisos, una vez cada uno. Volver a llamarla sobre uno ya cerrado solo termina lo que falte. */
type Bi = { es: string; en: string };
type Quien = { k: "cliente"; id: string } | { k: "negocio"; negocio: string; id: string } | { k: "sistema" };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const NO_ES = no("Ese pedido no existe.", "That order does not exist.");
const NUMERO = /^M-\d{1,12}$/;
const POR = { cliente: "user", negocio: "business", sistema: "system" } as const;
type Fila = { status: string; stage: string | null; motivoYa: string | null; por: string | null; ciudad: string; motivo: MotivoTarde; disputa: boolean; ayuda: boolean };

export const cancelarMayoreoTardeCliente = (userId: string, numero: string): Promise<ResCxNeg> => cerrar({ k: "cliente", id: userId }, numero, "tarde");
export const cancelarMayoreoTardeSolo = (numero: string): Promise<ResCxNeg> => cerrar({ k: "sistema" }, numero, "tarde");
export async function cerrarMayoreoNoRecogido(q: { negocio: string; userId: string } | { sistema: true }, numero: string): Promise<{ ok: true; ya?: true; dinero: Bi } | { ok: false; msg: Bi }> {
  const r = await cerrar("negocio" in q ? { k: "negocio", negocio: q.negocio, id: q.userId } : { k: "sistema" }, numero, "no_recogido");
  return r.ok ? { ok: true, ...(r.ya ? { ya: true as const } : {}), dinero: r.dinero.negocio } : { ok: false, msg: r.msg };
}

async function cerrar(q: Quien, numero: string, que: "tarde" | "no_recogido"): Promise<{ ok: true; ya?: true; devolucion: ReturnType<typeof sinDevoluciones>; dinero: { cliente: Bi; negocio: Bi } } | { ok: false; msg: Bi }> {
  if (!NUMERO.test(numero)) return NO_ES;
  const o = (await db().query<{ id: string }>(`select o.id::text from operations o where o.number = $1 and o.mayoreo and ($2::uuid is null or o.user_id = $2::uuid) and ($3::text is null or o.business_id = $3)`,
    [numero, q.k === "cliente" ? q.id : null, q.k === "negocio" ? q.negocio : null])).rows[0];
  if (!o) return NO_ES;
  const actor = q.k === "sistema" ? null : q.id;
  const r = await tx(async (c): Promise<{ ok: true; ya?: true } | { ok: false; msg: Bi }> => {
    await ponerAcceso(c, { sistema: "encargos" });
    await tomarCobro(c, numero);
    await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o.id]);
    const z = (await c.query<Fila & { alCliente: boolean; solo: boolean; recoger: boolean; sinRecoger: boolean }>(
      `select o.status, o.stage, o.cancel_reason as "motivoYa", o.cancelled_by as por, o.city_id as ciudad, ${CLIENTE_CANCELA_SQL} as "alCliente", ${SE_CANCELA_SOLO_SQL} as solo, ${SIN_RECOGER_SQL} as "sinRecoger", coalesce(now() >= ${SE_CIERRA_SQL}, false) as recoger, ${MOTIVO_TARDE_SQL} as motivo, ${AYUDA_VIVA_SQL} as ayuda,
              exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa from operations o where o.id = $1::bigint`, [o.id])).rows[0]!;
    // Cada quien con su reloj: el cliente, el que cancela solo, o el de lo que nadie recogió.
    const toca = que === "no_recogido" ? z.sinRecoger && z.recoger : q.k === "cliente" ? z.alCliente : z.solo, vivo = que !== "no_recogido" || z.sinRecoger;
    const suyo = que === "no_recogido" ? z.motivoYa === "no_recogido" : z.motivoYa === "sin_listo" || z.motivoYa === "sin_salir";
    if (z.status === "cancelled" && suyo && (q.k === "sistema" || z.por === POR[q.k])) return { ok: true, ya: true };
    if (z.status !== "confirmed" || !vivo) return no("Este pedido ya cambió. Actualiza la pantalla.", "This order already changed. Refresh the screen.");
    if (!toca) return que === "no_recogido" ? no("Todavía no: se le guarda hasta la hora que le dijimos al cliente.", "Not yet: it is held until the time we told the client.")
      : no("Todavía no se puede cancelar: no ha pasado el plazo desde su hora.", "It cannot be cancelled yet: not enough time has passed since its time.");
    if (z.disputa) return q.k === "cliente" ? no("Ya hiciste un reclamo en tu banco por este cobro: se resuelve ahí.", "You already disputed this charge with your bank: it is resolved there.")
      : no("El cliente reclamó este cobro a su banco: lo resuelve el equipo de To'Latino.", "The client disputed this charge with their bank: the To'Latino team resolves it.");
    if (que === "no_recogido" && z.ayuda) return no("El cliente pidió ayuda con este pedido: contéstale primero.", "The client asked for help with this order: answer them first.");
    const m = que === "no_recogido" ? "no_recogido" : z.motivo, t = MOTIVO_TARDE_L[m];
    await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3, updated_at = now() where id = $1::bigint`, [o.id, POR[q.k], m]);
    const nota: Bi = que === "no_recogido" ? (q.k === "negocio" ? { es: "El mayorista dijo que nadie lo recogió", en: "The wholesaler said nobody picked it up" } : { es: "Se cerró solo: nadie lo recogió", en: "Closed automatically: nobody picked it up" })
      : q.k === "cliente" ? { es: `Lo canceló el cliente: ${t.es}`, en: `Cancelled by the client: ${t.en}` } : { es: `Se canceló solo: ${t.es}`, en: `Cancelled automatically: ${t.en}` };
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [o.id, que === "no_recogido" ? "not_collected" : "cancelled", q.k === "negocio" ? "member" : POR[q.k], actor, JSON.stringify(nota)]);
    await cajasVuelven(c, o.id);
    // La devolución COMPLETA de lo cobrado queda anotada aquí mismo; si no se puede (otra en camino), devolverEncargo alerta y el barrido de los encargos sigue.
    const pg = await porDevolver(c, o.id);
    if (pg && pg.falta > 0) await anotarDevolucionPago(c, { paymentId: pg.pid, centavos: pg.falta, por: "policy", actorId: actor, motivo: nota.es, idem: `ccx-${o.id}`, nadieMira: true });
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values (case when $1::text is null then 'system' else 'user' end, $1, $2, 'operation', $3, $4, $5::jsonb, $6::jsonb, $7)`,
      [actor, que === "no_recogido" ? "pedido.no_recogido" : "pedido.cancelar_tarde", o.id, z.ciudad, JSON.stringify({ pedido: numero, estado: z.stage ?? "accepted" }), JSON.stringify({ pedido: numero, estado: "cancelado", motivo: m, mayoreo: true }), t.es]);
    return { ok: true };
  });
  if (!r.ok) return r;
  const d = await devolverEncargo(o.id, actor), dinero = { cliente: dineroAlCancelar(d), negocio: dineroAlCancelarVarios([d], "negocio") };
  await avisar(o.id, d);
  await encargoDicho(o.id);
  return { ok: true, ...(r.ya ? { ya: true as const } : {}), devolucion: [d].reduce(contar, sinDevoluciones()), dinero };
}

/* Al cliente, qué pasó y qué fue de su dinero; al mayorista, que ya no lo arme ni lo mande y que las cajas volvieron. Una vez cada uno. */
async function avisar(op: string, d: DevCancelar): Promise<void> {
  const o = (await qAcceso<{ uid: string; biz: string; negocio: string; num: string; m: string; por: string }>({ sistema: "encargos" }, `select o.user_id::text as uid, o.business_id as biz, b.name as negocio, o.number as num, o.cancel_reason as m, o.cancelled_by as por from operations o join businesses b on b.id = o.business_id where o.id = $1::bigint`, [op])).rows[0];
  if (!o) return;
  const A = await import("./avisos"), con = (t: Bi): Bi => ({ es: t.es.trim() ? ` ${t.es.trim()}` : "", en: t.en.trim() ? ` ${t.en.trim()}` : "" });
  const cli = con(dineroAlCancelar(d)), neg = con(dineroAlCancelarVarios([d], "negocio")), cajas: Bi = { es: " Sus cajas volvieron a tu inventario.", en: " Its cases went back to your stock." };
  const ref: [string, string] = ["order", o.num], href = `/mercado/${o.num}`, panel = `/panel/${o.biz}/hoy?det=merc:${o.num}`;
  if (o.m === "no_recogido") { await A.avisar(o.uid, "ord_no_recogido", { num: o.num, negocio: o.negocio, dinero: cli }, { href, ref, unaVez: `ord_no_recogido:${op}` }).catch(() => undefined); }
  const t = MOTIVO_TARDE_L[o.m as MotivoTarde | "no_recogido"], mot: Bi = { es: t.es.charAt(0).toLowerCase() + t.es.slice(1), en: t.en.charAt(0).toLowerCase() + t.en.slice(1) };
  if (o.m !== "no_recogido") await A.avisar(o.uid, "ord_cx_tarde", { negocio: o.negocio, num: o.num, motivo: mot, dinero: cli }, { href, ref, unaVez: `ord_cx_tarde:${op}` }).catch(() => undefined);
  if (o.m === "no_recogido" && o.por !== "business") await A.avisarNegocio(o.biz, "biz_no_recogido", { num: o.num, dinero: { es: `${neg.es}${cajas.es}`, en: `${neg.en}${cajas.en}` } }, { href: panel, ref, unaVez: `biz_no_recogido:${op}` }).catch(() => undefined);
  if (o.m !== "no_recogido" && o.por !== "business") await A.avisarNegocio(o.biz, "biz_cx_tarde", { num: o.num, motivo: mot, dinero: { es: `${neg.es}${cajas.es}`, en: `${neg.en}${cajas.en}` }, quien: o.por === "user" ? { es: "El cliente canceló", en: "The client cancelled" } : { es: "Se canceló solo", en: "The system cancelled" } },
    { href: panel, ref, unaVez: `biz_cx_tarde:${op}` }).catch(() => undefined);
}
