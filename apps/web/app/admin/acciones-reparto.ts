"use server";
/* 9w-9b · Super Admin › lo del reparto que ya existía en el servidor y no tenía pantalla: devolver al cliente, ajuste y reclamo del libro (9w-2), «Quitar y
   reasignar» un tramo (9w-4), revisar un documento y decidir una verificación de antecedentes (9w-5). Cada acción comprueba la sesión y el permiso, y le pasa
   a la función de siempre el motivo que recibió (nada fijo ni vacío; guardián adminDineroConMotivo): la función vuelve a pedir el permiso, mira la ciudad
   del rol y deja la auditoría. Lo suyo (su persona o un negocio suyo) lo decide otra persona del equipo. */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { PASOS_QUITABLES } from "@/lib/admin-reparto-9w";
import { asientoDelEquipo, decidirAjuste, decidirDevolucionFirma, devolverTramo } from "@/lib/repartidor-dinero";
import { reasignarTramo } from "@/lib/repartidor-ofertas";
import { revocarLinkEquipo } from "@/lib/reparto-links-admin";
import { decidirAntecedentes, enlaceDocumento, retirarAntecedentes, revisarDocumento, RECHAZOS, type Rechazo } from "@/lib/repartidor-papeles";
import { db } from "@/lib/db";
import { esSuPersona } from "@/lib/su-persona";
import { ETAPA1_MSG, segundaEtapaAbierta } from "@/lib/reparto-etapa";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { leerDinero } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const ID = /^[0-9]{1,18}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listo = () => { revalidatePath("/admin/repartidores"); revalidatePath("/admin/transacciones"); revalidatePath("/admin/colas"); revalidatePath("/admin/confianza"); };
/* La nota de quien revisa (papeles y antecedentes): obligatoria, de 3 a 300 letras, ANTES de hacer nada (la función la vuelve a mirar y la audita en su misma transacción). */
const notaValida = (m: unknown) => { const x = String(m ?? "").replace(/\s+/g, " ").trim(); return x.length >= 3 && x.length <= 300; };
/* «12.50» o «-3» (dólares) a centavos; lo mal escrito se dice y no llega a la función (23 dic, ADM-10). El ajuste lleva signo; la devolución y el reclamo, no. */
const monto$ = (t: unknown, signo = false) => leerDinero(t, { min: signo ? -9999.99 : 0, max: 9999.99, signo });

/* Seguridad · S-65 */
const vistoVale = (n: unknown): n is number => Number.isInteger(n); // un saldo puede ser negativo
const SIN_VISTO: [string, string] = ["Actualiza la pantalla antes de seguir.", "Refresh the screen before continuing."];
/* Devolver al cliente (todo o parte) un cobro de un tramo. El repartidor no pierde nada: To'Latino lo absorbe. */
export async function repDevolver(cobro: string, monto: string, motivo: string, llave: string, visto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));
  if (!ID.test(String(cobro ?? ""))) return no(E2("Ese cobro ya no está.", "That charge is no longer there."));
  if (!vistoVale(visto)) return no(E2(...SIN_VISTO));
  // 5 dic (9w-12d; revisión de Opus a 9w-9b) · La ciudad del rol, «su persona» (lo pidió o lo lleva) y «su negocio» los mira devolverTramo por sí misma,
  // con el cobro bloqueado: cualquier otra entrada que la llame queda igual de cubierta.
  const n = monto$(monto);
  if (!n.ok) return no(E2(n.msg.es, n.msg.en));
  const r = await devolverTramo(s, String(cobro), n.v, String(motivo ?? ""), String(llave ?? ""), visto);
  if (!r.ok) { listo(); return { ok: false, mensaje: es ? r.msg.es : r.msg.en, ...(r.otra ? { otra: true as const } : {}) }; }
  listo();
  // 9w-12r1 · Pasa lo que se devuelve sin segunda firma (0310): queda por aprobar, no sale todavía.
  if (r.porAprobar) return { ok: true, mensaje: E2("Queda por aprobar: pasa lo que se devuelve sin segunda firma y no sale hasta que otra persona del equipo la apruebe (Transacciones › Devoluciones por aprobar). Quedó en la auditoría.",
    "Waiting for approval: it is over what can be refunded without a second signature and nothing goes out until another team member approves it (Transactions › Refunds to approve). It’s in the audit log.") };
  return { ok: true, mensaje: E2("Devuelto al cliente. Quedó en la auditoría.", "Refunded to the customer. It’s in the audit log.") };
}

