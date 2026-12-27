// Seguridad · S-28 · Las rutas en vivo que comparten una conexión con la base: cada quien se comprueba con su propia sesión. Dos personas del mismo negocio miran la misma
// entrega (/api/ruta/vivo?negocio=); a una se le quita el permiso: a ella se le corta y a la otra no. Se prueba con las dos que pueden abrir primero.
// Datos propios (vale dos veces seguidas); el interruptor queda como estaba. Guardián: enVivoCadaQuien. Uso: node pruebas/e2e/s28-rutas-en-vivo.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, RUN = crypto.randomBytes(4).toString('hex'), N = `s28-${RUN}`;
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); n++; console.log('  ✓', m); };
const espera = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 50)); } return !!(await f()); };
const db = cargarApp('apps/web/lib/db.ts').db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const usuario = async (tel, nombre) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'S28', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, nombre])).id;
async function entrar(tel) {
  const dev = `tl_dev=${crypto.randomUUID()}`; // el código solo vale en el aparato que lo pidió (S-94)
  const pide = (u, b) => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie: dev, origin: B, host: new URL(B).host }, body: JSON.stringify(b) });
  await db.query('delete from otp_codes where phone = $1', [`+1${tel}`]);
  const a = await (await pide('/api/cuenta/codigo', { telefono: tel })).json(), r = await pide('/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba });
  const c = r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
  if (!r.ok || !c) throw new Error('no entró ' + tel + ' ' + r.status);
  return c;
}
const abiertas = [];
async function mira(cookie, num) {
  const c = new AbortController(), r = await fetch(`${B}/api/ruta/vivo?negocio=${N}&pedido=${num}`, { headers: { cookie }, signal: c.signal });
  if (r.status !== 200) throw new Error('no se conectó: ' + r.status);
  const p = { ev: [], fin: false, cerrar: () => c.abort() }; abiertas.push(p);
  (async () => { let b = ''; const d = new TextDecoder();
    try { for await (const x of r.body) { b += d.decode(x, { stream: true }); let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = /^event: (\w+)/.exec(b.slice(0, i)); b = b.slice(i + 2); if (m) p.ev.push(m[1]); } } } catch { /* cortada */ }
    p.fin = true; })();
  if (!(await espera(() => p.ev.length > 0))) throw new Error('no llegó la primera posición');
  return p;
}
const ESCUCHA = `from pg_stat_activity where datname = current_database() and query ilike 'listen ruta%'`;

(async () => {
  const flag = await q1(`select enabled from feature_flags where key = 'app.ubicacion_vivo'`);
  try {
    await db.query(`update feature_flags set enabled = true where key = 'app.ubicacion_vivo'`);
    const T = { cli: telLibre(), due: telLibre(), emp: telLibre(), rep: telLibre() };
    const CLI = await usuario(T.cli, 'Zenobia'), DUE = await usuario(T.due, 'Dora'), EMP = await usuario(T.emp, 'Oscar'), REP = await usuario(T.rep, 'Ramon');
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id, geo, address, phone) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', $3, st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201', '+15705550199')`, [N, `Comida ${N}`, DUE]);
    await db.query(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status) values ($1, $2, 'owner', 'Dora', '{all}', 'active'), ($1, $3, 'staff', 'Oscar', '{ord}', 'active')`, [N, DUE, EMP]);
    const DR = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) values ($1, $2, 'Ramon', $3, 'moto', 'active', true, now(), now()) returning id::text`, [N, REP, `+1${T.rep}`])).id;
    const NUM = `${7}${String(parseInt(RUN, 16)).padStart(10, '0').slice(-8)}`;
    const OP = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, driver_id, details, subtotal_cents, total_cents, pay_mode, client_key, is_test) values ($1, 'order', 'hzl', $2, $3, 'confirmed', 'preparing', 'delivery', $4::bigint, '{}', 1000, 1000, 'entrega', gen_random_uuid(), true) returning id::text`, [NUM, N, CLI, DR])).id;
    await db.query(`insert into delivery_tracks (operation_id, city_id, business_id, rider_user_id, driver_id, started_step, is_test) values ($1::bigint, 'hzl', $2, $3::uuid, $4::bigint, 'empezar', true)`, [OP, N, REP, DR]);
    const avisa = () => db.query(`select pg_notify('ruta', $1)`, [OP]);
    const G = { Dora: await entrar(T.due), Oscar: await entrar(T.emp) };
    for (const [primera, segunda] of [['Dora', 'Oscar'], ['Oscar', 'Dora']]) {
      await db.query(`update business_members set panel_access = '{ord}', status = 'active' where business_id = $1 and user_id = $2::uuid`, [N, EMP]);
      // La conexión con la base la abre la primera que mira: se cierra la que hubiera.
      if (!(await espera(async () => (await db.query(`select pg_terminate_backend(pid) ${ESCUCHA}`)).rowCount === 0, 5000))) throw new Error('la escucha anterior no se cerró');
      const P = {}; P[primera] = await mira(G[primera], NUM);
      if (!(await espera(async () => (await db.query(`select 1 ${ESCUCHA}`)).rowCount > 0))) throw new Error('nadie escucha la ruta');
      P[segunda] = await mira(G[segunda], NUM);
      const d0 = P.Dora.ev.length, o0 = P.Oscar.ev.length; await avisa();
      ok(await espera(() => P.Dora.ev.length > d0 && P.Oscar.ev.length > o0) && !P.Dora.fin && !P.Oscar.fin, `abre primero ${primera}: con acceso las dos personas, a las dos les llega la posición`);
      await db.query(`update business_members set panel_access = '{msg}' where business_id = $1 and user_id = $2::uuid`, [N, EMP]);
      const d1 = P.Dora.ev.length, o1 = P.Oscar.ev.length; await avisa();
      ok(await espera(() => P.Oscar.fin) && P.Oscar.ev.slice(o1).join() === 'fin', `abre primero ${primera}: a Oscar le quitaron «Hoy y pedidos» y se le corta, sin otra posición`, P.Oscar.ev.slice(o1));
      ok(await espera(() => P.Dora.ev.length > d1) && !P.Dora.fin && !P.Dora.ev.includes('fin'), `abre primero ${primera}: a Dora, con su acceso, le sigue llegando`, P.Dora.ev.slice(d1));
      P.Dora.cerrar(); P.Oscar.cerrar(); if (!(await espera(() => P.Dora.fin && P.Oscar.fin))) throw new Error('no se cerraron las dos pantallas');
    }
    console.log(`✓ s28-rutas-en-vivo: ${n} comprobaciones`);
  } finally {
    for (const p of abiertas) p.cerrar();
    await db.query(`update feature_flags set enabled = $1 where key = 'app.ubicacion_vivo'`, [flag?.enabled ?? false]).catch(() => undefined);
    await db.end().catch(() => undefined);
  }
})().then(() => process.exit(0), (e) => { console.error('✗', e.message); process.exit(1); });
