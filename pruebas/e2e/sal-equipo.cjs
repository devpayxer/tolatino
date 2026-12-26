// 23 dic (Doctores · S-77) · Lo que el equipo ve de una cita de Doctores en «Panel del dueño» (?equipo=1): «Cita», quién y cuándo; ni el servicio, ni que falta decidir por el
// seguro, ni el motivo de su Ayuda. Se mira lo SERVIDO (el HTML con sus datos), no solo lo pintado, y se compara con lo que ve el consultorio, que sí lo necesita.
// También Transacciones, el buscador del equipo y la ficha del caso; tampoco el importe, que solo existe cuando va sin seguro. Crea su persona, su miembro del equipo y sus filas; al terminar las cierra. Guardián: saludSinDatosAlEquipo.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const fs = require('fs'), crypto = require('crypto'); const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', S = 'centro-medico-quisqueya';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, mal = 0; const ok = (x, m) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}`); };
const T = crypto.randomBytes(3).toString('hex'), SVC = `Servicio${T}`, LIBRE = `Relato${T}`, SEG = `Seguro${T}`;
const IMPORTE = /(?<![\da-f])85\.?17(?![\da-f])/; // el importe suelto: no los mismos dígitos dentro de una hora o de un identificador
const J = (o) => JSON.stringify(o).replace(/'/g, "''");

(async () => {
  const tel = telefonoLibre('5705553'), telE = telefonoLibre('5705556');
  const nueva = (t, n, a) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${n}', '${a}', 'hzl', 'es', true) returning id`).split('\n')[0];
  const U = nueva(tel, 'Rosa', 'Paciente'), E = nueva(telE, 'Ana', 'Equipo');
  sql(`insert into staff_members (user_id, role, cities, status, added_by) values ('${E}', 'admin', '{}', 'active', '${E}'); insert into staff_mfa_pruebas (phone, note) values ('+1${telE}', 'sal-equipo') on conflict do nothing`);
  const cita = (st, det = null) => { const c = 'C-' + sql(`select nextval('operations_appt_seq')`);
    const d = { svc: { es: SVC, en: SVC }, svcId: '0', k: 'cons', rubro: 'salud', para: 'hijo', tele: false, seguro: { kind: 'priv', insurer: 'aetna', plan: null, last4: '7391', acepta: false, nombre: { es: SEG, en: SEG } }, precio: { es: 'Pregunta el precio', en: 'Ask the price' } };
    sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, respond_by, confirmed_at)
         values ('${c}', 'appointment', 'hzl', '${S}', '${U}', '${st}', ${det ? `'${det}'` : 'null'}, now() + interval '3 days', 30, 0, '${J(d)}'::jsonb, 8517, 8517, 0, 'local', gen_random_uuid(), true, now() + interval '1 day', case when '${st}' = 'confirmed' then now() end)`); return c; };
  const limpiar = () => sql(`update queue_items set status = 'decided', decision = 'cerrada', decided_at = now() where status = 'open' and subject_kind = 'help_request' and subject_id in (select id::text from help_requests where user_id = '${U}'); update help_requests set status = 'resolved' where user_id = '${U}' and status <> 'resolved'; update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${U}' and status in ('pending', 'confirmed');
    update staff_members set status = 'removed' where user_id = '${E}'`);
  const br = await chromium.launch(), err = [];
  try {
    const abre = async (t) => { const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await entrar(p, t); return p; };
    const due = await abre(sql(`select right(u.phone, 10) from business_members m join users u on u.id = m.user_id where m.business_id = '${S}' and m.kind = 'owner' and m.status = 'active' limit 1`)), eq = await abre(telE);
    const servido = (p, u) => p.evaluate(async (u) => { const r = await fetch(u); return r.status + '\n' + (await r.text()); }, B + u);
    const nada = (h) => h.startsWith('200') && !h.includes(T) && !IMPORTE.test(h), Q = 'equipo=1';

    console.log('1 · El detalle, Hoy y la lista');
    const C1 = cita('confirmed'), C2 = cita('pending', 'seg');
    sql(`insert into operation_events (operation_id, kind, actor, note) select id, 'declined', 'member', '{"es":"${LIBRE}","en":"${LIBRE}"}'::jsonb from operations where number = '${C2}'`);
    let h = await servido(due, `/panel/${S}/hoy?det=cita:${C1}`);
    ok(h.includes(SVC) && h.includes(C1), 'el consultorio sí ve el servicio de su cita');
    h = await servido(eq, `/panel/${S}/hoy?det=cita:${C1}&${Q}`);
    ok(nada(h) && h.includes('Esta parte es reservada'), 'el equipo no abre la cita: esa parte es reservada');
    h = await servido(eq, `/panel/${S}/hoy?det=cita:${C2}&${Q}`);
    ok(nada(h) && h.includes('Esta parte es reservada') && !/ELIGE EL PACIENTE|st\\?":\\?"seg/.test(h), 'la que espera al paciente, tampoco');
    h = await servido(eq, `/panel/${S}/hoy?${Q}`); ok(nada(h) && h.includes('Esta parte es reservada') && !h.includes(C1) && !h.includes(C2), 'Hoy, en la vista del equipo: reservado, sin ninguna cita');
    h = await servido(eq, `/panel/${S}/clientes?f=all&q=${C1}&${Q}`); ok(nada(h) && h.includes('Esta parte es reservada') && !h.includes('Paciente'), 'la lista de citas, en la vista del equipo: reservado');
    await eq.goto(`${B}/panel/${S}/hoy?det=cita:${C1}&${Q}`); ok(await eq.getByText('no sale en esta vista').first().waitFor({ timeout: 10000 }).then(() => true, () => false), 'y dice por qué no sale');
    ok(!/7391|EN LA CONSULTA|Su hijo o hija/.test(await eq.locator('body').innerText()), 'ni los 4 últimos, ni el precio, ni para quién'); await eq.screenshot({ path: OUT + 'sal-equipo-390.png', fullPage: true });

    console.log('2 · Su Ayuda');
    sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status) select 'AY-${T}', id, '${U}', '${S}', 'hzl', 'noseg', 'avisar', '${LIBRE}', 'open' from operations where number = '${C1}'`);
    h = await servido(due, `/panel/${S}/hoy?det=cita:${C1}`); ok(h.includes(LIBRE), 'el consultorio lee lo que le cuenta');
    h = await servido(eq, `/panel/${S}/hoy?det=cita:${C1}&${Q}`); ok(nada(h) && h.includes('Esta parte es reservada'), 'el equipo no lo ve en el panel del consultorio');
    h = await servido(eq, `/panel/${S}/hoy?${Q}`); ok(nada(h) && !h.includes(C1) && !/noseg/.test(h), 'ni en Hoy');

    console.log('3 · Super Admin › Transacciones');
    h = await servido(eq, `/admin/transacciones?tab=sal`); ok(nada(h) && !h.includes(C1) && h.includes('Reservado'), 'la pestaña que dice el rubro va por la referencia del cobro; ni la persona, ni el número, ni el servicio, ni el seguro');
    h = await servido(eq, '/admin/transacciones'); ok(nada(h) && !h.includes(C1) && h.includes('Reservado'), 'en la lista de todo, tampoco sale el número');
    h = await servido(eq, `/admin/buscar?q=${C1}`); ok(nada(h) && h.includes(C1), 'el buscador del equipo: la cita, sin su importe');
    const HID = sql(`select id from help_requests where number = 'AY-${T}'`), QI = sql(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'user' where id = ${HID}; insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', '${HID}', '${S}', 'hzl') returning id`).split('\n').find((x) => /^\d+$/.test(x));
    h = await servido(eq, `/admin/colas?cola=sop&caso=${QI}`);  ok(h.startsWith('200') && h.includes('Caso reservado') && !h.includes(`AY-${T}`) && !h.includes(SVC) && !h.includes(SEG) && !IMPORTE.test(h), 'la ficha del caso: reservado, sin el número, el servicio, el seguro ni el importe');
    // S-73 (24 dic) · Aunque siga abierta: qué pasó y lo que escribió, solo con motivo.
    ok(!h.includes(LIBRE) && !/noseg/.test(h), 'ni qué pasó ni lo que escribió, hasta dar un motivo');
    await eq.goto(`${B}/admin/colas?cola=sop&caso=${QI}`); const ver = eq.getByRole('button', { name: 'Ver con motivo' }).filter({ visible: true }).first(); await ver.waitFor();
    await eq.screenshot({ path: OUT + 'sal-ayuda-tapada-390.png', fullPage: true }); await eq.setViewportSize({ width: 1440, height: 900 }); await eq.waitForTimeout(400); await eq.screenshot({ path: OUT + 'sal-ayuda-tapada-1440.png' }); await eq.setViewportSize({ width: 390, height: 844 });
    await ver.click(); await eq.getByText('La persona pidió ayuda y hay que revisar su caso.').filter({ visible: true }).first().click(); await eq.getByRole('button', { name: 'Abrir', exact: true }).filter({ visible: true }).first().click();
    ok(await eq.getByText(LIBRE).filter({ visible: true }).first().waitFor({ timeout: 15000 }).then(() => true, () => false), 'con motivo: se lee'); await eq.screenshot({ path: OUT + 'sal-ayuda-abierta-390.png', fullPage: true });
    ok(sql(`select count(*) from audit_entries where action = 'ayuda.foto.vidrio' and target_id = '${HID}' and actor_id = '${E}' and reason is not null`) === '1', 'y queda en la auditoría');
    console.log('4 · Quién no llegó, y el importe en Negocios 360°');
    const C3 = cita('confirmed'); sql(`update operations set status = 'done', status_detail = 'noshow', done_at = now(), details = details || jsonb_build_object('nl', jsonb_build_object('hasta', now() + interval '1 day')) where number = '${C3}'`);
    const DICE = /No llegó|no llegó a su cita|No había nadie|NO LLEGÓ|\\?"nos\\?"|falto\\?":\\?\{|espFalto\\?":\\?\{/;
    h = await servido(due, `/panel/${S}/hoy?det=cita:${C3}`); ok(h.includes(C3) && /nos\\?"/.test(h), 'el consultorio sí ve que no llegó');
    h = await servido(eq, `/panel/${S}/hoy?det=cita:${C3}&${Q}`); ok(nada(h) && h.includes(C3) && !DICE.test(h), `el equipo, en el panel: ni que no llegó (${(h.match(DICE) ?? [''])[0]})`);
    h = await servido(eq, `/panel/${S}/clientes?f=no&q=${C3}&${Q}`); const FILA = new RegExp(`numero\\\\*":\\\\*"${C3}`); ok(h.startsWith('200') && !FILA.test(h), 'ni por el filtro de las que no se dieron');
    h = await servido(eq, `/panel/${S}/clientes?f=done&q=${C3}&${Q}`); ok(h.startsWith('200') && nada(h) && !FILA.test(h) && !DICE.test(h) && h.includes('Esta parte es reservada'), 'ni con las terminadas: esa parte es reservada');
    h = await servido(due, `/panel/${S}/clientes?f=no&q=${C3}`); ok(FILA.test(h), 'y al consultorio sí le sale entre las que no se dieron');
    h = await servido(eq, `/admin/transacciones?tab=sal&q=${C3}`); ok(nada(h) && h.includes(C3) && !DICE.test(h), `Transacciones: tampoco (${(h.match(DICE) ?? [''])[0]})`);
    h = await servido(eq, `/admin/negocios/${S}?tab=oper`); ok(h.startsWith('200') && nada(h) && !h.includes(C3) && h.includes('Reservado'), 'Negocios 360°: la cita sale reservada, sin su número ni su importe');
    ok(!err.length, `sin errores en el navegador${err.length ? ': ' + err[0] : ''}`);
  } finally { limpiar(); await br.close(); }
  console.log(`${n - mal}/${n}`); if (mal) process.exit(1); console.log('OK sal-equipo');
})().catch((e) => { console.error(e); process.exit(1); });
