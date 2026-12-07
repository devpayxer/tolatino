"use server";
/* 9w-12i4 · Super Admin › el detalle de un envío › «Cancelar» y «Volver a buscar» (plan §6.5, «Operación en vivo»). Cada acción comprueba la sesión y el permiso
   («Transacciones › aprobar») y le pasa a la función el motivo que recibió; la función vuelve a pedir el permiso, mira la ciudad del rol y lo suyo (su persona o
   un negocio suyo) y deja la auditoría. Cancelar suelta lo retenido por sinRepartidorDetalle; lo ya cobrado se devuelve en la misma acción («Cancelar y
   devolver», 9w-12p2: el camino de «Devolver al cliente») o después con «Devolver al cliente» de cada cobro (repDevolver). */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cambiarCadaSemanaEquipo } from "@/lib/cada-semana-admin";
import { cancelarEnvioEquipo, volverABuscarEquipo } from "@/lib/reparto-admin-vivo";
import { abrirCodigoEquipo } from "@/lib/reparto-codigo-admin";
import type { ResAdm } from "./acciones-colas";
import { idioma } from "@/lib/idioma";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "@/lib/dinero-comun";

const no = (mensaje: string): ResAdm => ({ ok: false, mensaje });
const listo = () => { revalidatePath("/admin/transacciones"); revalidatePath("/admin/repartidores"); };

/* Cancelar el envío entero (todos sus tramos en pie, antes de recoger), sin cobrarle nada a nadie. 9w-12p2 · `devolver`: la llave de la hoja cuando quien
   cancela eligió «Cancelar y devolver»: lo ya cobrado de esos tramos se devuelve en la misma acción (los montos los decide el servidor). Vacía: solo cancelar. */
export async function envioCancelar(numero: string, motivo: string, devolver: string = ""): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no cancela envíos.", "Your role does not cancel deliveries."));
  const llave = String(devolver ?? "") || null;
  const r = await cancelarEnvioEquipo(s, String(numero ?? ""), String(motivo ?? ""), llave);
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  const d = r.devuelto, money = usd;
  const devuelto = d && d.centavos > 0
    ? (d.enCamino || d.fallidas
      ? E2(` Se devuelven ${money(d.centavos)} al cliente:${d.enCamino ? " una parte va en camino (si Stripe no contesta, la volvemos a intentar solos)" : ""}${d.fallidas ? `${d.enCamino ? ";" : ""} Stripe no aceptó ${d.fallidas === 1 ? "una devolución" : `${d.fallidas} devoluciones`} y el equipo de dinero ya lo sabe` : ""}.`,
          ` ${money(d.centavos)} is being refunded to the customer:${d.enCamino ? " part of it is on its way (if Stripe does not answer, we will try again on our own)" : ""}${d.fallidas ? `${d.enCamino ? ";" : ""} Stripe did not accept ${d.fallidas === 1 ? "one refund" : `${d.fallidas} refunds`} and the money team already knows` : ""}.`)
      : E2(` Se le devolvieron ${money(d.centavos)} al cliente.`, ` ${money(d.centavos)} was refunded to the customer.`))
    : "";
  const cobros = r.capturados ? E2(` Hay ${r.capturados === 1 ? "1 cobro ya capturado" : `${r.capturados} cobros ya capturados`}: se devuelven con «Devolver al cliente».`, ` ${r.capturados === 1 ? "1 charge was already captured" : `${r.capturados} charges were already captured`}: refund ${r.capturados === 1 ? "it" : "them"} with “Refund the customer”.`) : "";
  // 9w-12r1 · Lo que pasa lo que se devuelve sin segunda firma queda por aprobar: no sale hasta que otra persona del equipo lo apruebe.
  const firma = d && d.porAprobar ? E2(` ${money(d.centavosPorAprobar)} queda${d.porAprobar === 1 ? "" : "n"} por aprobar: pasa lo que se devuelve sin segunda firma y no sale hasta que otra persona del equipo lo apruebe (Transacciones › Devoluciones por aprobar).`,
    ` ${money(d.centavosPorAprobar)} is waiting for approval: it is over what can be refunded without a second signature and nothing goes out until another team member approves it (Transactions › Refunds to approve).`) : "";
  const suelto = r.quedan ? E2(" Lo retenido todavía no se soltó del todo: el sistema lo vuelve a intentar solo.", " The held money is not fully released yet: the system retries on its own.") : "";
  const base = d && d.centavos > 0 ? E2("Cancelado y devuelto. Quedó en la auditoría.", "Canceled and refunded. It’s in the audit log.")
    : d && d.porAprobar ? E2("Cancelado. La devolución espera una segunda firma. Quedó en la auditoría.", "Canceled. The refund is waiting for a second signature. It’s in the audit log.")
    // 9w-12p2 · Pidió devolver y no quedaba nada: otra persona ya lo devolvió (o va en camino) mientras tanto.
    : d && !r.capturados ? E2("Cancelado. Lo cobrado ya estaba devuelto o va en camino: no se devolvió nada más. Quedó en la auditoría.", "Canceled. What was charged was already refunded or is on its way: nothing more was refunded. It’s in the audit log.")
    : r.capturados ? E2("Cancelado. Lo retenido se suelta. Quedó en la auditoría.", "Canceled. Held money is released. It’s in the audit log.")
    : E2("Cancelado. No se cobró nada y lo retenido se suelta. Quedó en la auditoría.", "Canceled. Nothing was charged and held money is released. It’s in the audit log.");
  return { ok: true, mensaje: base + devuelto + firma + cobros + suelto };
}

