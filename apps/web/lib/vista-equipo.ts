import "server-only";
import { cache } from "react";

/* 9n-23 · «Panel del dueño» (Super Admin › Negocio 360°): la marca de SOLO LECTURA de una petición. La pone UNA sola pieza, la página del panel
   (app/panel/[id]/[[...r]]/page.tsx), cuando entra alguien del equipo con neg:ver por accesoPanelSoloLectura (lib/panel.ts). Vive lo que vive la
   petición (cache de React: cada petición tiene la suya; fuera de una petición, o en una acción del servidor, siempre es «no»).

   Para qué sirve: leer el panel no puede dejar huella del dueño ni sacar lo privado. Con la marca puesta:
   - no se marca nada como visto o leído (conversacionNegocio, solicitudPanel) y no se cobran ni liberan retenciones al mirar (repararPagos,
     repararEstimados; la página tampoco llama a procesar, verSolicitud, actualizarCuenta ni a la hoja de términos);
   - Mensajes y lo que contestó El Compa salen sin el texto: cuántos, con quién y la fecha (S-73);
   - lo que escribió una persona (la nota de un pedido, una cita o una mesa, lo que cuenta en una ayuda, sus respuestas, sus fotos) no viaja: sinTextoDePersonas (S-73);
   - lo cifrado de op_private no se abre (datos del niño, la nota de consejería, la nota de salud o del trámite y su motivo, la dirección de la
     casa de una prueba de manejo, el destinatario de un envío): el Super Admin nunca lo muestra, así que el equipo tampoco lo ve aquí.
   Lo que se deja (comprobado): los vencimientos por hora que corren al mirar (vencer*, barrer*: pedidos, citas, mesas, apartados, boletos…) son
   los mismos que el barrido corre cada minuto (lib/barrido.ts), con actor «sistema» y sin repetir nada: mirar solo los adelanta; el derivado
   business_stats_cache.profile_strength se recalcula igual a como está (solo escribe si cambió); trip_runs arma las salidas que ya dice el horario.
   Guardián panelEquipoSoloLectura. */
const marca = cache(() => ({ on: false }));

export function marcarSoloLectura(): void {
  marca().on = true;
}

export function soloLectura(): boolean {
  try { return marca().on; } catch { return false; }
}

/* S-73 · Lo que escribió una persona no viaja a la vista del equipo. La página del panel pasa por aquí todo lo que lee de una operación (pedidos, mesas,
   citas, solicitudes, presupuestos, empleo, reservas, inscripciones, visitas, eventos privados y envíos) antes de mandarlo a la pantalla. El texto queda
   vacío, las listas de respuestas y de fotos también, y del teléfono de una persona solo los últimos 2. Se deja lo demás (número, estado, fecha, servicio,
   montos), que es lo que el equipo mira para ayudar. Una función nueva del panel que traiga otro campo escrito por alguien lo suma a esta lista. */
const ESCRITO = new Set(["nota", "note", "body", "reply", "resolution", "resp", "respuestas", "acceso", "dest", "motivo", "motivoNo", "motivoNeg", "motivoCambioNo", "placa", "vin", "pieza", "parte", "otro",
  "pickup", "fotos", "medidas", "inc", "chg", "cxNeg", "cancelado"]);
const TELEFONO = new Set(["phone", "tel", "telCliente"]);
const esBi = (v: unknown): v is { es: string; en: string } => !!v && typeof v === "object" && typeof (v as { es?: unknown }).es === "string" && Object.keys(v).every((k) => k === "es" || k === "en");
function vacio(k: string, v: unknown): unknown {
  // Por qué lo canceló el negocio: la clase del motivo sí, lo que escribió no.
  if (k === "cxNeg" || k === "cancelado") return typeof v === "object" ? { ...sinTextoDePersonas(v), t: null } : v;
  if (typeof v === "string") return "";
  // El detalle de un paso escrito a mano: la pantalla dice el paso por su clase.
  if (esBi(v)) return k === "note" ? null : k === "inc" ? { es: "", en: "" } : v;
  // Las respuestas, las fotos y las listas escritas; lo que incluye un servicio (texto ES/EN de su catálogo) se queda.
  if (Array.isArray(v)) return k === "inc" && v.every(esBi) ? v : v.every((x) => typeof x === "string") || k === "resp" || k === "respuestas" ? [] : v.map(sinTextoDePersonas);
  return sinTextoDePersonas(v);
}
export function sinTextoDePersonas<T>(x: T): T {
  if (Array.isArray(x)) return x.map(sinTextoDePersonas) as T;
  if (!x || typeof x !== "object" || Object.getPrototypeOf(x) !== Object.prototype) return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v && ESCRITO.has(k) ? vacio(k, v)
    : v && TELEFONO.has(k) && typeof v === "string" ? `•••• ${v.replace(/\D/g, "").slice(-2)}` : sinTextoDePersonas(v)])) as T;
}
