// 26 dic (F-1, KZ; plan docs/diseno/plan/fogon-f1.md) · Guardián pedidoParaOtroDia: un pedido con el local cerrado, para otro día (dinero y permisos: CE, nace con su «al revés»). Reglas:
//   - La clase del pedido no cambia y nace por contestar, en su fecha y con su plazo dentro de la retención: nunca aceptado solo.
//   - La fecha, la hora y el plazo los decide el servidor, con el candado de ese día y antes de retener; el tope de cada clase lo cuenta la base.
//   - El inventario se aparta con el producto tomado y vuelve una vez, en la transacción que cierra el pedido, lo cierre quien lo cierre.
//   - A domicilio, solo con tarjeta y en la mano. El ajuste pide la parte de pedidos y deja su línea en la auditoría.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesPedidoParaOtroDia.cjs.
const G = "pedidoParaOtroDia";
export const NOMBRE = G;
export function pedidoParaOtroDia({ existsSync, falla, sinComent, ultimaFn }) {
  const A = "apps/web/lib/apertura.ts", P = "apps/web/lib/pedir.ts", E = "apps/web/lib/encargos.ts", J = "apps/web/app/panel/acciones-apertura.ts", M = "packages/db/migrations/1390_pedir_para_la_proxima_apertura.sql";
  for (const f of [A, P, E, J, M]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo de los pedidos para otro día");
  const pide = (f, t, que) => { for (const [x, m] of que) if (!t.includes(x)) falla(G, f, 0, m); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, m); i = j; } };
  const fn = (n) => ({ f: M, t: ultimaFn(n) });
  const a = fn("operation_encargos_antes"), z = a.t.slice(a.t.indexOf("if new.clase = 'apertura' then"));
  pide(a.f, a.t, [["new.cobro_pct, new.clase) is distinct from (", "la clase de un pedido con fecha puede cambiar"], ["perform encargo_candado(new.business_id, new.fecha);", "el tope se cuenta sin el candado de ese día"]]);
  pide(a.f, z, [["o.status <> 'pending'", "un pedido para otro día puede nacer aceptado"], ["new.fecha <= (now() at time zone zona)::date", "un pedido para otro día puede nacer para hoy"], ["o.respond_by > least(new.prep_from, cita_tope_envio(now()))", "el plazo puede pasar de la preparación o de la retención"],
    ["aperturas_del_dia(new.business_id, new.fecha) >= tope", "la base no cierra el tope del día"], ["aperturas_del_dia(new.business_id, new.fecha, o.scheduled_at) >= media", "la base no cierra el tope de la media hora"], ["s.dias > 0", "la base guarda un pedido para otro día con el ajuste apagado"]]);
  const en = fn("encargos_del_dia"), ad = fn("aperturas_del_dia");
  pide(en.f, en.t, [["e.clase = 'encargo'", "el tope de los encargos cuenta los pedidos para otro día"]]); pide(ad.f, ad.t, [["e.clase = 'apertura'", "el tope de los pedidos para otro día cuenta los encargos"]]);
  const ap = fn("apartar_para_otro_dia"), vu = fn("operations_apartado_vuelve"), m = sinComent(M);
  pide(ap.f, ap.t, [["business_id = e.business_id for no key update", "el inventario se aparta sin tomar el producto, o el de otro negocio"], ["i.stock_par - apartado_del_dia(p_item, dia)", "el inventario del día no se cuenta contra el de su fecha"], ["< p_cant then", "se aparta más de lo que hay"]]);
  pide(vu.f, vu.t, [["where operation_id = new.id and vuelto_at is null returning", "lo apartado puede volver dos veces"], ["in ('no_recogido', 'enc_nadie', 'enc_no_llevado') then return null", "la comida que ya se hizo vuelve a la venta"]]);
  if (!/after update of status on operations[\s\S]{0,60}new\.status in \('cancelled', 'declined', 'expired'\) and old\.status is distinct from new\.status/.test(m)) falla(G, M, 0, "lo apartado no vuelve en todas las salidas del pedido");
  const t = sinComent(A), r = t.slice(t.indexOf("export async function reservarApertura"));
  orden(A, r, ["select encargo_candado($1, $2::date)", "await fechasApertura(c, x, x.fecha)", "if (h?.llena) return no(", "if (!h) return no("], "la fecha y la hora no se deciden en el servidor, con candado");
  pide(A, r, [["least($2::timestamptz, cita_tope_envio(now()))", "el plazo para contestar puede pasar de la retención"], ["answerFrom: p.abre", "desde cuándo cuenta el plazo no sale de la misma cuenta"]]);
  pide(A, t, [["clock_timestamp() < t.cierra", "se puede pedir después del cierre"], ["t.para at time zone $5 = l.loc", "se ofrece una hora que ese día no existe"], ["z.contesta <= least(t.prep, cita_tope_envio(now()))", "se ofrece una hora que el negocio no alcanza a contestar antes de que se acabe la retención"], ["if (p.alcohol) return no(", "deja pedir alcohol para otro día"]]);
  const p = sinComent(P);
  orden(P, p, ["const F1 = formaDePago(b, modo, conTarjeta", "if (paraOtroDia) {", 'if (modo === "delivery" && !conTarjeta) {', 'p.entrega.drop === "puerta"', "await reservarApertura(c,", "guardarEncargo(c", "if (AP) await apartarApertura(c, opId, cuenta);"], "el pedido para otro día no mira la forma de pago, reserva, guarda y aparta en su orden (a domicilio: con tarjeta y en la mano)");
  const j = sinComent(J);
  orden(J, j, ["await mismoOrigen()", 'accesoPanel(negocio, "ord")', "if (!a) return no(", "return tx(", "insert into apertura_settings", "'apertura.ajustes'"], "el ajuste se guarda sin la parte de pedidos o sin su línea en la auditoría");
}
