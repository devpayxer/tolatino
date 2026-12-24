// 23 dic (Br-2) · Un reporte de discriminación y quién lo puede ver, sobre la base: quien trabaja en To'Latino y es del negocio reportado no lo ve en Soporte, ni por su número, ni en Usuarios 360°,
// ni en Colas; los demás sí. Uno abierto por persona y negocio. Mientras siga abierto, ni el caso ni la cuenta se vacían. Uso: node pruebas/e2e/br2-reporte-reservado.cjs (solo la base; todo se deshace)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const NEG = 'rentas-hazleton-latino';
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  const q = async (s, p) => (await C.query(s, p)).rows, uno = async (s, p) => (await q(s, p))[0];
  try {
    const tx = async (f) => { await C.query('savepoint t'); try { const r = await f(C); await C.query('release savepoint t'); return r; } catch (e) { await C.query('rollback to savepoint t'); throw e; } };
    const cfg = { valores: async (...k) => Object.fromEntries((await q(`select key, value from app_config where key = any($1)`, [k])).map((x) => [x.key, x.value])) };
    const falsos = { 'apps/web/lib/db.ts': { db: () => C, tx, qAcceso: (_a, s, p) => C.query(s, p), ponerAcceso: async () => {} } };
    const E = cargarApp('apps/web/lib/soporte-equipo.ts', falsos), R = cargarApp('apps/web/lib/vivienda-reporte.ts', falsos);
    const persona = async (tel, n) => (await uno(`insert into users (phone, first_name, home_city_id, is_test) values ($1, $2, 'hzl', true) returning id::text`, [tel, n])).id;
    const vec = await persona('+15705559801', 'Br2 Vecina'), dentro = await persona('+15705559802', 'Br2 Dentro'), fuera = await persona('+15705559803', 'Br2 Fuera');
    await q(`insert into business_members (business_id, user_id, kind, display_name, status) values ($1, $2, 'staff', 'Br2 Dentro', 'active')`, [NEG, dentro]);
    const caso = async (n) => (await uno(`insert into support_cases (number, user_id, city_id, topic, origin, priority) values ($1, $2, 'hzl', 'seguridad', 'form', 'alta') returning id::text`, [n, vec])).id;
    const a = await caso('TK-990001'), b = await caso('TK-990002');
    await q(`insert into support_messages (case_id, city_id, sender, user_id, body) values ($1, 'hzl', 'user', $2, 'Me dijeron que con niños no')`, [a, vec]);
    await q(`insert into housing_reports (case_id, business_id, city_id) values ($1, $2, 'hzl')`, [a, NEG]);
    const staff = (id) => ({ id, role: 'admin', cities: [], ciudadesRol: [], puede: () => true });
    const D = staff(dentro), F = staff(fuera), nums = async (s) => (await E.casosDe(s, { userId: vec })).map((x) => x.num);
    ok(await E.casoEquipo(F, 'TK-990001'), 'quien no es del negocio abre el reporte');
    ok(!(await E.casoEquipo(D, 'TK-990001')), 'quien es del negocio reportado, no: para esa persona no existe');
    ok(await E.casoEquipo(D, 'TK-990002'), 'y sigue viendo los demás casos de la misma vecina');
    ok((await nums(F)).length === 2 && (await nums(D)).join() === 'TK-990002', 'en Usuarios 360° tampoco sale');
    const lista = async (s) => JSON.stringify((await E.listaSoporte(s, { tab: 'todos' })).filas);
    ok((await lista(F)).includes('TK-990001') && !(await lista(D)).includes('TK-990001'), 'ni en la lista de Soporte');
    ok(!(await E.partesSop(D, 'TK-990001')) && (await E.partesSop(F, 'TK-990001')).negocios.includes(NEG), 'ni para El Compa; para los demás, el negocio reportado cuenta como parte del caso');

    ok(/TK-990001/.test((await R.topeReportes(C, vec, NEG, 9))?.es ?? ''), 'con uno abierto sobre ese negocio, dice cuál y que escriba ahí');
    ok(!(await R.topeReportes(C, vec, 'otro-negocio', 9)) && await R.topeReportes(C, vec, 'otro-negocio', 1), 'sobre otro negocio sí puede, hasta el tope del día');

    ok((await uno(`select vivienda_reporto($1::uuid) as x`, [vec])).x && !(await uno(`select vivienda_reporto($1::uuid) as x`, [fuera])).x, 'con el reporte abierto la cuenta de esa persona espera; la de otra, no');
    const dejo = async () => (await uno(`select body from support_messages where case_id = $1`, [a])).body;
    await q(`select soporte_purgar_casos($1::bigint[])`, [[a]]); ok(await dejo() !== null, 'lo escrito no se vacía con el reporte abierto');
    await q(`update support_cases set status = 'resolved', resolved_at = now(), resolved_by = 'staff' where id = $1`, [a]);
    await q(`select soporte_purgar_casos($1::bigint[])`, [[a]]); ok(await dejo() === null, 'cerrado, sí se vacía');
    ok(!(await uno(`select vivienda_reporto($1::uuid) as x`, [vec])).x && !(await R.topeReportes(C, vec, NEG, 9)), 'y la persona puede volver a reportar');
    console.log('OK br2-reporte-reservado');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
