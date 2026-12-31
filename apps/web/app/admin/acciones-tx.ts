"use server";
/* ADM-TX · Exportar lo filtrado a CSV. Permiso tx:exportar, acotado a las ciudades de quien exporta; queda en la auditoría. */
import { BUSQUEDA_VENCIDA, filtrosConBusqueda } from "@/lib/busqueda";
import { revalidatePath } from "next/cache";
import { auditar, staff } from "@/lib/admin";
import { filasExportTx, leerFiltrosTx } from "@/lib/admin-tx";
import { COBROS_TX as KINDS } from "@/lib/devolver-equipo";
import { csv } from "@/lib/csv";
import { devolverOperacion } from "@/lib/cobros";
import { db, tx } from "@/lib/db";
import { ABIERTO, OPERACION_DELICADA } from "@/lib/delicado-equipo";
import { OPERACION_CERRADA, operacionCerrada } from "@/lib/sistema/vidrio";
import type { ResAdm } from "./acciones-colas";
import { rutaAdmin, type RutaAdmin } from "@/lib/ruta";
import { llamadasDePedido } from "@/lib/llamada-pedidos-admin";
import { hoyEn } from "../../lib/fecha-local";
import { esSuNegocio, esSuPersona } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { centavosDeTexto, MONTO_MAL, motivoDinero, MOTIVO_DEVOLUCION_MAX } from "@/lib/dinero-comun";
import { qAcceso } from "@/lib/acceso-db";

export async function exportarTx(filtros: Record<string, string>): Promise<ResAdm & { archivo?: string; nombre?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "exportar")) return { ok: false, mensaje: E2("Tu rol no exporta datos.", "Your role cannot export data.") };
  const con = filtrosConBusqueda(filtros && typeof filtros === "object" ? filtros : {}, s.id);
  if (!con) return { ok: false, mensaje: E2(BUSQUEDA_VENCIDA.es, BUSQUEDA_VENCIDA.en) };
  const f = leerFiltrosTx(con);
  const filas = await filasExportTx(s, f);
  await tx((c) => auditar(c, { actor: s.id, action: "transacciones.exportar", targetKind: "report", targetId: "tx", after: { reporte: "Transacciones", filas: filas.length, formato: "CSV" }, reason: "Exportar desde Transacciones" }));
  return { ok: true, mensaje: E2("Descargado. Quedó en la auditoría.", "Downloaded. It's in the audit log."), archivo: csv(["#", "Fecha", "Tipo", "Negocio", "Cliente", "Total", "Estado"], filas), nombre: `tolatino-transacciones-${hoyEn()}.csv` };
}

/* ADM-TX · Devolver dinero de un pedido pagado con tarjeta (total o parcial). Permiso tx:aprobar, en tus ciudades; el
   motivo lo ve el cliente y queda en la auditoría. La comisión de To'Latino baja en proporción. */
