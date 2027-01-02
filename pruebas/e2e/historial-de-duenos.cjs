// S-156 (1474) · El historial de dueños de un negocio, también cuando pasa un tiempo sin dueño. La purga, el cambio de dueño y los archivos REALES contra la base, sin servidor. Uso: node pruebas/e2e/historial-de-duenos.cjs
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 900)}`); } };
(async () => {
  const K = await require('../lib/comida-local.cjs')('hdue', 'Cocina con historia', ['comida.cierre', 'comida.clientes']), { B, DU, q, q1, persona, flag, pide } = K;
  const C = K.L('cierre-dia'), CL = K.L('clientes-comida'), PED = K.L('pedidos'), DBL = K.L('db'), ACC = K.L('acceso-db'), PUR = K.L('datos/purgar'), NC = K.L('negocio-cambios');
  const regla = async (op, neg = B) => q1(`select negocio_tuvo_otro_dueno($1) as tuvo, operacion_de_dueno_anterior($1, $2::bigint) as anterior, negocio_dueno_al($1, o.sent_at)::text as de, evt_tramo_dueno($1, evt_tramo($1, o.sent_at))::text as tramo, evt_tramo_de_hoy($1, evt_tramo($1, o.sent_at)) as hoy from operations o where o.id = $2::bigint`, [neg, op]);
  const reclama = (quien, neg = B) => DBL.tx((c) => NC.ponerDueno(c, neg, quien, 'claim', null)), purga = async (quien) => { await q(`update users set delete_at = now() - interval '1 minute' where id = $1::uuid`, [quien]); return PUR.purgarCuenta(quien); };
  const cambios = async (neg = B) => (await q(`select from_owner::text as de, to_owner::text as a from business_owner_changes where business_id = $1 order by at, id`, [neg])).map((x) => `${x.de}>${x.a}`), negocio = async (n, u) => { const id = `hdue-${n}-${K.crypto.randomBytes(3).toString('hex')}`; await q(`insert into businesses (id, city_id, category_id, name, status, owner_user_id) values ($1, 'hzl', 'NEG-FOOD', 'Otra cocina', 'active', $2::uuid)`, [id, u]); if (u) await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2::uuid, 'owner', 'active', 'Dueña')`, [id, u]); otros.push(id); return id; }, otros = [];
  try {
    await flag('comida.cierre', ['hzl']); await flag('comida.clientes', ['hzl']);
    const plato = await K.plato('Arroz', 'Rice', 1200), ana = await persona('Ana');
    await q(`delete from stripe_accounts where business_id = $1`, [B]); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [B, DU]);
    const vende = async (u, por) => { const r = await pide(u, [{ item: plato, ch: {}, q: 1 }], { pago: { tipo: 'efectivo' } }); if (!r.ok) throw new Error(JSON.stringify(r)); if (por) { const a = await PED.cambiarPaso(B, r.numero, 'aceptar', por); if (!a.ok) throw new Error(JSON.stringify(a.msg)); }
      const id = (await q1(`select id::text from operations where number = $1`, [r.numero])).id; await K.mueve(id, `update operations set status = 'done', done_at = now() where id = $1::bigint`); return id; };
    const v1 = await vende(ana, DU); ok((await CL.clientesDe(B, DU, {})).filas.length === 1 && !(await regla(v1)).tuvo, 'con su dueño de siempre, lo suyo');
    const p = await purga(DU);
    ok(p.ok && (await q1(`select owner_user_id as u, status from businesses where id = $1`, [B])).u === null, 'la cuenta se borra entera y el negocio queda sin dueño', p);
    { const x = await regla(v1); ok(x.de === DU && x.tramo === DU && (await cambios()).length === 0, 'mientras no hay dueño, lo vendido sigue siendo de quien lo vendió', x); }
    const v0 = await vende(ana, null);
    const NU = await persona('Nuevo'); await reclama(NU);
    ok((await q1(`select owner_user_id::text as u from businesses where id = $1`, [B])).u === NU, 'otra persona lo reclama');
    const r = await regla(v1), k = await C.cierreDe(B, NU, null), l = await CL.clientesDe(B, NU, {});
    ok((await cambios()).join() === `${DU}>${NU}`, 'el cambio queda en el historial', await cambios()); ok(r.tuvo && r.anterior && r.de === DU && r.tramo === DU && !r.hoy, 'la base sabe de quién era cada venta', r); ok(l.filas.length === 0, 'los clientes son los del dueño de hoy', l); ok(k.cierre.efectivo.local === 0, 'y el efectivo del cierre también', k.cierre.efectivo);
    { const x = await regla(v0); ok(x.anterior && x.de === DU && x.tramo === DU && !x.hoy, 'lo que se vendió sin dueño es del último que lo fue', x); }
    const v2 = await vende(ana, NU); { const x = await regla(v2), g = await CL.clientesDe(B, NU, {}), z = await C.cierreDe(B, NU, null); ok(!x.anterior && x.de === NU && x.hoy && g.filas.length === 1 && g.filas[0].pedidos === 1 && z.cierre.efectivo.local === (await q1(`select total_cents as t from operations where id = $1::bigint`, [v2])).t, 'lo que vende el de hoy es suyo y se ve', { x, g }); }

    console.log('Otra vez, y con cuenta de cobro');
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}b`]); await purga(NU);
    { const c = (await q(`select cuenta from fogon_cuenta($1, evt_tramo($1, now()))`, [B]))[0]; ok(c?.cuenta === `acct_sim_${B}b`, 'sin dueño, lo que se le debe al último sigue yendo a su cuenta', c); }
    const TE = await persona('Tercera'); await reclama(TE); const a = await regla(v1), b = await regla(v2);
    ok(a.de === DU && b.de === NU && b.anterior && (await cambios()).join() === `${DU}>${NU},${NU}>${TE}`, 'cada venta, de quien era el dueño ese día', { a, b, h: await cambios() });
    ok((await q(`select cuenta from fogon_cuenta($1, evt_tramo($1, (select sent_at from operations where id = $2::bigint)))`, [B, v2]))[0]?.cuenta === `acct_sim_${B}b`, 'y se le paga a su cuenta, no a la del nuevo');

    console.log('Boletos y Fogón, sin cambios anteriores');
    { const u = await persona('Vende'), w = await persona('Llega'), n = await negocio('boletos', u), cta = async (l) => { await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [n, `acct_sim_${n}${l}`]); return `acct_sim_${n}${l}`; }, A = await cta('a');
      await K.mueve(n, `insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $1, 'noche', '{"es":"Prueba","en":"Test"}'::jsonb, current_date + 9, 1200, 1320, 'tickets', 'live', now())`); const ev = (await q1(`select id::text from events where business_id = $1`, [n])).id;
      const f = (await q1(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', now() + interval '9 days', now() + interval '9 days 2 hours', now() + interval '9 days' - interval '1 hour', current_date + 9) returning id::text`, [ev])).id, antes = (await q1(`select now() as d`)).d;
      const de = async (d) => ({ boletos: (await q(`select stripe_account_id as c from evt_tramo_cuenta($1::bigint, evt_tramo($2, $3))`, [f, n, d]))[0]?.c, fogon: (await q(`select cuenta as c from fogon_cuenta($1, evt_tramo($1, $2))`, [n, d]))[0]?.c });
      await purga(u); const x = await de(antes); await reclama(w, n); const y = await de(antes), Z = await cta('b'), z = await de(antes), h = await de(new Date(Date.now() + 1000));
      ok([x, y, z].every((v) => v.boletos === A && v.fogon === A), 'lo que vendió el de antes va a su cuenta: sin dueño, al llegar otro y con la cuenta nueva puesta', { x, y, z }); ok(h.boletos === Z && h.fogon === Z, 'y lo del nuevo, a la suya', h); }

    console.log('Lo que no es un cambio');
    { const n = await negocio('nunca', null), u = await persona('Primera'); await reclama(u, n); ok((await cambios(n)).length === 0, 'un negocio que nunca tuvo dueño no estrena historial'); }
    { const u = await persona('Una'), v = await persona('Dos'), n = await negocio('misma', u); await q(`update businesses set owner_user_id = null where id = $1`, [n]); await K.mueve(u, `update users set merged_into = $2::uuid, status = 'merged' where id = $1::uuid`, [v]); await reclama(v, n); ok((await cambios(n)).length === 0, 'si vuelve la misma persona con sus cuentas juntas, tampoco', await cambios(n)); }
    { const u = await persona('Uno'), v = await persona('Otro'), n = await negocio('directo', u); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [n, v]); ok((await cambios(n)).join() === `${u}>${v}`, 'de un dueño a otro se anota una sola vez', await cambios(n)); }

    console.log('Quién lo ve');
    ok((await ACC.qAcceso({ negocio: B }, `select 1 from business_owner_exits`)).rowCount === 0 && (await ACC.qAcceso({ negocio: B }, `select 1 from business_owner_dudas`)).rowCount === 0 && (await ACC.qAcceso({ usuario: TE }, `select 1 from business_owner_exits`)).rowCount === 0, 'ni el negocio ni la persona leen quién se fue');
    for (const t of [`select negocio_ultimo_dueno($1)`]) { const e = await ACC.qAcceso({ negocio: B }, t, [B]).then(() => null, (z) => z.code); ok(e === '42501', 'ni lo preguntan', e); }
    for (const t of ['update business_owner_exits set at = now()', 'delete from business_owner_exits']) { const e = await q(`${t} where business_id = $1`, [B]).then(() => null, (z) => z.message); ok(/solo de inserción/.test(e ?? ''), 'lo anotado no se cambia ni se borra', e); }

    console.log('Lo de antes');
    { // Como quedó antes de la 1474: sin nada anotado. El paso (4) de la migración, tal cual está escrito.
      const T = require('fs').readFileSync(require('path').join(__dirname, '../../packages/db/migrations/1474_dueno_que_se_va.sql'), 'utf8'), paso = T.slice(T.indexOf('do $$', T.indexOf('-- (4)')), T.indexOf('-- (fin 4)'));
      const olvida = (n) => K.mueve(n, `with x as (delete from business_owner_exits where business_id = $1) delete from business_owner_changes where business_id = $1`);
      const papel = (n, u, hace = '0 days') => K.mueve(n, `insert into claims (business_id, city_id, user_id, role, method, doc_kind, doc_media, status, decided_at) values ($1, 'hzl', $2::uuid, 'dueno', 'document', 'licencia', gen_random_uuid(), 'approved', now() - $3::interval)`, [u, hace]);
      const u = await persona('Antes'), w = await persona('Reclama'), z = await persona('Dudosa'), v = await persona('Medio'), N = {}; for (const k of ['vacio', 'reclamado', 'dudoso', 'traspasado', 'pagado', 'cadena', 'cadenavacia', 'rota', 'amedias']) N[k] = await negocio(k, u); const viva = await persona('Viva'); N.sinpurga = await negocio('sinpurga', viva);
      await purga(u); for (const k of ['reclamado', 'pagado']) await reclama(w, N[k]); await reclama(z, N.dudoso); for (const k of ['cadena', 'cadenavacia', 'rota', 'amedias']) await reclama(v, N[k]); await reclama(w, N.amedias); await purga(v); for (const k of ['cadena', 'rota']) await reclama(w, N[k]);
      await q(`update businesses set owner_user_id = null where id = $1`, [N.sinpurga]); await K.mueve(N.sinpurga, `update business_members set status = 'removed', removed_reason = 'left', removed_at = now() where business_id = $1`);
      await K.mueve(N.traspasado, `update business_members set removed_reason = 'transfer' where business_id = $1`);
      for (const n of Object.values(N)) { await olvida(n); await K.mueve(n, `update business_members set removed_at = now() - interval '30 days' where business_id = $1 and user_id = $2::uuid`, [u]); await K.mueve(n, `update business_members set removed_at = now() - interval '10 days' where business_id = $1 and user_id = $2::uuid`, [v]); }
      await papel(N.amedias, v, '20 days'); await K.mueve(N.amedias, `insert into business_owner_changes (business_id, from_owner, to_owner, at) values ($1, $2::uuid, $3::uuid, now() - interval '10 days')`, [v, w]);
      await papel(N.reclamado, w); await papel(N.pagado, w); for (const k of ['cadena', 'cadenavacia']) await papel(N[k], v, '20 days'); for (const k of ['cadena', 'rota']) await papel(N[k], w, '5 days');
      await K.mueve(N.pagado, `insert into fogon_liquidaciones (business_id, city_id, dia, pedidos, cobrado_cents, devuelto_cents, perdido_cents, comision_cents, impuesto_cents, cargos_cents, net_cents, destino) values ($1, 'hzl', current_date, 1, 100, 0, 0, 0, 0, 0, 100, 'acct_sim_x')`);
      const llego = (await q1(`select decided_at as d from claims where business_id = $1`, [N.reclamado])).d; await q(paso); await q(paso); // dos veces: repetible
      const sale = async (k) => (await q(`select owner::text as u from business_owner_exits where business_id = $1`, [N[k]])).map((x) => x.u).join(), al = async (k, hace) => (await q1(`select negocio_dueno_al($1, now() - $2::interval)::text as u`, [N[k], hace])).u;
      { const M = Object.fromEntries((await q(`select business_id as b, motivo as m from business_owner_dudas where business_id = any($1)`, [Object.values(N)])).map((x) => [Object.keys(N).find((k) => N[k] === x.b), x.m])); ok(JSON.stringify(Object.entries(M).sort()) === JSON.stringify([['amedias', 'traspaso'], ['dudoso', 'sin_papel'], ['pagado', 'liquidacion'], ['rota', 'sin_papel'], ['sinpurga', 'traspaso'], ['traspasado', 'traspaso']]), 'lo dudoso queda en la lista del equipo, con su porqué', M); }
      ok((await q1(`select bool_and(reconstruida) as x from business_owner_changes where business_id = any($1)`, [Object.values(N).filter((n) => n !== N.amedias)])).x && (await q1(`select bool_and(reconstruida) as x from business_owner_exits where business_id = any($1)`, [Object.values(N)])).x && !(await q1(`select bool_or(reconstruida) as x from business_owner_changes where business_id = $1`, [B])).x, 'cada fila dice si se reconstruyó');
      ok((await sale('vacio')) === u && (await cambios(N.vacio)).length === 0, 'el que sigue sin dueño: consta quién lo era, una sola vez');
      ok((await cambios(N.reclamado)).join() === `${u}>${w}` && (await q1(`select at as d from business_owner_changes where business_id = $1`, [N.reclamado])).d.getTime() === llego.getTime(), 'el reclamado con su papel: el cambio, con la fecha en que llegó', await cambios(N.reclamado));
      ok((await cambios(N.dudoso)).length === 0 && (await sale('traspasado')) === '', 'sin papel, o con la fila de un traspaso, no se inventa'); ok((await cambios(N.amedias)).join() === `${v}>${w}` && (await sale('sinpurga')) === '', 'ni a media cadena, ni con quien no borró su cuenta', await cambios(N.amedias)); ok((await cambios(N.pagado)).length === 0, 'con una liquidación hecha no se toca');
      ok((await cambios(N.cadena)).join() === `${u}>${v},${v}>${w}` && (await al('cadena', '25 days')) === u && (await al('cadena', '15 days')) === v && (await al('cadena', '1 day')) === w, 'dos salidas: cada tiempo, de quien era', await cambios(N.cadena));
      ok((await cambios(N.cadenavacia)).join() === `${u}>${v}` && (await sale('cadenavacia')) === v && (await al('cadenavacia', '25 days')) === u && (await al('cadenavacia', '1 day')) === v, 'dos salidas y nadie hoy, igual', await cambios(N.cadenavacia)); ok((await cambios(N.rota)).length === 0, 'si a la cadena le falta un papel, no se anota a medias', await cambios(N.rota)); }
  } catch (e) { fallas++; console.log('✗ se cortó:', e); }
  for (const n of otros) await q(`update businesses set status = 'suspended' where id = $1`, [n]).catch(() => undefined);
  await K.fin(fallas); console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})();
