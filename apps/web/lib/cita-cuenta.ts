/* 24 dic (HGR-14, dinero) · La cuenta de una cita, UNA para el cliente (app/(app)/cita/[num]/Estado.tsx) y para el negocio (app/panel/Citas.tsx): lo cobrado en la app, lo devuelto y lo
   que queda por pagar en persona. Los números los pone el servidor (lib/cita-cuenta-db.ts, con cita_deposito, cita_total_final y cita_en_persona de la base); las pantallas no restan.
   Con otro total (el precio final que escribe el negocio, el «si no» de un diagnóstico) la pregunta es faltaCon. Sin server-only: sirve en los dos lados. Guardián cuentaDeLaCita. */
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { estadoNombre } from "@/lib/estados";
import type { TopeAntes, TopeCita } from "@/lib/deposito-tope-comun";
export type CuentaCita = {
  total: number;      // abierta, con el que cerraría ahora; cerrada, el final
  cobrado: number;    // lo que salió de su tarjeta en la app: el depósito y lo aprobado que ya se cobró
  devuelto: number;   // de eso, lo que ya volvió
  deposito: number;   // lo que el depósito cubre del total: lo retenido o lo cobrado, menos lo devuelto antes de cerrar
  banco: number;      // S-133 · del depósito, lo que el banco le devolvió por una disputa antes de cerrar: tampoco cubre nada (cita_banco, 1373)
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
  if (!q || !(q.devuelto || q.banco) || !q.persona) return "";
  const p = E2(`En persona: ${dinero(q.persona)} de un total de ${dinero(q.total)}.`, `In person: ${dinero(q.persona)} of a ${dinero(q.total)} total.`);
  if (q.banco) return `${E2(`El banco devolvió ${dinero(q.banco)} del depósito a la tarjeta por una disputa: ya no se descuentan del total.`, `The bank returned ${dinero(q.banco)} of the deposit to the card over a dispute: it no longer comes off the total.`)}${q.devuelto ? E2(` En la app se devolvieron ${dinero(q.devuelto)}.`, ` ${dinero(q.devuelto)} was refunded in the app.`) : ""} ${p}`;
  return q.despues ? E2(`En la app se cobraron ${dinero(q.cobrado)}. ${p} Después de terminar volvieron ${dinero(q.devuelto)} a la tarjeta: eso no cambia lo que se paga en persona.`, `${dinero(q.cobrado)} was charged in the app. ${p} After it was finished, ${dinero(q.devuelto)} went back to the card: that does not change what is paid in person.`)
    : E2(`En la app se cobraron ${dinero(q.cobrado)} y volvieron ${dinero(q.devuelto)} a la tarjeta. ${p}`, `${dinero(q.cobrado)} was charged in the app and ${dinero(q.devuelto)} went back to the card. ${p}`);
}
/* 25 dic (Autos y Hogar) · El negocio cobra con tarjeta y este servicio lleva estimado (en Hogar, el precio completo): al responderlo, lo que falta se retiene en la tarjeta y se cobra al terminar
   (lib/estimados.ts). Hasta entonces la cita lo dice así, en los dos lados, y no «en el local» ni «al terminar la visita». Si se termina sin que el cliente respondiera uno, no hay retención y se
   paga en persona. `paso`: terminado sin estimado ya es en persona. Hogar en un estado sin regla cargada («cero»): no se retiene nada nuevo y sigue siendo en persona. */
type EstMin = { conEst: boolean; estimado: unknown; extras: unknown[]; dinero: { tarjeta: boolean }; tope?: Pick<TopeCita, "reglas"> | null };
export const pagaAlResponder = (rubro: string | null | undefined, est: EstMin | null | undefined, paso: string | null | undefined): boolean =>
  (rubro === "auto" || rubro === "hogar") && !!est && est.conEst && est.dinero.tarjeta && !est.estimado && !est.extras.length && est.tope?.reglas !== "cero" && !["work", "xtra", "ready", "done"].includes(paso ?? "");
/* Hogar con regla del estado que limita también lo retenido (deposito-tope-comun › alAprobar): si el trabajo pasa de su monto, lo que no cabe se paga en persona. Vacía si ninguna toca. */
export function partePersona(es: boolean, est: EstMin | null | undefined, paraNegocio = false): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), R = est?.tope?.reglas, r = Array.isArray(R) ? [...(R as TopeAntes[])].filter((x) => x.cuenta).sort((a, b) => a.over - b.over)[0] : undefined;
  if (!r) return "";
  const n = r.estado ? estadoNombre(r.estado) : null, por = n ? E2(`por la regla de ${n.es}`, `under the ${n.en} rule`) : E2("por la regla del estado", "under the state rule");
  return paraNegocio ? E2(` Si el trabajo pasa de ${dinero(r.over)}, una parte te la paga en persona, ${por}.`, ` If the job goes over ${dinero(r.over)}, part of it is paid to you in person, ${por}.`)
    : E2(` Si el trabajo pasa de ${dinero(r.over)}, una parte la pagas en persona, ${por}.`, ` If the job goes over ${dinero(r.over)}, you pay part of it in person, ${por}.`);
}
