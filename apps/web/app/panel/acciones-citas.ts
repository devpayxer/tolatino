"use server";
import { db } from "@/lib/db";
import { NEGOCIO_DELICADO } from "@/lib/delicado-equipo";
import { respuestaSegunCobros } from "@/lib/sin-cobros";
import { respuestaDePedido } from "@/lib/palabra-pedido";
import { mismoOrigen } from "@/lib/cuenta";
import type { PoolClient } from "pg";
import { accesoPanel, type Acceso } from "@/lib/panel";
import { citaCambio, citaCorrige, citaEta, citaPaso, type PasoCita } from "@/lib/citas-flujo";
import { responderAyudaCita } from "@/lib/ayuda-cita";
import { citaPagoLocal, type Cierre, type ParteLocal } from "@/lib/cita-cierre";
import { cancelarCitaNegocio, horasNegocio, pasarCita, proponerHora, retirarHora, salidasNegocio, type HorasNegocio, type SalidasNegocio } from "@/lib/citas-negocio";
import { paraAsignar, relevar } from "@/lib/citas-relevo";
import type { DevCuenta } from "@/lib/devolucion-cancelar";
import { comoPagoL, esComoPago, type ComoPago } from "@/lib/pago-local";
import { proximaPoner } from "@/lib/salud-proxima";
import { sesionPoner } from "@/lib/salud-sesiones";
import { llamarAlCliente, type Ausencia } from "@/lib/no-pude-entrar";
import { pedirPararAlEquipo, retirarLoMandado } from "@/lib/estimado-silencio";
import { alFreno, Freno } from "@/lib/cierre-citas";
import { frenoPersona } from "@/lib/fuera-de-horario";
import type { Res } from "./acciones";
import { enteroDe, leerEntero, primerMal } from "@/lib/dinero-comun";

/* Citas desde el panel (Hoy, Clientes y el detalle): Confirmar / Otra hora / No puedo; Llegó / No llegó / Terminada;
   aceptar o no el cambio que pide el cliente. Pide «Hoy y pedidos» (ord). Todo queda en la auditoría. */
const no = (es: string, en: string): Res => ({ ok: false, mensaje: { es, en } });
const SIN_ACCESO = no("No tienes acceso a esta parte del panel.", "You don’t have access to this part of the dashboard.");
const PASOS = new Set<PasoCita>(["sehizo", "nosehizo", "confirmar", "otra", "nopuedo", "llego", "nollego", "terminada", "recibido", "camino", "llegue", "empezar", "listo", "entregado", "nadie", "noseguro", "deshacer"]);
const PASO_L: Record<PasoCita, string> = { sehizo: "Dijo que sí se hizo", nosehizo: "Dijo que no se hizo", confirmar: "Confirmada", otra: "Otra hora propuesta", nopuedo: "No se pudo", llego: "Llegó · en atención", nollego: "No llegó", terminada: "Terminada",
  recibido: "Carro recibido", camino: "Va en camino", llegue: "Llegó a la casa", empezar: "Trabajando", listo: "Listo", entregado: "Entregado", nadie: "No había nadie", deshacer: "Corrigió «No llegó»", noseguro: "Espera la decisión del paciente" };

async function entrar(id: unknown): Promise<Acceso | null> {
  if (!(await mismoOrigen())) return null;
  return typeof id === "string" ? accesoPanel(id, "ord") : null;
}
/* 9n · La auditoría va con el cliente de la transacción del cambio: entran juntos o ninguno (guardián auditoriaEnLaTransaccion). */
async function auditar(c: PoolClient, a: Acceso, action: string, after: unknown) {
  await c.query(
    `insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('user', $1, $2, 'business', $3, $4, null, $5::jsonb)`,
    [a.yo.id, action, a.negocio.id, a.negocio.city_id, JSON.stringify(after ?? null)]);
}

