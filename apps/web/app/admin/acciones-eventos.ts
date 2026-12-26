"use server";
/* 6a · Super Admin › Eventos y boletos y Colas › Eventos a revisar. Permisos (adm-data.js PERM evt): decidir y verificar al
   organizador piden evt:aprobar (Admin y Ciudad); ocultar del módulo y bloquear la publicación, evt:retirar (Admin). Cada decisión la
   toma lib/evt-revision.ts con la fila bloqueada, la auditoría, el libro de revisión y el aviso al negocio con el motivo. */
import { FALTA_CAUSA, causaOculto } from "@/lib/causa-oculto";
import { revalidatePath } from "next/cache";
import { auditar, requerir } from "@/lib/admin";
import { db, tx } from "@/lib/db";
import { decidirEvento, ocultarEvento, organizadorPaso, type Decision } from "@/lib/evt-revision";
import type { ResAdm } from "./acciones-colas";
import { hoyEn } from "../../lib/fecha-local";
import { esSuNegocio } from "@/lib/su-persona";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { motivoDinero, sinControl } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const motivoOk = (m: unknown) => (typeof m === "string" ? m.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 500) : "");
const listo = () => { revalidatePath("/admin/eventos"); revalidatePath("/admin/colas"); revalidatePath("/admin"); };
/* 30 nov (0260) · El negocio del evento (para «lo de su negocio»; nada si no existe: lo dice después quien cancela o congela). */
const negocioDelEvento = async (id: string) => (/^\d{1,18}$/.test(id) ? (await db().query<{ b: string }>(`select business_id as b from events where id = $1::bigint`, [id])).rows[0]?.b ?? null : null);

export async function evtDecidir(id: string, d: Decision, razon: string | null, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", "aprobar");
  if (d !== "aprobar" && d !== "cambios" && d !== "rechazar") return no(E2("Esa decisión no existe.", "That decision does not exist."));
  const r = await decidirEvento(s, String(id), d, typeof razon === "string" ? razon : null, motivoOk(nota));
  if (r.err) return no(r.err);
  listo();
  return { ok: true, mensaje: d === "aprobar" ? E2("Publicado. El negocio recibe el aviso.", "Published. The business gets the notice.") : d === "cambios" ? E2("Cambios pedidos. El negocio recibe el motivo.", "Changes requested. The business gets the reason.") : E2("No aprobado. El negocio recibe el motivo y puede apelar.", "Not approved. The business gets the reason and can appeal.") };
}

export async function evtOcultar(id: string, ocultar: boolean, motivo: string, causa: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", "retirar");
  const k = ocultar ? causaOculto(causa) : null;
  if (ocultar && !k) return no(FALTA_CAUSA(E2));
  const r = await ocultarEvento(s, String(id), !!ocultar, motivoOk(motivo), k);
  if (r.err) return no(r.err);
  listo();
  if (k === "seguridad") return { ok: true, mensaje: E2("Oculto por seguridad. Lo que no había empezado se canceló con su devolución completa, y los pagos de eventos del organizador quedan congelados: el caso está en Colas.", "Hidden for safety. What had not started was cancelled with a full refund, and the organizer’s event payouts are frozen: the case is in Queues.") };
  return { ok: true, mensaje: ocultar ? E2("Oculto del módulo. El organizador recibe el motivo y puede apelar.", "Hidden from the module. The organizer gets the reason and can appeal.") : E2("Visible otra vez.", "Visible again.") };
}

