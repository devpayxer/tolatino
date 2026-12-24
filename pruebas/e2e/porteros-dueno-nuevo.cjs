// 24 dic (KG · 1248, docs/diseno/plan/carril-equipo.md) · Los porteros cuando el negocio cambia de dueño. Las acciones reales del panel y de la puerta, con sesiones reales:
//   se cierran en ese momento, salvo el evento en curso o el que empieza en las 12 horas siguientes (uno de varios días es uno solo), hasta que termina; la invitación sin aceptar muere;
//   quien salió ya no invita a nadie, ni a la vez; el dueño nuevo los ve, le da lo mismo a quien quiera o lo quita en el acto; y a cada portero se le dice una vez.
// Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/porteros-dueno-nuevo.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const crudo = async (fn) => { const k = await P.db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
(async () => {
  let N, br;
  try {
    const u = {}; for (const k of ['ana', 'beto', 'toda', 'lejos', 'tarde']) u[k] = await P.persona(k);
    await q1(`update users set phone_verified_at = coalesce(phone_verified_at, now()) where id = $1 returning id`, [u.beto]);
    N = (await P.negocio('NEG-NOCHE', u.ana, 'Sala Prueba Porteros')).id;
    await q1(`update businesses set owner_user_id = $2, modules_on = case when 'eventos' = any(modules_on) then modules_on else array_append(modules_on, 'eventos') end where id = $1 returning id`, [N, u.ana]);
    await P.db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [N]);
    // [empieza, termina] en horas desde ahora; las puertas ya abiertas, para que la ventana de la puerta no decida por la regla.
    const evento = (t, kind, dias) => crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days) values ($1, 'hzl', $2, 'noche', jsonb_build_object('es', $3::text, 'en', $3::text), (now() at time zone 'America/New_York')::date, 1200, 1320, 'rsvp', 'live', now(), $4, $5) returning id::text`, [`pd-${crypto.randomBytes(5).toString('hex')}`, N, t, kind, kind === 'span' ? 3 : 1])).rows[0].id, f = [];
      for (const [i, [a, z]] of dias.entries()) f.push((await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() + make_interval(mins => $2), now() + make_interval(mins => $3), least(now(), now() + make_interval(mins => $2)), ((now() + make_interval(mins => $2)) at time zone 'America/New_York')::date, $4) returning id::text`, [e, a * 60, z * 60, i])).rows[0].id);
      return { e, f };
    });
    const curso = await evento('En curso', 'single', [[-1, 3]]), pronto = await evento('En once horas', 'single', [[11, 14]]), lejos = await evento('En trece horas', 'single', [[13, 16]]), dias = await evento('Tres días', 'span', [[-20, -14], [28, 34]]), paso = await evento('Ya terminó', 'single', [[-5, -0.5]]);
    const PT = P.accion('app/panel/acciones-puerta'), PE = P.accion('lib/puerta-equipo'), PU = P.accion('lib/puerta'), tel = async (k) => (await q1(`select phone from users where id = $1`, [u[k]])).phone;
    const invitar = async (quien, k, ev = null) => { await P.sesion(u[quien]); return PT.evtPorteroInvitar(N, k, await tel(k), ev); };
    const portero = async (k, ev) => { const r = await invitar('ana', k, ev); if (!r.ok) throw new Error(JSON.stringify(r)); const a = await PE.aceptarPortero(u[k], await tel(k), r.codigo); if (!a.ok) throw new Error(JSON.stringify(a)); return (await q1(`select id::text from door_staff where business_id = $1 and user_id = $2 and status = 'active'`, [N, u[k]])).id; };
    const toda = await portero('toda', null), soloLejos = await portero('lejos', lejos.e), inv = await invitar('ana', 'tarde');
    ok(inv.ok, 'Ana tiene dos porteros y una invitación sin aceptar', inv);
    const puede = async (f, k, s) => (await q1(`select puerta_puede($1::bigint, $2, $3::bigint) as ok`, [f, u[k], s])).ok, abre = async (f, k, s) => PU.abrirPuerta(u[k], f, 'Principal', s, null);
    const vive = async (s) => (await q1(`select puerta_acceso($1::bigint, user_id) as ok from door_sessions where id = $1::bigint`, [s])).ok, ses = async (s) => q1(`select ended_at is not null as fin, ended_by from door_sessions where id = $1::bigint`, [s]);
    ok((await puede(curso.f[0], 'toda', toda)) && (await puede(lejos.f[0], 'toda', toda)) && (await puede(paso.f[0], 'toda', toda)) && (await puede(lejos.f[0], 'lejos', soloLejos)), 'antes del cambio, cada quien abre lo suyo');
    const s1 = await abre(curso.f[0], 'toda', toda), s2 = await abre(lejos.f[0], 'lejos', soloLejos), s3 = await abre(paso.f[0], 'toda', toda);
    ok(s1.ok && s2.ok && s3.ok, 'y tienen la puerta abierta', [s1, s2, s3]);

    // Quien tiene el candado del equipo todavía escribe filas de este negocio mientras el cambio de dueño espera: ninguno de los dos se cae
    const NC = P.accion('lib/negocio-cambios'), k1 = await P.db.connect(), k2 = await P.db.connect(); let choque = null;
    try { await k1.query('begin'); await k2.query('begin'); await k1.query(`select pg_advisory_xact_lock(hashtextextended('equipo:' || $1, 0))`, [N]);
      const t = NC.aplicarTransferencia(k2, { id: N, a: u.beto }).catch((e) => { choque = e.message; }); await new Promise((r) => setTimeout(r, 500));
      await k1.query(`select 1 from businesses where id = $1 for key share`, [N]).catch((e) => { choque = e.message; }); await k1.query('rollback'); await t; } finally { await k1.query('rollback'); await k2.query('rollback'); k1.release(); k2.release(); }
    ok(!choque, 'el cambio de dueño y quien tiene el candado del equipo no se traban', choque);

    // Cambia el dueño; Ana invita en ese mismo instante
    const t1 = await P.db.connect(); let aLaVez;
    try { await t1.query('begin'); const t = await NC.aplicarTransferencia(t1, { id: N, a: u.beto }); if (!t.ok) throw new Error(t.msg);
      await P.sesion(u.ana); aLaVez = PT.evtPorteroInvitar(N, 'Colado', '5705550987', null); await new Promise((r) => setTimeout(r, 400)); await t1.query('commit'); } catch (e) { await t1.query('rollback'); throw e; } finally { t1.release(); }
    aLaVez = await aLaVez; ok(!aLaVez.ok && !(await q1(`select 1 as x from door_staff where business_id = $1 and display_name = 'Colado'`, [N])), 'quien pierde el negocio no alcanza a dejar un portero', aLaVez);
    ok((await q1(`select status from door_staff where business_id = $1 and phone_hash = (select phone_hash from door_staff where business_id = $1 and display_name = 'tarde')`, [N])).status === 'removed' && !(await PE.aceptarPortero(u.tarde, await tel('tarde'), inv.codigo)).ok, 'la invitación sin aceptar muere y su código ya no sirve');
    ok((await vive(s1.sesion)) && (await puede(curso.f[0], 'toda', toda)) && (await puede(pronto.f[0], 'toda', toda)), 'siguen el evento en curso y el que empieza en once horas');
    ok(!(await puede(lejos.f[0], 'toda', toda)) && !(await puede(paso.f[0], 'toda', toda)) && !(await abre(lejos.f[0], 'toda', toda)).ok, 'no el de trece horas ni el que ya terminó');
    ok((await ses(s2.sesion)).ended_by === 'removed' && (await ses(s3.sesion)).ended_by === 'system' && !(await puede(lejos.f[0], 'lejos', soloLejos)), 'esas puertas se cierran en el acto', await ses(s2.sesion));
    ok((await q1(`select (puerta_sesion_cola($1::bigint, $2)).id::text as id`, [s3.sesion, u.toda])).id === s3.sesion && !(await q1(`select puerta_sesion_cola($1::bigint, $2)`, [s2.sesion, u.lejos]).then(() => true, () => false)), 'lo escaneado sin señal en el evento que ya había terminado todavía sube; lo de una puerta cerrada, no');
    const suyo = await evento('Creado después', 'single', [[2, 5]]); ok(!(await puede(suyo.f[0], 'toda', toda)), 'un evento que crea el dueño nuevo no entra en la excepción');
    const hasta = async (f) => (await q1(`select portero_hasta(owner_change_at, $2::bigint) as h, (select max(ends_at) from event_dates where event_id = $3::bigint) as fin from door_staff where id = $1::bigint`, [toda, f, dias.e]));
    const h2 = await hasta(dias.f[1]); ok(h2.h && +h2.h === +h2.fin, 'un evento de varios días ya empezado se termina entero', h2);
    const mp = await PU.misPuertas(u.toda), t0 = mp.puertas.map((x) => x.titulo.es);
    ok(t0.includes('En curso') && t0.includes('En once horas') && !t0.includes('En trece horas') && mp.equipos[0].cambio && (await PU.misPuertas(u.lejos)).puertas.length === 0, 'su app enseña solo lo que le queda, y por qué', t0);

    // Los avisos, una vez
    const DN = P.accion('lib/equipo-cambio-dueno'); await DN.avisarCambioDeDueno(); await DN.avisarCambioDeDueno();
    const avisos = async (k) => (await P.db.query(`select tpl from notifications where user_id = $1 and tpl like 'puerta_d%' order by id`, [u[k]])).rows.map((x) => x.tpl).join();
    ok((await avisos('toda')) === 'puerta_dueno_nuevo_hoy' && (await avisos('lejos')) === 'puerta_dueno_nuevo', 'a cada portero se le dice una vez qué le toca', [await avisos('toda'), await avisos('lejos')]);

    // Lo que ve el dueño nuevo
    const L = await PE.porterosDe(N); ok(L.length === 2 && L.find((x) => x.id === toda).cambio === 'hoy' && L.find((x) => x.id === soloLejos).cambio === 'cerrado', 'Beto ve a los dos: uno termina hoy, el otro está cerrado', L);
    br = await chromium.launch(); const errores = [];
    for (const [k, vp] of [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
      const cx = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: await P.sesion(u.beto), url: B }]);
      const p = await cx.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160)));
      await p.goto(`${B}/panel/${N}/eventos?det=evt:${lejos.e}`); await p.getByText('Cambió el dueño: 2 porteros del anterior esperan por ti', { exact: false }).first().waitFor({ timeout: 20000 }).catch(async (e) => { throw new Error(`la nota no sale (${k}); la página dice: ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700)}`); });
      ok((await vis(p.getByText('Termina el evento que ya le tocaba y se cierra', { exact: false }))) && (await vis(p.getByText('No escanea hasta que tú digas', { exact: false }))) && (await vis(p.getByRole('button', { name: 'Darle lo mismo' }))), `el panel lo dice y le deja decidir (${k})`);
      if (CAP) { await (await vis(p.getByText('Cambió el dueño: 2 porteros', { exact: false }))).scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `porteros-panel-${k}.png`), fullPage: true }); }
      const cq = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cq.addCookies([{ name: 'tl_s', value: await P.sesion(u.toda), url: B }]); const pq = await cq.newPage();
      await pq.goto(`${B}/puerta`); await pq.getByText('Cambió de dueño: el nuevo decide si sigues', { exact: false }).first().waitFor({ timeout: 20000 }); ok(true, `y el portero lo lee en su app (${k})`);
      if (CAP) await pq.screenshot({ path: path.join(CAP, `porteros-app-${k}.png`), fullPage: true });
    }
    ok(!errores.length, 'sin errores en la pantalla', errores);

    // Decide el dueño nuevo; el de antes, no
    await P.sesion(u.ana); let r = await PT.evtPorteroDevolver(N, soloLejos); ok(!r.ok, 'la dueña de antes no devuelve nada', r);
    await P.sesion(u.beto); r = await PT.evtPorteroAsignar(N, soloLejos, curso.e); ok(!r.ok && /lo mismo/.test(r.mensaje.es), 'un portero cerrado no se suma a otro evento: primero se decide', r);
    r = await PT.evtPorteroDevolver(N, soloLejos); const d = await q1(`select scope, event_ids::text[] as ids, owner_change_at as c from door_staff where id = $1::bigint`, [soloLejos]);
    ok(r.ok && d.scope === 'events' && d.ids.join() === lejos.e && !d.c && (await puede(lejos.f[0], 'lejos', soloLejos)) && !(await puede(curso.f[0], 'lejos', soloLejos)), '«Darle lo mismo»: vuelve a su evento, y solo a ese', [r, d]);
    ok(/puerta_devuelta/.test(await avisos('lejos')) && !(await PT.evtPorteroDevolver(N, soloLejos)).ok, 'se entera, y no se devuelve dos veces', await avisos('lejos'));
    ok(!!(await q1(`select 1 as x from audit_entries where target_id = $1 and action = 'puerta.devolver' and actor_id = $2::text`, [N, u.beto])) && (await q1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'puerta.cerrar'`, [N])).n === 2, 'queda en la auditoría');

    // Termina el evento: ya no escanea, pero sube lo que tenía sin señal
    await crudo(async (k) => { await k.query(`update door_staff set owner_change_at = owner_change_at - interval '30 minutes' where id = $1::bigint`, [toda]); await k.query(`update events set created_at = created_at - interval '1 hour' where id = any($1::bigint[])`, [[curso.e, pronto.e]]); /* los dos eventos son de antes del cambio, como el reloj que se mueve */ await k.query(`update event_dates set ends_at = now() - interval '1 minute' where id = $1::bigint`, [curso.f[0]]); });
    ok(!(await vive(s1.sesion)) && !(await puede(curso.f[0], 'toda', toda)), 'al terminar el evento se cierra solo');
    ok((await q1(`select (puerta_sesion_cola($1::bigint, $2)).id::text as id`, [s1.sesion, u.toda])).id === s1.sesion, 'y lo que escaneó sin señal sí sube');
    const s4 = await abre(pronto.f[0], 'toda', toda); r = await PT.evtPorteroQuitar(N, toda, 'No lo conozco');
    ok(s4.ok && r.ok && (await ses(s4.sesion)).ended_by === 'removed' && !(await puede(pronto.f[0], 'toda', toda)), 'el dueño nuevo lo quita y su puerta se cierra en el momento', [s4, r]);

    // En Free, Eventos sale con candado, pero al portero que queda se le quita igual, desde la pantalla
    await P.db.query(`update business_stats_cache set plan = 'free' where business_id = $1`, [N]);
    for (const [k, vp] of [['telefono', { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }], ['escritorio', { viewport: { width: 1440, height: 900 } }]]) {
      const cx = await br.newContext({ ...vp, deviceScaleFactor: CAP ? 2 : 1 }); await cx.addCookies([{ name: 'tl_s', value: await P.sesion(u.beto), url: B }]); const p = await cx.newPage();
      await p.goto(`${B}/panel/${N}/eventos`); await p.getByText('PUEDES QUITARLOS SIEMPRE', { exact: false }).first().waitFor({ timeout: 20000 });
      ok((await vis(p.getByText('lejos', { exact: true }))) && !(await vis(p.getByRole('button', { name: 'Crear', exact: true }))), `en Free ve a su portero y Eventos sigue con candado (${k})`);
      if (CAP) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `porteros-free-${k}.png`), fullPage: true }); }
      if (k === 'escritorio') continue;
      await (await vis(p.getByRole('button', { name: 'Quitar', exact: true }))).click(); await (await vis(p.getByRole('textbox'))).fill('Ya no trabaja aquí');
      await (await vis(p.getByRole('button', { name: 'Quitar portero' }))).click(); await p.getByText('Quitado: su puerta se cerró al momento.', { exact: false }).first().waitFor({ timeout: 20000 });
      ok((await q1(`select status from door_staff where id = $1::bigint`, [soloLejos])).status === 'removed' && !(await puede(lejos.f[0], 'lejos', soloLejos)), 'y lo quita sin tener Pro');
      await crudo((k2) => k2.query(`update door_staff set status = 'active', removed_at = null, removed_by = null, removed_reason = null where id = $1::bigint`, [soloLejos])); // de vuelta, para mirarlo en computadora
    }
  } finally {
    await br?.close().catch(() => undefined);
    if (N) { await q1(`update businesses set status = 'closed' where id = $1 returning id`, [N]).catch(() => undefined); await crudo((k) => k.query(`update events set status = 'cancelled' where business_id = $1`, [N])).catch(() => undefined); }
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ porteros-dueno-nuevo: ${malas} fallas` : '✓ porteros-dueno-nuevo');
  process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
