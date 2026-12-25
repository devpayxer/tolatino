// 25 dic · Seguridad · S-141 · Colas › Ayuda decide sobre lo que se miró. Con las funciones REALES (la persona amplía con pedirAyudaCita; el equipo decide con decidirSop y reponerSop) y la pantalla.
//   1. Ampliada con el caso abierto delante: no se decide nada, y mirándola otra vez sí.   2. Sin decir qué se miró, tampoco.   3. Ampliada mientras salía el dinero: sale una vez y lo nuevo sigue abierto.
//   5b. Lo que un negocio escribió a mano: cambiar la descripción mientras se decide.   4. A la vez, muchas veces: nunca queda resuelto lo que nadie miró, y ninguna se traba.   5. Reponer.   6. La pantalla, en teléfono y computadora, ES y EN.
// Uso: node pruebas/e2e/colas-visto.cjs (o bash pruebas/servir/limpia.sh correr colas-visto)
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto'), fs = require('fs');
const { negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const { chromium } = require('playwright'), CAP = `${ENT.S}/cap`; fs.mkdirSync(CAP, { recursive: true });
let n = 0, mal = 0; const ok = (x, m, d) => { n++; console.log(x ? '  ✓' : '  ✗', m, x || d === undefined ? '' : JSON.stringify(d).slice(0, 600)); if (!x) mal++; };
const app = (f, s) => cargarApp(`apps/web/${f}.ts`, s), id = () => crypto.randomUUID(), uno = (s) => sql(s).split('\n')[0];
const CAMBIO = /cambió mientras la mirabas/, AMPLIO = /amplió su solicitud/;
(async () => {
  const CO = app('lib/cobros'), AY = app('lib/ayuda-cita');
  const persona = (nom) => { const tel = telLibre(); return { tel, id: uno(`insert into users (phone, first_name, phone_verified_at, home_city_id, is_test) values ('+1${tel}', '${nom}', now(), 'hzl', true) returning id`) }; };
  const ANA = persona('Ana'), EQ = persona('Equipo'), BIZ = negocioSinDueno('barberia-el-primo', 'Visto').id;
  sql(`insert into staff_members (user_id, role, status, cities) values ('${EQ.id}', 'admin', 'active', '{}')`); sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${EQ.tel}', 'colas-visto · equipo propio de la corrida') on conflict do nothing`);
  const antes = sql(`select coalesce((select value::text from platform_config where key = 'ayuda_tope_dia'), '')`); sql(`insert into platform_config (key, value, note) values ('ayuda_tope_dia', to_jsonb(50), 'prueba colas-visto') on conflict (key) do update set value = excluded.value`);
  let nav = null, seq = 0;
  try {
    const staff = { id: EQ.id, role: 'admin', colas: ['sop', 'mano'], cities: [], ciudadesRol: [], ver: () => true, puede: () => true }; let lang = 'es';
    const ST = { 'apps/web/lib/admin.ts': { staff: async () => staff, requerir: async () => staff, auditar: async () => undefined }, 'apps/web/lib/idioma.ts': { idioma: async () => lang }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
    const COL = app('lib/admin-colas', ST), ACO = app('app/admin/acciones-colas', ST);
    // Una cita cerrada hace una hora con $30 cobrados; su ayuda se pidió ANTES de cerrar (por eso se puede ampliar una vez) y ya la tiene el equipo.
    const nace = (kind = 'appointment') => {
      const num = kind === 'order' ? '88' + String(Date.now()).slice(-7) + ++seq : 'C-' + sql(`select nextval('operations_appt_seq')`);
      const op = uno(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, pay_status, client_key, sent_at, confirmed_at, is_test)
        values ('${num}', '${kind}', 'hzl', '${BIZ}', '${ANA.id}', 'done', ${kind === 'order' ? 'null' : `'done'`}, now() - interval '3 hours', 30, '{"svc":{"es":"Corte","en":"Cut"},"para":"me"}'::jsonb, 3000, 3000, 3000, 'app', 'captured', gen_random_uuid(), now(), now(), true) returning id`);
      sql(`set session_replication_role = replica; update operations set done_at = now() - interval '1 hour' where id = ${op}`); const pi = `pi_sim_vis_${op}`;
      sql(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ('${pi}', 3000, 0, 'acct_sim_vis', 'succeeded', 3000, 'pm_sim_visa_4242')`);
      const pid = uno(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, captured_at, simulated)
        values (${op}, '${ANA.id}', '${BIZ}', 'hzl', '${kind === 'order' ? 'full' : 'deposit'}', 'card', '${pi}', 3000, 3000, 0, 'captured', 'visa', '4242', now(), now(), true) returning id`);
      const h = uno(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, amount_cents, status, escalated_at, escalated_by, created_at) values ('H-' || nextval('help_request_number_seq'), ${op}, '${BIZ}', 'hzl', '${ANA.id}', '${kind === 'order' ? 'falta' : 'cobro'}', '${kind === 'order' ? 'reponer' : 'devolver'}', 'Me cobraron cinco de más por el corte.', 500, 'escalated', now(), 'user', now() - interval '2 days') returning id`);
      return { num, op, pi, pid, h, q: uno(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', '${h}', '${BIZ}', 'hzl') returning id`) };
    };
    const real = (x) => Number(sql(`select refunded_cents from sim_intents where id = '${x.pi}'`)), est = (x) => sql(`select h.status || '|' || h.amount_cents || '|' || (h.widened_at is not null) || '|' || h.refunded_cents || '|' || q.status from help_requests h join queue_items q on q.id = ${x.q} where h.id = ${x.h}`);
    const amplia = (x) => AY.pedirAyudaCita(ANA.id, x.num, { reason: 'otro', wants: 'dev', body: 'Revisé otra vez y me cobraron veinte de más.', amount: '20' });
    const mira = async (x) => (await COL.caso(staff, x.q)).ayuda.visto, decide = (x, v, m = '5.00', A = ACO) => A.decidirSop(x.q, 'Tienes razón: te lo devolvemos.', m, id(), null, null, v);

    console.log('1 · La amplía con el caso abierto delante');
    let x = nace(), v = await mira(x), w = await amplia(x), r = await decide(x, v);
    ok(w.ok && !r.ok && CAMBIO.test(r.mensaje) && real(x) === 0 && est(x) === 'escalated|2000|true|0|open', `no sale dinero ni se cierra: «${r.mensaje}»`, [w, r, est(x)]);
    r = await decide(x, v, null); ok(!r.ok && CAMBIO.test(r.mensaje) && est(x) === 'escalated|2000|true|0|open', 'tampoco con un mensaje sin dinero', r);
    lang = 'en'; r = await decide(x, v); lang = 'es'; ok(!r.ok && /changed while you were looking/.test(r.mensaje), `en inglés: “${r.mensaje}”`);
    r = await decide(x, await mira(x), '20.00'); ok(r.ok && real(x) === 2000 && est(x) === 'resolved|2000|true|2000|decided', 'mirada otra vez, se decide lo nuevo', [r, est(x)]);
    console.log('2 · Sin decir qué se miró');
    x = nace(); for (const y of [undefined, null, '', '0', { a: 1 }]) { r = await decide(x, y); ok(!r.ok && CAMBIO.test(r.mensaje) && real(x) === 0, `con ${JSON.stringify(y) ?? 'nada'}: no`, r); }
    v = await mira(x); const dos = await Promise.all([decide(x, v), decide(x, v)]); ok(dos.filter((y) => y.ok).length === 1 && real(x) === 500 && est(x) === 'resolved|500|false|500|decided', 'dos toques a la vez: una devolución', [dos, est(x)]);

    console.log('3 · La amplía mientras el dinero sale');
    x = nace(); let w3 = null; const LENTA = app('app/admin/acciones-colas', { ...ST, 'apps/web/lib/cobros.ts': { ...CO, ejecutarDevolucionPago: async (...a) => { const z = await CO.ejecutarDevolucionPago(...a); w3 ??= await amplia(x); return z; } } });
    r = await decide(x, await mira(x), '5.00', LENTA); ok(w3?.ok && !r.ok && AMPLIO.test(r.mensaje) && real(x) === 500 && est(x) === 'escalated|2000|true|0|open', `sale lo decidido, una vez, y lo nuevo sigue abierto: «${r.mensaje}»`, [w3, r, est(x)]);
    r = await decide(x, await mira(x), '20.00'); ok(!r.ok && /ya hay una devolución de \$5\.00/.test(r.mensaje) && real(x) === 500, `con otro monto dice lo que ya salió: «${r.mensaje}»`, r);
    r = await decide(x, await mira(x), null); ok(r.ok && real(x) === 500 && est(x) === 'resolved|2000|true|500|decided', 'al resolver lo nuevo, el caso suma lo que salió, una vez', [r, est(x)]);

    console.log('4 · A la vez');
    const malas = []; let ganaE = 0, ganaP = 0;
    for (let i = 0; i < 24; i++) { x = nace(); v = await mira(x); const F = [() => new Promise((z) => setTimeout(z, i * 6)).then(() => amplia(x)), () => decide(x, v)]; if (i % 2) F.reverse();
      const R = await Promise.all(F.map((f) => f().catch((e) => ({ error: `${e.code} ${e.message}` })))), [p, e] = i % 2 ? R.reverse() : R, [st, , amp, dev, cola] = est(x).split('|');
      if (e.ok) ganaE++; else ganaP++;
      if (p.error || e.error || (e.ok ? !(real(x) === 500 && dev === '500' && cola === 'decided') : !(cola === 'open' && st !== 'resolved' && (CAMBIO.test(e.mensaje) ? real(x) === 0 : AMPLIO.test(e.mensaje) && real(x) === 500))) || (amp === 'true' && st === 'resolved')) malas.push([p, e, est(x), real(x)]); }
    ok(ganaP > 0 && ganaE > 0, `ganan las dos alguna vez (equipo ${ganaE}, persona ${ganaP}): la carrera es de verdad`);
    ok(!malas.length, `24 veces: nunca se resuelve lo que nadie miró, y ninguna se traba (ganó el equipo ${ganaE}, la persona ${ganaP})`, malas.slice(0, 2));
    // Quien termina una devolución toma la solicitud primero y después el cobro: aquí no se espera por ella con el cobro en la mano.
    { x = nace(); v = await mira(x); const { db } = app('lib/db'), c = await db().connect(); let p = null;
      try { await c.query('begin'); await c.query('select 1 from help_requests where id = $1::bigint for update', [x.h]); p = decide(x, v); await new Promise((z) => setTimeout(z, 250)); await c.query('select 1 from payments where id = $1::bigint for update', [x.pid]); await c.query('commit'); } finally { await c.query('rollback').catch(() => undefined); c.release(); }
      r = await p; ok(r.ok && real(x) === 500, 'con otra que toma la solicitud y luego el cobro: ninguna se traba y se decide', r); }

    console.log('5 · Reponer');
    x = nace('order'); v = await mira(x); sql(`update help_requests set reason = 'nollego', items = '[]'::jsonb, updated_at = clock_timestamp() where id = ${x.h}`);
    r = await ACO.reponerSop(x.q, 'Te reponemos lo que faltó.', v); const cuantos = () => sql(`select count(*) from operations where business_id = '${BIZ}' and kind = 'order' and total_cents = 0`); ok(!r.ok && CAMBIO.test(r.mensaje) && cuantos() === '0' && est(x).startsWith('escalated'), `lo que se repone cambió: no nace el pedido de $0 («${r.mensaje}»)`, r);
    r = await ACO.reponerSop(x.q, 'Te reponemos lo que faltó.'); ok(!r.ok && CAMBIO.test(r.mensaje) && cuantos() === '0', 'sin decir qué se miró, tampoco', r);

    console.log('5b · Lo escrito a mano');
    { const EM = app('lib/escrito-a-mano'), { tx } = app('lib/db'), PRO = sql(`select id from businesses where category_id = 'NEG-PRO' and status = 'active' order by id desc limit 1`), subs = sql(`select subcategory_ids::text from businesses where id = '${PRO}'`), I = [];
      sql(`update businesses set subcategory_ids = array['NEG-PRO-03'] where id = '${PRO}'`);
      try {
        const escribe = async (i, d) => tx(async (c) => { await c.query(`update items set descr = jsonb_build_object('es', $2::text, 'en', $2::text), updated_at = now() where id = $1::bigint`, [i, d]); await EM.revisarEscritos(c, PRO, [i]); });
        const nuevo = async () => { const i = uno(`insert into items (business_id, module, name, descr, price_cents, sort) values ('${PRO}', 'svc', '{"es":"Fianza estatal","en":"Fianza estatal"}', '{"es":"Papel para tu taller.","en":""}', 1000, 99) returning id`); I.push(i); await tx((c) => EM.revisarEscritos(c, PRO, [i])); return { i, q: sql(`select id from queue_items where queue = 'mano' and subject_id = '${i}' and status = 'open'`) }; };
        const st = (m) => sql(`select i.status || '|' || q.status from items i join queue_items q on q.id = ${m.q} where i.id = ${m.i}`), ve = async (m) => (await COL.caso(staff, m.q)).mano.visto;
        const m = await nuevo(), v0 = await ve(m); await escribe(m.i, 'Te sacamos de la cárcel hoy mismo.');
        r = await ACO.decidirMano(m.q, true, 'Es otra cosa.', v0); ok(!r.ok && /cambió esto mientras lo mirabas/.test(r.mensaje) && st(m) === 'hidden|open', `cambió la descripción: no sale («${r.mensaje}»)`, [r, st(m)]);
        lang = 'en'; r = await ACO.decidirMano(m.q, true, 'Es otra cosa.', v0); lang = 'es'; ok(!r.ok && /changed this while/.test(r.mensaje), 'en inglés también', r);
        r = await ACO.decidirMano(m.q, true, 'Es otra cosa.'); ok(!r.ok && st(m) === 'hidden|open', 'sin decir qué se miró, tampoco', r);
        const e2 = [], una = async () => { const y = await nuevo(), v1 = await ve(y); const [p] = await Promise.all([ACO.decidirMano(y.q, false, 'No se puede ofrecer.', v1), escribe(y.i, 'Otra descripción.')]); if (p.ok ? !st(y).endsWith('|decided') : !st(y).endsWith('|open')) e2.push([p, st(y)]); };
        for (let k = 0; k < 8; k++) await una(); ok(!e2.length, 'a la vez, ocho veces: o se decidió antes de que cambiara, o no se decidió', e2[0]);
        r = await ACO.decidirMano(m.q, true, 'Es otra cosa.', await ve(m)); ok(r.ok && st(m) === 'live|decided', 'mirado otra vez, sale', [r, st(m)]);
      } finally { sql(`update businesses set subcategory_ids = '${subs}' where id = '${PRO}'`); for (const i of I) { sql(`update items set removed_at = now(), status = 'hidden' where id = ${i}`); sql(`update item_text_reviews set estado = 'cambiada', closed_at = coalesce(closed_at, now()) where item_id = ${i}`); sql(`update queue_items set status = 'decided', decided_at = now() where queue = 'mano' and subject_id = '${i}' and status = 'open'`); } } }

    console.log('6 · La pantalla');
    nav = await chromium.launch();
    for (const [quien, op] of [['telefono', { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['computadora', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]]) {
      const p = await (await nav.newContext(op)).newPage(); p.setDefaultTimeout(15000); await p.goto(`${ENT.B}/entrar`);
      const api = (u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
      sql(`delete from otp_codes where phone = '+1${EQ.tel}'`); const c = await api('/api/cuenta/codigo', { telefono: EQ.tel }); await api('/api/cuenta/verificar', { telefono: EQ.tel, codigo: c.codigoPrueba });
      x = nace(); await p.goto(`${ENT.B}/admin/colas?cola=sop&caso=${x.q}`); await p.getByRole('button', { name: 'Resolver y devolver' }).click(); await p.getByText('Revisamos la cita y tus fotos: tienes razón. Te devolvemos lo cobrado de más.', { exact: true }).first().click();
      w = await amplia(x); await p.getByRole('button', { name: 'Resolver y devolver', exact: true }).last().click();
      const vio = await p.getByText(CAMBIO).first().waitFor().then(() => true, () => false); await p.screenshot({ path: `${CAP}/colas-visto-${quien}.png` });
      ok(w.ok && vio && real(x) === 0 && est(x) === 'escalated|2000|true|0|open', `${quien}: la pantalla lo dice y no sale dinero`, [w, vio, est(x)]);
      await p.getByRole('button', { name: /^(Volver|Atrás|Cancelar)/ }).last().click(); await p.getByText('Revisé otra vez y me cobraron veinte de más.').first().waitFor(); ok(true, `${quien}: al volver, sin recargar, sale lo nuevo`); await p.getByRole('button', { name: 'Resolver y devolver' }).click(); await p.getByText('Revisamos la cita y tus fotos: tienes razón. Te devolvemos lo cobrado de más.', { exact: true }).first().click(); await p.getByLabel('MONTO EN DÓLARES').fill('20');
      await p.getByRole('button', { name: 'Resolver y devolver', exact: true }).last().click(); await p.getByText(/Resuelta y devueltos \$20\.00/).first().waitFor().catch(() => undefined); ok(real(x) === 2000 && est(x) === 'resolved|2000|true|2000|decided', `${quien}: abierta otra vez, se decide lo nuevo`, est(x)); await p.context().close(); }
  } finally {
    await nav?.close(); sql(antes ? `update platform_config set value = '${antes}'::jsonb where key = 'ayuda_tope_dia'` : `delete from platform_config where key = 'ayuda_tope_dia'`); sql(`update staff_members set status = 'removed' where user_id = '${EQ.id}'`);
  }
  console.log(`\ncolas-visto: ${n - mal}/${n}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
