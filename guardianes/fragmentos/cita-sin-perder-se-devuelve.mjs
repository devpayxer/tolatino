// 24 dic · Guardián citaSinPerderSeDevuelve (S-82; dinero: CE, nace con su «al revés»). La cita que canceló el cliente sin perder el depósito, y que quedó cobrada, se devuelve sola y una vez.
//   (1) La que canceló la app de ahora queda escrita al cancelar (razonesDeCita). La de antes, el barrido la elige: cancelada por el cliente, «no perdió», cobrada, y sin una devolución suya ya pedida.
//   (2) La misma llave cx- de la cancelación, por la única puerta (lib/devolucion-sola.ts), que la termina. (3) La alerta del equipo dice que no se devuelva a mano.
// Al revés: pruebas/alreves/alrevesCitaSinPerder.cjs. De verdad: pruebas/e2e/cita-sin-perder.cjs.
export const NOMBRE = "citaSinPerderSeDevuelve";
const S = "apps/web/lib/citas-salidas.ts", CO = "apps/web/lib/cobros.ts";
export function citaSinPerderSeDevuelve({ falla, sinComent }) {
  const s = sinComent(S), co = sinComent(CO), i0 = s.indexOf("async function anotarDeAntes("), f = i0 < 0 ? "" : s.slice(i0, s.indexOf("\n}", i0));
  const pide = (a, t, x, m) => { if (!t.includes(x)) falla(NOMBRE, a, 0, m); };
  pide(S, s, `const SIN_PERDER = "(o.cancelled_by = 'user' and o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false')";`, "solo la que canceló el cliente y no perdía nada");
  pide(S, f, "(o.cancel_reason in ('no_llego', 'negocio', 'no_atendio') or (${SIN_PERDER} and not exists (select 1 from disputes di where di.operation_id = o.id and di.status <> 'won')))", "el barrido no elige la cancelada sin perder que quedó cobrada, o la elige con una disputa");
  pide(S, f, "p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0)", "solo lo que sigue cobrado");
  pide(S, f, "(r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) in (z.llave, z.llave || '-p' || z.pid))", "una devolución ya pedida no se pide otra vez");
  pide(S, f, "else 'cx-' || o.number end as llave", "la devolución usa la misma llave de la cancelación");
  pide(S, f, "not exists (select 1 from refund_dues d where d.operation_id = z.id)", "la que ya se debe no se anota dos veces");
  pide(S, f, "case when z.dicho then now() end", "el aviso que ya salió no se repite");
  pide(S, s, "await anotarDeAntes(numero);", "el barrido de citas no recoge las canceladas de antes");
  pide("apps/web/lib/barrido.ts", sinComent("apps/web/lib/barrido.ts"), 'import("./devolucion-sola")).barrerDeudas()', "nadie termina lo que se debe");
  pide(CO, co, "o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false'", "la alerta no sabe que esa se devuelve sola");
  pide(CO, co, "(llave cx-${c.num}-p${c.id}). No devuelvas nada a mano mientras tanto", "la alerta le pediría al equipo devolver a mano lo que vuelve solo");
}
