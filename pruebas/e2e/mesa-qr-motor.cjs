// C-11b (MH) · El QR de la mesa, lo que pasa de verdad (lib/mesa-qr*.ts sobre 1490): pedir con el código, la primera ronda que acepta el personal, pagar todo, lo mío o en partes, dos a la vez, el mínimo de la
// comisión una sola vez, la tarjeta que no pasa, el código cambiado, la cuenta olvidada, quién lee qué y lo que hace el equipo. Contra la base y el simulador de pagos.
// Datos propios; corre dos veces seguidas. Escribe ✓ o ✗ por comprobación (_fogon.cjs). Uso: node pruebas/e2e/mesa-qr-motor.cjs
const X = require('./_fogon.cjs')({ 'next/server': { after: () => {} } });
const { ok, db, q1, L } = X, J = JSON.stringify, crypto = require('crypto'), uuid = () => crypto.randomUUID();
X.correr(async () => {
  const antes = await q1(`select enabled, scope, cities from feature_flags where key = 'comida.mesa_qr'`), flag = (e, s = 'all', c = []) => db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'comida.mesa_qr'`, [e, s, c]);
  const M = L('mesa-qr'), K = L('mesa-qr-cobro'), P = L('mesa-qr-panel'), E = L('mesa-qr-equipo');
  const quieta = async (q, v) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(q, v); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const como = (de, q, v = []) => L('acceso-db').txAcceso(de, async (c) => (await c.query(q, v)).rows), pista = (de, q, v = []) => como(de, q, v).then(() => '', (e) => e.hint ?? e.message);
  const avisos = async (u, t) => (await q1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = $2`, [u, t])).n;
  const tarjeta = async (u, l4 = '4242') => { const pm = `pm_sim_visa_${l4}_${crypto.randomBytes(4).toString('hex')}`; await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, status, simulated) values ($1::uuid, $2, 'visa', $3, '12/30', not exists (select 1 from payment_methods where user_id = $1::uuid and is_default), 'active', true)`, [u, pm, l4]); return pm; };
  const local = async (o = {}) => { const { id, du } = await X.negocio({ nombre: 'Sazón', plan: o.plan });
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","00:00"]]'::jsonb from generate_series(0, 6) d`, [id]);
    const sec = (await q1(`insert into item_sections (business_id, name) values ($1, '{"es":"Carta","en":"Menu"}') returning id::text`, [id])).id;
    const it = async (n, c, x = '') => (await q1(`insert into items (section_id, business_id, module, name, price_cents, tax_pct, sell, status${x && ', ' + x.split('=')[0]}) values ($4::bigint, $1, 'menu', $2::jsonb, $3, 6, true, 'live'${x && ', ' + x.split('=')[1]}) returning id::text`, [id, J({ es: n, en: n }), c, sec])).id;
    const b = { id, du, taco: await it('Taco', 1000), sopa: await it('Sopa', 550), cerveza: await it('Cerveza', 600, "age_min, in_store_only=21, true"), pocos: await it('Flan', 500, "stock_mode, stock_left='qty', 2") };
    if (o.mesas !== false) { const e = await P.encenderMesas(id, du, true); if (!e.ok) throw new Error(J(e)); b.mesa = async (n) => { const g = await P.guardarMesa(id, du, { nombre: n }); return { id: g.id, cod: (await q1(`select codigo as c from salon_mesas where id = $1::bigint`, [g.id])).c }; }; }
    return b; };
  const pide = async (u, cod, lineas, o = {}) => { const p = await M.precioRonda(u, cod, lineas); return M.pedirRonda(u, { codigo: cod, lineas, visto: o.visto ?? (p.ok ? p.total : 0), clave: o.clave ?? uuid(), alergenos: o.alergenos, alergiaNota: o.nota }); };
  const paga = async (u, cuenta, modo, pm, o = {}) => { const m = await K.cuantoPago(u, cuenta, modo, o.partes); return K.pagarMesa(u, { cuenta, modo, partes: o.partes, propina: o.propina ?? 0, pm, visto: o.visto ?? m.monto, clave: o.clave ?? uuid() }); };
  const cta = (id) => q1(`select q.estado, s.* from mesa_cuentas q cross join lateral mesa_suma(q.id) s where q.id = $1::bigint`, [id]);
  const suma = (id) => q1(`select sum(sub_cents)::int as sub, sum(tax_cents)::int as tax, sum(fee_cents)::int as fee, sum(monto_cents)::int as m, count(*)::int as n from mesa_pagos where cuenta_id = $1::bigint and estado = 'pagado'`, [id]);
  try {
    await flag(false);
    const b = await local({ mesas: false });
    ok(!(await P.encenderMesas(b.id, b.du, true)).ok, 'apagado en la ciudad: el negocio no lo enciende');
    await flag(true);
    const g = await local({ plan: 'free', mesas: false });
    ok(/Pro/.test((await P.encenderMesas(g.id, g.du, true)).msg?.es ?? ''), 'solo va con el plan Pro');
    const k = await local(), m1 = await k.mesa('1'), m2 = await k.mesa('2');
    ok(/^[A-Z2-9]{12}$/.test(m1.cod) && m1.cod !== m2.cod, 'cada mesa tiene su código de 12');
    ok(!(await P.guardarMesa(k.id, k.du, { nombre: '1' })).ok, 'dos mesas no llevan el mismo nombre');
    const ana = await X.persona('Ana'), beto = await X.persona('Beto'), caro = await X.persona('Caro'), pa = await tarjeta(ana), pb = await tarjeta(beto), pc = await tarjeta(caro);
    const v0 = await M.mesaDelCodigo(m1.cod);
    ok(v0?.mesa === '1' && v0.recibe && !J(v0).includes(m1.cod), 'al escanear se ve el negocio y la mesa');
    ok((await M.mesaDelCodigo('ABCDEFGHJKMN')) === null, 'un código que no existe no abre nada');
    // La primera ronda
    ok((await M.sumarme(ana, m1.cod)).cuenta === null, 'sin pedir no se abre una cuenta');
    ok(!(await pide(ana, m1.cod, [{ item: k.cerveza, q: 1 }])).ok, 'el alcohol no se pide desde la mesa');
    ok(!(await pide(ana, m1.cod, [{ item: b.taco, q: 1 }])).ok, 'ni un plato de otro negocio');
    ok((await pide(ana, m1.cod, [{ item: k.taco, q: 2 }], { visto: 1500 })).cambio === true, 'si el precio que vio no es el de ahora, no se manda');
    const cl = uuid(), dos = await Promise.all([pide(ana, m1.cod, [{ item: k.taco, q: 2 }], { clave: cl, alergenos: ['mani'], nota: 'Mucho' }), pide(ana, m1.cod, [{ item: k.taco, q: 2 }], { clave: cl, alergenos: ['mani'], nota: 'Mucho' })]);
    ok(dos.every((x) => x.ok) && dos[0].ronda === dos[1].ronda, 'dos toques a la vez son una sola ronda');
    const c1 = dos[0].cuenta, r1 = dos[0].ronda;
    ok(dos[0].espera && (await cta(c1)).total === 0, 'la primera ronda espera al personal y todavía no cuenta');
    ok((await avisos(k.du, 'biz_mqr_ronda')) === 1, 'el negocio recibe el aviso de la ronda');
    ok(/esper/.test((await pide(ana, m1.cod, [{ item: k.sopa, q: 1 }])).msg?.es ?? ''), 'no se apila otra ronda sin contestar');
    ok((await pista({ usuario: ana }, `update mesa_rondas set estado = 'aceptada' where id = $1::bigint`, [r1])) !== '', 'nadie se acepta su propia ronda');
    ok(!(await P.pasoRonda(b.id, r1, 'aceptar')).ok, 'otro negocio no la contesta');
    ok((await P.pasoRonda(k.id, r1, 'aceptar')).ok && (await avisos(ana, 'mqr_ok')) === 1, 'el personal la acepta y Ana se entera');
    ok((await cta(c1)).total === 2120, 'dos tacos y su impuesto: $21.20');
    const r2 = await pide(ana, m1.cod, [{ item: k.sopa, q: 1 }]);
    ok(r2.ok && !r2.espera && r2.cuenta === c1 && (await cta(c1)).total === 2703, 'la segunda ronda de Ana entra sola a la misma cuenta');
    // Quién ve qué
    ok((await M.sumarme(beto, m1.cod)).cuenta === c1, 'Beto se suma a la cuenta');
    const vb = await M.verCuenta(beto, c1), va = await M.verCuenta(ana, c1);
    ok(vb.c.suma.total === 2703 && vb.rondas === null, 'quien no ha pedido ve el total, no lo que pidieron');
    ok(va.rondas.length === 2 && va.rondas[0].alergias?.nota === 'Mucho', 'Ana ve sus rondas y sus alergias');
    ok((await M.verCuenta(caro, c1)) === null, 'quien no está en la mesa no ve la cuenta');
    const rb = await pide(beto, m1.cod, [{ item: k.taco, q: 1 }]);
    ok(rb.espera === true, 'la primera de Beto también espera');
    await P.pasoRonda(k.id, rb.ronda, 'aceptar');
    ok((await M.verCuenta(beto, c1)).rondas.every((r) => r.mia || !r.alergias), 'las alergias de Ana no las ve Beto');
    ok((await P.cuentaDelNegocio(k.id, c1)).rondas[0].alergias?.alergenos[0] === 'mani' && (await P.cuentaDelNegocio(b.id, c1)) === null, 'la cocina sí ve las alergias; otro negocio no ve la cuenta');
    ok((await como({ equipo: ana }, `select * from mesa_datos`)).length === 0, 'el equipo no lee las alergias');
    ok((await como({ usuario: ana }, `select * from salon_mesas`)).length === 0 && (await como({ usuario: beto }, `select * from mesa_pagos where user_id <> $1::uuid`, [beto])).length === 0, 'el código no lo lee la persona, ni los pagos ajenos');
    ok((await pista({ usuario: caro }, `insert into mesa_personas (cuenta_id, user_id, city_id) values ($1::bigint, $2::uuid, 'hzl')`, [c1, caro])) !== '', 'nadie se mete en una mesa sin su código');
    // Pagar: 3763 = 3550 + 213
    const t1 = await cta(c1);
    ok(t1.total === 3763 && t1.tax === 213, 'la cuenta: $35.50 y $2.13 de impuesto');
    const falsa = await tarjeta(caro);
    ok(!(await paga(beto, c1, 'mio', falsa)).ok, 'no se paga con la tarjeta de otra persona');
    ok((await K.pagarMesa(beto, { cuenta: c1, modo: 'mio', propina: 0, pm: pb, visto: 900, clave: uuid() })).cambio === true, 'si lo que vio es menos, no se cobra');
    const cp = uuid(), pg = await paga(beto, c1, 'mio', pb, { propina: 300, clave: cp }), pg2 = await K.pagarMesa(beto, { cuenta: c1, modo: 'mio', propina: 300, pm: pb, visto: 1060, clave: cp });
    ok(pg.ok && /^MQ-\d+$/.test(pg.numero) && pg.falta === 2703, 'Beto paga lo suyo: $10.60 y $3.00 de propina');
    ok(pg2.ok && pg2.numero === pg.numero && (await suma(c1)).n === 1, 'el mismo toque otra vez no cobra de nuevo');
    const o1 = await q1(`select o.*, p.amount_cents as c, p.fee_cents as fee, p.status as ps, p.stripe_payment_intent as pi from operations o join payments p on p.operation_id = o.id where o.number = $1`, [pg.numero]);
    ok(o1.c === 1360 && o1.tip_cents === 300 && o1.fee === 100 && o1.status === 'done' && o1.service_fee_cents === 0, 'su recibo: $13.60, comisión mínima de $1.00 y sin cargo al cliente');
    ok(!(await P.quitarPlato(k.id, k.du, (await q1(`select id::text from mesa_lineas where ronda_id = $1::bigint`, [r1])).id, 'x')).ok, 'quitar un plato pide su motivo');
    // Dos pagan todo a la vez: solo uno pasa, y nunca más de la cuenta
    const a2 = await Promise.all([paga(ana, c1, 'todo', pa), paga(beto, c1, 'todo', pb)]), S1 = await suma(c1);
    ok(a2.filter((x) => x.ok).length === 1 && S1.m === 3763, 'dos pagan todo a la vez: cobra uno solo y la cuenta cuadra');
    ok(S1.tax === 213 && S1.sub === 3550 && S1.fee === 178, 'entre los dos pagos: impuesto $2.13 y comisión del 5 % ($1.78), el mínimo no se suma');
    ok((await cta(c1)).estado === 'pagada' && (await avisos(k.du, 'biz_mqr_pagada')) === 1, 'se cierra sola y el negocio se entera');
    ok((await q1(`select count(*)::int as n from offsession_charges where kind = 'mesa_qr' and business_id = $1 and status = 'pending'`, [k.id])).n === 0, 'no queda ningún cobro a medias');
    ok((await paga(ana, c1, 'todo', pa)).ok === false, 'una cuenta cerrada no se vuelve a cobrar');
    // Devolver uno de los pagos
    const dv = { centavos: 360, motivo: 'Salió frío', actorId: k.du, visto: { devuelto: 0 }, clave: uuid() };
    ok(!(await K.devolverMesa(b.id, pg.numero, dv)).ok, 'otro negocio no devuelve ese pago');
    ok((await K.devolverMesa(k.id, pg.numero, dv)).ok && (await q1(`select refunded_cents as r from payments p join operations o on o.id = p.operation_id where o.number = $1`, [pg.numero])).r === 360, 'el negocio devuelve una parte a quien pagó');
    // Partes iguales, restos y la tarjeta que no pasa
    const n1 = await pide(ana, m2.cod, [{ item: k.taco, q: 1 }]); await P.pasoRonda(k.id, n1.ronda, 'aceptar'); const c2 = n1.cuenta;
    ok(c2 !== c1 && (await cta(c2)).total === 1060, 'otra mesa, otra cuenta');
    for (const u of [beto, caro]) await M.sumarme(u, m2.cod);
    const mala = await tarjeta(ana, '0002'), f1 = await paga(ana, c2, 'partes', mala, { partes: 3 });
    ok(!f1.ok && f1.tarjeta && (await cta(c2)).falta === 1060, 'la tarjeta que no pasa no cobra y suelta lo apartado');
    for (const [u, pm] of [[ana, pa], [beto, pb], [caro, pc]]) await paga(u, c2, 'partes', pm, { partes: 3 });
    const S2 = await suma(c2);
    ok(S2.n === 3 && S2.m === 1060 && S2.tax === 60 && S2.fee === 100, 'en tres partes: suman $10.60 justos y la comisión mínima se cobra una sola vez');
    const n3 = await pide(ana, m2.cod, [{ item: k.taco, q: 1 }]); await P.pasoRonda(k.id, n3.ronda, 'aceptar');
    ok((await pista({ usuario: ana }, `insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, pm, clave) values ($1::bigint, $2, 'hzl', $3::uuid, 'todo', 1061, $4, gen_random_uuid())`, [n3.cuenta, k.id, ana, pa])) === 'mesa_monto', 'la base no aparta más de lo que falta');
    ok((await pista({ usuario: ana }, `insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, pm, clave) values ($1::bigint, $2, 'hzl', $3::uuid, 'todo', 1030, $4, gen_random_uuid())`, [n3.cuenta, k.id, ana, pa])) === 'mesa_resto', 'ni deja un resto que no se puede cobrar');
    ok((await pista({ usuario: caro }, `insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, pm, clave) values ($1::bigint, $2, 'hzl', $3::uuid, 'todo', 1060, $4, gen_random_uuid())`, [n3.cuenta, k.id, caro, pc])) !== '', 'no paga quien no está en la mesa');
    // Quitar y cancelar, con el inventario
    const lin = (await q1(`select id::text from mesa_lineas where ronda_id = $1::bigint`, [n3.ronda])).id, fl = await pide(ana, m2.cod, [{ item: k.pocos, q: 2 }]), hay = async () => (await q1(`select stock_left as n from items where id = $1::bigint`, [k.pocos])).n;
    ok(fl.ok && (await hay()) === 0, 'lo que lleva cuenta se descuenta al pedir');
    ok(!(await pide(caro, m1.cod, [{ item: k.pocos, q: 1 }])).ok, 'lo que ya no queda no se pide');
    ok((await M.cancelarRonda(ana, fl.ronda)).ok && (await hay()) === 2, 'quien pidió la quita antes de que empiecen y vuelve al inventario');
    ok((await P.pasoRonda(k.id, n3.ronda, 'preparar')).ok && !(await M.cancelarRonda(ana, n3.ronda)).ok, 'con la cocina empezada ya no la quita');
    ok(!(await P.quitarPlato(b.id, b.du, lin, 'No había')).ok && (await P.quitarPlato(k.id, k.du, lin, 'Se cayó')).ok && (await cta(n3.cuenta)).total === 0, 'el negocio quita un plato con su motivo');
    // Lo que uno ya pagó no pasa a los demás
    { const kk = await local(), mm = await kk.mesa('9'), ra = await pide(ana, mm.cod, [{ item: kk.taco, q: 2, nota: 'Sin cebolla' }]); await P.pasoRonda(kk.id, ra.ronda, 'aceptar'); const rz = await pide(beto, mm.cod, [{ item: kk.taco, q: 3 }]); await P.pasoRonda(kk.id, rz.ronda, 'aceptar'); await paga(ana, ra.cuenta, 'mio', pa);
      const la = await q1(`select id::text, nota from mesa_lineas where ronda_id = $1::bigint`, [ra.ronda]), q = await P.quitarPlato(kk.id, kk.du, la.id, 'No salió'); ok(!q.ok && (await cta(ra.cuenta)).falta === 3180, `el plato que Ana ya pagó no sale de la cuenta: se devuelve su pago (${J(q)})`);
      ok(la.nota === 'Sin cebolla' && (await M.verCuenta(ana, ra.cuenta)).rondas[0].lineas[0].nota === 'Sin cebolla' && (await M.verCuenta(beto, ra.cuenta)).rondas.find((x) => !x.mia).lineas[0].nota === null, 'la nota de un plato la ve quien la escribió, no los demás de la mesa');
      // Un resto que no llega a 50 centavos
      const lz = (await q1(`select id::text from mesa_lineas where ronda_id = $1::bigint`, [rz.ronda])).id; await quieta(`update mesa_lineas set unit_cents = 10, total_cents = 30 where id = $1::bigint`, [lz]); await quieta(`update mesa_rondas set estado = 'preparando' where id = $1::bigint`, [rz.ronda]); await P.pasoRonda(kk.id, rz.ronda, 'servir');
      ok((await cta(ra.cuenta)).estado === 'pagada', 'si falta menos de $0.50 la cuenta se cierra: ninguna tarjeta lo cobra');
      ok(await L('acceso-db').txAcceso({ negocio: kk.id }, (c) => c.query(`update mesa_lineas set nota = null where id = $1::bigint`, [la.id])).then((x) => x.rowCount === 0, () => true) && (await q1(`select nota from mesa_lineas where id = $1::bigint`, [la.id])).nota === 'Sin cebolla', 'el negocio no puede borrar la nota de un plato'); await quieta(`update mesa_cuentas set cerrada_at = now() - interval '2 days' where id = $1::bigint`, [ra.cuenta]); await K.barrerMesas(ra.cuenta); ok((await q1(`select nota from mesa_lineas where id = $1::bigint`, [la.id])).nota === null, 'y su nota se vacía al día siguiente');
      ok((await pista({ usuario: ana }, `delete from mesa_personas where cuenta_id = $1::bigint`, [ra.cuenta])) !== '', 'nadie se borra de una mesa para no deber'); }
    // El código nuevo
    const vieja = m2.cod; await P.guardarMesa(k.id, k.du, { id: m2.id, codigoNuevo: true }); m2.cod = (await q1(`select codigo as c from salon_mesas where id = $1::bigint`, [m2.id])).c;
    ok(!(await pide(caro, vieja, [{ item: k.taco, q: 1 }])).ok && (await M.mesaDelCodigo(vieja)) === null, 'con el código nuevo, el viejo deja de valer');
    ok(!(await P.guardarMesa(k.id, k.du, { id: m2.id, activa: false })).ok, 'una mesa con cuenta abierta no se quita');
    // Ronda sin contestar
    const n4 = await pide(caro, m1.cod, [{ item: k.pocos, q: 1 }]);
    await quieta(`update mesa_rondas set created_at = now() - interval '16 minutes' where id = $1::bigint`, [n4.ronda]); await K.barrerMesas(n4.cuenta);
    ok((await q1(`select estado as e from mesa_rondas where id = $1::bigint`, [n4.ronda])).e === 'vencida' && (await avisos(caro, 'mqr_no')) === 1 && (await hay()) === 2, 'sin respuesta en 15 minutos se cierra, se avisa y el inventario vuelve');
    await K.barrerMesas(n4.cuenta); ok((await avisos(caro, 'mqr_no')) === 1, 'el aviso no se repite');
    // La cuenta olvidada
    const olvida = (id) => quieta(`update mesa_cuentas set movida_at = now() - interval '7 hours' where id = $1::bigint`, [id]);
    await olvida(n4.cuenta); await K.barrerMesas(n4.cuenta); ok((await cta(n4.cuenta)).estado === 'vacia', 'la cuenta vacía se cierra sola');
    const n5 = await pide(caro, m1.cod, [{ item: k.taco, q: 1 }]); await P.pasoRonda(k.id, n5.ronda, 'aceptar'); await M.sumarme(beto, m1.cod);
    ok(n5.cuenta !== n4.cuenta, 'la mesa abre una cuenta nueva');
    const cob = (await q1(`select count(*)::int as n from offsession_charges where business_id = $1`, [k.id])).n;
    await olvida(n5.cuenta); await K.barrerMesas(n5.cuenta);
    ok((await cta(n5.cuenta)).estado === 'sin_pagar' && (await avisos(caro, 'mqr_sin_pagar')) === 1 && (await avisos(beto, 'mqr_sin_pagar')) === 0 && (await avisos(k.du, 'biz_mqr_sin_pagar')) === 1, 'sin movimiento queda «sin pagar»: se avisa a quien pidió y al negocio, no a quien no pidió');
    ok((await q1(`select count(*)::int as n from offsession_charges where business_id = $1`, [k.id])).n === cob, 'y no se cobra nada solo');
    ok(/sin pagar/.test((await pide(caro, m1.cod, [{ item: k.taco, q: 1 }])).msg?.es ?? '') && (await M.loQueDebo(caro, k.id))?.id === n5.cuenta, 'quien debe no pide ahí hasta arreglarlo');
    ok((await M.loQueDebo(beto, k.id)) === null && (await pide(beto, m1.cod, [{ item: k.sopa, q: 1 }])).ok, 'quien no pidió nada no queda bloqueado');
    await flag(false);
    ok(!(await pide(beto, m2.cod, [{ item: k.sopa, q: 1 }])).ok, 'apagado: no entra ninguna ronda');
    ok((await paga(caro, n5.cuenta, 'todo', pc)).ok && (await cta(n5.cuenta)).estado === 'pagada', 'apagado, lo que se debe se paga tarde y queda pagada');
    await flag(true);
    ok((await M.loQueDebo(caro, k.id)) === null, 'y vuelve a poder pedir');
    // En persona y el equipo
    const nb = (await q1(`select id::text as r, cuenta_id::text as c from mesa_rondas where user_id = $1::uuid and estado = 'nueva'`, [beto]));
    ok(!(await P.cerrarCuenta(k.id, k.du, nb.c, 'en_persona')).ok, 'con una ronda sin contestar no se cierra');
    await P.pasoRonda(k.id, nb.r, 'aceptar'); ok(!(await P.cerrarCuenta(k.id, k.du, nb.c, 'sin_pagar', '')).ok && (await P.cerrarCuenta(k.id, k.du, nb.c, 'sin_pagar', 'Se fue')).ok, 'el negocio dice que se fue sin pagar, con motivo');
    const staff = (o = {}) => ({ id: o.id ?? caro, cities: [], ciudadesRol: o.ciudades ?? [], puede: () => o.puede ?? true });
    ok(!(await E.perdonarCuentaEquipo(staff({ puede: false }), { cuenta: nb.c, motivo: 'Fue un error' })).ok && !(await E.perdonarCuentaEquipo(staff({ ciudades: ['alt'] }), { cuenta: nb.c, motivo: 'Fue un error' })).ok, 'sin permiso o de otra ciudad, el equipo no perdona');
    ok(!(await E.perdonarCuentaEquipo(staff({ id: beto }), { cuenta: nb.c, motivo: 'Fue un error' })).ok && !(await E.pausarMesasEquipo(staff({ id: k.du }), { negocio: k.id, pausar: true, motivo: 'Revisión' })).ok, 'ni lo suyo');
    ok((await E.perdonarCuentaEquipo(staff(), { cuenta: nb.c, motivo: 'Fue un error' })).ok && (await M.loQueDebo(beto, k.id)) === null, 'el equipo perdona una cuenta y la persona vuelve a pedir'); ok(!(await q1(`select motivo from mesa_cuentas where id = $1::bigint`, [nb.c])).motivo.includes('Fue un error'), 'el negocio no lee el motivo del equipo');
    ok((await E.pausarMesasEquipo(staff(), { negocio: k.id, pausar: true, motivo: 'Revisión' })).ok && (await P.encenderMesas(k.id, k.du, true)).ok && !(await pide(caro, m1.cod, [{ item: k.taco, q: 1 }])).ok, 'la pausa del equipo no la quita el negocio');
    ok((await pista({ negocio: k.id }, `update mesa_ajustes set pausa_equipo = null where business_id = $1`, [k.id])) === 'mesa_pausa', 'tampoco directo en la base');
    const v3 = await E.mesas360(k.id); ok(v3.pausa === 'Revisión' && v3.cuentas.length >= 5 && !J(v3).includes(m1.cod), 'el Super Admin ve las cuentas y nunca el código');
    await E.pausarMesasEquipo(staff(), { negocio: k.id, pausar: false, motivo: 'Listo' });
    // Un pago que el banco cobró y no contestó a tiempo se termina una vez; el negocio que se va mientras se cobra, vuelve entero
    const n6 = await pide(caro, m1.cod, [{ item: k.taco, q: 1 }]); await P.pasoRonda(k.id, n6.ronda, 'aceptar');
    await db.query(`update businesses set status = 'suspended' where id = $1`, [k.id]);
    ok(!(await paga(caro, n6.cuenta, 'todo', pc)).ok && (await cta(n6.cuenta)).falta === 1060, 'con el negocio suspendido no se cobra nada');
    await db.query(`update businesses set status = 'active' where id = $1`, [k.id]);
    ok((await paga(caro, n6.cuenta, 'todo', pc)).ok, 'y al volver, sí');
    // Q8 · El banco cobró y no contestó: queda en camino, nadie paga eso otra vez, y el barrido la termina una sola vez
    const CF = L('cobro-fuera'), envejece = (id) => quieta(`update offsession_charges set created_at = now() - interval '2 hours' where kind = 'mesa_qr' and status = 'pending' and detail->>'cuenta' = $1`, [id]);
    const n7 = await pide(caro, m1.cod, [{ item: k.taco, q: 1 }]); if (n7.espera) await P.pasoRonda(k.id, n7.ronda, 'aceptar');
    const muda = await tarjeta(caro, '0408'), g7 = await paga(caro, n7.cuenta, 'todo', muda);
    ok(!g7.ok && g7.camino === true && (await cta(n7.cuenta)).falta === 0 && (await cta(n7.cuenta)).estado === 'abierta', 'el banco no contestó: el pago queda en camino y la cuenta no se cierra');
    ok(!(await paga(caro, n7.cuenta, 'todo', pc, { visto: 1060 })).ok, 'mientras tanto no se paga dos veces');
    await envejece(n7.cuenta); await CF.barrerCobrosFuera(); await CF.barrerCobrosFuera();
    const S7 = await suma(n7.cuenta); ok(S7.n === 1 && S7.m === 1060 && (await cta(n7.cuenta)).estado === 'pagada', 'el barrido termina ese pago una sola vez y la cuenta se cierra');
    // El banco cobró y el negocio se fue en ese momento: vuelve entero y la cuenta sigue debiendo
    const n8 = await pide(caro, m1.cod, [{ item: k.taco, q: 1 }]); if (n8.espera) await P.pasoRonda(k.id, n8.ronda, 'aceptar');
    const p8 = (await como({ usuario: caro }, `insert into mesa_pagos (cuenta_id, business_id, city_id, user_id, modo, monto_cents, pm, clave) values ($1::bigint, $2, 'hzl', $3::uuid, 'todo', 1060, $4, gen_random_uuid()) returning id::text, fee_cents as fee`, [n8.cuenta, k.id, caro, pc]))[0];
    const i8 = await CF.anotarCobro({ kind: 'mesa_qr', ref: p8.id, para: 'pago', negocio: k.id, ciudad: 'hzl', payer: caro, monto: 1060, fee: p8.fee, destino: `acct_sim_${k.id}`, pm: pc, idem: (n) => `mesa-qr-${p8.id}-${n}`, detalle: { cuenta: n8.cuenta } });
    const pv = (await q1(`select enabled as e from feature_flags where key = 'operaciones.partes_vivas'`))?.e, pon = (e) => db.query(`update feature_flags set enabled = $1 where key = 'operaciones.partes_vivas'`, [e]); let t8;
    try { await pon(true); await db.query(`update businesses set status = 'suspended' where id = $1`, [k.id]); t8 = await K.terminarCobroMesa(i8); } finally { await pon(!!pv); await db.query(`update businesses set status = 'active' where id = $1`, [k.id]); }
    const f8 = await q1(`select status as s from offsession_charges where id = $1::bigint`, [i8.id]);
    ok(t8 === false && (await q1(`select estado as e from mesa_pagos where id = $1::bigint`, [p8.id])).e === 'fallo' && f8.s !== 'pending' && (await cta(n8.cuenta)).falta === 1060, `el negocio se fue mientras se cobraba: vuelve entero y no queda pagado (${f8.s})`);
    await quieta(`update mesa_cuentas set cerrada_at = now() - interval '2 days' where id = $1::bigint`, [c1]); await K.barrerMesas(c1);
    ok((await q1(`select alergia_nota as a, vaciado_at is not null as v from mesa_datos where ronda_id = $1::bigint`, [r1])).v, 'las alergias se vacían después de cerrarse la cuenta');
    for (const [q, v] of [[`delete from mesa_pagos where cuenta_id = $1::bigint`, [c1]], [`update mesa_pagos set monto_cents = 1 where cuenta_id = $1::bigint`, [c1]], [`update mesa_cuentas set estado = 'abierta' where id = $1::bigint`, [c1]], [`update mesa_lineas set unit_cents = 1, total_cents = qty where cuenta_id = $1::bigint`, [c1]]]) ok((await pista({ sistema: 'mesa' }, q, v)) !== '', `la base no deja: ${q.slice(0, 38)}`);
  } finally { await flag(antes.enabled, antes.scope, antes.cities); }
});
