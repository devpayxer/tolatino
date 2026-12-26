// DO-7 · Las sesiones de un paquete, en Doctores (lib/salud-sesiones.ts): «Sesión 3 de 6».
//   A · la primera lleva el precio del paquete; la segunda dice cuál es y no lo suma otra vez.   B · cancelar o no llegar no la gasta; el paquete de un hijo va aparte; al terminar empieza otro.
//   C · el consultorio la corrige y las que siguen cuentan desde ahí; la auditoría no dice cuántas.   D · permisos: ni el paciente, ni otro consultorio; el equipo no la ve.
// Uso: node pruebas/e2e/doc-sesiones.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url()); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m, s = 40) => { for (let i = 0; i < s; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 1000)); } throw new Error('no pasó: ' + m); };
const idDe = (nombre, archivo) => { const M = JSON.parse(fs.readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node, e = Object.entries(M).find(([, v]) => v.exportedName === nombre && JSON.stringify(v).includes(archivo)); if (!e) throw new Error('acción sin id: ' + nombre); return e[0]; };
const accion = async (p, id, args) => { const t = await p.evaluate(async ([id, a]) => (await fetch(location.pathname, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(a) })).text(), [id, args]); const l = t.split('\n').find((x) => /^1:/.test(x)); try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; } };
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TEL = require('../lib/negocio-nuevo.cjs').telLibre();
const PAC = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${TEL}', now(), 'Ana', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
const limpiar = () => sql(`set session_replication_role = replica; delete from notifications where user_id = '${PAC}' or ref_kind = 'appointment' and ref_id in (select number from operations where user_id = '${PAC}');
  delete from op_private where operation_id in (select id from operations where user_id = '${PAC}'); delete from operation_events where operation_id in (select id from operations where user_id = '${PAC}'); delete from operation_lines where operation_id in (select id from operations where user_id = '${PAC}');
  delete from operations where user_id = '${PAC}'; delete from user_insurances where user_id = '${PAC}'; delete from items where business_id = '${S}' and name->>'es' = 'Paquete de prueba'; set session_replication_role = origin`);