/* 9w-12r1 · Aprobar o rechazar una devolución por aprobar (segunda firma, 0310): «Transacciones › aprobar», otra persona del equipo, con nota. La función lo
   vuelve a exigir todo con la devolución bloqueada (decidirDevolucionFirma) y la base también (devolucion_firma_puede). */
export async function repDevolucionDecidir(id: string, aprobar: boolean, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no devuelve dinero.", "Your role does not refund money."));
  if (!ID.test(String(id ?? ""))) return no(E2("Esa devolución ya no está.", "That refund is no longer there."));
  const r = await decidirDevolucionFirma(s, String(id), aprobar === true, String(nota ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  if (aprobar !== true) return { ok: true, mensaje: E2("Rechazada: no sale. Quedó en la auditoría.", "Rejected: it doesn’t go out. It’s in the audit log.") };
  return { ok: true, mensaje: r.st === "done" ? E2("Aprobada y devuelta al cliente. Quedó en la auditoría.", "Approved and refunded to the customer. It’s in the audit log.")
    : r.st === "failed" ? E2("Aprobada, pero Stripe no aceptó la devolución. El equipo de dinero ya lo sabe.", "Approved, but Stripe did not accept the refund. The money team already knows.")
    : E2("Aprobada. La devolución va en camino; si Stripe no contesta, la volvemos a intentar solos.", "Approved. The refund is on its way; if Stripe does not answer, we will try again on our own.") };
}

/* Un ajuste (+ o −) en el libro de un repartidor, con su nota. Nunca deja el saldo bajo cero. */
export async function repAjuste(uid: string, monto: string, nota: string, llave: string, visto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no mueve el saldo de un repartidor.", "Your role does not change a driver’s balance."));
  if (!(await segundaEtapaAbierta())) return no(es ? ETAPA1_MSG.es : ETAPA1_MSG.en); // 9dd-5 · el libro del independiente es de la segunda etapa (el fijo cobra del negocio, no del libro)
  if (!UUID.test(String(uid ?? ""))) return no(E2("No encontramos esa cuenta.", "We could not find that account."));
  if (await esSuPersona(db(), s.id, uid)) return no(E2("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it."));
  if (!vistoVale(visto)) return no(E2(...SIN_VISTO));
  const n = monto$(monto, true);
  if (!n.ok) return no(E2(n.msg.es, n.msg.en));
  const r = await asientoDelEquipo(s, { repartidor: String(uid), visto, clase: "adjustment", centavos: n.v, nota: String(nota ?? ""), llave: `adm-${String(llave ?? "")}` });
  if (!r.ok) { listo(); return no(es ? r.msg.es : r.msg.en); }
  listo();
  // 9w-12j3 · La misma llave de un pedido que ya existía: lo que de verdad pasó con él (rechazado o vencido llegan como «no» con sus palabras).
  if (r.ya === "approved") return { ok: true, mensaje: E2("Ese ajuste ya se aprobó: está en el libro.", "That adjustment was already approved: it’s in the ledger.") };
  if (r.ya === "pending") return { ok: true, mensaje: E2("Ese ajuste ya está por aprobar: otra persona del equipo lo aprueba en Transacciones › Ajustes por aprobar.", "That adjustment is already waiting for approval: another team member approves it in Transactions › Adjustments to approve.") };
  // 9w-12i3 (B9) · Pasó el tope del día de esta persona: no entró al libro; queda por aprobar por otra persona del equipo (en el 360° y en la cola).
  if (r.porAprobar) return { ok: true, mensaje: E2("Pasa tu tope del día: quedó por aprobar. Otra persona del equipo lo aprueba en este 360° o en Transacciones › Ajustes por aprobar.", "It’s over your daily cap: it’s waiting for approval. Another team member approves it in this 360° or in Transactions › Adjustments to approve.") };
  return { ok: true, mensaje: E2("Ajuste anotado en el libro. Quedó en la auditoría.", "Adjustment written to the ledger. It’s in the audit log.") };
}

/* 9w-12i3 (B9) · Aprobar o rechazar un ajuste que pasó el tope del día de quien lo pidió: otra persona del equipo con «Transacciones › aprobar», con nota.
   La función lo vuelve a exigir todo (no quien lo pidió, ni su propia persona, su ciudad) y lo audita. */
export async function repAjusteDecidir(pedido: string, aprobar: boolean, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no mueve el saldo de un repartidor.", "Your role does not change a driver’s balance."));
  if (!ID.test(String(pedido ?? ""))) return no(E2("Ese ajuste ya no está.", "That adjustment is no longer there."));
  const r = await decidirAjuste(s, String(pedido), aprobar === true, String(nota ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: aprobar === true ? E2("Aprobado: el ajuste entró al libro. Quedó en la auditoría.", "Approved: the adjustment is in the ledger. It’s in the audit log.") : E2("Rechazado: no entró al libro. Quedó en la auditoría.", "Rejected: it didn’t go into the ledger. It’s in the audit log.") };
}

/* Un reclamo al repartidor: un monto de UN tramo, siempre negativo y nunca por debajo de cero. */
export async function repReclamo(uid: string, tramo: string, monto: string, nota: string, llave: string, visto: number): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no mueve el saldo de un repartidor.", "Your role does not change a driver’s balance."));
  if (!UUID.test(String(uid ?? "")) || !ID.test(String(tramo ?? ""))) return no(E2("Elige el tramo del reclamo.", "Choose the leg the clawback is for."));
  if (await esSuPersona(db(), s.id, uid)) return no(E2("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it."));
  if (!vistoVale(visto)) return no(E2(...SIN_VISTO));
  const n = monto$(monto);
  if (!n.ok) return no(E2(n.msg.es, n.msg.en));
  const c = -n.v;
  const r = await asientoDelEquipo(s, { repartidor: String(uid), visto, clase: "clawback", centavos: c, nota: String(nota ?? ""), llave: `adm-${String(llave ?? "")}`, tramo: String(tramo) });
  if (!r.ok) { listo(); return no(es ? r.msg.es : r.msg.en); }
  listo();
  return { ok: true, mensaje: E2("Reclamo anotado en el libro. Quedó en la auditoría.", "Clawback written to the ledger. It’s in the audit log.") };
}

/* «Quitar y reasignar»: el tramo vuelve a buscar sin su repartidor (aceptado o en la recogida; buscando u ofrecido no tiene a quién; después de recoger, no). */
export async function tramoQuitar(tramo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no reasigna tramos.", "Your role does not reassign legs."));
  if (!ID.test(String(tramo ?? ""))) return no(E2("Ese viaje no existe.", "That trip does not exist."));
  // Solo con repartidor y antes de recoger: la función de siempre no mueve otro estado pero contesta «bien» (y audita), así que se pregunta aquí.
  const e = (await db().query<{ estado: string }>(`select l.status as estado from delivery_legs l join shipments sh on sh.operation_id = l.operation_id where l.id = $1::bigint and ($2::text[] is null or sh.city_id = any($2::text[]))`, [tramo, s.cities.length ? s.cities : null])).rows[0];
  if (!e || !PASOS_QUITABLES.has(e.estado)) return no(E2("Ese tramo no tiene repartidor que quitar: solo se quita aceptado o en la recogida (después de recoger lo termina soporte).", "That leg has no driver to remove: only accepted or at pickup (once picked up, support finishes it)."));
  const r = await reasignarTramo({ userId: s.id, staff: s }, String(tramo), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Quitado. El tramo vuelve a buscar repartidor y quedó en la auditoría.", "Removed. The leg goes back to looking for a driver and it’s in the audit log.") };
}

/* 9w-12h3 · Revocar un link del envío (el de la otra persona, el de quien envía o el de «Compartir»): deja de abrir. Con motivo y auditoría; lo suyo lo decide otra persona. */
export async function lkRevocar(link: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no revoca links.", "Your role does not revoke links."));
  if (!ID.test(String(link ?? ""))) return no(E2("Ese link ya no está.", "That link is no longer there."));
  const r = await revocarLinkEquipo(s, String(link), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Link revocado: ya no abre. Quedó en la auditoría.", "Link revoked: it no longer opens. It’s in the audit log.") };
}

/* Papeles: el enlace de 5 minutos para ver un documento (queda atado a esta sesión) y la revisión. */
export async function papelEnlace(id: string): Promise<{ ok: true; url: string } | { ok: false; mensaje: string }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  // El archivo de una licencia lo abre solo quien lo revisa (Repartidores › aprobar, en su ciudad: enlaceDocumento lo vuelve a exigir). Con solo «ver»
  // se dice así, no «ya no está».
  if (!s || !s.puede("dlv", "aprobar")) return { ok: false, mensaje: E2("Tu rol ve la cola, pero no abre los documentos: los abre quien los revisa.", "Your role sees the queue but does not open documents: whoever reviews them does.") };
  const e = await enlaceDocumento(s.id, String(id ?? ""), s);
  return e ? { ok: true, url: e.url } : { ok: false, mensaje: E2("Ese documento ya no está.", "That document is no longer there.") };
}
export async function papelRevisar(id: string, aprobar: boolean, rechazo: string | null, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("dlv", "aprobar")) return no(E2("Tu rol no revisa documentos.", "Your role does not review documents."));
  if (!notaValida(motivo)) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  // 5 dic (9w-12d) · La nota va DENTRO de la revisión (su `reason`, en la misma transacción): ya no se anota después en otra.
  // S-47 · Retenerlo: lo decide un Admin (lib/retencion-papel.ts), con la misma nota.
  if (aprobar !== true && rechazo === "menores") {
    const h = await (await import("@/lib/retencion-papel")).retenerDesdeCola(s, "documento", String(id ?? ""), String(motivo ?? "").trim());
    if (!h.ok) return no(es ? h.msg.es : h.msg.en);
    listo();
    return { ok: true, mensaje: E2("Quitado y conservado aparte. Lo decide un Admin.", "Removed and kept separately. An Admin decides.") };
  }
  const r = await revisarDocumento(s, String(id ?? ""), aprobar === true ? { aprobar: true, nota: String(motivo ?? "") } : { aprobar: false, motivo: rechazo && rechazo in RECHAZOS ? (rechazo as Rechazo) : null, nota: String(motivo ?? "") });
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: aprobar === true ? E2("Aprobado. Le avisamos al repartidor.", "Approved. We let the driver know.") : E2("Rechazado. Le avisamos con el motivo que elegiste.", "Rejected. We let them know with the reason you chose.") };
}

/* Confianza: decidir «consider» (aprobar, o el aviso previo de la decisión adversa) y, tras la disputa, aprobar o el aviso final. */
export async function antDecidir(id: string, decision: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("conf", "aprobar")) return no(E2("Tu rol no decide verificaciones.", "Your role does not decide checks."));
  if (!notaValida(motivo)) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  const r = await decidirAntecedentes(s, String(id ?? ""), String(decision ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Decidido. Quedó en la auditoría.", "Decided. It’s in the audit log.") };
}

/* 10 dic (W4, LAUNCH «Retirar la verificación») · Retirar una verificación de antecedentes (Confianza › RETIRAR, 9w-12d): la persona vuelve a necesitar una para
   recibir como independiente. Con la nota (3 a 300 letras) ANTES de nada; retirarAntecedentes vuelve a exigir el permiso, la ciudad del rol, «nunca su persona»
   (esSuPersona) y deja la auditoría con el motivo en su misma transacción; el aviso a la persona sale de ahí. */
export async function antRetirar(id: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("conf", "retirar")) return no(E2("Tu rol no retira verificaciones.", "Your role does not withdraw checks."));
  if (!notaValida(motivo)) return no(E2("Escribe tu nota (de 3 a 300 letras): queda en la auditoría.", "Write your note (3 to 300 characters): it stays in the audit log."));
  const r = await retirarAntecedentes(s, String(id ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Verificación retirada. La persona vuelve a necesitar una y se le avisó. Quedó en la auditoría.", "Check withdrawn. The person needs a new one again and was notified. It’s in the audit log.") };
}

/* 9w-12n1 · «Revertir lo que sobra» de un pago a un repartidor con varias transferencias en Stripe (Repartidores › Pagos y costos). Mismo permiso que el
   resto del dinero (Transacciones › aprobar), con su nota. Aquí no entra ningún id de Stripe ni monto: el servidor vuelve a preguntar a Stripe y decide
   cuál vale y qué se revierte (lib/revision-pasarela.ts › revertirVarios); su persona lo decide otra persona del equipo. */
export async function repRevertirVarios(pago: string, nota: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money."));
  if (!ID.test(String(pago ?? ""))) return no(E2("Ese pago ya no está.", "That payout is no longer there."));
  const r = await (await import("@/lib/revision-pasarela")).revertirVarios(s, String(pago), String(nota ?? ""), E2);
  if (!r.ok) return no(r.msg);
  listo();
  return { ok: true, mensaje: r.msg };
}
