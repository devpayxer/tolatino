/* 24 dic (CIT-3) · Lo que el panel dice de las reservas que quedan en un cierre. Sin servidor: tipos, cuentas en palabras y los textos de cada salida (lib/cierre-citas.ts las hace). */
type Bi = { es: string; en: string };
export type Salida = "cancelar" | "nopuedo" | "retirar" | "rechazar";
export type CuentaFuera = { citas: number; mesas: number; visitas: number; solicitudes: number };
export type FueraVista = {
  numero: string; motor: "cita" | "mesa" | "visita"; st: "pend" | "seg" | "ok"; cual: "hora" | "tuya" | "suya"; ymd: string; dia: Bi; hora: string; quien: string; que: Bi | null; personas: number | null; dep: number;
  espera: boolean; clave: string; salida: Salida; proponer: boolean; atender: boolean;
  tipo: TipoFuera;               // por qué quedó suelta
  salidas: Que[];                // lo que se puede decidir ahora; vacío: se espera (`espera`) o no se decide aquí (`bloqueo`)
  aQuien: { id: string; nombre: string }[]; // a quién se le puede pasar («pasar»)
  sinCobros: boolean;            // cancelarla devuelve un depósito y quien mira no tiene el permiso de Cobros
  bloqueo: Bi | null; error: Bi | null; // por qué no se decide aquí · por qué no se pudo cumplir la última decisión
};
export type Que = "igual" | "cancelar" | "pasar" | "mover";
export type TipoFuera = "ida" | "quitado" | "nohace" | "norecibe" | "cerrado" | "categoria" | "pausa" | "apagada" | "oculto" | "modelo" | "hora";
export const MOTIVO_TIPO: Record<TipoFuera, Bi> = {
  hora: { es: "Ya no abres a esa hora", en: "You are no longer open then" }, ida: { es: "Quien la tenía ya no está en tu equipo", en: "Whoever had it is no longer on your team" },
  norecibe: { es: "Quien la tiene ya no recibe citas", en: "Whoever has it no longer takes bookings" }, nohace: { es: "Quien la tiene ya no hace ese servicio", en: "Whoever has it no longer does that service" },
  quitado: { es: "Quitaste ese servicio", en: "You removed that service" }, oculto: { es: "Ocultaste ese servicio", en: "You hid that service" }, apagada: { es: "Apagaste esa parte", en: "You turned that part off" },
  modelo: { es: "Cambiaste cómo trabaja tu equipo", en: "You changed how your team works" }, pausa: { es: "To'Latino la puso en pausa", en: "To'Latino paused it" },
  cerrado: { es: "Tu negocio no está a la vista", en: "Your business is not visible" }, categoria: { es: "Tu negocio cambió de categoría", en: "Your business changed category" },
};
/* lista null: quien edita la página sin el permiso de pedidos y citas ve solo el número (regla 12). */
export type ListaFuera = { n: CuentaFuera; lista: FueraVista[] | null };
const DIA: Bi[] = [{ es: "dom", en: "Sun" }, { es: "lun", en: "Mon" }, { es: "mar", en: "Tue" }, { es: "mié", en: "Wed" }, { es: "jue", en: "Thu" }, { es: "vie", en: "Fri" }, { es: "sáb", en: "Sat" }];
export const diaFuera = (ymd: string): Bi => { const w = DIA[new Date(`${ymd}T12:00:00Z`).getUTCDay()]!, d = Number(ymd.slice(8, 10)), m = Number(ymd.slice(5, 7)); return { es: `${w.es} ${d}/${m}`, en: `${w.en} ${m}/${d}` }; };
/* «3 citas y 2 solicitudes». */
export function cuantas(n: CuentaFuera): Bi {
  const P = ([[n.citas, "cita", "citas", "booking", "bookings"], [n.mesas, "mesa", "mesas", "table", "tables"], [n.visitas, "visita", "visitas", "visit", "visits"], [n.solicitudes, "solicitud", "solicitudes", "request", "requests"]] as const).filter((x) => x[0] > 0);
  const une = (L: string[], y: string) => (L.length < 2 ? L.join("") : `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}`);
  return { es: une(P.map((x) => `${x[0]} ${x[0] === 1 ? x[1] : x[2]}`), "y"), en: une(P.map((x) => `${x[0]} ${x[0] === 1 ? x[3] : x[4]}`), "and") };
}
export const totalFuera = (n: CuentaFuera) => n.citas + n.mesas + n.visitas + n.solicitudes;
export const SALIDA_L: Record<Salida, Bi> = {
  cancelar: { es: "Cancelar y avisar", en: "Cancel and notify" }, nopuedo: { es: "No puedo ese día", en: "Can’t that day" },
  retirar: { es: "Retirar mi propuesta", en: "Withdraw my proposal" }, rechazar: { es: "No puedo con ese cambio", en: "Can’t do that change" },
};
export const MOTIVO_CIERRE: Bi = { es: "Ese día no abrimos.", en: "We are closed that day." };
