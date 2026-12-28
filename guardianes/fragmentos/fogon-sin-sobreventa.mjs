// 26 dic (F-2, LG; plan docs/diseno/plan/fogon-f2.md) · Guardián fogonSinSobreventa: una venta con fecha nunca vende de más, nunca cobra dos veces y paga después de entregar (dinero y permisos: CE, nace con su «al revés»).
//   - La base guarda la regla de cantidad (apartado + vendido <= hay) y los candados van siempre en el mismo orden: grupo, producto, producto por día y hora. Lo vencido y lo cancelado vuelven una vez.
//   - El pedido nace de lo que apartó, en una transacción, con el cobro en la plataforma y su 5 %. El banco se pregunta fuera de la transacción y con llave propia.
//   - Recoger pide el código. Lo que vuelve se ofrece primero a quien espera. El enlace a mano se guarda como huella y lo toma una cuenta.
//   - Al negocio se le paga desde el día siguiente de entregar, un pedido una vez, con la misma llave mientras la pasarela la recuerda y preguntando después.
//   - El dinero se mueve en un solo sitio de cada archivo: una autorización y ninguna captura en fogon.ts, una transferencia y una reversa en fogon-liquidacion.ts, una devolución al cancelar en fogon-panel.ts.
// Lo carga cargarFragmentos (guardianes/run.mjs). Al revés: pruebas/alreves/alrevesFogonSinSobreventa.cjs.
const G = "fogonSinSobreventa";
export const NOMBRE = G;
export function fogonSinSobreventa({ existsSync, falla, sinComent, ultimaFn }) {
  const D = "packages/db/migrations/", M = `${D}1400_fogon_venta_y_cantidad.sql`, ML = `${D}1402_fogon_liquidacion.sql`, ME = `${D}1404_fogon_a_mano.sql`, L = "apps/web/lib/";
  const F = `${L}fogon.ts`, P = `${L}fogon-panel.ts`, Q = `${L}fogon-liquidacion.ts`, W = `${L}fogon-espera.ts`, N = `${L}fogon-enlace.ts`, B = `${L}barrido.ts`;
  for (const f of [M, ML, ME, F, P, Q, W, N, B]) if (!existsSync(f)) return falla(G, f, 0, "falta un archivo del motor del Fogón");
  const pide = (f, t, que) => { for (const [x, m] of que) if (!t.includes(x)) falla(G, f, 0, m); };
  const orden = (f, t, xs, m) => { let i = -1; for (const x of xs) { const j = t.indexOf(x, i + 1); if (j < 0) return falla(G, f, 0, m); i = j; } };
  const fn = (n) => ({ f: M, t: ultimaFn(n) });
  const m = sinComent(M);
  if (m.split("check (apartado + vendido <= hay)").length !== 4 || !m.includes("check (tope is null or apartado + vendido <= tope)")) falla(G, M, 0, "la base deja vender más de lo que hay (apartado + vendido, en grupo, producto, día y hora)");
  const ap = fn("fogon_apartar"), mo = fn("fogon_mover"), so = fn("fogon_soltar"), pa = fn("fogon_pagando"), ve = fn("fogon_vender"), vu = fn("operations_fogon_vuelve"), re = fn("operations_fogon_recoge"), of = fn("fogon_ofrecer"), en = fn("operation_encargos_antes");
  orden(ap.f, ap.t, ["from fogon_grupos where id = any(v_g) order by id for no key update", "from fogon_productos where id = any(v_p) order by id for no key update", "order by producto_id, dia_id for no key update", "from fogon_horas where id in (p_hora, viejo.hora_id) order by id for no key update", "perform fogon_mover(ap, 1, 0)"], "se aparta sin tomar todas las filas en el orden de siempre");
  pide(ap.f, ap.t, [["ahora := clock_timestamp()", "la hora de abrir y cerrar no la dice el reloj de la base"], ["ahora < f.abre_at", "se aparta antes de abrir"], ["ahora >= f.cierra_at", "se aparta después de cerrar"], ["> f.tope_persona", "el tope por persona no cuenta lo ya pedido"], ["when viejo.lineas = p_lineas and viejo.modo = p_modo then least(viejo.expires_at,", "cambiar el carrito alarga el reloj"], ["else least(viejo.expires_at, ahora + make_interval(mins => f.reloj_min))", "un carrito distinto hereda el reloj largo del enlace"]]);
  orden(mo.f, mo.t, ["update fogon_grupos", "update fogon_productos", "update fogon_producto_dias", "update fogon_horas"], "las cuentas se mueven en otro orden");
  pide(so.f, so.t, [["status = 'held'", "un carrito se puede soltar dos veces"], ["coalesce(pagando_hasta, '-infinity') <= clock_timestamp()", "el reloj suelta un carrito que se está pagando"]]);
  pide(pa.f, pa.t, [["<> p_llave then return 'otro'", "dos tarjetas pagan el mismo carrito a la vez"]]);
  pide(ve.f, ve.t, [["o.user_id = a.user_id", "un pedido puede vender el carrito de otra persona"], ["perform fogon_mover(p_ap, -1, 1)", "lo apartado no pasa a vendido"], ["insert into delivery_codes", "el pedido nace sin su código"]]);
  pide(vu.f, vu.t, [["vuelto_at is null for update", "lo cancelado puede volver dos veces"], ["('no_recogido', 'enc_nadie', 'enc_no_llevado')", "la comida que ya se hizo vuelve a la venta"]]);
  pide(re.f, re.t, [["fogon_codigo", "se entrega sin el código de quien recoge"], ["e.fecha < (now() at time zone zona_ciudad(new.city_id))::date", "se entrega sin código antes de que pase su día"]]);
  pide(en.f, en.t, [["a.operation_id = o.id and h.inicio = o.scheduled_at", "un pedido de una venta puede nacer sin lo que apartó"]]);
  orden(of.f, of.t, ["from fogon_grupos where fogon_id = p_fogon order by id for no key update", "from fogon_productos where fogon_id = p_fogon order by id for no key update", "from fogon_horas where fogon_id = p_fogon order by id for no key update", "order by e.created_at, e.id"], "la lista de espera se ofrece fuera de orden o sin tomar las filas");
  const t = sinComent(F);
  orden(F, t, ["select fogon_pagando(", "pasarela.retenerPlataforma(", "conTurno(() => guardar())", "async function guardar()", "'fogon-pago:'", "gd.tomar(", "select fogon_vender(", "registrarRetencion(c,", "guardarEncargo(c,", "await gd.guardar()"], "el pedido no nace entero en una transacción, después de la autorización y con su guardia");
  pide(F, t, [['comision(db(), "fog", K.sub)', "la comisión no es la de las ventas con fecha"], ["precioVistoVale(p.visto, precio)", "se cobra un monto que la persona no vio"], ["grupo: `fog-${a.venta}`", "el cobro no queda en la plataforma"], ['await import("./fogon-espera")).ofrecerFogon(x.venta)', "lo que vuelve no se ofrece primero a quien espera"]]);
  if (/pasarela\./.test(t.slice(t.indexOf("async function guardar()"), t.indexOf("await gd.guardar()")))) falla(G, F, 0, "se le pregunta al banco con la transacción abierta");
  const p = sinComent(P);
  orden(P, p, ["export async function cancelarVenta", "set estado = 'cancelada'", "await cancelarPedidos(B, id)"], "cancelar no marca la venta antes de devolver");
  // Cuántas veces y dónde: otra llamada (o el método pasado con otro nombre) es dinero que se mueve sin su llave, su registro o su permiso. Los tipos y los import no cuentan.
  const veces = (f, metodo, n, dentro, m) => {
    const x = sinComent(f).replace(/typeof [\w.]+/g, "").replace(/^import .*$/gm, ""), re = new RegExp(`\\b${metodo}\\b`, "g"), i = dentro ? x.indexOf(`async function ${dentro}(`) : 0, cuerpo = i < 0 ? "" : dentro ? x.slice(i, x.indexOf("\n}", i)) : x;
    if ((x.match(re) ?? []).length !== n || (cuerpo.match(re) ?? []).length !== n) falla(G, f, 0, m);
  };
  veces(F, "retenerPlataforma", 1, "pagarFogon", "fogon.ts autoriza un cobro fuera de pagar el carrito");
  veces(F, "capturarPlataforma", 0, null, "fogon.ts captura por su cuenta: solo captura cobros.ts › cobrarOperacion, con el pedido guardado");
  veces(Q, "transferir", 1, "pagarLiquidacion", "hay otra transferencia al negocio, fuera de pagarLiquidacion (sin su llave ni su registro)");
  veces(Q, "revertirTransferencia", 1, "revertir", "hay otra reversa, fuera de revertir (sin su llave ni su registro)");
  veces(P, "cancelarAceptadoNegocio", 1, "cancelarPedidos", "el panel devuelve pedidos fuera de cancelar la venta");
  veces(P, "cancelarDeVentaEquipo", 1, "cancelarPedidos", "se devuelven pedidos en nombre del equipo fuera de cancelar la venta");
  // 1417 · Lo que se le escribe a mucha gente: revisado antes de guardarse, solo a quien tiene un pedido en pie de esa venta, y con tope.
  const av = "apps/web/lib/fogon-avisar.ts", a = sinComent(av), an = fn("fogon_avisos_antes");
  orden(av, a, ["export async function leerAviso", "notaLinea(t, AVISO_MAX).ok", "revisarTextoSuelto(", "export async function avisarVenta", "await leerAviso(", "if (!t.ok) return t", "insert into fogon_avisos"], "un aviso sale sin revisar lo que dice");
  pide(av, a, [["o.status = 'confirmed' join fogon_horas h on h.id = a.hora_id\n      where v.id", "el aviso llega a quien ya no tiene un pedido en pie"], ["unaVez: `fog_aviso:${id}`", "un aviso reintentado llega dos veces"]]);
  pide(an.f, an.t, [["f.business_id <> new.business_id", "un negocio avisa en la venta de otro"], [">= cfg_int('fogon_aviso_max')", "los avisos no tienen tope"], ["for no key update", "dos avisos a la vez pasan del tope"]]);
  orden(P, p, ["export async function cancelarVenta", "await A.leerAviso(", "if (msj && !msj.ok) return msj", "set estado = 'cancelada'"], "el mensaje de la cancelación sale sin revisar");
  // 27 dic · Tres fallos que solo se ven con el usuario de la base del servidor (con RLS): la prueba entraba como dueña y pasaba.
  pide(P, p, [["const r = await txAcceso({ negocio }, async (c)", "cancelar con mensaje no dice de qué negocio es y la base lo rechaza"], ["!notaLinea(t, 500).ok", "el nombre de la venta lleva teléfonos o enlaces a los avisos"]]);
  const cp = "apps/web/lib/consulta-pasarela.ts", cl = "apps/web/lib/fogon-cliente.ts", lib = "pruebas/e2e/_fogon.cjs";
  pide(cp, sinComent(cp), [['tabla === "fogon_reversas") ? await txAcceso({ sistema: "fogon" }, leer)', "un pago cortado de ventas con fecha no se cierra nunca: no lee su fila"]]);
  pide(cl, sinComent(cl), [["n.created_at > now() - interval '24 hours'", "un negocio le avisa a la misma gente cuantas veces quiera"], ["and negocio_recibe(b.id) as ciudad", "se ve la venta de un negocio que ya no está"]]);
  pide(lib, sinComent(lib), [["process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP'); DA.db()", "las pruebas del Fogón entran a la base como dueña: no ven la RLS"]]);
  const pt = "apps/web/lib/pedido-tarde-comun.ts";
  pide(pt, sinComent(pt), [["or ${DRIVE_VIVO}) and not ${RECOGE_FOGON} and not camion_espera(o.id))`", "el reloj de «sin listo» le devuelve todo a quien no pasó a recoger su Fogón"], ["or ${RECOGE_FOGON} and o.status = 'confirmed' and now() >= ${PROMETIDA_SQL} or", "quien fue a recoger y no estaba no puede pedir ayuda"]]);
  // 27 dic · Lo que quedó sin marcar y su día ya pasó: se cierra sin devolver, una vez, con aviso y registro; cancelar la venta no lo devuelve solo.
  const ce = `${L}fogon-cerrar.ts`, c = sinComent(ce), ptc = sinComent(pt);
  if (!/export const FOGON_PASADO_SQL = `[^`]*te\.fecha < \(now\(\)/.test(ptc) || !ptc.includes("FOGON_SIN_MARCAR_SQL = `(${FOGON_PASADO_SQL} and")) falla(G, pt, 0, "«sin marcar» alcanza a pedidos cuyo día no ha pasado");
  pide(pt, ptc, [["(f.cancelada_equipo or not exists (select 1 from operation_encargos te", "al cancelar una venta se devuelve solo lo de días que ya pasaron"], ["f.estado = 'cancelada' and ${VUELVE_AL_CANCELAR_SQL}", "un pedido que se está devolviendo por una venta cancelada se puede cerrar y cobrar"]]);
  orden(P, p, ["export async function cancelarVenta", "${FOGON_PASADO_SQL} and not ${EN_DISPUTA_SQL}", "if (n) return no(", "set estado = 'cancelada'"], "se cancela una venta con pedidos de días pasados sin decir qué pasó con ellos");
  if (p.split("${VUELVE_AL_CANCELAR_SQL}").length !== 3) falla(G, P, 0, "cancelar o el barrido devuelven lo de días que ya pasaron");
  orden(ce, c, ["export async function entregadoDespues", "for update`, [o0.id])", "for update of o`, [o0.id])", "if (!o.vivo) return no(", "if (o.disputa) return no(", "if (o.ayuda) return", '["captured", "partially_refunded", "refunded"].includes(o.pago', "set status = 'done'", "'pedido.entregado_despues'", "if (r.ok) await avisarEntregadoDespues(o0.id)"], "«Se lo entregué» no comprueba con la fila tomada, no queda registrado o no avisa a quien pidió");
  orden(ce, c, ["export async function cerrarPedidoEquipo", 's.puede("tx", "aprobar")', "motivoDinero(", "s.ciudadesRol", "esSuPersona(", "esSuNegocio(", "operacionCerrada(", "entregadoDespues(q, numero)", "if (r.ya) return no("], "el equipo cierra un pedido sin su permiso, su ciudad o su motivo, o uno propio");
  const ac = "apps/web/app/panel/acciones-fogon.ts"; orden(ac, sinComent(ac), ["export async function fogonEntregado", 'accesoPanel(a.negocio.id, "pay")', "await entregadoDespues({ negocio: a.negocio.id"], "«Se lo entregué» no pide «Cobros»");
  const di = `${L}disputas.ts`; pide(di, sinComent(di), [['o.con === "negocio" || o.con === "equipo"', "al banco se le dice que recogió con su código uno que se marcó después"]]);
  const li = fn("fogon_por_pagar"), lp = fn("fogon_liquidacion_pedidos_antes"), rv = fn("fogon_anotar_reversas"), lq = fn("fogon_liquidar"), ml = sinComent(ML);
  if (!/operation_id\s+bigint primary key references operations\(id\)/.test(ml)) falla(G, ML, 0, "un pedido puede entrar en dos liquidaciones");
  pide(li.f, li.t, ["sin_entregar", "disputa", "devolucion", "reclamo", "seguridad", "manana", "cuenta", "modo", "nuevo"].map((x) => [`'${x}'`, `se paga sin mirar «${x}»`]));
  pide(lp.f, lp.t, [["fogon_terminado(new.operation_id) is not true then raise", "la base deja pagar un pedido sin entregar"], ["if dia >= (now()", "la base deja pagar el mismo día"]]);
  pide(rv.f, rv.t, [["x.neto_cents - m.neto - coalesce(v.ya, 0) > 0", "lo devuelto después de pagar se revierte dos veces o no se revierte"]]);
  pide(lq.f, lq.t, [["pg_advisory_xact_lock(hashtextextended('fogon-liq:'", "dos barridos pueden juntar lo mismo a la vez"]]);
  const q = sinComent(Q);
  orden(Q, q, ["export async function pagarLiquidacion", "if (s.vieja && !(await preguntar(s))) return false", "sent_at = coalesce(l.sent_at, now())", "not fogon_frenado(l.business_id)", "pasarela.transferir("], "una transferencia sale sin anotarse antes, con los pagos detenidos o con la llave ya olvidada");
  pide(Q, q, [["idem: `fog-liq-${id}${m.kn ? `-r${m.kn}` : \"\"}`", "la transferencia no lleva su llave"], ["`fog-rev-${id}`", "la reversa no lleva su llave"], ["where id = $1::bigint and status = 'paying'`, [s.id, tr]", "una liquidación se puede cerrar dos veces"]]);
  // 27 dic (revisión de dinero) · Lo ya decidido no detiene el pago para siempre; sin la llave de la pasarela no se cambia la de la transferencia; quien pagó una venta cancelada se entera.
  pide(li.f, li.t, [["h.reply_at, h.updated_at) > now() - interval '24 hours'", "una ayuda ya contestada detiene el pago para siempre"], ["(r.status = 'pending' and r.manual_at is null or", "una devolución resuelta a mano detiene el pago para siempre"]]);
  pide(rv.f, rv.t, [["(r.manual_at is not null or r.outside_at is not null)", "lo devuelto a mano después de pagar no se le descuenta al negocio"]]);
  pide(Q, q, [["|| NO_ES_RESPUESTA.has(codigo);", "un fallo de configuración cambia la llave de una transferencia que pudo salir"]]);
  pide(P, p, [["not exists (select 1 from notif_once n where n.key = case when f.cancelada_equipo then 'cx_equipo:' else 'enc_cx_neg:' end || o.id || ':' || o.user_id)", "si el proceso muere al cancelar una venta, quien pagó no se entera"], ["turnos = await W.ofrecerEn(c, id, min)", "al subir la cantidad, otro se la lleva antes que la lista de espera"]]);
  const n = sinComent(N), to = fn("fogon_tomar");
  pide(N, n, [["randomBytes(24)", "el enlace se puede adivinar"], ["huella(t), para, por]", "el enlace se guarda en claro"], ["MAX_VIVOS", "un negocio puede apartar enlaces sin límite"]]);
  pide(to.f, to.t, [["where id = ap for update", "dos cuentas pueden tomar el mismo enlace"], ["if a.user_id is not null then r := 'otro'", "un enlace tomado lo puede usar otra cuenta"]]);
  pide(B, sinComent(B), ["fogonApartados", "fogonCancelar", "fogonEspera", "fogonEnlaces", "fogonAvisos", "fogonLiquidar"].map((x) => [`["${x}"`, `el barrido no corre ${x}`]));
}
