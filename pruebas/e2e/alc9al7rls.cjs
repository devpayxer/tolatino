// 13 dic (9al-7, decisión BQ; plan docs/diseno/plan/alcohol.md §4.1, §4.5 y §7.2) · «Seguridad (RLS)» de lo que el Super Admin decide del alcohol,
// contra la base (0444), como la app (tolatino_app: RLS, sin ser el dueño). Todo en UNA transacción que se deshace al final.
//   1. El paso doble (alcohol_confirmaciones): lo propone una persona del equipo activa; NO la confirma quien la propuso (ni una cuenta fusionada con la
//      suya); pasadas 72 horas no se confirma; lo propuesto no cambia; se decide una sola vez; nada se borra; una sola abierta por asunto.
//   2. Las pausas (alcohol_bloqueos): solo una persona del equipo activa; nunca sobre su negocio ni sobre su cuenta; el artículo, del negocio; nada se
//      cambia ni se borra; alcohol_bloqueado lee la última fila (pausar y reanudar son filas); PUBLIC no la ejecuta, la app sí.
//   3. Los casos (alcohol_casos): nada se cambia ni se borra.
//   5. RLS en alcohol_casos, alcohol_bloqueos y alcohol_confirmaciones (política «sistema»): sin declarar, con «negocio:», con otra persona y con
//      tolatino_lectura, cero filas; con «equipo:», todas. El panel lee su pausa por alcohol_pausa_de y la lista de Colas por alcohol_caso_resumen.
//   6. Un envío nuevo de la licencia cancela su paso 1 abierto; cancelar a mano es del equipo activo.
//   4. Lo que el Super Admin lee de las tablas con RLS (age_attestations, alcohol_id_checks): sin declarar quién pide, cero filas; con «equipo:», todas
//      (por eso lib/admin-alcohol.ts y admin-tx.ts leen con qAcceso({ equipo })); con «negocio:», ninguna revisión (el panel no las lee: usa
//      alcohol_revision_ok).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al7rls.cjs   (por defecto lee la de $PRUEBAS_SECRETOS, como las demás pruebas)
const ENT = require('../lib/entorno.cjs');
const { declarar } = require('../lib/acceso-firmado.cjs'); // Seguridad · S-03: quién pide, firmado como lo firma la app
const path = require('path');
const { randomUUID } = require('crypto');
const tel = require('../lib/telefono-libre.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };

(async () => {
  const t0 = Date.now();
  const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  await C.query('begin');
  let sp = 0;
  const conSp = async (f) => { const n = `s${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`).catch(() => {}); throw e; } };
  const comoApp = async (f) => { await C.query('set session authorization tolatino_app'); try { return await f(); } finally { await C.query('reset session authorization').catch(() => {}); } };
  const q = (t, v = []) => conSp(() => C.query(t, v));
  const v1 = async (t, v = []) => (await q(t, v)).rows[0];
  // Como la app, con la marca de quien pide ('' = sin declarar): el resultado, o el error.
  const app = async (acc, t, v = []) => { try { return { r: await conSp(() => comoApp(async () => { await declarar(C, acc); return C.query(t, v); })) }; } catch (e) { return { e: String(e.message) }; } };
  const atrasar = (t, v = []) => conSp(async () => { await C.query('set local session_replication_role = replica'); const r = await C.query(t, v); await C.query('set local session_replication_role = origin'); return r; });

  try {
    const usuario = async (n) => (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Prueba', 'hzl', true) returning id::text`,
      [await tel.telNuevo((t, v) => v1(t, v)), n])).id;
    const [ana, bea, cora, dario, eli] = [await usuario('Ana'), await usuario('Bea'), await usuario('Cora'), await usuario('Dario'), await usuario('Eli')];
    for (const u of [ana, bea]) await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [u]);
    await q(`insert into staff_members (user_id, role, cities, status) values ($1::uuid, 'admin', '{}', 'paused') on conflict (user_id) do update set status = 'paused'`, [cora]);
    const NEG = 'sabor-dominicano', OTRO = 'bufete-almonte';
    const EQ = `equipo:${ana}`;

    console.log('\n1. El paso doble');
    const prop = async (por, subject, kind = 'regla_version') => app(EQ, `insert into alcohol_confirmaciones (kind, subject, city_id, payload, reason, proposed_by) values ($1, $2, null, '{"x":1}'::jsonb, 'Prueba de la regla', $3::uuid) returning id::text`, [kind, subject, por]);
    const p1 = await prop(ana, 'cerveza-t1');
    ok(p1.r && p1.r.rows[0].id, 'una persona del equipo activa propone');
    ok(/equipo activa/.test((await prop(dario, 'cerveza-t2')).e ?? ''), 'quien no es del equipo no propone');
    ok(/equipo activa/.test((await prop(cora, 'cerveza-t3')).e ?? ''), 'una persona del equipo dada de baja no propone');
    ok(/duplicate key|alcohol_confirmaciones_una/.test((await prop(bea, 'cerveza-t1')).e ?? ''), 'una sola propuesta abierta por asunto');
    const id1 = p1.r.rows[0].id;
    const conf = (id, por) => app(EQ, `update alcohol_confirmaciones set status = 'confirmed', decided_by = $2::uuid where id = $1::bigint`, [id, por]);
    ok(/otra persona del equipo|alcohol_confirmaciones_otra/.test((await conf(id1, ana)).e ?? ''), 'quien propuso no confirma');
    // Una cuenta fusionada con la de quien propuso (merged_into → la de ana) tampoco.
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active'`, [eli]);
    const fus = await atrasar(`update users set merged_into = $2::uuid where id = $1::uuid`, [eli, ana]).then(() => true).catch(() => false);
    if (fus && (await v1(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as m`, [eli, ana])).m)
      ok(/otra persona del equipo/.test((await conf(id1, eli)).e ?? ''), 'una cuenta fusionada con la de quien propuso tampoco (cuenta_que_queda)');
    else ok(false, 'no se pudo preparar la cuenta fusionada (merged_into): revisa la prueba');
    ok(/equipo activa/.test((await conf(id1, cora)).e ?? ''), 'una persona dada de baja no confirma');
    ok(!(await conf(id1, bea)).e, 'otra persona del equipo activa confirma');
    ok(/ya se decidió/.test((await conf(id1, bea)).e ?? ''), 'lo decidido no se vuelve a decidir');
    const p2 = (await prop(ana, 'vino-t1')).r.rows[0].id;
    ok(/no cambia/.test((await app(EQ, `update alcohol_confirmaciones set payload = '{"x":2}'::jsonb where id = $1::bigint`, [p2])).e ?? ''), 'lo propuesto no cambia');
    ok(/no cambia/.test((await app(EQ, `update alcohol_confirmaciones set proposed_by = $2::uuid where id = $1::bigint`, [p2, bea])).e ?? ''), 'quien propuso no se cambia');
    ok(/permission denied/.test((await app(EQ, `delete from alcohol_confirmaciones where id = $1::bigint`, [p2])).e ?? '') && /nada se borra/.test(await q(`delete from alcohol_confirmaciones where id = $1::bigint`, [p2]).then(() => '', (e) => String(e.message))),
      'nada se borra (la app no tiene el permiso; el dueño, el disparador)');
    await atrasar(`update alcohol_confirmaciones set proposed_at = now() - interval '73 hours' where id = $1::bigint`, [p2]);
    ok(/72 horas/.test((await conf(p2, bea)).e ?? ''), 'pasadas 72 horas no se confirma');
    ok(/la cancela una persona del equipo activa/.test((await app(EQ, `update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where id = $1::bigint`, [p2, dario])).e ?? ''), 'quien no es del equipo no cancela');
    ok(/la cancela una persona del equipo activa/.test((await app(EQ, `update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where id = $1::bigint`, [p2, cora])).e ?? ''), 'ni una persona dada de baja');
    ok(!(await app(EQ, `update alcohol_confirmaciones set status = 'cancelled', decided_by = $2::uuid where id = $1::bigint`, [p2, ana])).e, 'cancelar sí (también quien propuso): no decide nada');

    console.log('\n2. Las pausas');
    const item = (await v1(`select items.id::text as id from items where business_id = $1 order by items.id limit 1`, [NEG])).id;
    const itemOtro = (await v1(`select items.id::text as id from items where business_id <> $1 order by items.id limit 1`, [NEG]))?.id;
    const dueno = (await v1(`select owner_user_id::text as u from businesses where id = $1`, [NEG])).u;
    const pausa = (por, kind, sujeto, negocio, paused = true) => app(EQ, `insert into alcohol_bloqueos (subject_kind, subject_id, business_id, paused, motive, reason, by_staff) values ($1, $2, $3, $4, 'otro', 'Prueba de la pausa', $5::uuid) returning id::text`, [kind, sujeto, negocio, paused, por]);
    ok(/equipo activa/.test((await pausa(dario, 'business', NEG, NEG)).e ?? ''), 'quien no es del equipo no pausa');
    ok(!(await pausa(ana, 'business', NEG, NEG)).e && (await v1(`select alcohol_bloqueado('business', $1) as b`, [NEG])).b === true, 'el equipo pausa el alcohol de un negocio y alcohol_bloqueado lo ve');
    ok(!(await pausa(ana, 'business', NEG, NEG, false)).e && (await v1(`select alcohol_bloqueado('business', $1) as b`, [NEG])).b === false, 'reanudar es otra fila: manda la última');
    ok(!(await pausa(ana, 'item', item, NEG)).e && (await v1(`select alcohol_bloqueado('item', $1) as b`, [item])).b === true, 'pausar un artículo');
    if (itemOtro) ok(/no es de ese negocio/.test((await pausa(ana, 'item', itemOtro, NEG)).e ?? ''), 'un artículo de otro negocio no');
    ok(/no es de ese negocio/.test((await pausa(ana, 'item', 'x9', NEG)).e ?? ''), 'un id de artículo que no es número tampoco (sin error de conversión)');
    if (dueno) {
      await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active'`, [dueno]);
      ok(/es tuyo/.test((await pausa(dueno, 'business', NEG, NEG)).e ?? ''), 'nadie del equipo pausa su propio negocio');
    }
    ok(/a sí mismo/.test((await pausa(bea, 'user', bea, null)).e ?? ''), 'nadie se quita el alcohol a sí mismo');
    if (fus) ok(/a sí mismo/.test((await pausa(ana, 'user', eli, null)).e ?? ''), 'ni a una cuenta fusionada con la suya');
    const pu = await pausa(ana, 'user', dario, null);
    ok(!pu.e && (await v1(`select alcohol_bloqueado('user', $1) as b`, [dario])).b === true, 'quitar el alcohol a una cuenta');
    const bid = pu.r?.rows[0]?.id;
    ok(/permission denied/.test((await app(EQ, `update alcohol_bloqueos set paused = false where id = $1::bigint`, [bid])).e ?? '') && /alcohol_bloqueos es solo de inserción/.test(await q(`update alcohol_bloqueos set paused = false where id = $1::bigint`, [bid]).then(() => '', (e) => String(e.message))), 'una pausa no se cambia (la app no tiene el permiso; el dueño, el disparador)');
    ok(/permission denied/.test((await app(EQ, `delete from alcohol_bloqueos where id = $1::bigint`, [bid])).e ?? '') && /alcohol_bloqueos es solo de inserción/.test(await q(`delete from alcohol_bloqueos where id = $1::bigint`, [bid]).then(() => '', (e) => String(e.message))), 'ni se borra (la app no tiene el permiso; el dueño, el disparador)');
    const pr = await v1(`select has_function_privilege('public', 'alcohol_bloqueado(text, text)', 'execute') as p, has_function_privilege('tolatino_app', 'alcohol_bloqueado(text, text)', 'execute') as a`);
    ok(pr.p === false && pr.a === true, 'alcohol_bloqueado: PUBLIC no la ejecuta; la app sí');

    console.log('\n3. Los casos');
    const qi = (await v1(`insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('alc', 'user', $1, 'hzl', 'normal') returning id`, [dario])).id;
    const caso = (await v1(`insert into alcohol_casos (queue_item_id, kind, user_id, city_id, detail) values ($1, 'id_tomado', $2::uuid, 'hzl', '{}'::jsonb) returning id::text`, [qi, dario])).id;
    ok(/permission denied/.test((await app(EQ, `update alcohol_casos set kind = 'id_menor' where id = $1::bigint`, [caso])).e ?? '') && /alcohol_casos es solo de inserción/.test(await q(`update alcohol_casos set kind = 'id_menor' where id = $1::bigint`, [caso]).then(() => '', (e) => String(e.message))), 'un caso no se cambia (la app no tiene el permiso; el dueño, el disparador)');
    ok(/permission denied/.test((await app(EQ, `delete from alcohol_casos where id = $1::bigint`, [caso])).e ?? '') && /alcohol_casos es solo de inserción/.test(await q(`delete from alcohol_casos where id = $1::bigint`, [caso]).then(() => '', (e) => String(e.message))), 'ni se borra (la app no tiene el permiso; el dueño, el disparador)');

    console.log('\n4. Lo que lee el Super Admin (RLS)');
    const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, client_key, alcohol)
                          values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', 'ready', 'pickup', 'app', $4::uuid, true) returning id::text`, [`T9AL7R-${Date.now().toString(36)}`, NEG, dario, randomUUID()])).id;
    await atrasar(`insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, customer_user_id, result) values ($1::bigint, 'hzl', $2, 'mostrador', 'equipo', $3::uuid, $4::uuid, 'no_esta')`, [op, NEG, ana, dario])
      .catch(async () => { /* la forma exacta la exige la base: si cambia, se usa la revisión real de 9al-2 */ });
    const nTot = Number((await v1(`select count(*) from alcohol_id_checks where operation_id = $1::bigint`, [op])).count);
    const ver = async (acc) => { const x = await app(acc, `select count(*)::int as n from alcohol_id_checks where operation_id = $1::bigint`, [op]); return x.r ? x.r.rows[0].n : -1; };
    ok(nTot >= 1, `hay una revisión que mirar (${nTot})`);
    ok((await ver('')) === 0, 'sin declarar quién pide (db() suelto): cero filas');
    ok((await ver(EQ)) === nTot, 'con «equipo:» (qAcceso del Super Admin): todas');
    ok((await ver(`negocio:${NEG}`)) === 0, 'con «negocio:» (el panel): ninguna revisión; el panel usa alcohol_revision_ok');
    const rok = await app(`negocio:${NEG}`, `select alcohol_revision_ok($1::bigint, null) is null as sin`, [op]);
    ok(rok.r && rok.r.rows[0].sin === true, 'y alcohol_revision_ok responde al panel sin mostrarle las filas');
    const att = await app('', `select count(*)::int as n from age_attestations`, []);
    ok(att.r && att.r.rows[0].n === 0, 'las declaraciones de edad: sin declarar quién pide, cero');

    console.log('\n5. RLS en casos, pausas y paso doble');
    await q(`insert into alcohol_confirmaciones (kind, subject, city_id, payload, reason, proposed_by) values ('regla_version', 'rls-t1', null, '{"x":1}'::jsonb, 'Prueba de RLS', $1::uuid)`, [ana]);
    const lectura = async (t) => { try { return { r: await conSp(async () => { await C.query('set session authorization tolatino_lectura'); try { return await C.query(t); } finally { await C.query('reset session authorization').catch(() => {}); } }) }; } catch (e) { return { e: String(e.message) }; } };
    for (const t of ['alcohol_casos', 'alcohol_bloqueos', 'alcohol_confirmaciones']) {
      const tot = Number((await v1(`select count(*) from ${t}`)).count);
      const n = async (acc) => { const x = await app(acc, `select count(*)::int as n from ${t}`); return x.r ? x.r.rows[0].n : x.e; };
      const rl = await lectura(`select count(*)::int as n from ${t}`);
      const [sin, neg, otro, eq] = [await n(''), await n(`negocio:${NEG}`), await n(`usuario:${dario}`), await n(EQ)];
      ok(tot >= 1 && sin === 0 && neg === 0 && otro === 0 && eq === tot && ((rl.r && rl.r.rows[0].n === 0) || /permission denied/.test(rl.e ?? '')),
        `${t}: sin declarar ${sin}, negocio ${neg}, otra persona ${otro}, tolatino_lectura ${rl.r ? rl.r.rows[0].n : 'sin permiso'} → 0; equipo ${eq} de ${tot}`);
    }
    await app(EQ, `insert into alcohol_bloqueos (subject_kind, subject_id, business_id, paused, motive, reason, by_staff) values ('business', $1, $1, true, 'otro', 'Prueba de RLS', $2::uuid)`, [NEG, ana]);
    const pz = await app(`negocio:${NEG}`, `select p.paused, p.reason from alcohol_pausa_de('business', $1) p`, [NEG]);
    ok(pz.r && pz.r.rows[0]?.paused === true && pz.r.rows[0]?.reason === 'Prueba de RLS', 'el panel (negocio:) lee SU pausa por alcohol_pausa_de, sin abrir la tabla');
    const pzU = await app(`negocio:${NEG}`, `select count(*)::int as n from alcohol_pausa_de('user', $1)`, [dario]);
    ok(pzU.r && pzU.r.rows[0].n === 0, 'alcohol_pausa_de no responde por una cuenta (solo negocio y artículo)');
    const rs = await app('', `select alcohol_caso_resumen($1::bigint) as k`, [qi]);
    ok(rs.r && /^id_tomado\|1$/.test(rs.r.rows[0].k ?? ''), `alcohol_caso_resumen da el último motivo y cuántos (${rs.r ? rs.r.rows[0].k : rs.e})`);
    const fpub = await v1(`select has_function_privilege('public', 'alcohol_pausa_de(text, text)', 'execute') as a, has_function_privilege('public', 'alcohol_caso_resumen(bigint)', 'execute') as b,
                                  has_function_privilege('tolatino_app', 'alcohol_pausa_de(text, text)', 'execute') as c, has_function_privilege('tolatino_lectura', 'alcohol_caso_resumen(bigint)', 'execute') as d`);
    ok(!fpub.a && !fpub.b && fpub.c && !fpub.d, 'las funciones de lectura: PUBLIC y tolatino_lectura no, la app sí');
    const rel = await v1(`select bool_and(c.relrowsecurity and c.relforcerowsecurity) as f from pg_class c where c.relname in ('alcohol_casos', 'alcohol_bloqueos', 'alcohol_confirmaciones')`);
    ok(rel.f === true, 'las tres con RLS encendida y forzada');

    console.log('\n6. Un envío nuevo de la licencia cancela su paso 1');
    // Su propia licencia (dentro de la transacción que se deshace): la prueba no depende de lo que haya dejado otra corrida.
    const lic = (await v1(`insert into licenses (business_id, city_id, kind, title, can, cannot, status, source, number)
                             select $1, 'hzl', k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), 'review', 'panel', 'R-RLS-9AL7' from license_kinds k where k.key = 'pa_plcb_food'
                           returning id::text`, [NEG]))?.id;
    if (lic) {
      const pl = (await v1(`insert into alcohol_confirmaciones (kind, subject, city_id, payload, reason, proposed_by) values ('licencia_verificar', $1, 'hzl', '{"x":1}'::jsonb, 'Paso 1 de prueba', $2::uuid) returning id::text`, [lic, ana])).id;
      await q(`insert into alcohol_license_events (license_id, business_id, city_id, kind, actor, actor_id) values ($1::bigint, $2, 'hzl', 'enviada', 'negocio', $3::uuid)`, [lic, NEG, dario]);
      const st = await v1(`select status, decided_by::text as d from alcohol_confirmaciones where id = $1::bigint`, [pl]);
      ok(st.status === 'cancelled' && st.d === dario, `el paso 1 abierto se cancela solo, a nombre de quien la envió (${st.status})`);
    } else ok(false, `${NEG} no tiene ninguna licencia para la prueba`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${String(e?.stack ?? e).slice(0, 600)}`);
  } finally {
    await C.query('rollback').catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAS` : ''} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();