export async function citaResponder(id: string, numero: string, paso: PasoCita, millas?: number | string | null, cierre?: Cierre | null, ausencia?: Ausencia | null): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!PASOS.has(paso)) return no("Esa acción no existe.", "That action does not exist.");
  // 21 dic (Auto D-3, cambio 5) · «Recibí el carro» trae el millaje de entrada (opcional): solo entero; el servidor lo valida y lo anota sin decir nada del vehículo.
  const mi = paso === "recibido" && millas != null && String(millas).trim() !== "" ? enteroDe(millas) : null, malM = paso === "recibido" ? primerMal([millas, leerEntero]) : null;
  if (malM) return no(malM.es, malM.en);
  // 22 dic (Citas · dinero, D4 y D5) · Al cerrar: cómo le pagaron y, en Belleza con precio «desde», el precio final. Lo valida lib/cita-cierre.ts.
  const cierra = paso === "entregado" || paso === "terminada", fin = cierra && cierre && typeof cierre === "object" ? cierre : null;
  if (fin?.pago != null && !esComoPago(fin.pago)) return no("Elige cómo te pagó.", "Choose how they paid.");
  const ci: Cierre | null = fin ? { pago: fin.pago ?? null, final: fin.final == null ? null : Number(fin.final) } : null;
  const r = await citaPaso(a.negocio.id, String(numero ?? ""), paso, a.yo.id, async (c) => {
    if (paso === "confirmar") { const f = await frenoPersona(c, a.negocio.id, String(numero)); if (f) throw new Freno(f); } // no se confirma a nombre de quien ya no está
    // La auditoría dice lo que quedó escrito, no lo que mandó la pantalla (un precio que no aplica o un pago sin nada por pagar no se guardan).
    const q = cierra ? (await c.query<{ total: number; como: ComoPago | null }>(`select total_cents as total, coalesce(nullif(local_paid, 'unpaid'), counter_how, local_paid) as como from operations where business_id = $1 and number = $2 and kind = 'appointment'`, [a.negocio.id, String(numero)])).rows[0] : null;
    // DO-3 · Doctores: la auditoría no se borra nunca y un «No llegó» sí (6 meses): aquí queda «Cerrada», llegara o no.
    if (a.negocio.category_id === "NEG-SALUD" && (paso === "nollego" || paso === "terminada")) return auditar(c, a, "cita.cerrada", { cita: numero, estado: "Cerrada" });
    if (a.negocio.category_id === "NEG-SALUD" && paso === "deshacer") return auditar(c, a, "cita.abierta", { cita: numero, estado: "Abierta otra vez" });
    await auditar(c, a, `cita.${paso === "noseguro" ? "por_decidir" : paso}`, // sin decir que es por su seguro
      { cita: numero, estado: PASO_L[paso], ...(q ? { ...(a.negocio.category_id === "NEG-SALUD" ? {} : { total_cents: q.total }), ...(q.como ? { pago: comoPagoL(true)[q.como] } : {}) } : {}) });
  }, mi, ci, paso === "nadie" && ausencia && typeof ausencia === "object" ? ausencia : null).catch(alFreno);
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}
/* 24 dic · «Llamar» al cliente desde su cita: queda anotado y contesta el número. Retirar el estimado o «Algo más» sin contestar. Pedir que el equipo pare un trabajo ya aprobado. Todas piden «ord». */
export async function citaLlamar(id: string, numero: string): Promise<{ ok: true; tel: string } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(id);
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const r = await llamarAlCliente(a.negocio.id, String(numero ?? ""), a.yo.id, (c) => auditar(c, a, "cita.llamar", { cita: numero }));
  return r.ok ? r : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function citaRetirarEstimado(id: string, numero: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await retirarLoMandado(a.negocio.id, String(numero ?? ""), a.yo.id, (c) => auditar(c, a, "cita.retirar_estimado", { cita: numero }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function citaParar(id: string, numero: string, nota: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await pedirPararAlEquipo(a.negocio.id, String(numero ?? ""), String(nota ?? ""), a.yo.id, (c) => auditar(c, a, "cita.parar", { cita: numero, motivo: String(nota ?? "").slice(0, 200) }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
/* 22 dic (D5) · Cómo le pagaron, con la cita ya cerrada. El mismo permiso que la cierra (ord). */
export async function citaPagoMarcar(id: string, numero: string, como: ComoPago, parte?: ParteLocal, vio?: number): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (!esComoPago(como)) return no("Elige cómo te pagó.", "Choose how they paid.");
  // `vio`: el monto que decía la pantalla. Si cambió (la tarjeta se cayó mientras tanto), no se anota otro.
  const r = await citaPagoLocal(a.negocio.id, String(numero ?? ""), como, a.yo.id, (c) => auditar(c, a, "cita.pago_en_persona", { cita: numero, pago: comoPagoL(true)[como] }), parte ?? "todo", vio == null ? undefined : Number(vio));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}
/* DO-3 · Doctores: cuándo volver (lib/salud-proxima.ts). null lo quita. La auditoría no dice cuándo. */
export async function citaVolver(id: string, numero: string, cuando: string | null): Promise<Res> {
  const a = await entrar(id);
  if (!a || a.negocio.category_id !== "NEG-SALUD") return SIN_ACCESO;
  const r = await proximaPoner(a.negocio.id, String(numero ?? ""), cuando === null ? null : String(cuando), (c) => auditar(c, a, "cita.volver", { cita: numero }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
/* DO-7 · Doctores: qué sesión del paquete es, si alguna se hizo sin la app. La auditoría dice la cita, no cuántas van. */
export async function citaSesion(id: string, numero: string, n: number): Promise<Res> {
  const a = await entrar(id);
  if (!a || a.negocio.category_id !== "NEG-SALUD") return SIN_ACCESO;
  const r = await sesionPoner(a.negocio.id, String(numero ?? ""), Number(n), (c) => auditar(c, a, "cita.sesion", { cita: numero }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
/* 21 dic (Auto D-3, cambio 24c) · «Listo aprox.»: día y hora (en la zona del negocio) en que calcula entregar el carro; null la quita. Avisa al cliente cuando cambia (con tope). */
export async function citaListoAprox(id: string, numero: string, cuando: { ymd: string; m: number } | null): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const k = cuando && typeof cuando === "object" ? { ymd: String(cuando.ymd ?? ""), m: Number(cuando.m) } : null;
  const r = await citaEta(a.negocio.id, String(numero ?? ""), k, a.yo.id, (c) => auditar(c, a, "cita.listo_aprox", { cita: numero, listo: k ? `${k.ymd} ${Math.floor(k.m / 60)}:${String(k.m % 60).padStart(2, "0")}` : "Quitado" }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}
export async function citaCambioResponder(id: string, numero: string, que: "aceptar" | "rechazar"): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  if (que !== "aceptar" && que !== "rechazar") return no("Esa acción no existe.", "That action does not exist.");
  const r = await citaCambio(a.negocio.id, String(numero ?? ""), que, a.yo.id, (c) => auditar(c, a, `cita.cambio.${que}`, { cita: numero, cambio: que === "aceptar" ? "Aceptado" : "No se pudo" }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  return { ok: true };
}

/* 23 dic (Citas · salidas) · El negocio con una cita confirmada que no empezó (lib/citas-negocio.ts): qué puede hacer y a quién se la puede pasar, pasarla, proponer otra hora,
   retirar esa propuesta y cancelarla. Todas piden «ord»; cancelar con un depósito de por medio pide además «pay» (lo decide el servidor, dentro de la transacción). */
export async function citaSalidas(id: string, numero: string): Promise<SalidasNegocio | null> {
  const a = await entrar(id);
  return a ? salidasNegocio(a.negocio.id, String(numero ?? ""), !!(await accesoPanel(id, "pay")), a.yo.id) : null;
}
export async function citaHorasNuevas(id: string, numero: string, dia: number): Promise<HorasNegocio | null> {
  const a = await entrar(id);
  return a ? horasNegocio(a.negocio.id, String(numero ?? ""), Number(dia)) : null;
}
/* E-4 · Una cita por asignar (quien la llevaba ya no está): a quién se le puede dar, y dársela. */
export async function citaParaAsignar(id: string, numero: string): Promise<{ ok: true; no: { es: string; en: string } | null; L: { id: string; nombre: string; foto: string | null }[] } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(id);
  return a ? { ok: true, ...(await paraAsignar(a.negocio.id, String(numero ?? ""))) } : { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
}
export async function citaAsignar(id: string, numero: string, miembro: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await relevar({ negocio: a.negocio.id, numero: String(numero ?? ""), a: String(miembro ?? ""), actor: a.yo.id, causa: "asignada" }, (c, x) => auditar(c, a, "cita.asignar", { cita: numero, ahora: x.nombre }));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
  await (await import("@/lib/citas-relevo")).barrerRelevos(String(numero)).catch(() => undefined);
  return { ok: true };
}
export async function citaPasar(id: string, numero: string, miembro: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await pasarCita(a.negocio.id, String(numero ?? ""), String(miembro ?? ""), a.yo.id, (c, x) => auditar(c, a, "cita.pasar", { cita: numero, antes: x.de, ahora: x.a }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function citaProponer(id: string, numero: string, dia: number, m: number): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await proponerHora(a.negocio.id, String(numero ?? ""), { i: Number(dia), m: Number(m) }, a.yo.id, (c, x) => auditar(c, a, "cita.proponer", { cita: numero, propuesta: `${x.ymd} ${x.hora}` }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
export async function citaRetirar(id: string, numero: string): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await retirarHora(a.negocio.id, String(numero ?? ""), a.yo.id, (c, x) => auditar(c, a, "cita.retirar", { cita: numero, propuesta: `${x.ymd} ${x.hora}` }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
/* S-99 · ¿El negocio es reservado? Ante la duda, sí. */
const reservado = async (id: string) => (await db().query<{ d: boolean }>(`select ${NEGOCIO_DELICADO("$1::text")} as d`, [id])).rows[0]?.d !== false;
export async function citaCancelar(id: string, numero: string, motivo: string): Promise<{ ok: true; devolucion: DevCuenta } | { ok: false; mensaje: { es: string; en: string } }> {
  const a = await entrar(id);
  if (!a) return { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };
  const mot = String(motivo ?? "");
  const resv = await reservado(a.negocio.id);
  // En Doctores, Profesionales y todo negocio reservado (S-99) el motivo no va a la auditoría: puede decir algo de la persona. Lo ve ella en su cita.
  const r = await cancelarCitaNegocio(a.negocio.id, String(numero ?? ""), mot, a.yo.id, !!(await accesoPanel(id, "pay")),
    (c) => auditar(c, a, "cita.cancelar", { cita: numero, ...(a.negocio.category_id === "NEG-SALUD" || a.negocio.category_id === "NEG-PRO" || resv ? {} : { motivo: mot.trim().slice(0, 200) }) }));
  return r.ok ? r : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}

/* Ayuda con la cita (3e): responder en 24 h con una decisión (acepta, propone un monto o no puede) y un mensaje que el
   cliente ve. Devolver dinero a su tarjeta pide además el permiso de Cobros (solo el dueño). */
export async function citaAyudaResponder(id: string, numero: string, decision: "ok" | "alt" | "no", texto: string, monto: string | null, clave: string, visto?: string | null): Promise<Res & { cerrar?: "enc_no_llevado" }> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const pagar = typeof id === "string" && !!(await accesoPanel(id, "pay"));
  const resv = await reservado(a.negocio.id);
  const r = respuestaDePedido(String(numero ?? ""), await responderAyudaCita(a.negocio.id, String(numero ?? ""), { decision: String(decision ?? ""), texto: String(texto ?? ""), monto: monto == null ? null : String(monto), clave: String(clave ?? ""), visto: visto == null ? null : String(visto) }, a.yo.id, pagar,
    (c) => auditar(c, a, "cita.ayuda.responder", { cita: numero, decision: { ok: "Acepta", alt: "Propone un monto", no: "No puede" }[decision] ?? decision, monto: resv ? null : monto ?? null, ...(a.negocio.category_id === "NEG-SALUD" || a.negocio.category_id === "NEG-PRO" || resv ? {} : { respuesta: String(texto).trim().slice(0, 120) }) })));
  if (!r.ok) return respuestaSegunCobros(a, { ok: false, mensaje: r.msg, ...(r.cerrar ? { cerrar: r.cerrar } : {}) });
  return { ok: true, ...(r.mensaje ? { aviso: r.mensaje } : {}) }; // HGR-3: la fecha de la visita sin cargo, o que no se pudo poner
}

/* 24 dic (cierre de Belleza) · Corregir el precio final después de «Terminada». Lo valida lib/cita-cierre.ts; el cliente recibe el aviso. */
export async function citaCorregirFinal(id: string, numero: string, final: number, visto: number): Promise<Res> {
  const a = await entrar(id);
  if (!a) return SIN_ACCESO;
  const r = await citaCorrige(a.negocio.id, String(numero ?? ""), final, visto, a.yo.id, (c, x) => auditar(c, a, "cita.precio_final", { numero: String(numero), antes: x.antes, ahora: x.ahora }));
  return r.ok ? { ok: true } : respuestaSegunCobros(a, { ok: false, mensaje: r.msg });
}
