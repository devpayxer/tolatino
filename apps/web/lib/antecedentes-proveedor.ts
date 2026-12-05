import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { ENTORNO } from "./entorno";

/* 9w-5 · El proveedor de la verificación de antecedentes (plan repartidor-envios-mandao.md §5.5 y §7.2; recomendado Checkr). El resto de la app no sabe
   cuál corre: el simulador propio del sandbox (sin cuenta del proveedor) o el real, que llega con el Paquete AZ #2 (LAUNCH 9w-12: la llave en el
   llavero y su adaptador). CANDADO: en producción el simulador no existe; sin el real, la verificación queda apagada (nadie la pide).
   · Lo sensible (SSN, fecha de nacimiento) lo escribe la persona en la PÁGINA DEL PROVEEDOR (la invitación): nunca pasa por To'Latino. De aquí solo
     salen ids del proveedor y estados. Nunca se pide ni se lee el contenido del reporte.
   · Webhooks: el proveedor firma el cuerpo con HMAC-SHA256 (cabecera X-Checkr-Signature, en hex, como Checkr). Se verifica ANTES de leer el JSON, en
     tiempo constante; sin secreto, nada entra (nunca «sin firma = vale»). Del evento solo se toman su id, su tipo y lo que mueve el estado (ESTADO_DE). */
export type ModoAntecedentes = "simulador" | "apagado";
export function modoAntecedentes(): ModoAntecedentes {
  return ENTORNO === "produccion" ? "apagado" : "simulador";
}
if (ENTORNO === "produccion" && process.env.TOLATINO_ANTECEDENTES_SIMULADOR === "1") throw new Error("CANDADO: el simulador de antecedentes no puede existir en producción.");

/* El paquete que se pide (plan §7.2: búsqueda criminal nacional y de condado, registro de ofensores e historial de manejo). */
export const PAQUETE = "driver_pro";

/* El secreto con el que el simulador firma sus eventos (y con el que se verifican): derivado del secreto de la app, nunca escrito en el repo. */
function secretoSimulador(): string | null {
  const base = (process.env.AUTH_SECRET ?? "").trim();
  return base ? createHash("sha256").update(`tl-antecedentes-simulador:${base}`).digest("hex") : null;
}
export function secretoWebhook(): string | null {
  return modoAntecedentes() === "simulador" ? secretoSimulador() : null;
}

/* La firma del webhook: HMAC-SHA256 del cuerpo crudo, en hex. */
export function firmaValida(cuerpo: string, firma: string | null, secreto: string | null): boolean {
  if (!secreto || !firma || !/^[a-f0-9]{64}$/.test(firma.trim())) return false;
  const a = Buffer.from(firma.trim(), "hex"), b = createHmac("sha256", secreto).update(cuerpo).digest();
  return a.length === b.length && timingSafeEqual(a, b);
}
export const firmar = (cuerpo: string, secreto: string) => createHmac("sha256", secreto).update(cuerpo).digest("hex");

/* Lo que se lee de un evento (lista blanca): su id, su tipo, el id del objeto, la invitación o el candidato que lo ata a una verificación, y el estado y
   el resultado. Nada más del cuerpo se guarda ni se pasa (ni nombres, ni fechas de nacimiento, ni cargos del reporte). */
export type Evento = { id: string; tipo: string; objeto: string | null; reporte: string | null; invitacion: string | null; candidato: string | null; estado: string | null; resultado: string | null };
const REF = /^[A-Za-z0-9_-]{3,80}$/;
const ref = (x: unknown) => (typeof x === "string" && REF.test(x) ? x : null);
export function leerEvento(crudo: unknown): Evento | null {
  if (!crudo || typeof crudo !== "object") return null;
  const e = crudo as { id?: unknown; type?: unknown; data?: { object?: Record<string, unknown> } };
  if (typeof e.id !== "string" || !/^[A-Za-z0-9_-]{3,100}$/.test(e.id) || typeof e.type !== "string" || !/^[a-z_]{2,30}\.[a-z_]{2,40}$/.test(e.type)) return null;
  const o = e.data?.object ?? {};
  const tipoObj = typeof o.object === "string" ? o.object : e.type.split(".")[0];
  return {
    id: e.id, tipo: e.type, objeto: ref(o.id),
    reporte: tipoObj === "report" ? ref(o.id) : ref(o.report_id),
    invitacion: tipoObj === "invitation" ? ref(o.id) : ref(o.invitation_id),
    candidato: tipoObj === "candidate" ? ref(o.id) : ref(o.candidate_id),
    estado: typeof o.status === "string" && /^[a-z_]{2,30}$/.test(o.status) ? o.status : null,
    resultado: o.result === "clear" || o.result === "consider" ? o.result : null,
  };
}

/* Qué hace cada tipo de evento con la verificación (lo demás se anota «ignorado»). Un «clear» solo aprueba si la verificación estaba «pending»
   (la base lo vuelve a exigir); un «consider» nunca se aprueba aquí: lo decide una persona del equipo.
   5 dic (9w-12d; revisión de 9w-5) · El mapa de Checkr: «report.suspended» es una PAUSA (al reporte le falta un dato que la persona da en la página del
   proveedor; Checkr se lo pide a ella), no una cancelación; «report.resumed» es que sigue después de esa pausa, no el cierre de una disputa. Los dos se
   anotan «ignorado» y la verificación sigue «en curso». La disputa la cierra el reporte que vuelve completo (report.completed durante la disputa):
   antecedentes_aplicar (0284) anota el reporte corregido y el cierre, y Confianza decide. Verificarlo con la documentación de Checkr al conectar el
   adaptador real (LAUNCH 9w-12). Guardián checkrMapaDeEventos. */
