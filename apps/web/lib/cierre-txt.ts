/* 24 dic (CIT-3) · Lo que el panel dice de las reservas que quedan en un cierre. Sin servidor: tipos, cuentas en palabras y los textos de cada salida (lib/cierre-citas.ts las hace). */
type Bi = { es: string; en: string };
export type Salida = "cancelar" | "nopuedo" | "retirar" | "rechazar";
export type CuentaFuera = { citas: number; mesas: number; visitas: number; solicitudes: number };
export type FueraVista = {
  numero: string; motor: "cita" | "mesa" | "visita"; st: "pend" | "seg" | "ok"; cual: "hora" | "tuya" | "suya"; ymd: string; dia: Bi; hora: string; quien: string; que: Bi | null; personas: number | null; dep: number;
  espera: boolean; clave: string; salida: Salida; proponer: boolean; atender: boolean;
};
/* lista null: quien edita la página sin el permiso de pedidos y citas ve solo el número (regla 12). */
export type ListaFuera = { n: CuentaFuera; lista: FueraVista[] | null; huella: string };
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
