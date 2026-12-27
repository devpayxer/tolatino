import "server-only";
import type { Staff } from "./admin";
import { db, tx } from "./db";
import { HORAS_LLAVE_STRIPE as HORAS_LLAVE, LLAVE_SIN_SABER } from "./cobros";

/* 9t7 (21 nov, 0206) · Preguntarle a la pasarela por una DEVOLUCIÓN (refunds: las de lib/cobros › ejecutarDevolucionPago y las de boletos ›
   ejecutarDevolucion), como 9t5 con los cobros y 9t6 con las renovaciones. Antes, pasadas HORAS_LLAVE sin respuesta, la devolución se quedaba en camino para
   siempre con la alerta refund_stuck y solo «Resolver a mano», que confiaba en lo que decía la persona. Ahora:
   - el barrido le PREGUNTA a la pasarela (las devoluciones de ESE cobro, por el dato que se mandó: metadata tl_intencion = 'refunds:<id>') y la cierra con
     ese veredicto, una vez, por el cierre de su flujo: hecha → hecha (cobros › cerrarDevolucionPago, boletos › cerrarDevolucionBoletos); fallida → lo que
     pasa con un «no» (cobros › fallarDevolucionPago, boletos › fallarDevolucionBoletos) y la alerta refund_failed; nunca llegó (con el dato y pasado el
     margen: veredicto().noLlego) → la MISMA devolución vuelve a valer con OTRA llave y se manda, SOLO si lo debido sigue igual (el cobro sigue cobrado, sin
     disputa y le alcanza el saldo); si cambió, queda fallida «nunca llegó» y la alerta; varias u otro monto → gateway_review (consultar) y sigue;
   - una devolución anotada antes de 0206 (sin el dato buscable) nunca se da por «no llegó»: el barrido no la pregunta (no hay cómo hallarla) y la alerta lo
     dice;
   - «Resolver a mano» (refund_stuck, transfer_reversal_stuck y extra_refund_stuck) vuelve a preguntar ANTES de dejar marcarla (antesDeAMano): si Stripe dice
     que salió, se cierra como hecha (no a mano); si no contesta, no cambia nada. */
type Res = { ok: true; msg?: string } | { ok: false; msg: string };
type Dv = { id: string; st: string; mano: boolean; amt: number; idem: string; pi: string; boletos: boolean; gref: string | null; enviada: boolean; vieja: boolean; n: number; err: string | null;
  biz: string | null; city: string | null; igual: boolean; sinsaber: boolean };
import { usd as money } from "./dinero-comun";
import { qAcceso } from "@/lib/acceso-db";
/* «Lo debido sigue igual»: el cobro sigue cobrado, sin disputa abierta o perdida, y le alcanza el saldo (lo devuelto según el libro y según Stripe, más lo que
   va en camino de otras devoluciones, más esta). La base lo vuelve a imponer (refunds_tope cuenta lo pendiente y lo hecho). */
const SEL_DEVC = `select r.id::text, ${LLAVE_SIN_SABER} as sinsaber, r.status as st, r.manual_at is not null as mano, r.amount_cents as amt, r.idem_key as idem, p.stripe_payment_intent as pi,
                    exists (select 1 from ticket_refund_lines l where l.refund_id = r.id) as boletos, r.gateway_ref as gref, r.sent_at is not null as enviada,
                    (coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $2::int) or ${LLAVE_SIN_SABER}) as vieja, r.attempts as n, r.last_error as err, p.business_id as biz, p.city_id as city,
                    (p.status in ('captured', 'partially_refunded') and not exists (select 1 from disputes d where d.payment_id = p.id and d.status <> 'won')
                     and cobro_devuelto(p.id) + case when r.status = 'pending' then 0 else r.amount_cents end <= p.amount_cents and not ${LLAVE_SIN_SABER}) as igual
               from refunds r join payments p on p.id = r.payment_id where r.id = $1::bigint`;
const leerDevolucion = async (id: string) => (await qAcceso<Dv>({ sistema: "devolucion-consulta" }, SEL_DEVC, [id, HORAS_LLAVE])).rows[0];