export async function devolverTx(numero: string, monto: string, motivo: string, clave: string, visto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no devuelve dinero.", "Your role does not refund money.") };
  if (!/^([ACFVNIRT]-|EP-|PL-|MQ-)?\d{1,12}$/.test(String(numero ?? "")) || !/^[0-9a-f-]{36}$/.test(String(clave ?? ""))) return { ok: false, mensaje: E2("Ese pedido no existe.", "That order does not exist.") };
  // 11 dic (QA6) · El motivo y el monto, con la regla de lib/dinero-comun ANTES de mirar nada: el motivo es obligatorio (lo ve el cliente), sin caracteres de
  // control y hasta lo que guarda la devolución; el monto, estricto («-5», «0», «5.001» o texto: no). Guardián dineroEntradaEstricta.
  const mo = motivoDinero(motivo, { max: MOTIVO_DEVOLUCION_MAX });
  if (!mo.ok) return { ok: false, mensaje: E2(mo.msg.es, mo.msg.en) };
  const cents = centavosDeTexto(monto);
  if (cents === null) return { ok: false, mensaje: E2(MONTO_MAL.es, MONTO_MAL.en) };
  // 9k · La operación (de tus ciudades) y los cobros que se devuelven desde aquí según su tipo: el pedido y el viaje (el cobro completo), los depósitos
  // (en una cita, también el estimado, «algo más» y la visita: L448), los planes (un cobro por período) y las rentas (la renta; el depósito de seguridad
  // lo decide su flujo): L455. La devolución se reparte entre los cobros (devolverOperacion), una vez por llave.
  const o = (await db().query<{ id: string; kind: string; city: string | null; quien: string | null; negocio: string | null; cerrada: boolean }>(
    `select ${OPERACION_DELICADA("o")} and not ${ABIERTO("operation", "$3", "o.id::text")} as cerrada, o.id::text, o.kind, o.city_id as city, o.user_id::text as quien, o.business_id as negocio from operations o where o.number = $1 and o.kind in ('order', 'hold', 'trip', 'appointment', 'party', 'night', 'enrollment', 'private_event', 'plan', 'rental', 'table', 'dine_in')
        and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [String(numero), s.cities, s.id])).rows[0];
  if (!o) return { ok: false, mensaje: E2("Ese pedido no se pagó con tarjeta (o no es de tus ciudades).", "That order was not paid by card (or it is not in your cities).") };
  // Seguridad · S-99 · Una operación reservada se devuelve con el caso abierto por quien devuelve (su motivo, 10 minutos).
  if (o.cerrada) return { ok: false, mensaje: E2("Es una operación reservada: ábrela con tu motivo para devolver. Lo que escribiste sigue aquí.", "This is a private operation: open it with your reason to refund. What you wrote is still here.") };
  // 30 nov (0258 · LAUNCH 9b «Fusión 0258: lo que queda», revisión de Fable, I2) · Nadie del equipo se devuelve dinero a sí mismo: un pedido de su propia
  // persona (su cuenta, una fusionada o la cuenta en que terminó) lo devuelve otra persona del equipo (DECISIÓN TOMADA en REVISION). Guardián equipoNoActuaSobreSuPersona.
  if (await esSuPersona(db(), s.id, o.quien)) return { ok: false, mensaje: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.", "That money goes to your account, or one merged with yours: another team member makes the refund.") };
  // 30 nov (0260 · la DECISIÓN TOMADA «El dinero hacia tu negocio») · Ni devolver desde un pedido de su propio negocio (el dinero sale de su negocio:
  // lo suyo, desde su panel). Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, o.negocio)) return { ok: false, mensaje: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
  // TIE-0 · El dinero de un plan de pagos (abono y cuotas) no se devuelve por monto: vuelve al cancelar el plan, con su cargo y lo que devuelve la tienda. Se dice, nunca a medias.
  if (o.kind === "hold" && (await db().query(`select 1 from layaway_plans where operation_id = $1::bigint`, [o.id])).rowCount) return { ok: false, mensaje: E2("Es un plan de pagos: su dinero vuelve al cancelar el plan, no por monto.", "This is a layaway: its money goes back when the plan is cancelled, not by amount.") };
  const hay = (await qAcceso({ equipo: s.id }, `select 1 from payments where operation_id = $1::bigint and kind = any($2::text[]) and status in ('captured', 'partially_refunded', 'refunded')`, [o.id, KINDS[o.kind] ?? []])).rowCount;
  if (!hay) return { ok: false, mensaje: E2("Ese pedido no se pagó con tarjeta (o no es de tus ciudades).", "That order was not paid by card (or it is not in your cities).") };
  // TIE-0 · Con una disputa del banco abierta, el banco ya mueve ese dinero: se contesta en Disputas; ganada, se puede. S-98 · Perdida, la puerta (lib/cobros.ts) deja solo el resto, si lo hay.
  if ((await qAcceso({ equipo: s.id }, `select 1 from payments p where p.operation_id = $1::bigint and cobro_en_disputa(p.id)`, [o.id])).rowCount) return { ok: false, mensaje: E2("El banco tiene una disputa de este cobro: no se devuelve desde aquí. Mírala en Colas › Disputas con el banco.", "The bank has a dispute on this charge: it is not refunded from here. See Queues › Bank disputes.") };
  // Seguridad · S-65
  if (!Number.isInteger(visto) || visto < 0) return { ok: false, mensaje: E2("Actualiza la pantalla antes de devolver.", "Refresh the screen before refunding.") };
  // 20 nov · La auditoría entra con CADA parte devuelta, en la transacción que la anota (devolverOperacion → devolverPago, alGuardar): antes se
  // escribía aparte, después de todas las partes; si el proceso moría en ese hueco quedaba dinero devuelto sin auditoría. Guardián auditoriaDelAdminConElCambio.
  const tipo = String(numero).startsWith("EP-") ? "evento_privado" : o.kind === "plan" ? "plan" : o.kind === "rental" ? "renta" : ({ A: "apartado", C: "cita", F: "fiesta", V: "viaje", N: "noche", I: "inscripcion", R: "reservacion" } as Record<string, string>)[String(numero)[0]!] ?? "pedido";
  const ref = /^([A-Z]+)-/.test(String(numero)) ? String(numero) : `#${numero}`, usd = (n: number) => `$${(n / 100).toFixed(2)}`; /* dinero fijo: super admin */
  const r = await devolverOperacion({ opId: o.id, centavos: cents, kinds: KINDS[o.kind]!, por: "admin", actorId: s.id, motivo: mo.m, idem: `adm-${clave}`, visto: { devuelto: visto } },
    (c, x) => auditar(c, { actor: s.id, action: "transacciones.devolver", targetKind: "operation", targetId: o.id, city: o.city, after: { [tipo]: ref, monto: usd(x.centavos), ...(x.centavos !== cents ? { de: usd(cents) } : {}), cobro: `${x.parte} · pago ${x.pago}` }, reason: mo.m }));
  if (!r.ok) { revalidatePath("/admin/transacciones"); return { ok: false, mensaje: E2(r.msg.es, r.msg.en), ...(r.otra ? { otra: true as const } : {}) }; }
  if (o.kind === "table") await (await import("@/lib/mesa-garantia")).garantiaDevuelta(o.id).catch((e) => console.error("[garantia]", o.id, e instanceof Error ? e.message : e)); // lo termina el barrido
  return { ok: true, mensaje: E2(`Devueltos $${(cents / 100).toFixed(2)}. El cliente ya lo sabe.`, `Refunded $${(cents / 100).toFixed(2)}. The customer already knows.`) }; /* dinero fijo: super admin */
}

/* Seguridad · S-70 · Deshacer la entrega de una renta marcada antes de su día: el motor (lib/rentas.ts › deshacerRecogida) decide si todavía se puede, devuelve todo, suelta el depósito y la
   deja apartada. El mismo permiso y las mismas puertas que «Devolver» (tx:aprobar, tus ciudades, nunca lo tuyo ni lo de tu negocio), con motivo; la auditoría, en su transacción. */
export async function deshacerRentaTx(numero: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no devuelve dinero.", "Your role does not refund money.") };
  const mo = motivoDinero(motivo, { max: MOTIVO_DEVOLUCION_MAX });
  if (!mo.ok) return { ok: false, mensaje: E2(mo.msg.es, mo.msg.en) };
  const o = /^T-\d{1,12}$/.test(String(numero ?? "")) ? (await db().query<{ id: string; city: string | null; quien: string | null; negocio: string | null }>(
    `select o.id::text, o.city_id as city, o.user_id::text as quien, o.business_id as negocio from operations o where o.number = $1 and o.kind = 'rental' and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))`, [numero, s.cities])).rows[0] : null;
  if (!o) return { ok: false, mensaje: E2("Esa renta no existe (o no es de tus ciudades).", "That rental does not exist (or it is not in your cities).") };
  if (await esSuPersona(db(), s.id, o.quien)) return { ok: false, mensaje: E2("Ese dinero es para tu cuenta, o para una que se juntó con la tuya: la devolución la hace otra persona del equipo.", "That money goes to your account, or one merged with yours: another team member makes the refund.") };
  if (await esSuNegocio(db(), s.id, o.negocio)) return { ok: false, mensaje: E2("Ese dinero es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo.", "That money belongs to a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it.") };
  if (await operacionCerrada(s.id, String(numero))) return { ok: false, mensaje: E2(OPERACION_CERRADA.es, OPERACION_CERRADA.en) }; // S-99
  const r = await (await import("@/lib/rentas")).deshacerRecogida(numero, { por: "admin", actorId: s.id, motivo: mo.m }, (c) => auditar(c, { actor: s.id, action: "renta.deshacer_entrega", targetKind: "operation", targetId: o.id, city: o.city, after: { renta: numero, queda: "apartada · se devuelve todo" }, reason: mo.m }));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  return { ok: true, mensaje: r.aviso ? E2(r.aviso.es, r.aviso.en) : E2("Entrega deshecha: se devolvió todo y sigue apartada. Los dos ya lo saben.", "Handover undone: everything was refunded and it stays on hold. Both of them already know.") };
}

/* 22 nov (0209) · «Devolver otra vez» unos boletos desde su alerta refund_failed (Planes › Ingresos › Alertas). El mismo permiso que «Devolver»
   (tx:aprobar, tus ciudades), con nota (queda en la auditoría y la lee la persona como motivo). Aquí no entra ningún monto: lo de la devolución fallida,
   y la base no deja pasar de lo cobrado menos lo devuelto o en camino; una sola por devolución fallida (lib/dinero-alertas.ts › devolverOtraVez). */
export async function devolverOtraVezTx(alerta: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b); // 30 nov (0258) · el texto de «su propia persona», en su idioma
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no devuelve dinero.", "Your role does not refund money.") };
  const r = await (await import("@/lib/dinero-alertas")).devolverOtraVez(s, String(alerta ?? ""), String(nota ?? ""), E2);
  return r.ok ? { ok: true, mensaje: r.msg } : { ok: false, mensaje: r.msg };
}

/* 2 dic (0266) · «Devuelta por fuera» una devolución de boletos fallida desde su alerta: el mismo permiso que Devolver (tx:aprobar); lo demás lo decide el servidor
   y la base (lib/dinero-alertas.ts › devueltaPorFuera, refunds_por_fuera). */
export async function devueltaPorFueraTx(alerta: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no devuelve dinero.", "Your role does not refund money.") };
  const r = await (await import("@/lib/dinero-alertas")).devueltaPorFuera(s, String(alerta ?? ""), String(nota ?? ""), E2);
  return r.ok ? { ok: true, mensaje: r.msg } : { ok: false, mensaje: r.msg };
}

/* Sandbox: simular una disputa del banco sobre un cobro, y el resultado del banco después de responder (2r). Solo con el
   simulador de pagos (en producción las disputas llegan de Stripe). */
/* 9u · Las dos simulaciones (solo en el sandbox) dejan su línea en la auditoría con la nota de la hoja: antes se pedía y no se guardaba. */
const notaSim = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 500) || null : null);
export async function disputaSimular(pago: string, motivo: string, nota?: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no toca dinero.", "Your role does not handle money.") };
  const r = await (await import("@/lib/disputas")).simularDisputa(String(pago ?? "").replace(/\D/g, "") || "0", String(motivo ?? ""));
  if (r.ok) await tx((c) => auditar(c, { actor: s.id, action: "disputa.simular", targetKind: "payment", targetId: String(pago ?? "").replace(/\D/g, "") || "0", after: { disputa: "simulada (sandbox)" }, reason: notaSim(nota) })).catch(() => undefined);
  return r.ok ? { ok: true, mensaje: E2("Disputa simulada: está en Colas › Disputas con el banco.", "Simulated dispute: it is in Queues › Bank disputes.") } : { ok: false, mensaje: r.msg };
}
export async function disputaSimularResultado(pago: string, gana: boolean, nota?: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no toca dinero.", "Your role does not handle money.") };
  const r = await (await import("@/lib/disputas")).simularResultado(String(pago ?? "").replace(/\D/g, "") || "0", !!gana);
  if (r.ok) await tx((c) => auditar(c, { actor: s.id, action: "disputa.simular_resultado", targetKind: "payment", targetId: String(pago ?? "").replace(/\D/g, "") || "0", after: { resultado: gana ? "gana el negocio (sandbox)" : "gana el cliente (sandbox)" }, reason: notaSim(nota) })).catch(() => undefined);
  return r.ok ? { ok: true, mensaje: gana ? E2("El banco dio la razón: el dinero se queda.", "The bank ruled in our favor: the money stays.") : E2("El banco dio la razón al cliente.", "The bank ruled for the customer.") } : { ok: false, mensaje: r.msg };
}

