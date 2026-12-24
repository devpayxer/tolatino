// 24 dic · Guardián citaSinPerderSeDevuelve (S-82; dinero: CE, nace con su «al revés»). La cita que canceló el cliente sin perder el depósito, y que quedó cobrada, se devuelve sola y una vez.
//   (1) El barrido la elige: cancelada por el cliente, «no perdió», cobrada, y sin una devolución suya ya pedida. (2) La misma llave cx- de la cancelación. (3) La alerta del equipo queda y dice que no se devuelva a mano.
// Al revés: pruebas/alreves/alrevesCitaSinPerder.cjs. De verdad: pruebas/e2e/cita-sin-perder.cjs.
export const NOMBRE = "citaSinPerderSeDevuelve";
const S = "apps/web/lib/citas-salidas.ts", CO = "apps/web/lib/cobros.ts";
export function citaSinPerderSeDevuelve({ falla, sinComent }) {
  // 24 dic (S-87) · Lo que se debe se anota al cancelar y el barrido lee de ahí (razonesDeCita); anotarDeAntes recoge, con las reglas de aquí, lo que canceló la app anterior.
  const s = sinComent(S), co = sinComent(CO), cuerpo = (n) => { const i = s.indexOf(`async function ${n}(`); return i < 0 ? "" : s.slice(i, s.indexOf("\n}", i)); }, f = cuerpo("anotarDeAntes"), rc = cuerpo("repararCanceladas"), re = cuerpo("reparar");
  const pide = (a, t, x, m) => { if (!t.includes(x)) falla(NOMBRE, a, 0, m); };
  pide(S, s, `const SIN_PERDER = "(o.cancelled_by = 'user' and o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false')";`, "solo la que canceló el cliente y no perdía nada");
  pide(S, f, "(o.cancel_reason in ('no_llego', 'negocio') or (${SIN_PERDER} and not exists (select 1 from disputes di where di.operation_id = o.id and di.status <> 'won')))", "el barrido no elige la cancelada sin perder que quedó cobrada, o la elige con una disputa");
  pide(S, f, "(r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = case when o.cancel_reason = 'negocio' then 'cbx-' else 'cx-' end || o.number)", "una devolución ya pedida no se pide otra vez");
  pide(S, rc, "(r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = d.idem_key)", "una devolución ya pedida no se pide otra vez");
  pide(S, rc, "di.payment_id = p.id and di.status <> 'won'", "con una disputa sin ganar no sale por otro lado");
  pide(S, re, "idem: `cx-${x.number}`", "la devolución usa la misma llave de la cancelación");
  if (!(rc.indexOf("await anotarDeAntes(numero);") >= 0 && rc.indexOf("await anotarDeAntes(numero);") < rc.indexOf("from refund_dues d"))) falla(NOMBRE, S, 0, "el barrido no recoge las canceladas de antes");
  pide(S, s, "await repararCanceladas(a, numero);", "el barrido de citas no repara las canceladas");
  pide(CO, co, "o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false'", "la alerta no sabe que esa se devuelve sola");
  pide(CO, co, "No devuelvas nada a mano mientras tanto", "la alerta le pediría al equipo devolver a mano lo que vuelve solo");
}
