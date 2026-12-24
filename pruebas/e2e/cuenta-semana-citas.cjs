// 23 dic (revisión Hogar 2 · hogar-cliente-3, hogar-cliente-4 y hogar-negocio-1) · Mi cuenta cuenta las citas, y lo marcado en el alta queda guardado.
// Con la base y las funciones REALES (resumen de lib/mi-cuenta.ts y publicar de app/(app)/publica/acciones.ts), en una transacción que se deshace.
//   1. Una visita confirmada sale en Tu semana y en el contador; una con otra hora propuesta, en lo pendiente; una esperando respuesta y una terminada
//      sin reseña, también; el mes las cuenta. La de otra persona no sale.
//   2. «Mis cotizaciones»: el número es el mismo que las «con respuestas» de la lista.
//   3. El alta de Hogar con «Emergencias 24 horas» y 20 millas deja trade_settings.h24 en true y la zona guardada.
// Uso: node pruebas/e2e/cuenta-semana-citas.cjs (con la base de pruebas/servir/base.sh)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const q = (t, p) => C.query(t, p), v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: q }), tx: (f) => f(C) };
  const ACC = { qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C), ponerAcceso: async () => {} };
  const base = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ACC, 'apps/web/lib/avisos.ts': { avisar: async () => {}, avisarNegocio: async () => {} }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } };
  try {
    await C.query('begin');
    const [A, B, D] = (await q(`select id::text from users u where status = 'active' and purged_at is null and first_name is not null
      and not exists (select 1 from operations o where o.user_id = u.id) and not exists (select 1 from onboarding_drafts d where d.user_id = u.id)
      and not exists (select 1 from reviews r where r.user_id = u.id) and not exists (select 1 from businesses b where b.owner_user_id = u.id) order by created_at, u.id limit 3`)).rows.map((x) => x.id);
    ok(A && B && D, 'tres personas sin nada de antes');
    await q(`update users set home_city_id = 'hzl' where id = any($1::uuid[])`, [[A, B, D]]);
    const NEG = 'plomeria-rodriguez';
    let n = 0;
    const cita = async (u, dias, st) => (await v1(`insert into operations (number, client_key, is_test, duration_min, pay_mode, business_id, user_id, city_id, kind, status, scheduled_at, done_at, details, total_cents)
        values ('C-SEM' || $5, gen_random_uuid(), true, 60, 'local', $1, $2, 'hzl', 'appointment', $4, now() + make_interval(days => $3), case when $4 = 'done' then now() + make_interval(days => $3) end,
        '{"rubro":"hogar","svc":{"es":"Destape","en":"Drain"}}'::jsonb, 0) returning number`, [NEG, u, dias, st, ++n])).number;

    const MC = cargarApp('apps/web/lib/mi-cuenta.ts', base);
    const vacio = await MC.resumen(A);
    ok(!vacio.agenda.length && !vacio.pend.length && vacio.cnt.proximas === 0 && vacio.mes.reservas === 0, 'antes de las citas, la semana está libre');
    const conf = await cita(A, 2, 'confirmed'), alt = await cita(A, 3, 'change_proposed'), esp = await cita(A, 4, 'pending'), hecha = await cita(A, -1, 'done'), ajena = await cita(B, 2, 'confirmed');
    const r = await MC.resumen(A), hrefs = r.agenda.map((x) => x.href), de = (k) => r.pend.filter((x) => x.kind === k);
    const x = r.agenda.find((z) => z.href === `/cita/${conf}`);
    ok(x && x.kind === 'cita' && x.st === 'ok' && x.t.endsWith('· Destape') && x.ten.endsWith('· Drain') && x.tz, 'la visita confirmada sale en Tu semana con su servicio, su estado y la hora de su ciudad');
    ok(r.cnt.proximas === 3 && (await MC.misReservas(A, 'up', null)).n.up === 3, 'el contador dice las mismas próximas que /cuenta/citas (3)');
    ok(de('alt').length === 1 && de('alt')[0].href === `/cita/${alt}`, 'la de otra hora propuesta sale en lo pendiente');
    ok(de('esp').length === 1 && de('esp')[0].href === `/cita/${esp}` && de('esp')[0].extra === null, 'la que espera respuesta, también');
    ok(de('rev').length === 1 && de('rev')[0].href === `/cita/${hecha}` && de('rev')[0].extra === 'appointment', 'la terminada pide su reseña');
    ok(r.mes.reservas >= 3 && r.mes.negocios <= 1, `el mes cuenta las citas (${r.mes.reservas} reservas)`);
    await q(`update operations set status_detail = 'seg' where number = $1`, [esp]); const rs = await MC.resumen(A);
    ok(!rs.pend.some((x) => x.kind === 'esp') && rs.pend.some((x) => x.kind === 'alt' && x.extra === 'seg' && x.href === `/cita/${esp}`) && rs.agenda.find((x) => x.href === `/cita/${esp}`).extra === 1, 'si no aceptan su seguro, le toca decidir: no dice que esperan respuesta');
    await q(`update operations set status_detail = null where number = $1`, [esp]);
    ok(![...hrefs, ...r.pend.map((z) => z.href)].includes(`/cita/${ajena}`), 'la de otra persona no sale en Tu semana ni en lo pendiente');
    const rb = await MC.resumen(B);
    ok(rb.cnt.proximas === 1 && rb.agenda.length === 1 && rb.agenda[0].href === `/cita/${ajena}` && !rb.pend.length, 'y esa persona solo ve la suya');

    const MS = cargarApp('apps/web/lib/mis-solicitudes.ts', { ...base, 'apps/web/lib/solicitudes.ts': { vencerSolicitudes: async () => {}, vencerEmergencias: async () => {} } });
    // La base sembrada puede no traer ninguna con respuesta: a una se le pone (dentro de la transacción).
    const una = await v1(`update service_requests set status = 'answered', valid_until = now() + interval '1 day' where id = (select r.id from service_requests r where r.user_id is not null and r.mode in ('pre', 'pq', 'pz') order by r.id desc limit 1) returning user_id::text as u`);
    if (una) ok((await MC.resumen(una.u)).cnt.cotizadas >= 1, 'una cotización con respuesta se cuenta');
    const con = (await q(`select user_id::text as u from service_requests where user_id is not null group by user_id having count(*) <= 10 order by max(id) desc limit 25`)).rows;
    let dif = 0, tot = 0;
    for (const { u } of con) { const l = (await MS.misSolicitudes(u)).filas.filter((f) => f.estado === 'respuestas').length; tot += l; if ((await MC.resumen(u)).cnt.cotizadas !== l) dif++; }
    ok(!dif, `«Mis cotizaciones»: el número casa con la lista (${con.length} personas, ${tot} con respuesta)`);

    const media = (await v1(`insert into media (owner_kind, owner_id, url, status) values ('user', $1, '/pruebas/portada.jpg', 'visible') returning id::text`, [D])).id;
    const yo = await v1(`select id::text, first_name, last_name, nick from users where id = $1`, [D]);
    const c = await v1(`select 40.9584::float8 as lat, -75.9746::float8 as lng, 'PA' as state`);
    // El punto base tiene que ubicarse, y la base de pruebas no trae las calles del Censo: una (se deshace con lo demás).
    await C.query(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, state, place, geom) values
      ('N Wyoming St', dir_abrev('N Wyoming St'), 401, 499, 400, 498, '18201', '18201', 'cuenta-semana', 'PA', 'Hazleton', st_geomfromtext('LINESTRING(-75.9782 40.9540, -75.9782 40.9570)', 4326))`);
    const AC = cargarApp('apps/web/app/(app)/publica/acciones.ts', { ...base,
      'apps/web/lib/cuenta.ts': { yo: async () => yo, mismoOrigen: async () => true, dispositivo: async () => null },
      'apps/web/lib/ubicacion.ts': { ubicacion: async () => ({ ciudad: 'hzl', c }) },
      'apps/web/lib/eventos.ts': { evento: async () => {} },
      'apps/web/lib/legal.ts': { ACEPTABLES: [], aceptarEn: async () => {}, contextoAceptar: async () => ({}) } });
    const res = await AC.publicar({ cat: 'NEG-HOGAR', subs: ['Plomería', 'Electricista'], name: 'Plomería Prueba Semana', own: { zone: 20, h24: true, has: [], gar: 3 }, op: 'casa', cust: [], cover: media, gallery: [], addr: '412 N Wyoming St', zip: '18201', ref: '', days: null });
    ok(res.ok, 'el alta de Hogar publica' + (res.ok ? '' : ': ' + JSON.stringify(res)));
    const t = await v1(`select t.h24, b.service_radius_mi as zona, b.filter_values as fv from businesses b join trade_settings t on t.business_id = b.id where b.owner_user_id = $1`, [D]);
    ok(t && t.h24 === true && t.zona === 20 && t.fv.includes('h24'), 'con «Emergencias 24 horas» queda trade_settings.h24 en true y la zona de 20 millas');
    console.log('CUENTA-SEMANA-CITAS: TODO VERDE');
  } catch (e) { console.error(e.message, e.stack?.split('\n').slice(1, 4).join(' | ') ?? ''); process.exitCode = 1; } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})();
