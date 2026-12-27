// 30 nov (LAUNCH «Consultas que ninguna prueba ejecuta», 2.ª tanda, Sonnet) · Lo común de las pruebas sqlsq2-…: las ACCIONES reales (pruebas/lib/panel-acciones.cjs:
// sesión real en `sessions`, entrar() → mismoOrigen() → accesoPanel()/yo() de verdad, solo los dobles que deja el guardián consultasSinComprobar) y los módulos
// REALES de lib cargados por pruebas/lib/ts-servidor.cjs contra la base de pruebas; personas, negocios y equipo con el prefijo `sq2-` (corren dos veces seguidas),
// y las comprobaciones (ok / igual / noOk). Teléfonos SOLO por telefono-libre.cjs.
const crypto = require('crypto');
const ENT = require('./entorno.cjs');
const { panelAcciones } = require('./panel-acciones.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

function arnes() {
  const P = panelAcciones(), q1 = P.q1, db = P.db;
  let fallas = 0, checks = 0; const caidas = [];
  const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; caidas.push(m); console.log(`  ✗ ${m}`); } };
  const igual = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); ok(s, `${m}${s ? '' : ` (salió ${JSON.stringify(a)}, debía ser ${JSON.stringify(b)})`}`); };
  // Un rechazo de una acción del panel: { ok: false, mensaje: { es, en } } (ES y EN).
  const noOk = (r, m) => ok(r && r.ok === false && r.mensaje && r.mensaje.es && r.mensaje.en, m);
  // Un rechazo de una función de lib o de una acción pública: { ok: false, msg: { es, en } }.
  const noMsg = (r, m) => ok(r && r.ok === false && r.msg && r.msg.es && r.msg.en, m);
  // El rechazo POR ACCESO (accesoPanel): el texto exacto de SIN_ACCESO, ES y EN (no un rechazo cualquiera de la lib).
  const sinAcceso = (r, m) => ok(r && r.ok === false && r.mensaje && r.mensaje.es === 'No tienes acceso a esta parte del panel.' && r.mensaje.en === 'You don’t have access to this part of the dashboard.', m);
  const n1 = async (s, v = []) => Number((await q1(s, v)).n);
  const filas = async (s, v = []) => (await db.query(s, v)).rows;
  const hex = (n = 5) => crypto.randomBytes(n).toString('hex');
  const tel = () => require('./telefono-libre.cjs').telNuevo(q1);
  const persona = async (nombre) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Sq2') returning id::text`, [await tel(), nombre])).id;
  const negocio = async (cat, dueno, nombre, plan = null) => {
    const id = require('./sin-azar.cjs').numeroLibre(() => `sq2-${hex()}`);
    await q1(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', $2, $3, 'active') returning id`, [id, cat, nombre || `Prueba sq2 ${id}`]);
    const miembro = (await q1(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'owner', 'Dueña sq2', 'active') returning id::text`, [id, dueno])).id;
    if (plan) await q1(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = excluded.plan returning 1`, [id, plan]);
    return { id, miembro };
  };
  // Un evento en vivo del negocio que empezó hace dos horas (la ventana de la puerta está abierta; dura 12 h como máximo) y su primera fecha. `quien` = una persona (aprueba y crea).
  const evento = async (b, quien, nombre) => {
    const ini = (await q1(`select greatest(0, (extract(hour from now() at time zone 'America/New_York') * 60 + extract(minute from now() at time zone 'America/New_York'))::int - 120) as m`)).m;
    const e = (await q1(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, tickets_cfg, tables_cfg, rsvp_capacity, party_max, kind, span_days, day_cap)
      values ('', 'hzl', $1, 'noche', $2::jsonb, (now() at time zone 'America/New_York')::date, $4::int, least(1439, $4::int + 720), 'free', 'live', now(), now(), $3, 0, $3, 0, '[]'::jsonb, '[]'::jsonb, 0, 1, 'single', 1, 0) returning id::text`,
      [b, JSON.stringify({ es: `${nombre} [sq2 ${hex(3)}]`, en: `${nombre} EN` }), quien, ini])).id;
    await q1(`select evt_sincronizar_fechas($1::bigint) as x`, [e]);
    return { id: e, fecha: (await q1(`select id::text from event_dates where event_id = $1::bigint order by starts_at limit 1`, [e])).id };
  };
  const fin = async () => {
    try { await P.cerrarSesiones(); } catch { /* ya cerradas */ }
    await db.end().catch(() => undefined);
    if (caidas.length) console.log(`\nLo que falló, otra vez (la cola del CI solo enseña el final):\n${caidas.map((m) => `  ✗ ${m}`).join('\n')}`);
    console.log(`\n${checks} comprobaciones, ${fallas} fallas`);
    process.exit(fallas ? 1 : 0);
  };
  const cae = (e) => { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); };
  return { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1, filas, hex, tel, persona, negocio, evento, fin, cae, get fallas() { return fallas; } };
}
module.exports = { arnes };