/* 10 dic (W4) · Transacciones › pedido › «Ver llamadas»: las llamadas ocultas del pedido (repartidor y cliente), sin números. Solo lectura: «Transacciones › ver»,
   en tus ciudades (lib/llamada-pedidos-admin.ts lo vuelve a exigir). Nada que cambiar, así que no pide motivo (como las del envío en Envíos y Mandao). */
export async function verLlamadasTx(numero: string): Promise<ResAdm & { llamadas?: Awaited<ReturnType<typeof llamadasDePedido>> }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "ver")) return { ok: false, mensaje: E2("Tu rol no ve transacciones.", "Your role does not view transactions.") };
  if (await operacionCerrada(s.id, String(numero ?? ""))) return { ok: false, mensaje: E2(OPERACION_CERRADA.es, OPERACION_CERRADA.en) }; // S-99
  const r = await llamadasDePedido(s, String(numero ?? ""));
  return r ? { ok: true, llamadas: r } : { ok: false, mensaje: E2("Ese pedido no existe o no es de tus ciudades.", "That order doesn't exist or isn't in your cities.") };
}

/* 8e · Transacciones › entrega › «Ver recorrido»: la ruta del repartidor (mientras no se purgue). Permiso tx:ver, en tus ciudades, con motivo que
   queda en la auditoría ANTES de ver nada (lib/ruta.ts › rutaAdmin). */
