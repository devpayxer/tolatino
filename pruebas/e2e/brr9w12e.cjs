// 5 dic (revisión de 9w-12e; regla 14) · El Mandao de una cuenta que se está borrando no sale ni se cobra. De punta a punta, con los archivos REALES
// (mandao-cliente.ts, mandao-barrido.ts, reparto-envios.ts, repartidor-dinero.ts; Stripe de mentira: pruebas/lib/mandao-prueba.cjs) y la base de verdad
// (despacho_programados de 0287), todo en UNA transacción que se deshace al final:
//   1. Con el borrado pedido (users.delete_at; el status sigue 'active' los 30 días), lo programado NO busca repartidor al llegar su ventana
//      (despacho_programados se lo salta) y el barrido lo cancela sin cargo, soltando lo retenido. Antes de su ventana no se toca; si la persona cancela
//      el borrado, su Mandao sigue y sale. Vencidos los 30 días se cancela aunque falte para la ventana (la purga no espera a un viaje que no saldrá).
//   2. «Cada semana»: esa semana no sale ni se retiene, sin aviso, y el «cada semana» sigue (si cancela el borrado, la siguiente sale).
//   3. Fuera de sesión (la otra persona pone su dirección por el link): no se retiene; el Mandao se cancela sin cargo.
//   4. Con el borrado pedido no se acepta un Mandao programado; uno «ahora» sí. Lo que ya busca repartidor no se cancela.
// Guardián mandaoDeCuentaEnBorrado; al revés: pruebas/alreves/alreves9w12e.cjs.
// Uso: node pruebas/e2e/brr9w12e.cjs   (lee la base de pruebas como las demás: pruebas/lib/entorno.cjs)
require('../lib/entorno.cjs');
const { preparar } = require('../lib/envios-prueba.cjs');
const { montarMandao } = require('../lib/mandao-prueba.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { v1, pide } = X;
    const K = await montarMandao(X);
    const { M, MB, PAGOS, AVISOS, casa, contacto, base, pedir, legs, cobros, tokenDelSms } = K;
    const dir = await casa(pide);
    // 9w-12l1 (B-1) · Cada Mandao manda SU link por SMS (antes solo con «la pone la otra persona»): esta prueba pide varios Mandaos a las mismas personas
    // en el día y no prueba los topes de SMS (son de mdo9w12h2 y mdo9w12l1): se suben a su máximo de Configuración.
    await X.suelta(`insert into platform_config (key, value) values ('mandao_sms_persona_dia', '50'::jsonb), ('mandao_sms_destino_dia', '10'::jsonb), ('mandao_sms_destino_semana', '30'::jsonb)
      on conflict (key) do update set value = excluded.value`);
    const rosa = await contacto(pide, 'Rosa Gómez');
    const borrar = (cuando) => X.atrasar(`update users set delete_at = ${cuando}, delete_reason = 'priv' where id = $1::uuid`, [pide]);
    const noBorrar = () => X.atrasar(`update users set delete_at = null, delete_reason = null where id = $1::uuid`, [pide]);
    const programados = async () => (await X.suelta(`select leg_id::text as l from despacho_programados()`)).rows.map((x) => x.l);
    const enUnDia = async (dias, hora) => {
      const v = await v1(`select ((current_date + $1::int) + $2::time) at time zone ci.timezone as d from cities ci where ci.id = 'hzl'`, [dias, hora]);
      return { desde: new Date(v.d).toISOString(), hasta: new Date(new Date(v.d).getTime() + 3600_000).toISOString() };
    };
    // La ventana del envío ya llegó (empieza en 5 minutos): el despacho lo abriría.
    const yaToca = (numero) => X.atrasar(`update shipments s set window_start = now() + interval '5 minutes', window_end = now() + interval '65 minutes' from operations o where o.id = s.operation_id and o.number = $1`, [numero]);
    const retenciones = () => PAGOS.filter((p) => p.que === 'retener').length;
    const sueltos = () => PAGOS.filter((p) => p.que === 'soltar').length;

    console.log('\n1. Lo programado de una cuenta que pidió borrarse');
    const { r: a } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: await enUnDia(2, '15:00'), propinaCents: 200 }));
    if (!a.ok) throw new Error(`A: ${a.msg.es}`);
    const [a1] = await legs(a.numero);
    ok(a.estado === 'programado' && a1.status === 'scheduled' && a1.q && (await cobros(a.numero)).every((c) => c.status === 'held'), `A programado, cotizado y retenido (${a.numero})`);
    await borrar(`now() + interval '29 days'`);
    ok((await MB.cancelarDeCuentasEnBorrado()) === 0 && (await legs(a.numero))[0].status === 'scheduled', 'con el borrado pedido y antes de su ventana, no se toca (puede arrepentirse)');
    await yaToca(a.numero);
    ok(!(await programados()).includes(a1.id) && (await legs(a.numero))[0].status === 'scheduled', 'llega su ventana: el despacho se lo salta (no busca repartidor)');
    // Control: si cancela el borrado, sale.
    await noBorrar();
    ok((await MB.cancelarDeCuentasEnBorrado()) === 0, 'control: sin borrado pendiente el barrido no cancela nada');
    ok((await programados()).includes(a1.id) && ['searching', 'offered'].includes((await legs(a.numero))[0].status), 'control: cancelado el borrado, el despacho lo abre');
    await borrar(`now() + interval '29 days'`);
    ok((await MB.cancelarDeCuentasEnBorrado()) === 0 && ['searching', 'offered'].includes((await legs(a.numero))[0].status), 'lo que ya busca repartidor no se cancela (salió antes de borrar)');
    ok(!(await M.cancelarPorBorrado(await K.op(a.numero))), 'ni llamando directo a cancelarPorBorrado');

    const { r: b0 } = await (async () => { await noBorrar(); return pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: await enUnDia(2, '17:00'), propinaCents: 300 })); })();
    if (!b0.ok) throw new Error(`B: ${b0.msg.es}`);
    await borrar(`now() + interval '29 days'`);
    await yaToca(b0.numero);
    const nS = sueltos(), nR = retenciones(), nCap = PAGOS.filter((p) => p.que === 'capturar').length;
    const nB = await MB.cancelarDeCuentasEnBorrado();
    const lb = await legs(b0.numero), cb = await cobros(b0.numero);
    ok(nB === 1 && lb.every((l) => l.status === 'cancelled'), `B (programado, llegó su ventana): el barrido lo cancela (${nB}; ${lb.map((l) => l.status).join(', ')})`);
    ok(cb.length === 2 && cb.every((c) => c.status === 'released') && sueltos() - nS === 2 && retenciones() === nR && PAGOS.filter((p) => p.que === 'capturar').length === nCap,
      `sin cargo: lo retenido (tramo y propina) se suelta y nada se cobra (${cb.map((c) => `${c.kind} ${c.status}`).join(', ')})`);
    ok((await v1(`select status from operations where number = $1`, [b0.numero])).status === 'cancelled', 'la operación queda cancelada');
    const ev = await v1(`select e.note, e.actor_role from delivery_leg_events e where e.leg_id = $1::bigint and e.to_status = 'cancelled' order by e.id desc limit 1`, [lb[0].id]);
    ok(/se está borrando/.test(ev?.note ?? '') && ev.actor_role === 'system', `con su motivo en el historial («${ev?.note ?? '-'}»)`);
    ok((await MB.cancelarDeCuentasEnBorrado()) === 0 && !(await programados()).includes(lb[0].id), 'otra vuelta del barrido no hace nada');

    // Vencidos los 30 días: se cancela aunque falte para su ventana.
    await noBorrar();
    const { r: c0 } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: await enUnDia(3, '15:00') }));
    if (!c0.ok) throw new Error(`C: ${c0.msg.es}`);
    await borrar(`now() - interval '1 minute'`);
    const nC = await MB.cancelarDeCuentasEnBorrado();
    ok(nC === 1 && (await legs(c0.numero)).every((l) => l.status === 'cancelled') && (await cobros(c0.numero)).every((c) => c.status === 'released'),
      'vencidos los 30 días, lo programado se cancela sin cargo aunque falte para su ventana (la purga no espera a un viaje que no saldrá)');
    ok(!(await v1(`select tramo_necesita_direccion($1::bigint) as n`, [await K.op(c0.numero)])).n, 'y ese envío ya no necesita la dirección (la purga la vacía)');
    await MB.barrerMandao();
    ok(true, 'barrerMandao entero corre con el paso nuevo');

    console.log('\n2. «Cada semana» con el borrado pedido');
    await noBorrar();
    const { r: w } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: await enUnDia(2, '11:00'), repetir: true }));
    const rec = w.ok ? w.cadaSemana : null;
    if (!rec) throw new Error(`cada semana: ${w.ok ? 'sin id' : w.msg.es}`);
    const toca = () => X.atrasar(`update mandao_recurrences r set next_on = ((now() + interval '3 hours') at time zone ci.timezone)::date,
        window_start = date_trunc('minute', (now() + interval '3 hours') at time zone ci.timezone)::time, window_end = date_trunc('minute', (now() + interval '4 hours') at time zone ci.timezone)::time,
        weekday = extract(dow from (now() + interval '3 hours') at time zone ci.timezone)::smallint from cities ci where ci.id = r.city_id and r.id = $1::bigint`, [rec]);
    const semana = () => v1(`select next_on::text as d, status from mandao_recurrences where id = $1::bigint`, [rec]);
    const deLaSemana = async () => (await v1(`select count(*)::int as n from shipments where recurrence_id = $1::bigint`, [rec])).n;
    await toca();
    const s0 = await semana(), r0 = retenciones(), av0 = AVISOS.length;
    await borrar(`now() + interval '20 days'`);
    const sw = await M.pedirCadaSemana(rec);
    const s1 = await semana();
    ok(sw === 'saltado' && (await deLaSemana()) === 0 && retenciones() === r0, `con el borrado pedido esa semana no sale ni se retiene («${sw}»)`);
    ok(s1.status === 'active' && (new Date(s1.d) - new Date(s0.d)) / 86_400_000 === 7 && AVISOS.length === av0, `el «cada semana» sigue (próxima ${s1.d}) y no se avisa`);
    await noBorrar();
    await toca();
    const sv = await M.pedirCadaSemana(rec);
    ok(sv === 'pedido' && (await deLaSemana()) === 1, `control: cancelado el borrado, la semana sale («${sv}»)`);

    console.log('\n3. Fuera de sesión: la otra persona pone su dirección por el link');
    const sinDir = await contacto(pide, 'Lupe Sin Dirección', null);
    const { r: d0 } = await pedir(pide, base(pide, sinDir, dir, { direccion: 'laPone' }));
    if (!d0.ok) throw new Error(`D: ${d0.msg.es}`);
    ok(d0.estado === 'esperando', `D espera la dirección de la otra persona (${d0.numero})`);
    await borrar(`now() + interval '20 days'`);
    const r3 = retenciones();
    const tk = tokenDelSms();
    const dev = 'dispositivo-de-lupe-9w12e-x';
    const vl = await K.E.verLink(tk, dev);
    ok(vl.ok && vl.envio.puedoActuar, 'Lupe abre su link');
    const ac = await K.E.actuarLink(tk, dev, { lugar: X.lugar(X.P.oeste, '45 W Broad St') });
    const ld = await legs(d0.numero), cd = await cobros(d0.numero);
    ok(ac.ok && retenciones() === r3 && ld.every((l) => l.status === 'cancelled') && cd.every((c) => c.status !== 'held' && c.status !== 'captured'),
      `puesta la dirección por el link (${ac.ok ? 'guardada' : ac.msg?.es}), no se retiene y el Mandao se cancela sin cargo (${ld.map((l) => l.status).join(', ')}; ${cd.length} cobros)`);
    ok((await v1(`select status from operations where number = $1`, [d0.numero])).status === 'cancelled', 'la operación queda cancelada');

    console.log('\n4. Pedir con el borrado pedido');
    await borrar(`now() + interval '20 days'`);
    const { r: p1 } = await pedir(pide, base(pide, rosa, dir, { cuando: 'later', ventana: await enUnDia(2, '19:00') }));
    ok(!p1.ok && /se está borrando/.test(p1.msg.es) && /being deleted/.test(p1.msg.en), `programar no se acepta: «${p1.ok ? 'PASÓ' : p1.msg.es}»`);
    const { r: p2 } = await pedir(pide, base(pide, sinDir, dir, { direccion: 'laPone' }));
    ok(!p2.ok && /se está borrando/.test(p2.msg.es), 'ni uno que espera la dirección de la otra persona');
    const rc0 = (await v1(`select count(*)::int as n from mandao_recurrences where user_id = $1::uuid`, [pide])).n;
    const rp = await M.repetirCadaSemana(pide, a.numero);
    ok(!rp.ok && /se está borrando/.test(rp.msg.es) && (await v1(`select count(*)::int as n from mandao_recurrences where user_id = $1::uuid`, [pide])).n === rc0,
      `ni «Repetir cada semana» desde Tus Mandaos (${rp.ok ? 'PASÓ' : rp.msg.es})`);
    const { r: p3 } = await pedir(pide, base(pide, rosa, dir));
    ok(p3.ok && p3.estado === 'buscando', `uno «ahora» sí (${p3.ok ? p3.estado : p3.msg.es})`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack || e.message}`);
  } finally {
    if (X) await X.cerrar();
  }
  console.log(`\n${fallas ? '✗' : '✓'} brr9w12e: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
