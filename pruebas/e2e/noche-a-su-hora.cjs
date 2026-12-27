// Seguridad · S-70 (24 dic) · Noche: la puerta marca a su hora. «Llegaron» y «Entraron n» desde el margen de Configuración (o con el sí del cliente), «No llegaron» y «Sin identificación»
// nunca antes de la hora, y lo marcado se deshace mientras la noche sigue abierta. Los archivos REALES (lib/noche-reservas.ts y lib/ya-es-hora.ts) contra la base de pruebas.
// Corre a cualquier hora: su ciudad de prueba («zns», apagada) se pone en la zona donde ahora son las 7 PM, las 12 AM… y al final se quita. Precondiciones propias (corre dos veces seguidas):
// su ciudad, sus negocios, sus clientes y sus reservas.
// Uso: node pruebas/e2e/noche-a-su-hora.cjs   (la base de pruebas arriba; sin servidor). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/alt-fin.cjs › ok).
const A = require('../lib/alt-fin.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { db, q1, ok, avisados, P } = A;
P.devolver = async () => ({ ok: true, id: `re_${A.hex()}` });
const cfg = async (k) => Number((await q1(`select cfg_int($1) as v`, [k])).v);
const N = A.modulo('apps/web/lib/noche-reservas.ts', { './noche-vigilar': { vigilarNoche: async () => undefined }, './config': { valor: cfg, cfgSql: (k) => `cfg_int('${k}')` } });
const H = A.modulo('apps/web/lib/ya-es-hora.ts'), { tx } = A.D, { hNoche } = cargarApp('apps/web/lib/noche-comun.ts', {});
const Z = 'zns', TZ = `(select timezone from cities where id = '${Z}')`, HOY = `((now() at time zone ${TZ}) - interval '6 hours')::date`;

(async () => {
  const B = [];
  try {
    // Con menos de 3 minutos para cambiar de hora, se espera: cada parte cuenta con que la hora no cambie a la mitad.
    const falta = (await q1(`select 3600 - extract(epoch from now() - date_trunc('hour', now()))::int as s`)).s;
    if (falta < 180) { console.log(`  (faltan ${falta} s para la hora en punto: se espera)`); await new Promise((r) => setTimeout(r, (falta + 3) * 1000)); }
    await db.query(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || jsonb_build_object('id', $1::text, 'name', 'Zona Noche', 'status', 'off'))).* from cities c where c.id = 'hzl' on conflict (id) do nothing`, [Z]);
    const hUtc = (await q1(`select extract(hour from now() at time zone 'UTC')::int as h`)).h;
    // «Aquí son las h y algo».
    const son = async (h) => { const d = ((h - hUtc + 36) % 24) - 12; await db.query(`update cities set timezone = $2 where id = $1`, [Z, d === 0 ? 'Etc/GMT' : d > 0 ? `Etc/GMT-${d}` : `Etc/GMT+${-d}`]); };
    const min = (await q1(`select extract(minute from now())::int as m`)).m, ANT = await cfg('antes_min_noche');
    const u = await A.usuario('NocheHora'), otro = await A.usuario('NocheOtro');
    for (const [p, n] of [['nh', 'Prueba noche a su hora'], ['nh2', 'Prueba noche otro local']]) { B.push(await A.negocio(p, 'NEG-NOCHE', n)); await db.query(`update businesses set city_id = $2 where id = $1`, [B[B.length - 1], Z]); }
    const [L, L2] = B;
    let cod = 3000;
    const mesa = async (arrive, { k = 'mesa', dep = k === 'mesa' ? 5000 : 0, neg = L, noche = 0 } = {}) => {
      const num = A.num('N');
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, night_date, party_size, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, is_test, door_code, confirmed_at)
          values ($1, 'night', '${Z}', $2, $3, 'confirmed', inicio_de(${HOY} + $9::int, 720 + $4::int, ${TZ}), ${HOY} + $9::int, 4, $5::jsonb, 0, 0, $6, 'app', $7, gen_random_uuid(), true, $8, now()) returning id::text`,
        [num, neg, u, arrive, JSON.stringify({ k, arrive, item: '0', hold: 30, cut: 360, cover_cents: 0, after: null, list_until: k === 'lista' ? 660 : null, svc: { es: 'Mesa a su hora', en: 'On-time table' } }), dep, dep ? 'captured' : null, String(++cod), noche])).id;
      if (dep) { await A.retencion(op, u, neg, dep); await db.query(`update payments set status = 'captured', captured_at = now() where operation_id = $1::bigint`, [op]); }
      return { num, op };
    };
    const marca = (m, que, n, neg = L) => N.marcarNoche(neg, m.num, que, u, n);
    const puerta = (m, k) => tx((c) => N.marcarLlegada(c, L, m.num, k, u));
    const lee = (m) => q1(`select status as st, status_detail as d, details as det, pay_status as pay from operations where id = $1::bigint`, [m.op]);
    const cobro = async (m) => JSON.stringify(await q1(`select status, amount_cents, refunded_cents, (select count(*)::int from refunds r where r.payment_id = p.id) as dev from payments p where operation_id = $1::bigint`, [m.op]));
    const evs = async (m, k) => (await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = $2`, [m.op, k])).n;
    const pedido = (m) => q1(`select id::text, status as st from early_requests where operation_id = $1::bigint order by early_requests.id desc limit 1`, [m.op]);
    const desde = async (f) => { const n0 = avisados.length; const r = await f(); return [r, avisados.slice(n0)]; };
    const sinTocar = async (m) => { const o = await lee(m); return o.st === 'confirmed' && o.det.in_n === undefined && o.det.llego === undefined; };
    const hora = hNoche(750 - ANT);

    console.log('1 · Una mesa de las 12:30 AM, a las 7 PM');
    await son(19);
    const a = await mesa(750); let r = await marca(a, 'llegaron');
    ok(!r.ok && r.msg.es.includes(hora) && r.msg.en.includes(hora) && await sinTocar(a), `«Llegaron» no, y dice desde cuándo (ES/EN): «${r.msg?.es}»`);
    r = await marca(a, 'entraron', 2); ok(!r.ok && r.msg.es.includes(hora) && await sinTocar(a), '«Entraron 2» tampoco');
    r = await puerta(a, 1); ok(!r.ok && r.msg.es.includes(hora) && await sinTocar(a), 'ni desde la app Puerta');
    ok(!(await marca(a, 'noid')).ok && !(await marca(a, 'nollegaron')).ok && await sinTocar(a), '«Sin identificación» y «No llegaron» tampoco');
    ok(await evs(a, 'night_in') === 0, 'no queda nada en la línea de tiempo');
    const hoyP = await N.nocheHoy(L), pa = await N.nochePanel(L, a.num), fila = (await N.listaEnLaPuerta(L, '')).find((x) => x.numero === a.num);
    ok(hoyP.mesas.find((x) => x.numero === a.num)?.desdeN === 750 - ANT && pa.entrada && !pa.entrada.vale && pa.entrada.puedeProponer && fila?.desde === hora, 'el panel y la app Puerta reciben desde cuándo se puede');

    console.log('2 · La misma mesa, pasada la medianoche');
    await son(0);
    const b = await mesa(750); r = await marca(b, 'llegaron'); let o = await lee(b);
    ok(r.ok && o.det.llego === true && o.det.in_n === 4, 'a las 12 y algo, «Llegaron» pasa: es la misma noche');
    const c = await mesa(720 + min + 20); r = await marca(c, 'noid'); ok(!r.ok && await sinTocar(c), 'veinte minutos antes de su hora, «Sin identificación» no');
    r = await marca(c, 'nollegaron'); ok(!r.ok && /se guarda hasta/.test(r.msg.es), 'ni «No llegaron»: la mesa se guarda'); ok((await puerta(c, 1)).ok && (await lee(c)).det.in_n === 1, 'la app Puerta sí marca que entró 1');
    const c2 = await mesa(720 + min - 10); ok(!(await marca(c2, 'nollegaron')).ok, 'diez minutos después de su hora, la gracia sigue'); ok((await marca(c2, 'noid')).ok && (await lee(c2)).d === 'noid', 'y «Sin identificación» ya pasa');
    const c3 = await mesa(720 + min - 40); ok((await marca(c3, 'nollegaron')).ok && (await lee(c3)).d === 'nollegaron', 'pasada la gracia, «No llegaron» pasa');

    console.log('3 · La lista: desde que abre el local, no desde la hora que dijeron');
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["18:00","02:00"]]'::jsonb)`, [L, d]);
    await son(18);
    const l1 = await mesa(630, { k: 'lista' }); r = await marca(l1, 'entraron', 1); ok(r.ok && (await lee(l1)).det.in_n === 1, 'dijeron 10:30 PM y llegan a las 6 y algo, con el local abierto: entran');
    ok((await marca(l1, 'entraron', 0)).ok, 'bajar a 0 se puede siempre');
    const l2 = await mesa(630, { k: 'lista', neg: L2 }); r = await marca(l2, 'entraron', 1, L2); ok(!r.ok && r.msg.es.includes(hNoche(630 - ANT)), `sin horario puesto, cuenta su hora: «${r.msg?.es}»`);
    await son(12);
    const l3 = await mesa(630, { k: 'lista' }); r = await marca(l3, 'entraron', 1); ok(!r.ok && r.msg.es.includes(hNoche(360 - ANT)) && await sinTocar(l3), `a mediodía, con el local cerrado, no: «${r.msg?.es}»`);

    console.log('4 · Adelantar: el local pregunta y el cliente decide');
    await son(19);
    const d = await mesa(750), d0 = await cobro(d); let av;
    ok(!(await N.proponerEntrada(L2, d.num, u)).ok && !(await marca(d, 'llegaron', undefined, L2)).ok && !(await N.deshacerEntrada(L2, d.num, u)).ok && !(await pedido(d)), 'otro local no pregunta, ni marca, ni deshace');
    [r, av] = await desde(() => N.proponerEntrada(L, d.num, u));
    ok(r.ok && av.length === 1 && av[0][0] === 'u' && av[0][1] === u && av[0][2] === 'adelanto_pide' && av[0][3].detalle.es.includes('$50') && av[0][3].detalle.en.includes('$50'), 'un aviso al cliente, con lo que cambia para él (ES/EN)');
    ok(!(await N.proponerEntrada(L, d.num, u)).ok, 'una sola vez');
    r = await marca(d, 'llegaron'); ok(!r.ok && /esperas el sí/.test(r.msg.es) && await cobro(d) === d0, 'sin respuesta no pasa nada');
    const p = await pedido(d), v = await N.nocheVista(u, d.num);
    ok(v.adelanto?.id === p.id && /consta que fuiste/.test(v.adelanto.detalle.es) && (await N.nocheVista(otro, d.num)) === null, 'el cliente lo ve en su reserva; otra persona no');
    ok(!(await N.contestarEntrada(otro, d.num, p.id, true)).ok && !(await N.contestarEntrada(u, d.num, 'x', true)).ok && !(await N.contestarEntrada(u, a.num, p.id, true)).ok && (await pedido(d)).st === 'open', 'no contesta otra persona, ni con el pedido de otra reserva');
    [r, av] = await desde(() => Promise.all([N.contestarEntrada(u, d.num, p.id, true), N.contestarEntrada(u, d.num, p.id, true)]));
    ok(r.filter((x) => x.ok).length === 1 && av.length === 1 && av[0][2] === 'biz_adelanto_si' && av[0][3].num === d.num && await evs(d, 'night_early_yes') === 1, 'dos respuestas a la vez: vale una, con un aviso al local');
    ok(!(await marca(d, 'noid')).ok && !(await marca(d, 'nollegaron')).ok, 'su sí no vale para «Sin identificación» ni «No llegaron»');
    r = await Promise.all([marca(d, 'llegaron'), marca(d, 'llegaron')]); o = await lee(d);
    ok(r.every((x) => x.ok) && o.det.llego === true && await evs(d, 'night_in') === 1, 'con su sí se marca; dos toques a la vez quedan como uno');
    ok(await cobro(d) === d0, 'marcar la llegada no mueve el depósito');
    const e = await mesa(750), e0 = await cobro(e); await N.proponerEntrada(L, e.num, u); [r, av] = await desde(async () => N.contestarEntrada(u, e.num, (await pedido(e)).id, false));
    ok(r.ok && av.length === 1 && av[0][2] === 'biz_adelanto_no', 'dice que no: se le avisa al local');
    ok(!(await marca(e, 'llegaron')).ok && !(await N.proponerEntrada(L, e.num, u)).ok && await sinTocar(e) && await cobro(e) === e0 && (await N.nocheVista(u, e.num)).adelanto === null, 'no se marca, no se insiste y nada cambia');
    const f = await mesa(750); await N.proponerEntrada(L, f.num, u); const pf = await pedido(f);
    await db.query(`update operations set details = details || '{"arrive":780}' where id = $1::bigint`, [f.op]);
    ok((await N.nocheVista(u, f.num)).adelanto === null && !(await N.contestarEntrada(u, f.num, pf.id, true)).ok && (await pedido(f)).st === 'open', 'si cambió la hora, la pregunta vieja ni se ve ni se contesta');
    await db.query(`update operations set details = details || '{"arrive":750}' where id = $1::bigint`, [f.op]); await N.contestarEntrada(u, f.num, pf.id, true); await db.query(`update operations set details = details || '{"arrive":780}' where id = $1::bigint`, [f.op]);
    ok(!(await marca(f, 'llegaron')).ok, 'y un sí para otra hora no vale para la de ahora');
    const ma = await mesa(600, { noche: 1 }); ok(!(await marca(ma, 'llegaron')).ok && !(await N.proponerEntrada(L, ma.num, u)).ok, 'la reserva de mañana ni se marca ni se adelanta hoy');

    { const c0 = await cobro(d), q = await N.nocheCliente(u, d.num, 'cancelar', 0), o1 = await lee(d);
      ok(!q.ok && /Ya entraste/.test(q.msg.es) && o1.st === 'confirmed' && await cobro(d) === c0, 'marcada la llegada, el cliente ya no cancela la mesa y el depósito no se mueve'); }

    console.log('5 · Deshacer');
    r = await Promise.all([N.deshacerEntrada(L, d.num, u), N.deshacerEntrada(L, d.num, u)]); o = await lee(d);
    ok(r.filter((x) => x.ok).length === 1 && o.st === 'confirmed' && ['in_n', 'in_at', 'in_by', 'llego'].every((k) => !(k in o.det)) && await evs(d, 'night_in_undo') === 1, 'vuelve a como estaba, con su línea en el historial; dos toques deshacen una vez');
    ok(await cobro(d) === d0, 'deshacer no mueve el depósito');
    r = await N.cancelarNocheNegocio(L, d.num, 'Prueba: evento privado', u, true); o = await lee(d);
    ok(r.ok && o.st === 'cancelled' && o.pay === 'refunded' && r.devolucion, 'y el local la puede cancelar otra vez, con la devolución de siempre');
    await son(0);
    const g = await mesa(720 + min - 50); await marca(g, 'llegaron'); ok((await N.deshacerEntrada(L, g.num, u)).ok, 'se marca tarde y se deshace');
    r = await marca(g, 'nollegaron'); ok(!r.ok && /lo deshiciste/.test(r.msg.es) && /undid/.test(r.msg.en) && !(await marca(g, 'noid')).ok && !(await marca(g, 'entraron', 0)).ok, 'pero ya no se cierra como «No llegaron» con un toque');
    const g2 = await mesa(720 + min - 50); await marca(g2, 'llegaron'); await db.query(`update operations set night_date = night_date - 1 where id = any($1::bigint[])`, [[g.op, g2.op]]);
    ok(!(await N.deshacerEntrada(L, g2.num, u)).ok && (await lee(g2)).det.llego === true, 'pasada la noche no se deshace');
    await N.vencerNoche({ negocio: L, numero: g.num }); ok((await lee(g)).d === 'por_aclarar', 'al cerrar la noche se les pregunta a los dos');
    const l4 = await mesa(700, { k: 'lista' }); await marca(l4, 'entraron', 3); ok((await N.deshacerEntrada(L, l4.num, u)).ok && (await lee(l4)).det.in_n === undefined && (await marca(l4, 'entraron', 2)).ok, 'la lista también, y se vuelve a marcar');

    console.log('6 · La noche del cambio de hora');
    await db.query(`update cities set timezone = 'America/New_York' where id = $1`, [Z]);
    // Las dos noches (primavera y otoño) que siguen: la mesa de las 4 AM del reloj de esa mañana, y el margen en minutos de verdad.
    const DST = (await db.query(`select d::date::text as d from generate_series(current_date + 2, current_date + 370, interval '1 day') d where inicio_de(d::date + 1, 720, 'America/New_York') - inicio_de(d::date, 720, 'America/New_York') <> interval '24 hours' order by 1 limit 2`)).rows;
    ok(DST.length === 2, 'hay dos en el año que viene');
    for (const x of DST) {
      const h = await H.yaEsHora(db, { op: a.op, paso: 'entrada', que: 'hecho', cuando: { ymd: x.d, m: 1680 } }), ff = await H.yaEsHora(db, { op: a.op, paso: 'noid', que: 'falto', cuando: { ymd: x.d, m: 1680 } });
      const z = await q1(`select $1::timestamptz = ((($2::date + 1) + time '04:00') at time zone 'America/New_York') - make_interval(mins => $3::int) as hecho, $4::timestamptz = (($2::date + 1) + time '04:00') at time zone 'America/New_York' as falto`, [h.desde, x.d, ANT, ff.desde]);
      ok(!h.vale && !ff.vale && z.hecho && z.falto, `la noche del ${x.d}: su hora es la del reloj del lugar`);
    }
  } catch (x) { A.fallo(x); } finally {
    // Lo de esta prueba pasa a la ciudad de siempre y la suya se quita.
    for (const s of [`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where city_id = '${Z}' and status = 'confirmed'`, `update operations set city_id = 'hzl' where city_id = '${Z}'`, `update businesses set city_id = 'hzl' where city_id = '${Z}'`, `delete from cities where id = '${Z}'`])
      await db.query(s).catch((e) => console.log(`  (al recoger: ${e.message})`));
  }
  await A.cerrar('noche-a-su-hora');
})();