/* S-46 · Lo que pasaría al ocultarlo por seguridad, antes de confirmar: a cuántas personas se les devuelve y cuánto. */
export async function evtPrevioOcultar(id: string): Promise<{ personas: number; centavos: number; empezadas: number } | null> {
  const s = await requerir("evt", "retirar");
  return (await import("@/lib/frenar")).previoEvento(s, String(id));
}
/* S-46 · Los pagos de eventos congelados de un organizador (Colas › Pagos de eventos retenidos): soltarlos o dejarlos así, con motivo (tx:aprobar). */
export async function evtPagosCongelados(negocio: string, soltar: boolean, motivo: string, que: "negocio" | "equipo" = "negocio", igual: string | null = null): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("tx", "aprobar");
  const F = await import("@/lib/frenar");
  const r: Awaited<ReturnType<typeof F.soltarPagosEvt>> = soltar ? await F.soltarPagosEvt(s, String(negocio), motivoOk(motivo), que === "equipo" ? "equipo" : "negocio", typeof igual === "string" ? igual : null) : await F.mantenerPagosEvt(s, String(negocio), motivoOk(motivo));
  if (r.err) return r.confirma ? { ok: false, mensaje: r.err, segunda: r.confirma } : no(r.err);
  revalidatePath("/admin/eventos/liquidaciones"); revalidatePath("/admin/colas");
  return { ok: true, mensaje: soltar ? E2("Sueltos: cada pago sale en su día.", "Released: each payout goes out on its day.") : E2("Siguen congelados. Se sueltan desde la ficha 360° del negocio › Dinero.", "Still frozen. Release them from the business 360° › Money.") };
}
/* S-46 · Un pago en revisión de ese caso que se queda como está, con motivo (tx:aprobar). Devolverlo se hace en Transacciones. */
export async function pagoRevisionDejar(negocio: string, numero: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("tx", "aprobar");
  const r = await (await import("@/lib/pago-en-revision")).dejarPago(s, String(negocio), String(numero), motivoOk(motivo));
  if (r.err) return no(E2(r.err.es, r.err.en));
  revalidatePath("/admin/colas");
  return { ok: true, mensaje: E2("Se queda como está. La persona ya recibió la respuesta.", "It stays as it is. The customer has the answer.") };
}

export async function evtOrganizador(negocio: string, paso: "verificar" | "quitar_verificado" | "bloquear" | "desbloquear", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", paso === "bloquear" || paso === "desbloquear" ? "retirar" : "aprobar");
  if (!["verificar", "quitar_verificado", "bloquear", "desbloquear"].includes(paso)) return no(E2("Ese paso no existe.", "That step does not exist."));
  const r = await organizadorPaso(s, String(negocio), paso, motivoOk(motivo));
  if (r.err) return no(r.err);
  listo();
  revalidatePath(`/admin/negocios/${negocio}`);
  return { ok: true, mensaje: paso === "verificar" ? E2("Verificado: sus eventos se publican al enviarlos.", "Verified: their events are published as soon as they send them.") : paso === "quitar_verificado" ? E2("Sus eventos vuelven a pasar por revisión.", "Their events go through review again.") : paso === "bloquear" ? E2("Bloqueado. El negocio recibe el motivo y puede apelar.", "Blocked. The business gets the reason and can appeal.") : E2("Puede publicar otra vez.", "They can publish again.") };
}

/* 6c · Buscar boleto: Reenviar (evt:editar) · Reemitir (evt:editar; sube la versión del QR) · Anular con motivo (evt:retirar). */
export async function evtBoleto(code: string, paso: "reenviar" | "reemitir" | "anular", motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", paso === "anular" ? "retirar" : "editar");
  if (!["reenviar", "reemitir", "anular"].includes(paso)) return no(E2("Ese paso no existe.", "That step does not exist."));
  const r = await (await import("@/lib/boletos-admin")).accionBoletoAdmin(s, String(code), paso, motivoOk(motivo));
  if (r.err) return r.abrir ? { ok: false, mensaje: E2(r.err, r.en ?? r.err), abrir: { clase: "ticket", id: String(code) } } : no(r.err);
  revalidatePath("/admin/eventos");
  return { ok: true, mensaje: paso === "reenviar" ? E2("Le llegó un aviso con sus boletos.", "They got a notice with their tickets.") : paso === "reemitir" ? E2("QR nuevo. El anterior ya no entra; le avisamos.", "New QR. The old one no longer works; we let them know.") : E2("Boleto anulado. Le avisamos con el motivo.", "Ticket voided. We let them know, with the reason.") };
}