export type Quedo = "hecha" | "fallida" | "reabierta" | "no_llego" | "sigue" | "ya_no_estaba";
/* Pasada la llave: la consulta (fuera de transacción, anotada) y el cierre con su veredicto. El barrido, «Preguntar a Stripe ahora» y «Elegir cuál vale». */
export async function resolverDevolucion(id: string, o: import("./consulta-pasarela").Origen): Promise<{ resultado: import("./consulta-pasarela").Resultado | null; quedo: Quedo }> {
  const K = await import("./consulta-pasarela");
  const r = await leerDevolucion(id);
  if (!r || r.st !== "pending" || r.mano || !r.enviada || !r.vieja) return { resultado: null, quedo: "ya_no_estaba" };
  if (o.origen === "barrido" && !(await K.tocaConsultar("refunds", id))) return { resultado: null, quedo: "sigue" };
  // Ya decidida por el equipo (gateway_review: cuál de las halladas vale): no se vuelve a preguntar; se cierra con la decisión.
  const resultado = (await K.revisada("refunds", id)) ? (await K.veredicto("refunds", id))!.resultado
    : await K.consultar({ tabla: "refunds", id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "refund", objeto: r.pi }, o);
  const quedo = await cerrarConVeredicto(r, o.origen === "equipo");
  // Lo que no cerró: la alerta (una vez). Una que se volvió a mandar con otra llave sigue en camino: su alerta, si la había, queda abierta.
  if (quedo === "sigue") await (await import("./cobros")).alertaVieja(r, true);
  else if (quedo !== "reabierta") await K.cerrarAlertaSola("refund_stuck", id, { es: `Cerrada sola: la consulta a Stripe dijo que ${K.RESULTADO[resultado].es} (${QUEDO[quedo].es}).`, en: `Closed by itself: the Stripe query said ${K.RESULTADO[resultado].en} (${QUEDO[quedo].en}).` });
  return { resultado, quedo };
}
const QUEDO: Record<Quedo, { es: string; en: string }> = {
  hecha: { es: "quedó hecha", en: "it is done" }, fallida: { es: "quedó fallida: alerta aparte", en: "it failed: separate alert" },
  reabierta: { es: "nunca llegó: se mandó otra vez con otra llave", en: "it never arrived: sent again with another key" }, no_llego: { es: "nunca llegó y no se manda otra vez: quedó fallida, alerta aparte", en: "it never arrived and it is not sent again: it failed, separate alert" },
  sigue: { es: "sigue en camino", en: "still on its way" }, ya_no_estaba: { es: "ya no estaba en camino", en: "no longer on its way" },
};
/* El cierre con lo último que dijo la pasarela (veredicto), por el cierre de su flujo. «Nunca llegó» solo con veredicto().noLlego. */
async function cerrarConVeredicto(r: Dv, persona: boolean): Promise<Quedo> {
  const K = await import("./consulta-pasarela");
  // Los boletos, solo si es de boletos (el módulo se carga cuando hace falta).
  const C = await import("./cobros"), B = () => import("./boletos-despues");
  const v = await K.veredicto("refunds", r.id);
  if (v?.resultado === "hecho" && v.stripe) {
    if (r.boletos) return (await (await B()).cerrarDevolucionBoletos(r.id, v.stripe, true)) ? "hecha" : "sigue";
    return (await C.cerrarDevolucionPago(r.id, v.stripe, undefined, true)).ok ? "hecha" : "sigue";
  }
  if (v?.resultado === "fallido") return (r.boletos ? await (await B()).fallarDevolucionBoletos(r.id, "consulta_fallido") : await C.fallarDevolucionPago(r, "consulta_fallido", "fallida")) ? "fallida" : "sigue";
  // Seguridad · S-124 · La que está en revisión nunca vuelve a valer (igual, arriba): el barrido la deja como está y solo una persona del equipo, al preguntar, la da por no llegada.
  if (v?.noLlego && r.sinsaber && !persona) return "sigue";
  if (v?.noLlego) {
    if (!r.igual) return (r.boletos ? await (await B()).fallarDevolucionBoletos(r.id, "nunca_llego") : await C.fallarDevolucionPago(r, "nunca_llego", "fallida", true)) ? "no_llego" : "sigue";
    // La MISMA devolución vuelve a valer desde ahora con OTRA llave (key_n), una vez (la base pide que la anterior ya haya pasado HORAS_LLAVE), con su auditoría.
    const u = await tx(async (c) => {
      const x = await c.query(`update refunds set key_from = now(), key_n = key_n + 1, last_error = 'nunca_llego' where id = $1::bigint and status = 'pending' and manual_at is null
                                 and coalesce(key_from, created_at) <= now() - make_interval(hours => $2::int)`, [r.id, HORAS_LLAVE]);
      if (x.rowCount) await K.auditarCierre(c, "refunds", r.id, r.city, { estado: "nunca llegó a Stripe: se manda otra vez con otra llave", monto: money(r.amt) });
      return !!x.rowCount;
    });
    if (!u) return "sigue";
    const salio = r.boletos ? await (await B()).ejecutarDevolucion(r.id) : (await C.ejecutarDevolucionPago(r.id, { barrido: true })).ok;
    return salio ? "hecha" : "reabierta";
  }
  return "sigue";
}

