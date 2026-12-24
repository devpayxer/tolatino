// 24 dic (S-90) · La puerta en vivo y la lista «Mis puertas» usan la misma regla de acceso que el resto del panel (equipo_hoy), y la conexión abierta la vuelve a mirar sola.
//   Conexiones reales (SSE) con sesiones reales. Datos propios (vale dos veces seguidas). Uso: node pruebas/e2e/puerta-en-vivo.cjs
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto');
const { panelAcciones } = require('../lib/panel-acciones.cjs');
const P = panelAcciones(), { q1 } = P, B = ENT.B;
let malas = 0;
const ok = (c, m, x) => { if (c) return console.log('  ✓', m); malas++; console.log('  ✗', m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); };
const crudo = async (fn) => { const k = await P.db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
(async () => {
  let N; const abiertas = [];
  try {
    const u = {}; for (const k of ['duena', 'evt', 'portero', 'nadie']) u[k] = await P.persona(k);
    N = (await P.negocio('NEG-NOCHE', u.duena, 'Sala Prueba En Vivo')).id;
    await q1(`update businesses set owner_user_id = $2, modules_on = case when 'eventos' = any(modules_on) then modules_on else array_append(modules_on, 'eventos') end where id = $1 returning id`, [N, u.duena]);
    await P.db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [N]);
    const m = await P.equipoCon(N, u.evt, ['evt'], 'Eva');
    const F = await crudo(async (k) => { const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at, kind, span_days) values ($1, 'hzl', $2, 'noche', '{"es": "Noche", "en": "Night"}', (now() at time zone 'America/New_York')::date, 1200, 1320, 'rsvp', 'live', now(), 'single', 1) returning id::text`, [`pv-${crypto.randomBytes(5).toString('hex')}`, N])).rows[0].id;
      return (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date, day_index) values ($1::bigint, 'hzl', now() - interval '1 hour', now() + interval '3 hours', now() - interval '1 hour', (now() at time zone 'America/New_York')::date, 0) returning id::text`, [e])).rows[0].id; });
    /* Una conexión: lo que fue llegando, y cuándo. */
    const conecta = async (k, q) => { const a = new AbortController(), r = await fetch(`${B}/api/puerta/vivo?${q}`, { headers: { cookie: `tl_s=${await P.sesion(u[k])}` }, signal: a.signal }), x = { st: r.status, ev: [], fin: false }; abiertas.push(a);
      if (r.status !== 200) return x; const l = r.body.getReader(), d = new TextDecoder(); void (async () => { try { for (;;) { const z = await l.read(); if (z.done) break; for (const e of d.decode(z.value).matchAll(/event: (\w+)/g)) x.ev.push(e[1]); } } catch { /* cortada */ } x.fin = true; })(); return x; };
    const hasta = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return Date.now() - t; await new Promise((z) => setTimeout(z, 100)); } return null; };
    const M = `negocio=${N}&fecha=${F}`, partes = (p) => q1(`update business_members set panel_access = $2::text[] where id = $1::uuid returning id`, [m, p]), fuera = (on) => q1(on ? `update business_members set panel_off_at = now(), panel_off_by = $2::uuid, panel_off_reason = 'Prueba' where id = $1::uuid returning id` : `update business_members set panel_off_at = null, panel_off_by = null, panel_off_reason = null where id = $1::uuid and $2::uuid is not null returning id`, [m, u.duena]);
    const PU = P.accion('lib/puerta'), ve = async (k) => (await PU.misPuertas(u[k])).puertas.some((x) => x.fecha === F);

    ok((await ve('duena')) && (await ve('evt')) && !(await ve('nadie')), 'la dueña y quien lleva Eventos ven la puerta; un extraño no');
    ok((await conecta('nadie', M)).st === 403, 'un extraño no se conecta');
    let c = await conecta('evt', M); ok(c.st === 200 && (await hasta(() => c.ev.includes('resumen'), 8000)) !== null, 'quien lleva Eventos se conecta y recibe el resumen', c);
    const d = await conecta('duena', M); await hasta(() => d.ev.includes('resumen'), 8000);
    await fuera(true); let t = await hasta(() => c.fin, 6000); ok(t !== null && c.ev.at(-1) === 'cerrada', 'To’Latino le quita el acceso: su conexión se cierra en el momento, sin que nadie escanee', [t, c]);
    ok(!(await ve('evt')) && (await conecta('evt', M)).st === 403, 'deja de ver la puerta y no se vuelve a conectar'); ok(!d.fin, 'la de la dueña sigue');
    await fuera(false); ok(await ve('evt'), 'al devolvérselo, la ve otra vez'); c = await conecta('evt', M); await hasta(() => c.ev.includes('resumen'), 8000);
    await partes(['msg']); t = await hasta(() => c.fin, 6000); ok(t !== null && c.ev.at(-1) === 'cerrada' && !(await ve('evt')), 'le quitan Eventos: igual', [t, c]);
    await partes(['evt']); c = await conecta('evt', M); await hasta(() => c.ev.includes('resumen'), 8000); await q1(`update business_members set status = 'removed' where id = $1::uuid returning id`, [m]); t = await hasta(() => c.fin, 6000); ok(t !== null, 'sale del equipo: igual', [t, c]);

    // La puerta abierta de un portero: se mira en cada latido aunque nadie escanee
    const PT = P.accion('app/panel/acciones-puerta'), PE = P.accion('lib/puerta-equipo'), tel = (await q1(`select phone from users where id = $1`, [u.portero])).phone; await P.sesion(u.duena);
    const i = await PT.evtPorteroInvitar(N, 'Pepe', tel, null); await PE.aceptarPortero(u.portero, tel, i.codigo); const st = (await q1(`select id::text from door_staff where business_id = $1 and user_id = $2 and status = 'active'`, [N, u.portero])).id;
    const s = await PU.abrirPuerta(u.portero, F, 'Principal', st, null); const p = await conecta('portero', `sesion=${s.sesion}`); ok(p.st === 200 && (await hasta(() => p.ev.includes('resumen'), 8000)) !== null, 'un portero con su puerta abierta recibe el resumen', [s, p]);
    await crudo((k) => k.query(`update door_staff set status = 'removed', removed_at = now(), invite_code = null where id = $1::bigint`, [st])); t = await hasta(() => p.fin, 25000); ok(t !== null && p.ev.at(-1) === 'cerrada', 'lo quitan y su conexión se cierra sola en menos de 25 segundos', [t, p]);
    ok(!d.fin, 'la de la dueña sigue abierta');
  } finally {
    for (const a of abiertas) a.abort();
    if (N) await q1(`update businesses set status = 'closed' where id = $1 returning id`, [N]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(malas ? `✗ puerta-en-vivo: ${malas} fallas` : '✓ puerta-en-vivo'); process.exit(malas ? 1 : 0);
})().catch((e) => { console.error('✗', e.stack || e); process.exit(1); });