/* 6e · La ficha del evento: «Cancelar y devolver todo» (regla del módulo: cancela el evento → devolución total; evt:retirar, Admin) y
   «Congelar ventas» / «Descongelar» (evt:editar): el organizador no la reabre. Todo con motivo, aviso y auditoría; el dinero lo decide
   lib/evt-cambios.ts (idempotente por orden, reanudable por el barrido). Solo eventos de las ciudades de quien decide.
   20 nov (evt6e en la CI) · La auditoría entra EN la transacción del cambio (alGuardar), como en el panel: antes se escribía aparte, después de
   las devoluciones y los avisos (hasta 20 s); en ese hueco la cancelación ya se veía sin su renglón y, si el servidor caía ahí, quedaba sin
   auditoría. Lo devuelto y lo pendiente quedan en la cancelación misma (event_cancellations). Guardián auditoriaDelAdminConElCambio. */
export async function evtCancelarAdmin(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", "retirar");
  // 11 dic (QA6) · Cancelar devuelve todos los boletos: el motivo con la regla de lib/dinero-comun (más de 500 se rechaza, no se recorta). Guardián dineroEntradaEstricta.
  const mo = motivoDinero(motivo, { min: 4, max: 500 });
  if (!mo.ok && sinControl(motivo).length < 4) return no(E2("Escribe el motivo: lo ven los que iban.", "Write the reason: the people who were going see it."));
  if (!mo.ok) return no(E2(mo.msg.es, mo.msg.en));
  const m = mo.m;
  // 30 nov (0260 · LAUNCH 9b «Fusión 0258: lo que queda», (3)) · Ni cancelar un evento de su propio negocio (cancelarEvento es también la del panel, donde
  // el dueño cancela lo suyo: la regla va aquí, en la acción del Super Admin). Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, await negocioDelEvento(String(id)))) return no(E2("Este evento es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This event is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member does it."));
  const r = await (await import("@/lib/evt-cambios")).cancelarEvento({ tipo: "admin", userId: s.id, cities: s.cities }, String(id), "event", null, "admin", m,
    (c, g) => auditar(c, { actor: s.id, action: "evento.cancelar", targetKind: "event", targetId: String(id), after: { por_devolver: g.porDevolver, regla: "cancela el evento → devolución total" }, reason: m }));
  if (!r.ok) return no(r.msg.es);
  listo();
  return { ok: true, mensaje: r.pendientes ? E2(`Cancelado. ${r.devueltas} órdenes devueltas; las ${r.pendientes} que faltan las sigue el barrido.`, `Canceled. ${r.devueltas} orders refunded; the sweep follows the remaining ${r.pendientes}.`) : E2(`Cancelado. ${r.devueltas} órdenes devueltas al 100 %; avisamos a cada persona en To'Latino.`, `Canceled. ${r.devueltas} orders refunded in full; we notify each person in To'Latino.`) };
}
export async function evtCongelar(id: string, congelar: boolean, motivo: string): Promise<ResAdm> {
  const s = await requerir("evt", "editar");
  const m = motivoOk(motivo);
  // 30 nov (0260) · Ni congelar ni descongelar la venta de un evento de su propio negocio (congelarVenta es también la del panel). Guardián equipoNoActuaSobreSuNegocio.
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (await esSuNegocio(db(), s.id, await negocioDelEvento(String(id)))) return no(E2("Este evento es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This event is from a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member does it."));
  const r = await (await import("@/lib/evt-cambios")).congelarVenta({ tipo: "admin", userId: s.id, cities: s.cities }, String(id), !!congelar, m,
    (c) => auditar(c, { actor: s.id, action: congelar ? "evento.venta.congelar" : "evento.venta.descongelar", targetKind: "event", targetId: String(id), after: { venta: congelar ? "congelada" : "abierta" }, reason: m }));
  if (!r.ok) return no(r.msg.es);
  listo();
  return { ok: true, mensaje: congelar ? E2("Venta congelada. El organizador recibe el motivo y no la puede reabrir.", "Sale frozen. The organizer gets the reason and cannot reopen it.") : E2("Venta abierta otra vez.", "Sales open again.") };
}