export function estadoDe(e: Evento): { estado: "pending" | "clear" | "consider" | "expired" | "cancelled" | "dispute" | "dispute_closed"; resultado: "clear" | "consider" | null } | null {
  switch (e.tipo) {
    case "invitation.completed": case "report.created": return { estado: "pending", resultado: null };
    case "invitation.expired": return { estado: "expired", resultado: null };
    case "invitation.deleted": case "report.canceled": return { estado: "cancelled", resultado: null };
    case "report.completed":
      return e.resultado === "clear" ? { estado: "clear", resultado: "clear" } : e.resultado === "consider" ? { estado: "consider", resultado: "consider" } : null;
    case "report.disputed": return { estado: "dispute", resultado: null };
    // report.suspended / report.resumed: la pausa del proveedor y su vuelta (nada que cambiar aquí).
    default: return null;
  }
}

/* La invitación: el proveedor crea el candidato y la página donde la persona escribe sus datos. La llave (bgc-<verificación>) hace que pedirla otra vez
   sea la misma. Devuelve los ids y la dirección de la página (que no se guarda: la persona la abre al momento). */
export type Invitacion = { candidato: string; invitacion: string; url: string };
export async function crearInvitacion(llave: string): Promise<Invitacion> {
  if (modoAntecedentes() !== "simulador") throw new Error("antecedentes: sin proveedor");
  const h = createHash("sha256").update(`inv:${llave}`).digest("hex").slice(0, 24);
  return { candidato: `cand_sim_${h}`, invitacion: `inv_sim_${h}`, url: `/api/repartidor/antecedentes/simulador?inv=inv_sim_${h}` };
}

/* Los dos avisos de la decisión adversa los MANDA el proveedor (con la copia del reporte y el resumen de derechos); To'Latino guarda las fechas.
   La llave (pre-<verificación> / fin-<verificación>) hace que pedirlo otra vez sea el mismo aviso. */
export async function avisoPrevio(reporte: string | null, llave: string): Promise<{ ok: boolean }> {
  if (modoAntecedentes() !== "simulador") return { ok: false };
  return { ok: !!reporte && !!llave };
}
export async function avisoFinal(reporte: string | null, llave: string): Promise<{ ok: boolean }> {
  if (modoAntecedentes() !== "simulador") return { ok: false };
  return { ok: !!reporte && !!llave };
}

/* 5 dic (9w-12d) · Retirar una verificación en el proveedor: la invitación que la persona no completó se cancela (Checkr: DELETE de la invitación) y el
   reporte en curso también (cancelar el reporte); lo que ya terminó (un reporte completo) no tiene nada que cancelar allá. La llave (ret-<verificación>,
   o cuenta-<verificación> al borrar la cuenta) hace que pedirlo otra vez sea lo mismo. Sin proveedor (producción sin el adaptador real), no: quien
   llama no cambia nada. El adaptador real llega con el Paquete AZ #2 (LAUNCH 9w-12). */
export async function cancelarVerificacion(x: { invitacion: string | null; reporte: string | null }, llave: string): Promise<{ ok: boolean }> {
  if (modoAntecedentes() !== "simulador") return { ok: false };
  return { ok: !!llave && (x.invitacion === null || REF.test(x.invitacion)) && (x.reporte === null || REF.test(x.reporte)) };
}

/* Simulador: los eventos que mandaría el proveedor cuando la persona termina en su página, firmados como él. Se entregan por el MISMO camino que un
   webhook de verdad (recibirEvento en lib/repartidor-papeles.ts verifica la firma). Solo en el simulador. */
export function eventosSimulados(x: { invitacion: string; candidato: string; resultado: "clear" | "consider" }): { cuerpo: string; firma: string }[] | null {
  const s = secretoSimulador();
  if (modoAntecedentes() !== "simulador" || !s) return null;
  const rep = `rep_sim_${createHash("sha256").update(`rep:${x.invitacion}`).digest("hex").slice(0, 24)}`;
  const ev = (type: string, object: Record<string, unknown>) => {
    const cuerpo = JSON.stringify({ id: `evt_sim_${randomBytes(12).toString("hex")}`, type, created_at: new Date().toISOString(), data: { object } });
    return { cuerpo, firma: firmar(cuerpo, s) };
  };
  return [
    ev("invitation.completed", { id: x.invitacion, object: "invitation", status: "completed", candidate_id: x.candidato, report_id: rep }),
    ev("report.created", { id: rep, object: "report", status: "pending", candidate_id: x.candidato, invitation_id: x.invitacion }),
    ev("report.completed", { id: rep, object: "report", status: "complete", result: x.resultado, candidate_id: x.candidato, invitation_id: x.invitacion }),
  ];
}
/* Simulador: un evento suelto (disputa, reanudación), firmado como el proveedor. */
export function eventoSimulado(type: string, object: Record<string, unknown>): { cuerpo: string; firma: string } | null {
  const s = secretoSimulador();
  if (modoAntecedentes() !== "simulador" || !s) return null;
  const cuerpo = JSON.stringify({ id: `evt_sim_${randomBytes(12).toString("hex")}`, type, created_at: new Date().toISOString(), data: { object } });
  return { cuerpo, firma: firmar(cuerpo, s) };
}