/* El barrido de las viejas (cobros o boletos): las mandadas con su dato se preguntan (una vez cada CADA_MIN por devolución, hasta 20 por vuelta, las que hace
   más que no se preguntan primero); las anotadas sin el dato, la alerta de siempre (una vez). */
export async function preguntarViejas(boletos: boolean): Promise<number> {
  const K = await import("./consulta-pasarela");
  const lin = boletos ? "exists" : "not exists";
  const Q = (await db().query<{ id: string }>(
    `select r.id::text from refunds r left join lateral (select max(y.at) as ult from gateway_checks y where y.subject_kind = 'refunds' and y.subject_id = r.id) g on true
      where r.status = 'pending' and r.manual_at is null and r.gateway_ref is not null and coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $1::int)
        and ${lin} (select 1 from ticket_refund_lines l where l.refund_id = r.id) and (g.ult is null or g.ult <= now() - make_interval(mins => $2::int))
      order by g.ult nulls first, r.created_at limit 20`, [HORAS_LLAVE, K.CADA_MIN])).rows;
  let n = 0;
  // 9t9 · Cada devolución por su cuenta (lib/barrido-uno.ts): antes el error de una se tragaba sin rastro; ahora queda en el registro y la tarea sale fallida.
  const B = new (await import("./barrido-uno")).Fallos(`viejas${boletos ? " boletos" : ""}`);
  await B.cada(Q, (r) => `consulta ${r.id}`, async (r) => { if ((await resolverDevolucion(r.id, { origen: "barrido" })).quedo === "hecha") n++; });
  const V = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null; n: number; err: string | null }>({ sistema: "devolucion-consulta" }, 
    `select r.id::text, r.amount_cents as amt, p.business_id as biz, p.city_id as city, r.attempts as n, r.last_error as err from refunds r join payments p on p.id = r.payment_id
      where r.status = 'pending' and r.manual_at is null and r.gateway_ref is null and coalesce(r.key_from, r.created_at) <= now() - make_interval(hours => $1::int)
        and ${lin} (select 1 from ticket_refund_lines l where l.refund_id = r.id)
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = r.id::text) order by r.created_at limit 50`, [HORAS_LLAVE])).rows;
  const { alertaVieja } = await import("./cobros");
  await B.cada(V, (r) => `alerta ${r.id}`, (r) => alertaVieja(r, false));
  B.fin();
  return n;
}

/* ── «Resolver a mano», con la pasarela antes ──
   Lo llama dinero-alertas › notaAlerta antes de marcar 'resuelta_a_mano' (fuera de su transacción). La consulta queda anotada con la auditoría de quien la
   pidió. Lo que contesta Stripe manda: hecha → se cierra como hecha por el cierre de su flujo, una vez, y NO se marca a mano; en curso o varias → no se marca
   (esperar, o «Elegir cuál vale»); no contestó → no cambia nada; no la tiene, la tiene fallida o con otro monto → se puede marcar a mano (con la nota). */
export type AMano = { sigue: true } | { sigue: false; ok: boolean; msg: string };
/* 9t8 · También la devolución de lo no usado de un patrocinio (refund_stuck con sujeto 'sponsorship_refunds:<id>'; lib/patrocinio.ts), en camino o
   rechazada por Stripe; con la misma regla. */