// Seguridad · S-99 · «Abrir con motivo», fila por fila y con los botones de verdad, hasta que `listo` diga que ya está.
const conMotivo = async (p, listo, max = 20) => {
  const bot = () => p.getByRole('button', { name: 'Abrir con motivo' }).filter({ visible: true }), si = p.getByRole('button', { name: 'Abrir', exact: true }).filter({ visible: true });
  for (let i = 0; i < max && !(await listo()); i++) {
    const k = await bot().count(); if (!k) break;
    await bot().first().click(); await p.getByText('La persona pidió ayuda y hay que revisar su caso.').filter({ visible: true }).first().click(); await si.first().click();
    let ya = false; for (let j = 0; j < 80 && !ya; j++) { ya = !(await si.count()) && (await bot().count()) === k - 1; if (!ya) await new Promise((r) => setTimeout(r, 250)); }
    if (!ya) throw new Error('ASSERT abrir con motivo no abrió la fila');
  }
  for (let j = 0; j < 40 && !(await listo()); j++) await new Promise((r) => setTimeout(r, 250)); // la última tarda en volver a pintarse
  return listo();
};
(async () => {
  limpiar(); const H0 = sql(`select uninsured from health_settings where business_id = '${S}'`), P0 = sql(`select new_patients from health_settings where business_id = '${S}'`);
  sql(`update health_settings set uninsured = true, new_patients = true where business_id = '${S}'`);
  sql(`insert into items overriding system value select (jsonb_populate_record(null::items, to_jsonb(i) || jsonb_build_object('id', nextval(pg_get_serial_sequence('items', 'id')), 'svc_kind', 'pack', 'price_cents', 30000, 'name', '{"es":"Paquete de prueba","en":"Test package"}'::jsonb, 'removed_at', null, 'svc_attrs', '{"ses":3}'::jsonb, 'is_free', false, 'template_id', null))).*
    from items i where i.business_id = '${S}' and i.name->>'es' = 'Consulta de medicina general' and i.removed_at is null and i.sell limit 1`);
  const SVC = sql(`select id from items where business_id = '${S}' and name->>'es' = 'Paquete de prueba'`), b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = (p, n) => p.screenshot({ path: OUT + `docse-${n}.png`, fullPage: true });
  const m = await abre(TEL, M), con = await abre('5705550244', D), det = con.locator('[data-screen-label="Panel v2 · detalle"]');
  const ENVIAR = idDe('pedirConsulta', 'consulta/acciones'), HORAS = idDe('horasDeConsulta', 'consulta/acciones'), SESION = idDe('citaSesion', 'acciones-citas');
  // Pide la primera hora libre, como la pantalla.
  const pide = async (para = 'yo') => { sql(`update operations set sent_at = now() - interval '2 days' where user_id = '${PAC}'`); /* el tope de 8 solicitudes al día no es lo que se prueba aquí */ let i = 1, h; for (; i < 14 && !h; i++) h = (await accion(m, HORAS, [S, SVC, 'any', i]))?.sl?.find((x) => x.free) ?? null; const r = await accion(m, ENVIAR, [S, { svc: SVC, con: 'any', i: i - 1, m: h.m, seg: 'none', visto: { total: 30000 } /* lo que manda la pantalla: el precio del paquete, también en la segunda */, para, why: null, nota: '', interp: false, sms: false, clave: crypto.randomUUID() }]); if (!r?.ok) throw new Error('no se pidió: ' + JSON.stringify(r)); return r.numero; };
  const total = (n) => Number(sql(`select total_cents from operations where number = '${n}'`)), hecha = (n, dias, detalle = 'done') => sql(`set session_replication_role = replica; update operations set status = 'done', status_detail = '${detalle}', confirmed_at = now(), done_at = now() - interval '${dias} days', scheduled_at = now() - interval '${dias} days' where number = '${n}'; set session_replication_role = origin`);
  const ve = async (n, t) => { await m.goto(B + `/cita/${n}`); await visE(m.getByText(t, { exact: true })); ok(true, `la cita dice «${t}»`); };
  try {
    console.log('A · La primera y la segunda'); await m.goto(B + `/n/${S}/consulta?s=${SVC}`); ok(await m.locator('[data-pieza="sesion"]').count() === 0, 'sin ninguna, la reserva no dice sesión');
    const c1 = await pide(); ok(total(c1) === 30000, 'la primera lleva el precio del paquete ($300)'); await ve(c1, '1 de 3 de tu paquete'); hecha(c1, 6);
    await m.goto(B + `/n/${S}/consulta?s=${SVC}`); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('radio', { name: /No tengo seguro/ })); await clic(m.getByRole('button', { name: 'Continuar' })); await clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ })); await clic(m.getByRole('button', { name: 'Continuar' }));
    await visE(m.getByText(/Sería tu sesión 2 de 3/)); await foto(m, 'reserva-m'); ok(true, 'al pedir otra: «Sería tu sesión 2 de 3»');
    const c2 = await pide(); ok(total(c2) === 0, 'la segunda no suma el precio otra vez'); await ve(c2, '2 de 3 de tu paquete'); await visE(m.getByText(/^Del paquete · \$300/)); ok(true, 'y dice que el precio es del paquete'); await foto(m, 'cita-m');
    const e = await abre(TEL, D); await e.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await e.goto(B + `/cita/${c2}`); await visE(e.getByText('2 of 3 in your package', { exact: true })); await foto(e, 'cita-d'); ok(true, 'en inglés y en computadora');

    console.log('B · Lo que no gasta'); hecha(c2, 5, 'noshow'); const c3 = await pide(); await ve(c3, '2 de 3 de tu paquete'); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${c3}'`);
    await m.goto(B + `/cita/${c3}`); await visE(m.getByText(/Paquete de prueba/)); ok(!/de tu paquete/.test(await m.locator('body').innerText()), 'cancelada, no dice sesión');
    const hijo = await pide('hijo'); await ve(hijo, '1 de 3 de tu paquete'); ok(total(hijo) === 30000, 'el paquete de su hijo va aparte'); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${hijo}'`);
    const c4 = await pide(); await ve(c4, '2 de 3 de tu paquete'); hecha(c4, 4);

    console.log('C · El consultorio'); await con.goto(B + `/panel/${S}/hoy?det=cita:${c4}`); await visE(det.getByText('2 de 3', { exact: true })); await foto(con, 'panel-d'); await clic(det.getByRole('button', { name: 'Es la 3 de 3' })); await visE(det.getByText('3 de 3', { exact: true })); await ve(c4, '3 de 3 de tu paquete');
    ok(sql(`select after::text from audit_entries where action = 'cita.sesion' and after->>'cita' = '${c4}'`) === `{"cita": "${c4}"}`, 'la auditoría dice la cita, no cuántas');
    const c5 = await pide(); await ve(c5, '1 de 3 de tu paquete'); ok(total(c5) === 30000, 'terminado el paquete, la siguiente empieza otro y lleva su precio');

    // La primera se cancela: la que sigue pasa a ser la primera y ya no dice «Del paquete». El consultorio sube el paquete a 5: uno terminado no revive.
    const c6 = await pide(); await ve(c6, '2 de 3 de tu paquete'); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${c5}'`); await ve(c6, '1 de 3 de tu paquete'); ok(!/Del paquete/.test(await m.locator('body').innerText()), 'cancelada la primera, el precio completo vuelve a la vista');
    sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${c6}'; update items set svc_attrs = '{"ses":5}' where id = ${SVC}`); const c7 = await pide(); await ve(c7, '1 de 5 de tu paquete');
    sql(`update operations set scheduled_at = now() - interval '176 days' where number in ('${c1}', '${c4}') or number = '${c7}'`); const c8 = await pide(); ok(true, 'pedida');
    sql(`update operations set scheduled_at = now() + interval '9 days' where number = '${c8}'`); await ve(c8, '1 de 5 de tu paquete'); sql(`update operations set status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number in ('${c7}', '${c8}')`);
    // Con seguro aceptado: qué sesión es, sin hablar del precio del paquete.
    sql(`insert into user_insurances (user_id, kind, insurer, for_whom, is_default) values ('${PAC}', 'medicaid', 'medicaid', 'yo', true)`); hecha(c4, 4); sql(`update operations set details = details - 'sesEs' where number = '${c4}'`); await m.goto(B + `/n/${S}/consulta?s=${SVC}`); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('button', { name: 'Continuar' })); await clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ })); await clic(m.getByRole('button', { name: 'Continuar' }));
    const tx = await (await visE(m.locator('[data-pieza="sesion"]'))).innerText(); ok(/^Sería tu sesión \d de 5\.$/.test(tx.trim()), `con seguro: «${tx.trim()}»`); await foto(m, 'seguro-m'); sql(`update operations set details = details || '{"sesEs":3}' where number = '${c4}'`);
    console.log('D · Permisos'); let r = await accion(m, SESION, [S, c4, 1]); ok(r?.ok === false, 'un paciente no la corrige'); r = await accion(con, SESION, ['urgencias-express-hazleton', c4, 1]); ok(r?.ok === false, 'ni otro consultorio');
    for (const n of [0, 4, 1.5, 'x']) { r = await accion(con, SESION, [S, c4, n]); ok(r?.ok === false, `ni a la sesión ${n}`); } r = await accion(con, SESION, [S, c2, 1]); ok(r?.ok === false, 'ni una a la que no llegó'); hecha(c4, 31); r = await accion(con, SESION, [S, c4, 1]); ok(r?.ok === false, 'ni 31 días después'); hecha(c4, 4);
    const ad = await abre('5705550199', D); await ad.goto(B + `/panel/${S}/hoy?equipo=1&det=cita:${c4}`); await visE(ad.getByText('Esta parte es reservada')); ok(!/SESIÓN DEL PAQUETE|3 de 3/.test(await ad.locator('body').innerText()), 'el equipo de To\'Latino no la ve');
    // S-99 · En Transacciones sale reservada; con motivo se abre la cita, y ni así dice qué sesión del paquete es.
    const dice = () => ad.locator('body').innerText(); await ad.goto(B + `/admin/transacciones?tab=sal&q=${S}`); await visE(ad.getByText(/ · Reservado · (Cobro \d+|Sin cobro en la app)$/)); ok(!(await dice()).includes(c4), 'en Transacciones, reservada y sin su número');
    ok(await conMotivo(ad, async () => (await dice()).includes(c4)), 'con motivo se abre'); ok(/Cita de salud · nada se cobra en la app/.test(await dice()) && !/SESIÓN DEL PAQUETE|3 de 3|de tu paquete/i.test(await dice()), 'y ni abierta dice la sesión');
    ok(err.length === 0, 'sin errores en la página: ' + err.join(' · '));
  } finally { limpiar(); sql(`update health_settings set uninsured = ${H0 === 't'}, new_patients = ${P0 === 't'} where business_id = '${S}'`); await b.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
