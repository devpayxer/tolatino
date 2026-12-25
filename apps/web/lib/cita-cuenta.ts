/* 24 dic (HGR-14, dinero) · La cuenta de una cita, UNA para el cliente (app/(app)/cita/[num]/Estado.tsx) y para el negocio (app/panel/Citas.tsx): lo cobrado en la app, lo devuelto y lo
   que queda por pagar en persona. Los números los pone el servidor (lib/cita-cuenta-db.ts, con cita_deposito, cita_total_final y cita_en_persona de la base); las pantallas no restan.
   Con otro total (el precio final que escribe el negocio, el «si no» de un diagnóstico) la pregunta es faltaCon. Sin server-only: sirve en los dos lados. Guardián cuentaDeLaCita. */
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
export type CuentaCita = {
  total: number;      // abierta, con el que cerraría ahora; cerrada, el final
  cobrado: number;    // lo que salió de su tarjeta en la app: el depósito y lo aprobado que ya se cobró
  devuelto: number;   // de eso, lo que ya volvió
  deposito: number;   // lo que el depósito cubre del total: lo retenido o lo cobrado, menos lo devuelto antes de cerrar
  abono: number;      // el depósito que cuenta más lo cobrado de lo aprobado: lo que se le quita al total
  persona: number;    // lo que se le paga al negocio en persona
  despues: boolean;   // cerrada y con una devolución de después: no cambia lo que se paga en persona
  visita: { gratis: boolean; dep: number } | null; // la visita cuesta $0: si el negocio la marcó «Gratis» y el depósito que lleva (lib/oficios-texto.ts visitaCero)
};
/* Lo que falta si el total es otro. */
export const faltaCon = (q: Pick<CuentaCita, "abono"> | null, total: number): number => Math.max(0, total - (q?.abono ?? 0));
/* La explicación, igual para los dos. Vacía si no volvió nada: ahí lo dicen las filas de siempre. */
export function cuentaTxt(es: boolean, q: CuentaCita | null): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (!q || !q.devuelto || !q.persona) return "";
  const p = E2(`En persona: ${dinero(q.persona)} de un total de ${dinero(q.total)}.`, `In person: ${dinero(q.persona)} of a ${dinero(q.total)} total.`);
  return q.despues ? E2(`En la app se cobraron ${dinero(q.cobrado)}. ${p} Después de terminar volvieron ${dinero(q.devuelto)} a la tarjeta: eso no cambia lo que se paga en persona.`, `${dinero(q.cobrado)} was charged in the app. ${p} After it was finished, ${dinero(q.devuelto)} went back to the card: that does not change what is paid in person.`)
    : E2(`En la app se cobraron ${dinero(q.cobrado)} y volvieron ${dinero(q.devuelto)} a la tarjeta. ${p}`, `${dinero(q.cobrado)} was charged in the app and ${dinero(q.devuelto)} went back to the card. ${p}`);
}
