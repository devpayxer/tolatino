/* HGR-56 · Con qué botón se mueve una visita, leyendo lo mismo que su pantalla (cita/[num]): la usan la pantalla y El Compa. */
import { vpDosDe, type NoCambia, type Vp } from "./cambio-cita";
import { cancelaCita } from "./puede-cancelar";

export const planPagadaDe = (c: Parameters<typeof cancelaCita>[0], vp: Vp) => !!vp?.pagada && cancelaCita(c) && c.cancelar.razon !== "lic_vencida" && c.cancelar.razon !== "no_llego";
/* «hora»: el botón «Cambiar hora» · «fija»: «Cambiar el día» (meses fijos) · «dia»: «Cambiar de día» dentro de «Cancelar cita» · null: no hay dónde. */
export type ComoCambia = "hora" | "dia" | "fija" | null;
export function comoCambia(c: Parameters<typeof cancelaCita>[0] & { noCambia: NoCambia | null; rubro: string | null; paso: string | null; alt: unknown; chg: unknown }, vp: Vp): ComoCambia {
  if (vp?.fijos && vp.puede && !c.alt && !c.chg) return "fija";
  if (!c.noCambia && !(c.st === "ok" && !!c.rubro && !!c.paso)) return "hora";
  return vpDosDe(vp, planPagadaDe(c, vp)) ? "dia" : null;
}
