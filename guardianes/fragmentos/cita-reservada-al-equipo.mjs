// 25 dic · Seguridad · S-99 · Guardián citaReservadaAlEquipo (vista del equipo).
// Quién es reservada lo dice OPERACION_DELICADA, nunca este archivo por su cuenta. Lo que se tapa y su historial los cuida saludSinDatosAlEquipo.
// Al revés: pruebas/alreves/alrevesCitaReservadaAlEquipo.cjs. Lo que pasa de verdad: pruebas/e2e/cita-reservada-equipo.cjs.
const G = "citaReservadaAlEquipo", F = "apps/web/lib/citas-panel.ts", AY = "apps/web/lib/ayuda-cita.ts", UI = "apps/web/app/panel/Citas.tsx";
export const NOMBRE = G;
export function citaReservadaAlEquipo({ falla, sinComent }) {
  const t = sinComent(F), pide = (x, m) => { if (!t.includes(x)) falla(G, F, 0, m); };
  pide('import { OPERACION_DELICADA } from "./operacion-delicada";', "si una cita es reservada lo dice OPERACION_DELICADA");
  pide('${soloLectura() ? OPERACION_DELICADA("o") : "false"} as reservada,', "la consulta de las citas pregunta si es reservada en la vista del equipo");
  pide("({ reservada, ...x }: T & { reservada?: boolean })", "la marca de reservada no viaja a la pantalla");
  pide("soloLectura() && (x.salud || reservada)", "una cita reservada se tapa como una de Doctores");
  pide("tapada: true, dep: 0, silla: null, rubro: null, dom: false, falta: false }", "una cita reservada no dice su depósito, de qué rubro es ni qué le falta");
  pide('{ seg: "pend", road: "ok", work: "in", ready: "in", est: "in", xtra: "in", nos: "done" }', "el paso del trabajo de una cita reservada no sale");
  pide("ee: null, pago: null, pfallo: null, devuelto: 0, lp_falta: null, eta_ymd: null, falto: null });", "el detalle de una cita reservada no lleva su dinero ni para cuándo está listo");
  pide('const LO_QUE_SALE = new Set(["sent", "accepted", "declined", "expired", "cancelled", "change_proposed", "change_withdrawn", "change_requested", "change_accepted", "change_declined", "changed", "alt_accepted", "alt_declined", "alt_expired", "late", "arrived", "done"]);', "el historial de una cita reservada no dice el trabajo ni el dinero");
  pide("r.tapada && !LO_QUE_SALE.has(e.kind)", "el historial de una cita reservada pasa por ese filtro");
  pide('const APARTE = soloLectura() ? `(${NOSHOW} and ${OPERACION_DELICADA("o")} is false)` : NOSHOW;', "el filtro de la lista trata igual una cita reservada y una de Doctores");
  pide("done: `o.status = 'done' and ${APARTE} is not true`", "«Terminadas» usa ese filtro");
  pide("'expired', 'cancelled') or ${APARTE})`", "«No se dieron» usa ese filtro");
  pide("cuenta: r.tapada ? null", "la cuenta de una cita reservada no sale");
  const a = sinComent(AY).replace(/\s+/g, " "), pa = (x, m) => { if (!a.includes(x)) falla(G, AY, 0, m); };
  pa('b.category_id as cat, ${OPERACION_DELICADA("o")} as reservada,', "la Ayuda de una cita pregunta si es reservada");
  pa('(r.cat === "NEG-SALUD" || r.reservada) && soloLectura()', "la Ayuda de una cita reservada no se abre en la vista del equipo");
  pa('o.number as num, ${OPERACION_DELICADA("o")} as reservada,', "la Ayuda en Hoy pregunta si es reservada");
  pa('(x.rub === "salud" || reservada) && soloLectura()', "Hoy no dice el motivo de la Ayuda de una cita reservada");
  // La pantalla: ni un total de $0, ni que es de salud, ni cuánto se cobra.
  const u = sinComent(UI), pu = (x, m) => { if (!u.includes(x)) falla(G, UI, 0, m); };
  pu("...((x.tapada ||", "la ficha de una cita tapada no enseña un total");
  pu("else if (x.tapada && !x.salud) out.push(", "una cita reservada que no es de salud no dice que lo es");
  pu('else if (!x.tapada && (x.st === "in" || x.st === "ok"))', "una cita tapada no dice qué se cobra");
  // Tapar antes de mirar r.tapada: el detalle, el historial y la cuenta se deciden con eso.
  const i = t.indexOf("Object.assign(r, paraEquipo(r));"), j = t.indexOf("if (r.tapada) Object.assign(r, { det:");
  if (i < 0 || j < 0 || i > j) falla(G, F, 0, "el detalle tapa la cita antes de decidir qué se manda de ella");
}
