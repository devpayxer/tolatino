// F-3 (LG) · Lo que leen y hacen las pantallas del Fogón (1415, 1416): hora puesta por el sistema, carrito, «hechas», quién recoge, el Super Admin y los avisos. Contra la base y el simulador de pagos. Corre dos veces seguidas.
// Escribe ✓ o ✗ por comprobación (_fogon.cjs).
// Uso: node pruebas/e2e/fogon-f3.cjs
const X = require('./_fogon.cjs')();
const { ok, db, q1, L } = X;
X.correr(async () => {
  const F = L('fogon'), K = L('fogon-cliente'), P = L('fogon-panel-lee'), Q = L('fogon-equipo'), W = L('fogon-espera');
  const G = []; for (let i = 0; i < 6; i++) G.push(await X.persona(`T${i}`));
  const [U, A, B1, C, D, S] = G, N = await X.negocio(), O = await X.negocio(), B = N.id;
  const enl = async (v) => (await q1(`select enlace from fogones where id = $1::bigint`, [v])).enlace, avisos = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;

  console.log('La ficha y la venta');
  let V = await X.venta(B, { Pan: { hay: 3 }, Flan: { hay: 5 } }, { capHora: 2 }), e = await enl(V.v);
  const f = await K.fogonDeFicha(B); ok(f?.enlace === e && f.quedan === 8 && f.dias.length >= 1, 'la pieza de la ficha enseña la venta abierta y lo que queda');
  ok(await K.fogonDeFicha(O.id) === null, 'sin venta, nada'); await db.query(`update fogones set privada = true where id = $1::bigint`, [V.v]); ok(await K.fogonDeFicha(B) === null, 'una privada no sale en la ficha'); await db.query(`update fogones set privada = false where id = $1::bigint`, [V.v]);
  const dirs = await q1(`select address as a, works_from_home as w from businesses where id = $1`, [B]); await db.query(`update businesses set works_from_home = true where id = $1`, [B]);
  let vv = await K.ventaVista(e, null); ok(vv && vv.negocio.casa && vv.negocio.direccion === null && (!dirs.a || !JSON.stringify(vv).includes(dirs.a)), 'la dirección de una cocina en casa no está en la respuesta'); await db.query(`update businesses set works_from_home = $2 where id = $1`, [B, dirs.w]);
  vv = await K.ventaVista(e, null); ok(vv.estado === 'abierta' && vv.vende && vv.productos.length === 2 && await K.ventaVista('0'.repeat(18), null) === null, 'la venta trae sus productos; un enlace inventado, nada');

  console.log('El carrito y la hora');
  let r = await K.ponerCesta(U, e, [{ p: V.p.Pan, q: 2, nota: 'Sin sal' }]); ok(r.ok && r.cesta.sub > 0 && r.cesta.segundos > 0 && r.cesta.entra[0].nota === 'Sin sal', `guarda sin elegir hora (${r.ok ? r.cesta.segundos : r.msg.es} s)`);
  let pg = await K.pagoFogon(U, e); ok(pg && pg.elegida === null && pg.carrito.ok && !JSON.stringify(pg).includes('"lat"'), 'el pago sabe que la hora no la eligió nadie');
  let p = await X.pagar(F, U, pg.apartado); ok(!p.ok && p.hora && (await q1(`select count(*)::int as n from sim_intents where metadata->>'hold' = $1`, [pg.apartado])).n === 0, 'sin elegirla no se paga ni se toca la tarjeta');
  const s1 = pg.segundos; await new Promise((z) => setTimeout(z, 1100)); r = await K.elegirHoraFogon(U, e, { hora: V.h[1] }); pg = await K.pagoFogon(U, e); ok(r.ok && pg.elegida === V.h[1] && pg.segundos <= s1, 'elegida, el reloj sigue donde iba');
  r = await K.ponerCesta(U, e, [{ p: V.p.Pan, q: 1, nota: 'Sin sal' }, { p: V.p.Flan, q: 1 }]); ok(r.ok && (await K.pagoFogon(U, e)).elegida === V.h[1], 'cambiar el carrito conserva la hora elegida');
  const T = await Promise.all([K.ponerCesta(A, e, [{ p: V.p.Pan, q: 2 }]), K.ponerCesta(B1, e, [{ p: V.p.Pan, q: 2 }])]); ok(T.filter((x) => x.ok).length === 1 && T.some((x) => !x.ok && x.agotado), 'dos a la vez por lo último: uno');
  const g = T[0].ok ? A : B1, pp = T[0].ok ? B1 : A; ok(await K.cestaFogon(pp, e) === null, 'quien no alcanzó no se queda con nada a medias');
  r = await K.ponerCesta(g, e, []); ok(r.ok && r.cesta === null && (await X.cuentas(V.v)).p.Pan === '1/0', 'vaciarlo suelta lo guardado');
  // La última plaza de una hora: dos sesiones a la vez.
  await db.query(`update fogon_horas set tope = 1 where id = $1::bigint`, [V.h[2]]); await K.ponerCesta(C, e, [{ p: V.p.Flan, q: 1 }]); await K.ponerCesta(D, e, [{ p: V.p.Flan, q: 1 }]);
  const H = await Promise.all([K.elegirHoraFogon(C, e, { hora: V.h[2] }), K.elegirHoraFogon(D, e, { hora: V.h[2] })]); ok(H.filter((x) => x.ok).length === 1 && H.some((x) => !x.ok && x.hora && /se llenó/.test(x.msg.es)), 'la última plaza de una hora: una de las dos');
  const gan = H[0].ok ? C : D, per = H[0].ok ? D : C; ok((await K.pagoFogon(gan, e)).horas.find((h) => h.id === V.h[2]).llena === false && (await K.pagoFogon(per, e)).horas.find((h) => h.id === V.h[2]).llena === true && (await K.cestaFogon(per, e)) !== null, 'a quien la tiene no se le enseña llena; a la otra sí, y conserva su carrito');

  console.log('Pagado: su código, su hora y los avisos');
  const ap = await K.pagoFogon(U, e); p = await X.pagar(F, U, ap.apartado); ok(p.ok, `paga (${p.ok ? p.numero : p.msg.es})`);
  let fp = await K.fogonDePedido(U, p.numero); ok(/^\d{4}$/.test(fp.codigo) && fp.cambia && fp.hora === V.h[1] && await K.fogonDePedido(A, p.numero) === null, 've su código y sus horas; otra persona, nada');
  ok((await K.cambiarMiHora(U, p.numero, V.h[0])).ok && (await K.fogonDePedido(U, p.numero)).hora === V.h[0], 'cambia su hora');
  ok(!(await q1(`select 1 as x from fogon_avisame where user_id = $1::uuid`, [U])), 'pagar sin marcar no apunta a nadie');
  await K.ponerAvisame(U, e, true); await K.ponerAvisame(A, e, true); await K.ponerAvisame(A, e, false); await db.query(`update fogon_avisame set created_at = now() - interval '1 day' where business_id = $1`, [B]);

  console.log('Qué cocinar y quién recoge');
  const co = await P.cocinarFogon(B, V.v, null), dia = co.dia, pan = co.productos.find((x) => x.id === String(V.p.Pan)); ok(pan.pedidas === 1 && pan.hechas === 0 && co.notas[0]?.nota === 'Sin sal' && co.notas[0].quien, 'lo pedido y las notas, por día');
  ok(await P.cocinarFogon(O.id, V.v, null) === null && await P.recogeFogon(O.id, V.v, null) === null && !(await P.sumarHechas(O.id, V.p.Pan, dia, 1)).ok, 'otro negocio, nada');
  const E1 = await K.ponerCesta(A, e, [{ p: V.p.Flan, q: 2 }]); ok(E1.ok, 'otro pedido'); await K.elegirHoraFogon(A, e, { hora: V.h[1] }); const p2 = await X.pagar(F, A, (await K.pagoFogon(A, e)).apartado); ok(p2.ok, 'pagado');
  await Promise.all([P.sumarHechas(B, V.p.Flan, dia, 1), P.sumarHechas(B, V.p.Flan, dia, 1), P.sumarHechas(B, V.p.Flan, dia, 1)]); const fl = async () => (await P.cocinarFogon(B, V.v, dia)).productos.find((x) => x.id === String(V.p.Flan));
  ok((await fl()).hechas === (await fl()).pedidas && (await fl()).pedidas === 3, 'tres personas marcando a la vez no se pisan'); r = await P.sumarHechas(B, V.p.Flan, dia, 1); ok(r.ok && r.hechas === 3, 'nunca más de lo pedido'); r = await P.sumarHechas(B, V.p.Flan, dia, -5); ok(r.ok && r.hechas === 0, 'ni menos de cero');
  const re = await P.recogeFogon(B, V.v, dia); ok(re.recogen === 2 && re.unidades === 4 && re.horas.length === 2 && !JSON.stringify(re).includes(fp.codigo), 'quién recoge, por hora; el código no viaja al panel');
  const li = await P.fogonPanel(B); ok(li.ventas[0].van === 4 && li.ventas[0].pedidos === 2 && li.ventas[0].estado === 'abierta' && li.comision.fogon < li.comision.normal, `la lista cuadra (${li.ventas[0].van} de ${li.ventas[0].hay})`);
  const gu = await P.ventaGuardada(B, V.v); ok(gu.v.productos.length === 0 && gu.v.dias.length >= 1 && await P.ventaGuardada(O.id, V.v) === null, 'para repetirla, un plato que no está en el menú no vuelve; la de otro no se abre');

  console.log('Super Admin');
  const staff = (x = {}) => ({ id: S, cities: [], ciudadesRol: [], puede: () => true, ...x });
  r = await Q.cancelarVentaEquipo(staff({ puede: () => false }), { venta: V.v, motivo: 'otro', texto: 'prueba de permisos' }); ok(!r.ok, 'sin el permiso de dinero, no'); r = await Q.cancelarVentaEquipo(staff({ ciudadesRol: ['otra-ciudad'] }), { venta: V.v, motivo: 'otro', texto: 'prueba de ciudad' }); ok(!r.ok, 'de otra ciudad, no');
  r = await Q.cancelarVentaEquipo(staff({ id: A }), { venta: V.v, motivo: 'otro', texto: 'prueba propia' }); ok(!r.ok && /tu cuenta/.test(r.msg.es), 'con un pedido suyo en la venta, no'); r = await Q.cancelarVentaEquipo(staff({ id: N.du }), { venta: V.v, motivo: 'otro', texto: 'prueba propia' }); ok(!r.ok && /negocio tuyo/.test(r.msg.es), 'la de su negocio, tampoco');
  r = await Q.cancelarVentaEquipo(staff(), { venta: V.v, motivo: 'otro', texto: 'Reporte de clientes' }); ok(r.ok && r.pedidos === 2 && r.faltan === 0, `cancela y devuelve a todos (${r.ok ? `${r.pedidos}, faltan ${r.faltan}` : r.msg.es})`);
  const dv = await q1(`select count(*)::int as n, bool_and(o.cancelled_by = 'staff' or o.cancelled_by = 'team' or o.cancelled_by = 'admin') as eq from operations o where o.number = any($1) and o.status = 'cancelled'`, [[p.numero, p2.numero]]), rf = await q1(`select count(*)::int as n from refunds r join payments y on y.id = r.payment_id join operations o on o.id = y.operation_id where o.number = any($1)`, [[p.numero, p2.numero]]);
  ok(dv.n === 2 && dv.eq && rf.n === 2, `los cancela el equipo, una devolución por pedido (${dv.n}, ${dv.eq}, ${rf.n})`); r = await Q.cancelarVentaEquipo(staff(), { venta: V.v, motivo: 'otro', texto: 'Reporte de clientes' }); ok(r.ok && r.pedidos === 0, 'repetirla no devuelve otra vez');
  await db.query(`update businesses set modules_off = modules_off || '{"fogon":{"reason":"prueba"}}'::jsonb where id = $1`, [B]); ok(!(await F.puedeVender(db, B)).ok && (await P.fogonPanel(B)).pausado === 'prueba', 'pausado por el equipo: no vende y el dueño lee el motivo'); await db.query(`update businesses set modules_off = modules_off - 'fogon' where id = $1`, [B]);
  ok(!(await Q.ponerImpuestoQuien(staff({ ciudadesRol: ['x'] }), { estado: 'PA', quien: 'negocio', motivo: 'prueba' })).ok && !(await Q.ponerImpuestoQuien(staff(), { estado: 'PA', quien: 'nadie', motivo: 'prueba' })).ok && !(await Q.ponerImpuestoQuien(staff(), { estado: 'PA', quien: 'plataforma', motivo: 'prueba' })).ok, 'quién paga el impuesto: solo con todas las ciudades y si de verdad cambia');

  console.log('Avísame de los próximos');
  V = await X.venta(B, { Pan: { hay: 9 } }); await Promise.all([K.avisarFogonAbierto(), K.avisarFogonAbierto()]); await K.avisarFogonAbierto();
  ok(await avisos(U, 'fog_abre') === 1 && await avisos(A, 'fog_abre') === 0 && (await q1(`select avisada_at is not null as si from fogones where id = $1::bigint`, [V.v])).si, 'al abrir, un aviso a quien lo pidió y a nadie más');
  const V2 = await X.venta(B, { Pan: { hay: 9 } }); await K.avisarFogonAbierto(); ok(await avisos(U, 'fog_abre') === 1 && (await q1(`select avisada_at is not null as si from fogones where id = $1::bigint`, [V2.v])).si, 'otra venta el mismo día no vuelve a avisar');
  await db.query(`update businesses set status = 'suspended' where id = $1`, [B]); ok(await K.ventaVista(await enl(V2.v), null) === null, 'si el negocio ya no está, su venta no se ve');

  console.log('Pasó su día y nadie lo marcó');
  { const CE = L('fogon-cerrar'), PT = L('pedido-tarde'), V0 = L('fogon-panel'), PED = L('pedidos'), COB = L('cobros'), OB = O.id, OD = O.du, quieta = async (t, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(t, v); await c.query('commit'); } finally { c.release(); } };
    const ayer = (id) => quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date - 1, prep_from = now() - interval '20 hours', cancel_until = now() - interval '21 hours' where operation_id = $1::bigint`, [id]).then(() => quieta(`update operations set scheduled_at = now() - interval '1 day' where id = $1::bigint`, [id]));
    const Z = await X.venta(OB, { Pan: { hay: 40, cents: 2000 } }), gente = []; for (let i = 0; i < 9; i++) gente.push(await X.persona(`Y${i}`));
    const compra = async (i) => { const a = await F.apartarFogon(gente[i], { venta: Z.v, hora: Z.h[2], lineas: [{ p: Z.p.Pan, q: 1 }] }), b = await X.pagar(F, gente[i], a.apartado); if (!b.ok) throw new Error(JSON.stringify([a, b])); return X.op(b.numero); };
    const P9 = []; for (let i = 0; i < 9; i++) P9.push(await compra(i)); const [p0, p1, p2, p3, p4, p5, p6, p7, p8] = P9, neg = { negocio: OB, userId: OD }, dev = async (o) => (await X.op(o.number)).devuelto, est = async (o) => (await X.op(o.number)).status;
    const con = (o, x) => db.query(`update operations set status = 'done', stage = 'picked_up', done_at = now(), details = details || jsonb_build_object('recogido_con', $2::text) where id = $1::bigint`, [o.id, x]).then(() => '', (e) => e.hint);
    ok(!(await CE.entregadoDespues(neg, p0.number)).ok && !(await PT.cerrarNoRecogido(neg, p0.number)).ok && await con(p0, 'negocio') === 'fogon_codigo' && await con(p0, 'equipo') === 'fogon_codigo' && await est(p0) === 'confirmed', 'antes de su día, sin código no se cierra: ni la pantalla ni la base');
    await quieta(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date where operation_id = $1::bigint`, [p0.id]); ok(!(await CE.entregadoDespues(neg, p0.number)).ok && await con(p0, 'negocio') === 'fogon_codigo', 'el mismo día, tampoco');
    for (const o of [p0, p1, p2, p3, p4, p5]) await ayer(o.id);
    let d = await P.cancelarDatos(OB, Z.v); ok(d.porMarcar.length === 6 && d.pedidos === 3 && d.devuelve === p6.cobrado * 3 && d.dias.length === 1 && d.dias[0].devuelve === d.devuelve && d.porMarcar[0].total === p0.cobrado, `cancelar enseña lo que falta marcar y lo que vuelve, por día (${d.porMarcar.length}, ${d.pedidos}, ${d.devuelve})`);
    let z = await V0.cancelarVenta(OB, OD, Z.v, { motivo: 'cierre' }); ok(!z.ok && /6 pedidos/.test(z.msg.es) && (await F.ventaDe(db, { id: Z.v })).estado !== 'cancelada', 'con días pasados sin marcar no se cancela');
    ok(!(await CE.entregadoDespues({ negocio: B, userId: N.du }, p0.number)).ok && await est(p0) === 'confirmed', 'otro negocio no lo cierra');
    const T2 = await Promise.all([CE.entregadoDespues(neg, p0.number), CE.entregadoDespues(neg, p0.number), PT.cerrarNoRecogido(neg, p0.number)]), x0 = await X.op(p0.number);
    ok(T2.some((x) => x.ok) && x0.devuelto === 0 && (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind in ('picked_up', 'not_collected')`, [p0.id])).n === 1, `tres toques a la vez: una sola cosa y sin devolver (${x0.status})`);
    r = await CE.entregadoDespues(neg, p1.number); const x1 = await X.op(p1.number); ok(r.ok && x1.status === 'done' && x1.details.recogido_con === 'negocio' && x1.devuelto === 0 && await avisos(gente[1], 'fog_entregado') === 1 && (await q1(`select count(*)::int as n from audit_entries where action = 'pedido.entregado_despues' and target_id = $1`, [p1.id])).n === 1, '«Se lo entregué»: entregado, aviso y registro');
    ok((await q1(`select razon from fogon_por_pagar(null) where operation_id = $1::bigint`, [p1.id])).razon === 'manana', 'su dinero sale desde el día siguiente de marcarlo');
    r = await PT.cerrarNoRecogido(neg, p2.number); const x2 = await X.op(p2.number); ok(r.ok && x2.status === 'cancelled' && x2.cancel_reason === 'no_recogido' && x2.cancelled_by === 'business' && x2.devuelto === 0, 'no lo recogió, sin «Listo»: se cierra y no se devuelve');
    r = await L('pedido-cancelar').cancelarAceptadoNegocio({ negocio: OB, numero: p3.number, userId: OD, motivo: 'agotado', texto: null, puedeDrive: false }); await COB.barrerDevolucionesPago(); ok(r.ok && await dev(p3) === p3.cobrado, `devolver: vuelve todo (${r.ok ? await dev(p3) : r.msg.es})`);
    // Con una ayuda abierta no se cierra: ni el negocio ni el equipo.
    const ay = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) select 'Y-' || $1::text, o.id, o.business_id, o.city_id, o.user_id, 'nolisto' from operations o where o.id = $1::bigint returning id::text`, [p4.id])).id, eq = staff({ puede: (m, a) => m === 'tx' && a === 'aprobar' }), cerrar = (s, o, que, motivo = 'El negocio lo confirmó') => CE.cerrarPedidoEquipo(s, { numero: o.number, que, motivo });
    ok(!(await CE.entregadoDespues(neg, p4.number)).ok && !(await PT.cerrarNoRecogido(neg, p4.number)).ok && !(await cerrar(eq, p4, 'entregado')).ok && await est(p4) === 'confirmed', 'con una ayuda abierta, nadie lo cierra'); await quieta(`delete from help_requests where id = $1::bigint`, [ay]);
    // Con una disputa del banco: tampoco, y no detiene cancelar.
    await quieta(`insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, simulated) select 'dp_sim_g' || p.id, p.id, p.operation_id, p.business_id, 'hzl', p.amount_cents, 'general', 'under_review', true from payments p where p.operation_id = $1::bigint`, [p5.id]);
    ok(!(await CE.entregadoDespues(neg, p5.number)).ok && !(await cerrar(eq, p5, 'no_recogido')).ok, 'con una disputa, la decide el banco');

    console.log('El equipo lo cierra');
    ok(!(await cerrar(staff({ puede: () => false }), p4, 'entregado')).ok && !(await cerrar({ ...eq, ciudadesRol: ['otra-ciudad'] }, p4, 'entregado')).ok && !(await cerrar({ ...eq, id: gente[4] }, p4, 'entregado')).ok && !(await cerrar({ ...eq, id: OD }, p4, 'entregado')).ok && !(await cerrar(eq, p4, 'entregado', '')).ok && !(await cerrar(eq, p4, 'devolver')).ok && !(await cerrar(eq, p6, 'entregado')).ok && await est(p4) === 'confirmed', 'sin permiso, de otra ciudad, lo suyo, lo de su negocio, sin motivo o antes de tiempo: no');
    { const xm = await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'biz_fog_cerrado'`, [OD]); r = await cerrar(eq, p1, 'entregado'); ok(!r.ok && (await avisos(OD, 'biz_fog_cerrado')) === xm.n, 'uno que ya estaba cerrado: se dice y no avisa al negocio'); }
    r = await cerrar(eq, p4, 'entregado'); const x4 = await X.op(p4.number); ok(r.ok && x4.status === 'done' && x4.details.recogido_con === 'equipo' && x4.devuelto === 0 && await avisos(OD, 'biz_fog_cerrado') === 1 && (await q1(`select actor_kind || ':' || reason as x from audit_entries where action = 'pedido.entregado_despues' and target_id = $1`, [p4.id])).x === 'staff:El negocio lo confirmó', 'entregado, con su motivo, y el negocio lo sabe');

    console.log('Cancelar cuando ya se dijo todo');
    await quieta(`update operations set mode = 'delivery' where id = $1::bigint`, [p6.id]); await quieta(`update operation_encargos set modo = 'delivery', fecha = fecha - 9 where operation_id = $1::bigint`, [p6.id]); d = await P.cancelarDatos(OB, Z.v); z = await V0.cancelarVenta(OB, OD, Z.v, { motivo: 'cierre' });
    ok(d.porMarcar.length === 1 && d.porMarcar[0].entrega && !z.ok && !(await CE.entregadoDespues(neg, p6.number)).ok, 'uno a domicilio de un día pasado también se marca antes, en Hoy'); await quieta(`update operations set mode = 'pickup' where id = $1::bigint`, [p6.id]); await quieta(`update operation_encargos set modo = 'pickup', fecha = fecha + 9 where operation_id = $1::bigint`, [p6.id]);
    d = await P.cancelarDatos(OB, Z.v); ok(d.porMarcar.length === 0 && d.pedidos === 3, 'solo queda lo que sigue en pie (lo disputado no detiene)');
    z = await V0.cancelarVenta(OB, OD, Z.v, { motivo: 'cierre' }); await COB.barrerDevolucionesPago(); ok(z.ok && await dev(p6) === p6.cobrado && await dev(p7) === p7.cobrado && await dev(p8) === p8.cobrado && await dev(p1) === 0 && await dev(p2) === 0 && await dev(p4) === 0 && await dev(p5) === 0, `se devuelve lo de los días que faltan y nada más (${z.ok ? z.pedidos : z.msg.es})`);
    await quieta(`update disputes set status = 'won' where operation_id = $1::bigint`, [p5.id]); await V0.terminarVentasCanceladas(); ok(await dev(p5) === 0 && await est(p5) === 'confirmed', 'el barrido tampoco devuelve después lo de un día ya pasado');
    // Si cancela el equipo por seguridad, vuelve todo lo no marcado, también lo de ayer.
    const Y = await X.venta(OB, { Pan: { hay: 9, cents: 2000 } }), ya = await F.apartarFogon(gente[0], { venta: Y.v, hora: Y.h[1], lineas: [{ p: Y.p.Pan, q: 1 }] }), yb = await X.op((await X.pagar(F, gente[0], ya.apartado)).numero); await ayer(yb.id);
    // Cancelada y todavía sin devolver: el negocio no lo puede cerrar para quedárselo.
    await quieta(`update fogones set estado = 'cancelada', cancelada_at = now(), cancelada_equipo = true, motivo = 'cierre', cancelada_por = $2::uuid where id = $1::bigint`, [Y.v, OD]); ok(!(await CE.entregadoDespues(neg, yb.number)).ok && !(await PT.cerrarNoRecogido(neg, yb.number)).ok && await est(yb) === 'confirmed', 'uno de una venta cancelada que falta devolver no se cierra'); await quieta(`update fogones set estado = 'programada', cancelada_at = null, cancelada_equipo = false, motivo = null, cancelada_por = null where id = $1::bigint`, [Y.v]);
    r = await Q.cancelarVentaEquipo(staff(), { venta: Y.v, motivo: 'otro', texto: 'Reporte de clientes' }); await COB.barrerDevolucionesPago(); ok(r.ok && await dev(yb) === yb.cobrado, 'la que cancela el equipo sí devuelve lo de ayer sin marcar'); }

  console.log('El Compa, en nombre de un negocio, no contesta con la ayuda de quien reparte');
  { X.S['../../../../scripts/ayuda/forma.mjs'] = {}; const { trozosCompa } = L('compa/ayuda-indice'), q = 'llegué y nadie abre la puerta', T = await trozosCompa(q, 'es', ['vecino'], 10, 0), N = await trozosCompa(q, 'es', ['vecino'], 10, 0, true);
    ok(T.some((x) => x.slug.startsWith('repartidor')) && N.length > 0 && !N.some((x) => x.slug.startsWith('repartidor')), `quien reparte la sigue encontrando; el cliente de un negocio, no (${T.filter((x) => x.slug.startsWith('repartidor')).length} y ${N.length})`); }
});