export async function verRutaTx(numero: string, motivo: string): Promise<ResAdm & { ruta?: RutaAdmin }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "ver")) return { ok: false, mensaje: E2("Tu rol no ve transacciones.", "Your role does not view transactions.") };
  const r = await rutaAdmin(s, String(numero ?? ""), String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: r.msg };
  return { ok: true, mensaje: E2("Recorrido abierto. Quedó en la auditoría con tu motivo.", "Walkthrough opened. It's in the audit log with your reason."), ruta: r.r };
}


/* C-11a · La garantía de una mesa que el cliente no acepta: cobrar o soltar. Permiso tx:aprobar, en tus ciudades, con motivo (auditoría); nunca sobre la reservación de uno ni de un negocio de uno. */
export async function decidirGarantiaTx(numero: string, que: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("Tu rol no decide cobros.", "Your role does not decide charges.") };
  if (que !== "cobrar" && que !== "soltar") return { ok: false, mensaje: E2("Elige qué hacemos.", "Choose what we do.") };
  const mo = motivoDinero(motivo, { min: 4 });
  if (!mo.ok) return { ok: false, mensaje: E2(mo.msg.es, mo.msg.en) };
  const r = await (await import("@/lib/mesa-garantia")).decidirGarantia(s, String(numero ?? ""), que,
    (c, x) => auditar(c, { actor: s.id, action: "transacciones.garantia_mesa", targetKind: "operation", targetId: x.op, city: x.ciudad, after: { reservacion: numero, decision: que === "cobrar" ? "Cobrar la garantía" : "Sin cargo" }, reason: mo.m }));
  if (!r.ok) return { ok: false, mensaje: E2(r.msg.es, r.msg.en) };
  if (que === "cobrar" && r.st === "failed") return { ok: true, mensaje: E2("Decidido, pero el banco no aceptó el cargo. No se vuelve a intentar; el restaurante ya lo sabe.", "Decided, but the bank declined the charge. It is not tried again; the restaurant has been told.") };
  if (que === "cobrar" && r.st === "released") return { ok: true, mensaje: E2("Quedó sin cargo: la tarjeta o el restaurante ya no se pueden usar para cobrar. Los dos ya lo saben.", "It ended with no charge: the card or the restaurant can no longer be used to charge. Both have been told.") };
  return { ok: true, mensaje: que === "cobrar" ? (r.st === "charged" ? E2("Cobrado. El restaurante y el cliente ya lo saben.", "Charged. The restaurant and the customer have been told.") : E2("El cargo va en camino. El restaurante y el cliente reciben el aviso.", "The charge is on its way. The restaurant and the customer are told.")) : E2("Sin cargo. El restaurante y el cliente ya lo saben.", "No charge. The restaurant and the customer have been told.") };
}