/* «Volver a buscar» un tramo que nadie tomó: otra vez «buscando», con su primera ronda. */
export async function tramoRebuscar(tramo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no vuelve a buscar repartidor.", "Your role does not search for a driver again."));
  const r = await volverABuscarEquipo(s, String(tramo ?? ""), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Buscando otra vez. Quedó en la auditoría.", "Searching again. It’s in the audit log.") };
}

/* 9w-12l2 · «Cada semana» (Mandao repetido): pausarlo o terminarlo desde el Super Admin, con motivo y auditoría. Nada se borra. */
export async function cadaSemanaCambiar(id: string, a: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (x: string, y: string) => dosIdiomas(es, x, y);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no cambia los «Cada semana».", "Your role does not change the weekly errands."));
  if (a !== "paused" && a !== "ended") return no(E2("Esa acción no existe.", "That action does not exist."));
  const r = await cambiarCadaSemanaEquipo(s, String(id ?? ""), a, String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  revalidatePath("/admin/transacciones");
  return { ok: true, mensaje: a === "paused" ? E2("Pausado. Quedó en la auditoría.", "Paused. It’s in the audit log.") : E2("Terminado. Quedó en la auditoría.", "Ended. It’s in the audit log.") };
}

/* 9w-12q1 · «Abrir el código»: el código de entrega de un tramo que se bloqueó por intentos. Con motivo, una vez por tramo y con auditoría (lo decide la base). */
export async function tramoCodigoAbrir(tramo: string, motivo: string): Promise<ResAdm> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const s = await staff();
  if (!s || !s.puede("tx", "aprobar")) return no(E2("Tu rol no abre códigos.", "Your role does not open codes."));
  if (!/^[0-9]{1,18}$/.test(String(tramo ?? ""))) return no(E2("Ese viaje no existe.", "That trip does not exist."));
  const r = await abrirCodigoEquipo(s, String(tramo), String(motivo ?? ""));
  if (!r.ok) return no(es ? r.msg.es : r.msg.en);
  listo();
  return { ok: true, mensaje: E2("Código abierto. El repartidor ya puede intentar otra vez y se le avisó. Quedó en la auditoría.", "Code opened. The driver can try again and was notified. It’s in the audit log.") };
}
