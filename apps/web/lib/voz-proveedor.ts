import "server-only";
import { createHash, createPrivateKey, createPublicKey, randomUUID, sign, verify, type KeyObject } from "node:crypto";
import { huella } from "./cifrado";
import { destinoEEUU } from "./destino-eeuu";
import { firmaTelnyx, numeroSms, ordenVozTelnyx, vozTelnyxLista, type OrdenVoz } from "./compa/canales-proveedor";
import { ENTORNO } from "./entorno";

/* 9w-6 · Telnyx Voice (la llamada con número oculto; plan repartidor-envios-mandao.md §5.1 y §7.1). EL ÚNICO archivo que decide la voz de Telnyx (las
   llaves, la dirección y la firma de Telnyx viven en lib/compa/canales-proveedor.ts, como las del SMS). El resto (lib/llamada.ts) no sabe cuál corre: el
   simulador propio del sandbox o el real (la misma cuenta del SMS: la llave, la llave pública de los avisos y el número de To'Latino, MÁS la aplicación de
   Call Control de la voz, del llavero; llegan con el Paquete AZ #1). CANDADO: en producción el simulador no existe; sin las cuatro, la llamada queda
   APAGADA (el botón no aparece y nunca se cae al número real).
   · Firma: Telnyx firma «{telnyx-timestamp}|{cuerpo}» con Ed25519. Se verifica ANTES de leer el JSON; la hora va dentro de lo firmado y una vieja (o del
     futuro) es una repetición. Sin llave, nada entra (nunca «sin firma = vale»). El simulador firma igual, con su llave derivada del secreto de la app.
   · Lo que se lee de un evento es una LISTA BLANCA (leerEventoVoz): su id, su tipo, el id de la llamada, la dirección, el estado que pusimos, los segundos y
     el motivo. Del teléfono de quien llama sale SOLO su huella (lib/cifrado.ts): el número no se guarda, no va a un registro ni a una respuesta.
   · Las órdenes (comando): contestar, rechazar sin contestar, puentear (transfer) mostrando el número de To'Latino, decir el mensaje corto y colgar (su cuerpo lo arma
     canales-proveedor.ts, probado contra la especificación de Telnyx). NUNCA grabar: ninguna orden ni opción de grabación (guardián llamadaSinGrabar). */
export type ModoVoz = "telnyx" | "simulador" | "apagado";
export function modoVoz(): ModoVoz {
  if (vozTelnyxLista()) return "telnyx";
  return ENTORNO === "produccion" ? "apagado" : "simulador";
}
export const proveedorVoz = (): "telnyx" | "simulador" | null => { const m = modoVoz(); return m === "apagado" ? null : m; };

/* El número de To'Latino que la persona marca y que ve quien contesta. Real: el del llavero (el mismo del SMS). Simulador: uno de prueba 570-555 (no
   existe; en el sandbox la llamada se hace con «Probar la llamada», /api/llamada/simulador). */
const NUMERO_SIMULADOR = "+15705550100";
export function numeroVoz(): string | null {
  const m = modoVoz();
  return m === "telnyx" ? numeroSms() : m === "simulador" ? NUMERO_SIMULADOR : null;
}

/* ── La firma ── */
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");
export const VENTANA_SEG = 300;
function llaveSimulador(): KeyObject | null {
  const base = (process.env.AUTH_SECRET ?? "").trim();
  if (!base || ENTORNO === "produccion") return null;
  const semilla = createHash("sha256").update(`tl-voz-simulador:${base}`).digest();
  return createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, semilla]), format: "der", type: "pkcs8" });
}
/* Ed25519 sobre «hora|cuerpo». `ahora` en segundos. Real: la firma de Telnyx (firmaTelnyx, la de los avisos). Simulador: la misma cuenta con su llave. */
export function firmaVozValida(cuerpo: Buffer, firma: string | null, hora: string | null, ahora: number): boolean {
  const m = modoVoz();
  if (m === "telnyx") return firmaTelnyx(cuerpo, firma, hora, ahora, VENTANA_SEG).ok;
  let k: KeyObject | null = null;
  try { const s = m === "simulador" ? llaveSimulador() : null; k = s ? createPublicKey(s) : null; } catch { k = null; }
  if (!k || !firma || !hora || !/^\d{9,11}$/.test(hora)) return false;
  let ok = false;
  try {
    const sig = Buffer.from(firma, "base64");
    ok = sig.length === 64 && verify(null, Buffer.concat([Buffer.from(`${hora}|`, "utf8"), cuerpo]), k, sig);
  } catch { ok = false; }
  return ok && Math.abs(ahora - Number(hora)) <= VENTANA_SEG;
}

/* ── El evento (lista blanca) ── */
/* 9w-12o1 · { p: id }: la llamada que espera el PIN (contestada por To'Latino, todavía sin puentear). */
export type EstadoCliente = { k: string } | { p: string } | { e: "aviso" | "es" | "en" } | null;
/* 9w-12o1 (B8) · `verificado`: la red dice que el número que entra es de quien llama (STIR/SHAKEN «A», validado); si no, o sin dato, se pide el PIN.
   `digitos`: lo marcado al pedir el PIN (solo en call.gather.ended; 1 a 4 dígitos), que lib/llamada.ts vuelve huella en el acto (no se guarda). */
