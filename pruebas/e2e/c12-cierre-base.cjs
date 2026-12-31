// C-4b y C-12 (docs/diseno/plan/comida-parte-4.md, D1, D2, I1, N1 y N2; 1507 y 1508) · El cierre del día, los informes, y los clientes con su nota. Archivos REALES contra la base y el simulador de pagos, sin servidor. Uso: node pruebas/e2e/c12-cierre-base.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('c12ci', 'Cocina que cierra', ['comida.cierre', 'comida.informes', 'comida.clientes', 'comida.propina_recoger', 'comida.propina_despues']), { B, DU, q, q1, persona, flag, pide, mueve } = K;
  const C = K.L('cierre-dia'), CL = K.L('clientes-comida'), PED = K.L('pedidos'), COB = K.L('cobros'), VH = K.L('vendido-hoy'), DBL = K.L('db'), ACC = K.L('acceso-db');
  const op = (n) => q1(`select o.id::text, o.total_cents as t, o.subtotal_cents as s, o.tax_cents as x, o.tip_cents as p, o.service_fee_cents + o.small_order_fee_cents as k, (select p.id::text from payments p where p.operation_id = o.id and p.kind = 'full') as pago from operations o where number = $1`, [n]);
  const hoy = (await q1(`select to_char((now() at time zone 'America/New_York') - interval '4 hours', 'YYYY-MM-DD') as d`)).d, dia = (n) => { const y = new Date(`${hoy}T12:00:00Z`); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); };
  // Un pedido aceptado, cobrado y cerrado en ese día y esa hora del negocio.
  const cierra = async (u, lin, cuando, o = {}) => { const r = await pide(u, lin, o); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PED.cambiarPaso(B, r.numero, 'aceptar', DU); if (!a.ok) throw new Error(a.msg.es); const x = await op(r.numero); if (x.pago) await COB.cobrarOperacion(x.id);
    await mueve(x.id, `update operations set status = 'done', done_at = $2::timestamp at time zone 'America/New_York', sent_at = $2::timestamp at time zone 'America/New_York' - interval '30 minutes' where id = $1::bigint`, [cuando]); return { ...(await op(r.numero)), num: r.numero }; };
  try {
    ok(K.antes.length === 5 && K.antes.every((f) => !f.enabled), 'los interruptores nacen apagados'); const T = await K.plato('Taco', 'Taco', 2000), Z = await K.plato('Arepa', 'Arepa', 1000), L = (i, n = 1) => [{ item: i, ch: {}, q: n }];
    ok((await C.cierreDe(B, null)).on === false && (await C.informeDe(B, {})).on === false && (await CL.clientesDe(B, DU, {})) === null, 'apagados: nada');
    for (const f of ['comida.cierre', 'comida.informes', 'comida.clientes', 'comida.propina_recoger']) await flag(f, ['hzl']);
    const ana = await persona('Ana'), beto = await persona('Beto'), D = dia(-3);

    console.log('El cierre');
    const a = await cierra(ana, L(T), `${D} 13:10`, { propina: { k: 'p18' } }), b = await cierra(beto, L(Z, 2), `${D} 19:40`, { pago: { tipo: 'efectivo' } }), n = await cierra(ana, L(Z), `${dia(-2)} 01:15`), fuera = await cierra(beto, L(T), `${dia(-2)} 05:00`);
    let c = (await C.cierreDe(B, D)).cierre;
    ok(c.pedidos === 3, 'tres pedidos: el de la 1:15 AM cuenta en la noche anterior y el de las 5 AM no', c); const suma = [a, b, n].reduce((s, x) => s + x.t - x.k, 0);
    ok(c.vendido === suma && c.vendido === c.platos - c.descuentos + c.impuesto + c.envios + c.propinas, 'vendido = lo que dicen los pedidos, sin los cargos de To’Latino, y cuadra por partes', { c, suma });
    ok(c.propinas === 360 && c.platos === 5000 && c.impuesto === a.x + b.x + n.x, 'platos, impuesto y propina', c); ok(c.efectivo.local === b.t, 'el efectivo del local', c.efectivo);
    const neto = async () => (await q1(`select sum(p.amount_cents - p.fee_cents)::int as n, sum(p.fee_cents - p.service_cents)::int as com from payments p where p.id = any($1::bigint[])`, [[a.pago, n.pago]])); const N = await neto();
    ok(c.tarjeta.tuyo === N.n && c.tarjeta.comision === N.com && c.tarjeta.comision > 0, 'lo tuyo de la tarjeta = lo que manda la pasarela', { t: c.tarjeta, N }); ok(!c.hoy && c.abiertos.n === 0, 'un día de antes está cerrado');

    console.log('Una devolución cuenta en su día');
    const antes = JSON.stringify(c), r = await COB.devolverPago({ paymentId: a.pago, centavos: 500, por: 'business', actorId: DU, motivo: 'Faltó algo', idem: `c12-${a.pago}` }).catch((e) => ({ e: String(e) }));
    ok(!r?.e, 'se devuelven $5.00', r); ok(JSON.stringify((await C.cierreDe(B, D)).cierre) === antes, 'el día de la venta no cambia'); c = (await C.cierreDe(B, null)).cierre;
    const S = await q1(`select p.fee_cents::bigint * (p.amount_cents - 500) / p.amount_cents as q, p.service_cents as s, p.amount_cents as a, p.fee_cents as f from payments p where id = $1::bigint`, [a.pago]);
    ok(c.hoy && c.tarjeta.devuelto - c.tarjeta.vuelve === 500 - (S.f - +S.q) && c.tarjeta.vuelve > 0, 'sale hoy, con la comisión que volvió', { t: c.tarjeta, S });
    await COB.devolverPago({ paymentId: a.pago, centavos: 333, por: 'business', actorId: DU, motivo: 'Otra', idem: `c12b-${a.pago}` }); const kq = await q1(`select k.neto, k.com, p.amount_cents as a from payments p cross join ${COB.QUEDA('p')} k where p.id = $1::bigint`, [a.pago]), t2 = (await C.cierreDe(B, null)).cierre.tarjeta;
    ok(kq.a - S.f - (t2.devuelto - t2.vuelve) === kq.neto && S.f - S.s - t2.vuelve === kq.com, 'dos devoluciones: al centavo con lo que dice Cobros', { kq, t2, S });
    const v = await cierra(beto, L(T), (await q1(`select to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD HH24:MI:SS') as x`)).x), vh = await VH.vendidoHoy(B); c = (await C.cierreDe(B, null)).cierre; const h = (await q1(`select extract(hour from now() at time zone 'America/New_York')::int as h`)).h;
    if (h >= 4) ok(c.vendido === vh.cents && c.pedidos === vh.n, 'el cierre de hoy dice lo mismo que «Vendido hoy»', { c, vh }); else ok(c.vendido === v.t - v.k, 'de madrugada, lo de hoy es la noche en curso', c);
    const vivo = await pide(ana, L(T)); await PED.cambiarPaso(B, vivo.numero, 'aceptar', DU); c = (await C.cierreDe(B, null)).cierre; ok(c.abiertos.n === 1 && c.pedidos === 1, 'lo abierto se dice aparte y no suma', c);
    const tj = async () => (await C.cierreDe(B, null)).cierre.tarjeta, t3 = await tj(), can = await pide(beto, L(T)); await PED.cambiarPaso(B, can.numero, 'aceptar', DU); const co = await op(can.numero); await COB.cobrarOperacion(co.id);
    await COB.devolverPago({ paymentId: co.pago, centavos: 700, por: 'business', actorId: DU, motivo: 'Una parte', idem: `c12c-${co.pago}` }); let t4 = await tj(); ok(t4.tuyo === t3.tuyo && t4.devuelto === t3.devuelto, 'lo devuelto de un pedido que sigue abierto no se resta antes de sumar su cobro', { t3, t4 });
    await COB.devolverPago({ paymentId: co.pago, centavos: co.t - 700, por: 'business', actorId: DU, motivo: 'Se cancela', idem: `c12d-${co.pago}` }); await mueve(co.id, `update operations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'otro' where id = $1::bigint`); t4 = await tj(); ok(t4.tuyo === t3.tuyo && t4.devuelto > t3.devuelto && t4.cobrado > t3.cobrado, 'cobrado, cancelado y devuelto entero: entra y sale, y lo tuyo no cambia', { t3, t4 });
    for (const f of ['2020-13-40', 'x', dia(5)]) ok((await C.cierreDe(B, f)).dia === hoy, `una fecha que no vale (${f}) abre hoy`);
    const G = (x) => DBL.tx((k) => C.guardarDiaEmpieza(k, B, x)); ok(!(await G(11)).ok && !(await G(1.5)).ok, 'la hora va de 12 AM a 10 AM'); await G(0); ok((await C.cierreDe(B, D)).cierre.pedidos === 2, 'si el día empieza a medianoche, la 1:15 AM es del siguiente'); await G(4);

    console.log('Los informes');
    let i = (await C.informeDe(B, { desde: D, hasta: dia(-2) })).informe; ok(i.total.pedidos === 4 && i.total.cents === suma + fuera.t - fuera.k, 'el total cuadra con los días', i.total);
    ok(i.porHora.reduce((s, y) => s + y.cents, 0) === i.total.cents && i.porDia.reduce((s, y) => s + y.cents, 0) === i.total.cents && i.porCanal.reduce((s, y) => s + y.cents, 0) === i.total.cents && i.porDiaSemana.reduce((s, y) => s + y.pedidos, 0) === 4, 'por hora, día, semana y canal suman lo mismo');
    ok(i.porHora[12].pedidos === 1 && i.porHora[19].pedidos === 1 && i.porHora[0].pedidos === 1, 'la hora es la del pedido', i.porHora.filter((y) => y.pedidos)); ok(i.porDia.length === 2 && i.porDia[0].pedidos === 3, 'el día es el del negocio', i.porDia); ok(i.porCanal[0].canal === 'recoger', 'el canal', i.porCanal);
    ok((await C.informeDe(B, { desde: '2020-01-01' })).informe.porDia.length === C.DIAS_INFORME, 'no pasa de 92 días'); await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]); ok((await C.informeDe(B, {})).informe === null && (await C.cierreDe(B, null)).on, 'sin Pro no hay informes, y el cierre sí'); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]);

    console.log('Los clientes y su nota');
    let l = await CL.clientesDe(B, DU, {}); const A = l.filas.find((y) => y.id === ana), otro = await persona('Ajeno'); ok(l.filas.length === 2 && A.pedidos === 2 && A.gastado === a.t - a.k + n.t - n.k - 833 && A.cadaDias === 1 && !A.conNota, 'cuánto y cada cuánto', l);
    const tel = (await q1(`select phone from users where id = $1`, [ana])).phone; ok(A.quien === 'Ana P' && !JSON.stringify(l).includes(tel), 'nombre e inicial, sin teléfono', A);
    ok((await CL.clientesDe(B, DU, { q: 'bet' })).filas.length === 1 && (await CL.clientesDe(B, DU, { q: '%' })).filas.length === 0, 'la búsqueda'); ok((await CL.clientesDe(B, otro, {})) === null && (await CL.clienteDe(B, otro, ana)) === null, 'quien no atiende ahí, nada');
    const nota = (t, p = DU, quien = ana) => ACC.txAcceso({ negocio: B }, (k) => CL.guardarNotaCliente(k, B, p, quien, t)); let z = await nota('  Sin cilantro  '); ok(z.ok && !z.habia && z.hay, 'se escribe una nota', z);
    let f = await CL.clienteDe(B, DU, ana); ok(f.nota === 'Sin cilantro' && f.ultimos.length === 3 && f.favoritos.length === 2, 'la ficha: nota, sus pedidos y sus platos', f); ok(!(await nota('x'.repeat(301))).ok && !(await nota('hola', otro)).ok && !(await nota('hola', DU, otro)).ok, 'ni larga, ni de otro, ni sobre quien nunca pidió');
    ok((await ACC.qAcceso({ negocio: 'otro-negocio' }, `select 1 from cliente_notas where user_id = $1`, [ana])).rowCount === 0 && (await ACC.qAcceso({ usuario: ana }, `select 1 from cliente_notas where user_id = $1`, [ana])).rowCount === 0, 'la base no la enseña a otro negocio ni al cliente en la app');
    const E = K.L('datos/exportar'), { leerZip } = require('../lib/zip.cjs'), arch = async (u) => { const y = leerZip((await E.armarZip(await E.datosDeCuenta(u), false)).zip); return Object.entries(y).map(([k, b]) => [k, b.toString('utf8')]); };
    const mio = (await arch(ana)).filter(([, t]) => t.includes('Sin cilantro')), suyo = (await arch(DU)).filter(([, t]) => t.includes('Sin cilantro')); ok(mio.length >= 1 && mio.some(([k]) => k.includes('notas_de_negocios')) && !mio.some(([, t]) => t.includes(DU)), 'y sí sale en el archivo de sus datos, sin decir quién la escribió', mio.map((y) => y[0])); ok(!suyo.length, 'ni en el de quien la escribió'); z = await nota(''); f = await CL.clienteDe(B, DU, ana); ok(z.ok && z.habia && f.nota === null && !f.conNota, 'vacía: se quita');
    { const g0 = (await CL.clientesDe(B, DU, {})).filas.find((y) => y.id === beto).gastado; await COB.devolverPago({ paymentId: fuera.pago, centavos: 400, por: 'business', actorId: DU, motivo: 'Faltó algo', idem: `c12e-${fuera.pago}` }); ok((await CL.clientesDe(B, DU, {})).filas.find((y) => y.id === beto).gastado === g0 - 400, 'lo que gastó un cliente va sin lo devuelto'); }
    await q(`update users set purged_at = now() where id = $1`, [ana]); ok(!(await nota('después de borrarse')).ok && (await q1(`select nota from cliente_notas where user_id = $1`, [ana]))?.nota == null, 'sobre una cuenta ya borrada no se escribe'); await q(`update users set purged_at = null where id = $1`, [ana]);
    const pz = await q1(`select p.cuenta_cobro as k, count(distinct o.id)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1 and o.user_id = $2 and o.status = 'done' and p.cuenta_cobro is not null group by 1`, [B, ana]);
    if (pz) { await q(`insert into stripe_accounts_past (id, business_id, stripe_account_id, status, charges_enabled, payouts_enabled, payouts_paused, simulated, from_at, until_at) overriding system value select coalesce(max(id), 0) + 1, $1, $2, 'active', true, true, false, true, now() - interval '9 days', now() - interval '1 day' from stripe_accounts_past`, [B, pz.k]);
      l = await CL.clientesDe(B, DU, {}); const B2 = l.filas.find((y) => y.id === ana); ok((B2?.pedidos ?? 0) === A.pedidos - pz.n, 'lo que cobró el dueño de antes no cuenta', { l, pz }); }
    ok(!!pz, 'hay un cobro para probar el cambio de dueño');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await K.fin(); }
  console.log(`\n${fallas ? '✗' : '✓'} c12-cierre-base: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
