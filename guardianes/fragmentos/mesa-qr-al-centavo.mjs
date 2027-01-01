// 31 dic (C-11b, MH; plan docs/diseno/plan/comida-parte-3.md, Q1 a Q10) · Guardián mesaQrAlCentavo: entre todos nunca se paga más que la cuenta de la mesa, y cada quien ve lo que le toca
// (dinero, permisos y datos personales: CE, nace con su «al revés»).
//   - En la base: con la cuenta tomada, un pago no pasa de lo que falta; el impuesto y la comisión salen de lo acumulado; pagado es cobrado; quitar un plato no baja de lo ya pagado.
//   - Se cobra en un solo sitio, con tarjeta guardada, después de comparar lo que la persona vio. Ningún reloj cobra una cuenta. Un cobro que no se puede anotar vuelve entero.
//   - A la mesa se entra solo con el código de hoy; la primera ronda la acepta el personal; nada de alcohol. Las alergias, la persona y su negocio; el equipo no ve quién, qué ni el código.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesMesaQrAlCentavo.cjs. Lo que pasa de verdad: pruebas/e2e/mesa-qr-motor.cjs.
const G = "mesaQrAlCentavo";
export const NOMBRE = G;
export function mesaQrAlCentavo({ existsSync, falla, sinComent, ultimaFn }) {
  const M = "packages/db/migrations/1490_mesa_qr_base.sql", L = "apps/web/lib/", C = `${L}mesa-qr.ts`, K = `${L}mesa-qr-cobro.ts`, P = `${L}mesa-qr-panel.ts`, E = `${L}mesa-qr-equipo.ts`, B = `${L}barrido.ts`, A = "apps/web/app/panel/acciones-mesa-qr.ts", Y = "apps/web/app/(app)/mesa-qr/acciones.ts";
  for (const f of [M, C, K, P, E, B, A, Y]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del QR de la mesa");
  const pide = (f, t, que) => { for (const [x, m] of que) if (!t.includes(x)) falla(G, f, 0, m); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, `${m} (falta o está fuera de orden: ${x.slice(0, 60)})`); i = j; } };
  const fn = (n) => ultimaFn(n) ?? "", trozo = (t, a) => { const i = t.indexOf(a), j = t.indexOf("\n}", i); return i < 0 ? "" : t.slice(i, j < 0 ? undefined : j); };
  // El dinero, en la base
  orden(M, fn("mesa_pagos_antes"), ["old.estado <> 'en_camino'", "if new.estado is distinct from old.estado and (select acceso_usuario()) is not null then raise", "p.status = 'captured' and p.amount_cents = new.monto_cents + new.tip_cents) then raise",
    "from mesa_cuentas where id = new.cuenta_id for update", "if new.user_id is distinct from (select acceso_usuario()) or not mesa_soy(c.id) then raise", "g.estado = 'en_camino') then raise", "if new.monto_cents > s.falta then raise", "between 1 and 49 then raise", "- ya_tax", "cfg_int('mesa_comision_min_cents')", "- ya_fee"],
    "un pago de la mesa puede pasar de lo que falta, darse por cobrado sin estarlo o cobrar el mínimo de la comisión dos veces");
  pide(M, fn("mesa_suma"), [["g.estado in ('en_camino', 'pagado')", "lo que va en camino no cuenta como apartado: dos pagan lo mismo"], ["r.estado in ('aceptada', 'preparando', 'servida')", "se cobra una ronda que nadie aceptó"], ["l.quitada_at is null", "se cobra un plato quitado"]]);
  pide(M, fn("mesa_lineas_antes"), [["if r.created_at <> now() or r.user_id is distinct from", "se agregan platos a una ronda ya mandada"], ["then raise exception 'mesa: el alcohol no se pide", "entra alcohol en la mesa"], ["new.tax_pct := t;", "el impuesto no lo pone la base"],
    ["if (select acceso_usuario()) is not null then raise", "la persona quita un plato de su cuenta"], ["< s.pagado then raise", "quitar un plato deja la cuenta por debajo de lo pagado"], ["and s.pagado > 0 and s.total - old.total_cents", "quitar un plato pasa a los demás lo que esa persona ya pagó"], ["if new.quitada_porque is null or", "se quita un plato sin motivo"]]);
  pide(M, fn("mesa_rondas_antes"), [["then 'aceptada' else 'nueva' end", "la primera ronda entra sola a la cocina"], ["(new.user_id is distinct from (select acceso_usuario()) or new.estado <> 'cancelada') then raise", "la persona acepta su propia ronda"], ["or not mesa_recibe(c.business_id) then raise", "se pide con la función apagada"],
    ["< s.pagado then raise", "cancelar una ronda deja la cuenta por debajo de lo pagado"], ["update items i set stock_left = least(9999,", "lo que no se hace no vuelve al inventario"]]);
  pide(M, fn("mesa_cuentas_antes"), [["if new.estado = 'pagada' and not (s.total > 0 and (s.falta = 0 or s.pagado > 0 and s.falta < 50)) then raise", "una cuenta queda pagada sin estarlo"], ["g.estado = 'en_camino') then raise", "se cierra una cuenta con un pago en camino"], ["is not null and new.estado <> 'pagada' then raise", "la persona cierra su cuenta sin pagar"]]);
  orden(M, fn("mesa_entrar"), ["acceso_exigir_persona(p_persona", "where codigo = p_codigo and activa for update", "persona_recibe(p_persona)", "mesa_debe(p_persona, m.business_id) is not null then raise", "insert into mesa_personas"], "se entra a una mesa sin su código de hoy, o debiendo una cuenta ahí");
  pide(M, fn("mesa_recibe"), [["a.activo and a.pausa_equipo is null and flag_en_ciudad('comida.mesa_qr', a.city_id)", "la mesa recibe apagada o en pausa"], ["= 'pro'", "la mesa va sin el plan Pro"], ["negocio_recibe(p_negocio)", "la mesa recibe en un negocio que se fue"]]);
  // Quién ve qué
  const m = sinComent(M), datos = m.slice(m.indexOf("create policy acceso on mesa_datos"), m.indexOf("insert into notif_templates"));
  if (!datos || /acceso_ve_todo|equipo/.test(datos) || !m.includes("alter table mesa_datos force row level security")) falla(G, M, 0, "el equipo lee las alergias de una mesa");
  pide(M, m, [["when t = 'mesa_personas' then 'false'", "alguien se mete en una mesa escribiendo la fila"], ["when 'mesa_pagos' then 'coalesce(mesa_pagos.user_id = (select acceso_usuario()), false)'", "se ven los pagos de los demás"], ["else 'false' end;", "la persona lee el código de las mesas"],
    ["create unique index if not exists mesa_cuentas_abierta_uq on mesa_cuentas (mesa_id) where estado = 'abierta'", "una mesa tiene dos cuentas abiertas"], ["'comida.mesa_qr', false,", "el QR de la mesa nace encendido"]]);
  const c = sinComent(C), k = sinComent(K), p = sinComent(P), e = sinComent(E), b = sinComent(B);
  pide(C, trozo(c, "async function armar("), [["it.nosell || it.sinCobro || it.encargo || it.edad > 0 || it.alc || it.tax === null", "se pide algo que no se vende desde la mesa"], ["cuentaLinea(", "el precio de la línea no lo suma la función de siempre"]]);
  orden(C, trozo(c, "export async function pedirRonda("), ["yaPedida(userId, x.clave)", "if (!m.recibe)", "montoVisto({ total: x.visto }, { total: a.total })", "ponerAcceso(c, { usuario: userId })", "mesa_entrar($1::uuid, $2, true)"], "una ronda sale sin mirar el código, lo que la persona vio o quién es");
  pide(C, trozo(c, "export async function verCuenta("), [["R.filter((r) => r.mia)", "quien no tiene una ronda aceptada ve lo que pidieron los demás"]]);
  pide(`${L}mesa-qr-lee.ts`, sinComent(`${L}mesa-qr-lee.ts`), [["($2::uuid is null or r.user_id = $2::uuid)", "alguien de la mesa ve las alergias de otra persona"]]);
  // Cobrar: un solo sitio
  if ((k.match(/\bCF\.anotarCobro\(/g) ?? []).length !== 1 || /\bpasarela\b/.test(k)) falla(G, K, 0, "se cobra una mesa fuera de los cobros con tarjeta guardada");
  for (const [f, t] of [[C, c], [P, p], [E, e]]) if (/\bpasarela\b|\banotarCobro\b|\bcobrarOperacion\b|insert into payments/.test(t)) falla(G, f, 0, "se cobra una mesa en otro sitio");
  orden(K, trozo(k, "export async function pagarMesa("), ["tarjetaParaCobrar(userId, x.pm)", "txAcceso({ usuario: userId }", "leerCuenta(c, x.cuenta, true)", "g.clave = $2::uuid", "montoVisto({ total: x.visto }, { total: monto })", "puedeCobrarNuevo({ negocio: q.biz }, c)", "insert into mesa_pagos", "CF.anotarCobro("],
    "pagar no mira la cuenta tomada, el mismo toque, lo que la persona vio o si el negocio puede cobrar antes de la tarjeta");
  pide(K, trozo(k, "async function anotar("), [["g.sub + g.tax + g.tip !== a.monto) throw", "se anota un cobro que no corresponde"], ["for update of q, g", "dos anotan el mismo pago"]]);
  pide(K, trozo(k, "async function terminar("), [["await CF.devolverSinAplicar(a, pi,", "un cobro que no se puede anotar no se devuelve"]]);
  if (/anotarCobro|pagarMesa|CF\./.test(trozo(k, "export async function barrerMesas("))) falla(G, K, 0, "el reloj cobra una cuenta olvidada");
  pide(K, trozo(k, "export async function devolverMesa("), [["business_id = $2 and kind = 'dine_in'", "un negocio devuelve el pago de otro"], ["devolverOperacion(", "la devolución de una mesa no va por la de siempre"]]);
  pide(B, b, [[".barrerMesas()", "nadie cierra las cuentas olvidadas: la mesa de ayer se junta con la de hoy"]]);
  // El panel y el equipo
  if (!/when \$2::boolean then null else m\.codigo end as codigo/.test(p) || !trozo(p, "export async function mesasDe(").includes("soloLectura()") || !/if \(soloLectura\(\)\) return \{[^;]*quien: null, alergias: null[^;]*nota: null[^;]*quien: null/.test(trozo(p, "export async function cuentaDelNegocio("))) falla(G, P, 0, "la vista de solo lectura del equipo enseña el código, quiénes, sus notas o sus alergias");
  for (const x of ["pasoRonda", "quitarPlato", "guardarMesa"]) pide(P, trozo(p, `export async function ${x}(`), [["business_id = $2", `${x}: un negocio toca la mesa de otro`]]);
  pide(P, trozo(p, "export async function cerrarCuenta("), [["q.biz === negocio", "un negocio cierra la cuenta de otro"]]);
  if (/mesa_datos|mesa_lineas|\bm\.codigo|first_name|user_id::text/.test(trozo(e, "export async function mesas360("))) falla(G, E, 0, "el Super Admin enseña quién estaba en la mesa, qué pidió o el código");
  orden(E, trozo(e, "export async function pausarMesasEquipo("), ['s.puede("neg", "retirar")', "s.ciudadesRol.includes(b.city)", "esSuNegocio(", "auditar("], "el equipo pausa las mesas sin permiso, de otra ciudad, de lo suyo o sin dejar registro");
  orden(E, trozo(e, "export async function perdonarCuentaEquipo("), ['s.puede("neg", "retirar")', "s.ciudadesRol.includes(q.city)", "esSuNegocio(", "esSuPersona(", "auditar("], "el equipo perdona una cuenta sin permiso, de otra ciudad, suya o sin dejar registro");
  const a = sinComent(A), y = sinComent(Y), cuenta = (t, r) => (t.match(r) ?? []).length;
  if (!/if \(!\(await mismoOrigen\(\)\)\) return null; return typeof id === "string" \? accesoPanel\(id, parte\) : null;/.test(a) || cuenta(a, /export async function /g) !== cuenta(a, /= await entrar\(id, "(?:ord|cat|pay)"\); if \(!a\) return SIN_ACCESO;/g)) falla(G, A, 0, "una acción del panel no mira quién es");
  pide(A, trozo(a, "export async function mesaDevolver("), [['entrar(id, "pay")', "se devuelve sin el permiso «Cobros»"]]);
  if (!/if \(!\(await mismoOrigen\(\)\)\) return null;\s+return yo\(\);/.test(y) || cuenta(y, /export async function /g) !== cuenta(y, /= await quien\(\); if \(!u/g)) falla(G, Y, 0, "una acción de la mesa no mira quién es");
}