export type EventoVoz = {
  id: string; tipo: string; llamada: string; direccion: "incoming" | "outgoing" | null; estado: EstadoCliente;
  deHuella: string | null; segundos: number | null; motivo: string | null; verificado: boolean; digitos: string | null;
};
const txt = (x: unknown, n: number) => (typeof x === "string" ? x : "").slice(0, n);
export function leerEstadoCliente(b64: unknown): EstadoCliente {
  if (typeof b64 !== "string" || b64.length > 200) return null;
  try {
    const j = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as { k?: unknown; p?: unknown; e?: unknown };
    if (typeof j.k === "string" && /^\d{1,18}$/.test(j.k)) return { k: j.k };
    if (typeof j.p === "string" && /^\d{1,18}$/.test(j.p)) return { p: j.p };
    if (j.e === "aviso" || j.e === "es" || j.e === "en") return { e: j.e };
  } catch { /* nada */ }
  return null;
}
export const estadoCliente = (x: { k: string } | { p: string } | { e: "aviso" | "es" | "en" }) => Buffer.from(JSON.stringify(x), "utf8").toString("base64");
export function leerEventoVoz(crudo: unknown): EventoVoz | null {
  const d = (crudo as { data?: { id?: unknown; event_type?: unknown; payload?: Record<string, unknown> } })?.data;
  if (!d || typeof d.id !== "string" || !/^[A-Za-z0-9_-]{3,100}$/.test(d.id) || typeof d.event_type !== "string" || !/^[a-z_.]{3,60}$/.test(d.event_type)) return null;
  const p = d.payload ?? {};
  const llamada = txt(p.call_control_id, 200);
  if (!/^[A-Za-z0-9:_-]{8,200}$/.test(llamada)) return null;
  const direccion = p.direction === "incoming" ? "incoming" : p.direction === "outgoing" ? "outgoing" : null;
  // De quien llama, SOLO la huella (y solo de la llamada que entra): el número no sale de esta función.
  const de = direccion === "incoming" ? txt((p as { from?: unknown }).from, 20) : "";
  const ini = Date.parse(txt(p.start_time, 40)), fin = Date.parse(txt(p.end_time, 40));
  return {
    id: d.id, tipo: d.event_type, llamada, direccion, estado: leerEstadoCliente(p.client_state),
    deHuella: /^\+1\d{10}$/.test(de) ? huella(de) : null,
    segundos: Number.isFinite(ini) && Number.isFinite(fin) && fin >= ini ? Math.min(Math.round((fin - ini) / 1000), 3600) : null,
    motivo: /^[a-z_]{2,40}$/.test(txt(p.hangup_cause, 40)) ? txt(p.hangup_cause, 40) : null,
    verificado: direccion === "incoming" && p.shaken_stir_attestation === "A" && p.shaken_stir_validated === true,
    digitos: d.event_type === "call.gather.ended" && /^\d{1,4}$/.test(txt(p.digits, 8)) ? txt(p.digits, 8) : null,
  };
}

/* ── Las órdenes ── */
export type Orden = OrdenVoz;
/* Lo que el simulador recibió (solo en el sandbox, en la memoria del proceso): la orden, la llamada y, de un puente, la HUELLA del número al que se
   puenteó y el número que se mostró (el de To'Latino). Nunca el número de nadie. */
type Recibida = { accion: Orden["accion"]; llamada: string; aHuella: string | null; muestra: string | null; estado: string | null; texto: string | null };
const G = globalThis as typeof globalThis & { __tlVozSim?: Recibida[] };
export const ordenesSimulador = (): Recibida[] => (G.__tlVozSim ??= []);

/* Una orden a la llamada `llamada`. `clave` = la llamada + la orden (command_id: Telnyx ignora la misma orden dos veces). El puente muestra el número de
   To'Latino (numeroVoz; con Telnyx, el mismo que pone canales-proveedor.ts). Nunca lanza. */
export async function comando(llamada: string, o: Orden, clave: string): Promise<boolean> {
  const m = modoVoz(), de = numeroVoz();
  if (m === "apagado" || !de || !/^[A-Za-z0-9:_-]{8,200}$/.test(llamada)) return false;
  // Seguridad · S-11 · El puente solo sale a un número de la lista blanca (el que validó numeroParaPuentear), vuelto a mirar aquí.
  if (o.accion === "transfer" && !destinoEEUU(o.a)) return false;
  if (m === "simulador") {
    ordenesSimulador().push({ accion: o.accion, llamada, aHuella: o.accion === "transfer" ? huella(o.a) : null, muestra: o.accion === "transfer" ? de : null,
      estado: "estado" in o ? o.estado : null, texto: o.accion === "speak" || o.accion === "gather_using_speak" ? o.texto : null });
    if (ordenesSimulador().length > 500) ordenesSimulador().splice(0, 250);
    return true;
  }
  return ordenVozTelnyx(llamada, o, String(clave));
}

/* ── Simulador: los eventos que mandaría Telnyx, firmados como él (se entregan por el MISMO camino que un webhook de verdad). Solo en el simulador. ── */
export function eventoSimulado(tipo: string, payload: Record<string, unknown>): { cuerpo: Buffer; firma: string; hora: string } | null {
  const k = modoVoz() === "simulador" ? llaveSimulador() : null;
  if (!k) return null;
  const hora = String(Math.floor(Date.now() / 1000));
  const cuerpo = Buffer.from(JSON.stringify({ data: { record_type: "event", id: randomUUID(), event_type: tipo, occurred_at: new Date().toISOString(), payload } }), "utf8");
  return { cuerpo, firma: sign(null, Buffer.concat([Buffer.from(`${hora}|`, "utf8"), cuerpo]), k).toString("base64"), hora };
}