export async function antesDeAMano(s: Staff, alerta: string, kind: string, sujeto: string, nota: string, E2: (a: string, b: string) => string = (a) => a): Promise<AMano> {
  const pat = kind === "refund_stuck" ? /^sponsorship_refunds:(\d{1,18})$/.exec(sujeto) : null;
  // 9w-12 · La devolución de un tramo y la reversión de un pago fallido de un repartidor (lib/repartidor-dinero.ts), con la misma regla.
  // 9w-12p2 · También desde la gateway_review de esa reversión (Stripe con varias para ella): la misma regla.
  const drv = kind === "refund_stuck" ? /^leg_charge_refunds:(\d{1,18})$/.exec(sujeto) : kind === "transfer_reversal_stuck" || kind === "gateway_review" ? /^driver_payout_reversals:(\d{1,18})$/.exec(sujeto) : null;
  if (!pat && !drv && !/^\d{1,18}$/.test(sujeto)) return { sigue: false, ok: false, msg: E2("Esta alerta no tiene camino manual.", "This alert has no manual path.") };
  const K = await import("./consulta-pasarela");
  const { auditar } = await import("./admin");
  const o: import("./consulta-pasarela").Origen = { origen: "equipo", staff: s.id, alGuardar: (c) => auditar(c, { actor: s.id, action: "dinero.alerta.preguntar", targetKind: "money_alert", targetId: alerta,
    after: { antes_de: "resolver a mano", intencion: `${kind}:${sujeto}` }, reason: nota.trim().slice(0, 500) }) };
  let resultado: import("./consulta-pasarela").Resultado, cerrar: (stripe: string) => Promise<boolean>;
  const tablaDrv = kind === "refund_stuck" ? "leg_charge_refunds" as const : "driver_payout_reversals" as const;
  // 9w-12p2 (revisión de Sonnet de 81856180) · Lo hallado, para no resolver a mano lo que Stripe ya hizo (o tiene en curso) entre «varias».
  const det: import("./consulta-pasarela").Detalle = { hallados: [], check: null };
  if (drv) {
    const RD = await import("./repartidor-dinero");
    const r = await RD.dineroParaConsulta(tablaDrv, drv[1]!);
    if (!r) return { sigue: false, ok: false, msg: E2("Ya no está pendiente: Stripe la hizo o ya se resolvió a mano.", "It’s no longer pending: Stripe did it or it was already resolved by hand.") };
    resultado = await K.consultar({ tabla: tablaDrv, id: drv[1]!, monto: r.amt, ciudad: r.city, negocio: null, medio: tablaDrv === "leg_charge_refunds" ? "refund" : "reversal", objeto: r.obj }, o, det);
    cerrar = (x) => RD.cerrarDineroPorConsulta(tablaDrv, drv[1]!, x);
  } else if (pat) {
    const PD = await import("./patrocinio");
    const r = await PD.patParaConsulta(pat[1]!);
    if (!r) return { sigue: false, ok: false, msg: E2("Ya está hecha o ya se resolvió a mano.", "It’s already done or was already resolved by hand.") };
    resultado = await K.consultar({ tabla: "sponsorship_refunds", id: r.id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "refund", objeto: r.pi }, o);
    cerrar = async (x) => r.st === "pending" && (await PD.cerrarPatPorConsulta(r.id, x));
  } else if (kind === "refund_stuck") {
    const r = await leerDevolucion(sujeto);
    if (!r || r.st !== "pending" || r.mano) return { sigue: false, ok: false, msg: E2("Ya no está pendiente: Stripe la hizo o ya se resolvió a mano.", "It’s no longer pending: Stripe did it or it was already resolved by hand.") };
    resultado = await K.consultar({ tabla: "refunds", id: r.id, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "refund", objeto: r.pi }, o);
    cerrar = async (x) => (r.boletos ? (await import("./boletos-despues")).cerrarDevolucionBoletos(r.id, x, true) : (await import("./cobros")).cerrarDevolucionPago(r.id, x, undefined, true).then((y) => y.ok));
  } else if (kind === "transfer_reversal_stuck") {
    const L = await import("./evt-liquidacion");
    const r = await L.reversionParaConsulta(sujeto);
    if (!r) return { sigue: false, ok: false, msg: E2("Ya no está pendiente: Stripe la hizo o ya se resolvió a mano.", "It’s no longer pending: Stripe did it or it was already resolved by hand.") };
    resultado = await K.consultar({ tabla: "event_settlement_reversals", id: sujeto, monto: r.amt, ciudad: r.city, negocio: r.biz, medio: "reversal", objeto: r.tr }, o);
    cerrar = (x) => L.cerrarReversionPorConsulta(sujeto, x);
  } else if (kind === "extra_refund_stuck") {
    const RV = await import("./revision-pasarela");
    const g = await RV.sobraParaConsulta(sujeto);
    if (!g) return { sigue: false, ok: false, msg: E2("Ya está hecha o ya se resolvió a mano.", "It’s already done or was already resolved by hand.") };
    resultado = await K.consultar({ tabla: "gateway_refunds", id: sujeto, monto: g.monto, ciudad: g.ciudad, negocio: g.biz, medio: g.medio, objeto: g.stripe }, o);
    cerrar = async (x) => g.st === "pending" && (await RV.cerrarSobraPorConsulta(sujeto, x));
  } else return { sigue: false, ok: false, msg: E2("Esta alerta no tiene camino manual.", "This alert has no manual path.") };
  if (resultado === "sin_respuesta") return { sigue: false, ok: false, msg: E2("Stripe no contestó la consulta: no se cambió nada. Prueba en un momento.", "Stripe didn’t answer the query: nothing was changed. Try again in a moment.") };
  if (resultado === "en_curso") return { sigue: false, ok: false, msg: E2("Stripe la tiene en curso: espera a que termine (se cierra sola) y vuelve a intentarlo.", "Stripe has it in progress: wait for it to finish (it closes by itself) and try again.") };
  // 9w-12p2 · Dinero del repartidor con varias: si alguna va en curso, se espera; si alguna salió, NO se resuelve a mano (el dinero se contaría dos
  // veces): desde 9w-12r1 se elige cuál vale en la alerta (revision-pasarela › decidirRepartidor); solo si TODAS fallaron sigue a mano con su nota.
  // La base lo vuelve a imponer con la última consulta anotada (dinero_a_mano_mira_stripe, 0307). Guardián resueltaNoSueltaLoRetenido.
  if (resultado === "varios" && !drv) return { sigue: false, ok: false, msg: E2("Stripe tiene más de una para esta intención: decide en su alerta «Lo que dijo Stripe no se cierra solo» (Elegir cuál vale).", "Stripe has more than one for this intent: decide in its alert “What Stripe said doesn’t close by itself” (Choose which one counts).") };
  if (resultado === "varios") {
    const curso = det.hallados.find((h) => h.estado === "en_curso"), hecha = det.hallados.find((h) => h.estado === "hecho");
    if (curso) return { sigue: false, ok: false, msg: E2(`Stripe tiene varias y una va en curso (${curso.id}): espera a que termine y vuelve a intentarlo. No se cambió nada.`, `Stripe has several and one is in progress (${curso.id}): wait for it to finish and try again. Nothing was changed.`) };
    if (hecha || !det.hallados.length || det.hallados.some((h) => h.estado !== "fallido")) return { sigue: false, ok: false, msg: E2(`Stripe ya hizo una${hecha ? ` (${hecha.id})` : ""}: no se marca a mano (el dinero se contaría dos veces). Elige cuál vale en su alerta «Lo que dijo Stripe no se cierra solo» (Elegir cuál vale).`, `Stripe already made one${hecha ? ` (${hecha.id})` : ""}: it is not marked by hand (the money would be counted twice). Choose which one counts in its alert “What Stripe said doesn’t close by itself” (Choose which counts).`) };
    return { sigue: true as const };
  }
  if (resultado === "hecho") {
    const v = drv ? await K.veredicto(tablaDrv, drv[1]!) : pat ? await K.veredicto("sponsorship_refunds", pat[1]!) : await K.veredicto(kind === "refund_stuck" ? "refunds" : kind === "transfer_reversal_stuck" ? "event_settlement_reversals" : "gateway_refunds", sujeto);
    const hecha = !!v?.stripe && (await cerrar(v.stripe));
    // La alerta se cierra en el acto, como con «Preguntar a Stripe ahora» (antes seguía abierta hasta el siguiente barrido: quien acababa de leer «se
    // cerró como hecha» la seguía viendo como atascada, con sus botones).
    if (hecha) await K.cerrarAlertaSola(kind as "refund_stuck" | "transfer_reversal_stuck" | "extra_refund_stuck", sujeto, { es: `Cerrada sola: al ir a resolverla a mano, Stripe dijo que sí salió (${v!.stripe}).`, en: `Closed by itself: when resolving it by hand, Stripe said it did go through (${v!.stripe}).` }).catch(() => false);
    return { sigue: false, ok: hecha, msg: hecha ? E2(`Stripe dice que sí salió (${v!.stripe}): se cerró como hecha, una vez, y la alerta se cierra sola. No se marca a mano.`, `Stripe says it did go through (${v!.stripe}): it was closed as done, once, and the alert closes by itself. It is not marked by hand.`)
      : E2(`Stripe dice que sí salió${v?.stripe ? ` (${v.stripe})` : ""}: no se marca a mano. Míralo en Stripe.`, `Stripe says it did go through${v?.stripe ? ` (${v.stripe})` : ""}: it is not marked by hand. Check it in Stripe.`) };
  }
  return { sigue: true };
}