/* 6e · Liquidaciones de eventos (Finanzas: tx:aprobar retiene o suelta; tx:exportar baja el CSV). */
export async function liqRetener(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("tx", "aprobar");
  const r = await (await import("@/lib/evt-liquidacion")).retenerLiquidacion(s, String(id), motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/eventos/liquidaciones");
  return { ok: true, mensaje: E2("Retenida. El organizador ve el motivo en Cobros.", "On hold. The organizer sees the reason in Payments.") };
}
export async function liqSoltar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("tx", "aprobar");
  const r = await (await import("@/lib/evt-liquidacion")).soltarLiquidacion(s, String(id), motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/eventos/liquidaciones"); revalidatePath("/admin/colas");
  return { ok: true, mensaje: E2("Soltada: se paga en el siguiente barrido si la fecha ya llegó a su día de pago.", "Released: it is paid in the next sweep if the date has reached its payout day.") };
}
export async function liqCsv(st: string | null, q: string): Promise<ResAdm & { archivo?: string; nombre?: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("tx", "exportar");
  const L = await import("@/lib/evt-liquidacion"), { csv } = await import("@/lib/csv");
  const d = await L.liquidacionesAdmin(s, st, String(q ?? ""));
  await tx((c) => auditar(c, { actor: s.id, action: "evento.liquidaciones_exportar", targetKind: "report", targetId: "liquidaciones", after: { filas: d.filas.length }, reason: "Exportar liquidaciones de eventos" }));
  return { ok: true, mensaje: E2("Descargado. Quedó en la auditoría.", "Downloaded. It's in the audit log."), archivo: csv(L.CSV_LIQ, L.liquidacionesCsv(d.filas)), nombre: `tolatino-liquidaciones-eventos-${hoyEn()}.csv` };
}

/* 6e · Colas › «Organizadores que cancelan»: bloquear la publicación (evt:retirar; avisa con el motivo y se puede apelar) o cerrar como
   revisado. Decide quien puede decidir colas (colas:aprobar) en sus ciudades. */
export async function evtCasoCancela(caso: string, bloquear: boolean, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("colas", "aprobar");
  if (bloquear && !s.puede("evt", "retirar")) return no(E2("Tu rol no bloquea organizadores.", "Your role does not block organizers."));
  const m = motivoOk(motivo);
  if (m.length < 4) return no(E2("Escribe el motivo.", "Write the reason."));
  const q = (await db().query<{ biz: string | null; city: string | null; st: string }>(`select business_id as biz, city_id as city, status as st from queue_items where id = $1::bigint and queue = 'evtcx'`, [String(caso)])).rows[0];
  if (!q || !q.biz || (s.cities.length && (!q.city || !s.cities.includes(q.city)))) return no(E2("Ese caso no existe.", "That case does not exist."));
  if (q.st !== "open") return no(E2("Este caso ya se decidió.", "This case has already been decided."));
  // 30 nov (0260) · Ni el caso de un organizador que es su propio negocio (bloquearlo o cerrarlo como revisado). Guardián equipoNoActuaSobreSuNegocio.
  if (await esSuNegocio(db(), s.id, q.biz)) return no(E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it."));
  if (bloquear) { const r = await organizadorPaso(s, q.biz, "bloquear", m); if (r.err) return no(r.err); }
  await tx(async (c) => {
    await c.query(`update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = $4, decided_at = now() where id = $1::bigint and status = 'open'`, [String(caso), bloquear ? "bloquear" : "revisado", m, s.id]);
    await auditar(c, { actor: s.id, action: bloquear ? "evento.cola_cancela.bloquear" : "evento.cola_cancela.revisado", targetKind: "case", targetId: String(caso), city: q.city, before: { caso: "abierto" }, after: { caso: bloquear ? "organizador bloqueado" : "revisado, sin cambios" }, reason: m });
  });
  listo();
  return { ok: true, mensaje: bloquear ? E2("Bloqueado. El organizador recibe el motivo y puede apelar.", "Blocked. The organizer gets the reason and can appeal.") : E2("Caso cerrado como revisado.", "Case closed as reviewed.") };
}

/* 6j · La ficha del evento: «Ajustar cupo» (un tipo, una mesa o el aforo del día de UNA fecha; nunca por debajo de lo vendido) y «Extender
   ventas» (la venta en línea de esa fecha cierra a las puertas o al empezar; nunca después: en la puerta no se vende). evt:editar, con
   motivo, aviso al organizador, event_changes y auditoría (lib/evt-admin.ts). */
export async function evtCupo(fecha: string, kind: string, ref: string | null, cantidad: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", "editar");
  if (kind !== "tipo" && kind !== "mesa" && kind !== "dia" && kind !== "rsvp") return no(E2("Ese cupo no existe.", "That slot does not exist."));
  const r = await (await import("@/lib/evt-admin")).ajustarCupo(s, String(fecha), kind, ref == null ? null : String(ref), String(cantidad ?? ""), motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  listo();
  return { ok: true, mensaje: r.msg };
}
export async function evtExtenderVenta(fecha: string, hasta: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await requerir("evt", "editar");
  if (hasta !== "doors" && hasta !== "start") return no(E2("Elige hasta cuándo.", "Pick until when."));
  const r = await (await import("@/lib/evt-admin")).extenderVenta(s, String(fecha), hasta, motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  listo();
  return { ok: true, mensaje: r.msg };
}

/* 6j · Catálogo de formatos y géneros (hueco #8): solo un Admin (evt:retirar), con motivo y auditoría; nada se borra (se apaga). */
export async function evtFormato(key: string, p: { es: string; en: string; subEs: string; subEn: string; on: boolean }, motivo: string): Promise<ResAdm> {
  const s = await requerir("evt", "retirar");
  const r = await (await import("@/lib/evt-admin")).formatoGuardar(s, String(key), { es: String(p?.es ?? ""), en: String(p?.en ?? ""), subEs: String(p?.subEs ?? ""), subEn: String(p?.subEn ?? ""), on: p?.on === true }, motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/eventos/catalogo");
  return { ok: true, mensaje: r.msg };
}
export async function evtFormatoCategoria(key: string, cat: string, on: boolean, motivo: string): Promise<ResAdm> {
  const s = await requerir("evt", "retirar");
  const r = await (await import("@/lib/evt-admin")).formatoCategoria(s, String(key), String(cat), on === true, motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/eventos/catalogo");
  return { ok: true, mensaje: r.msg };
}
export async function evtGenero(key: string | null, p: { es: string; en: string; on: boolean; mover?: number }, motivo: string): Promise<ResAdm> {
  const s = await requerir("evt", "retirar");
  const mover = p?.mover === -1 ? -1 : p?.mover === 1 ? 1 : 0;
  const r = await (await import("@/lib/evt-admin")).generoGuardar(s, key == null ? null : String(key), { es: String(p?.es ?? ""), en: String(p?.en ?? ""), on: p?.on === true, mover }, motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/eventos/catalogo");
  return { ok: true, mensaje: r.msg };
}

/* 6j · Confianza › Fraude › señales de Eventos: «Abrir caso» → Colas › Reportes de usuario (regla evt). Quien edita personas (usr:editar). */
export async function evtCasoSenal(userId: string, kind: string, motivo: string): Promise<ResAdm> {
  const s = await requerir("usr", "editar");
  const r = await (await import("@/lib/evt-admin")).abrirCasoEvt(s, String(userId), String(kind), motivoOk(motivo));
  if (!r.ok) return no(r.msg);
  revalidatePath("/admin/confianza"); revalidatePath("/admin/colas");
  return { ok: true, mensaje: r.msg };
}
