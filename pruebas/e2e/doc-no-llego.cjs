// DO-3 · «No llegó» en Doctores (lib/salud-faltas.ts, migración 1080).
//   A · lo que lee quien no llegó: ni «pagaste» ni estrellas.   B · a la tercera, y solo si el consultorio lo encendió, llama para pedir otra: la ficha y el servidor dicen lo mismo.
//   C · nunca se mira otro consultorio, ni lo que la persona discutió.   D · «Solo mis pacientes»: quien ya fue sí pide; quien no llegó no es paciente.
//   E · a los 6 meses la marca se borra (solo está en la cita), y nada más.   F · carrera con «Voy tarde».
// Uso: node pruebas/e2e/doc-no-llego.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TZ = 'America/New_York', TEL = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let bien = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); bien++; console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 40; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url() + ' · ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 500)); };
const clic = async (l) => (await visE(l)).click();
const hasta = async (f, m) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no pasó: ' + m); };
const PAC = sql(`select id from users where phone = '+1${TEL}'`);
const MED = sql(`select id from business_members where business_id = '${S}' and kind = 'staff' and status = 'active' and takes_bookings and show_on_page order by id limit 1`);
const [SVC, NOM] = sql(`select id || '|' || (name->>'es') from items where business_id = '${S}' and module = 'svc' and sell and removed_at is null and name->>'es' = 'Consulta de medicina general'`).split('|');
const OTRO = sql(`select id from businesses where category_id = 'NEG-SALUD' and status = 'active' and id <> '${S}' order by id limit 1`);
const MIAS = `details->>'vc' = 'nl'`;
const HS = sql(`select new_patients || '|' || call_after_noshow from health_settings where business_id = '${S}'`), TOL = sql(`select tolerance_min from booking_policies where business_id = '${S}'`);
// La semilla puede no traer su herramienta ni sus reglas de citas (usa las de siempre): la prueba las pone y al final las quita.
if (!HS) sql(`insert into health_settings (business_id, insurers, cash_cents, langs) select id, array(select k from jsonb_array_elements_text(coalesce(category_attrs->'ins', '[]')) k), 8500, '{es}' from businesses where id = '${S}'`);
if (!TOL) sql(`insert into booking_policies (business_id) values ('${S}')`);
const limpiar = (fin = false) => sql(`set session_replication_role = replica;
  delete from help_requests where operation_id in (select id from operations where ${MIAS}); delete from notifications where ref_kind = 'appointment' and ref_id in (select number from operations where ${MIAS});
  delete from op_private where operation_id in (select id from operations where ${MIAS}); delete from operation_events where operation_id in (select id from operations where ${MIAS}); delete from operations where ${MIAS}; set session_replication_role = origin;
  ${HS ? `update health_settings set new_patients = ${HS.split('|')[0]}, call_after_noshow = ${HS.split('|')[1]} where business_id = '${S}'` : fin ? `delete from health_settings where business_id = '${S}'` : `update health_settings set new_patients = true, call_after_noshow = false where business_id = '${S}'`};
  ${TOL ? `update booking_policies set tolerance_min = ${TOL} where business_id = '${S}'` : fin ? `delete from booking_policies where business_id = '${S}'` : 'select 1'}; delete from licenses where status_reason = 'prueba-doc-no-llego'`);
const poner = (k, v) => sql(`update health_settings set ${k} = ${v} where business_id = '${S}'`);
const cita = ({ biz = S, st = 'done', detail = 'noshow', hace = '10 days', min = 0 } = {}) => {
  const num = `C-${sql(`select nextval('operations_appt_seq')`)}`;
  const D = { vc: 'nl', rubro: 'salud', svc: { es: NOM, en: 'General medicine visit' }, svcId: SVC, k: 'cons', sel: {}, opts: [], adds: [], sms: false, para: 'yo', seguro: { kind: 'none', nombre: { es: 'Sin seguro', en: 'No insurance' }, acepta: false }, precio: { es: '$85', en: '$85' } };
  sql(`with o as (insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, done_at, updated_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, confirmed_at, answered_at, client_key, is_test)
      values ('${num}', 'appointment', 'hzl', '${biz}', '${PAC}', ${biz === S ? `'${MED}'` : 'null'}, '${st}', ${detail ? `'${detail}'` : 'null'}, now() - interval '${hace}' - interval '${min} minutes', ${st === 'done' ? `now() - interval '${hace}'` : 'null'}, now() - interval '${hace}', 20, 0, $j$${JSON.stringify(D)}$j$::jsonb, 0, 0, 0, 'local',
        now() - interval '${hace}' - interval '1 day', now() - interval '${hace}' - interval '1 day', gen_random_uuid(), true) returning id)
    insert into operation_events (operation_id, kind, actor, actor_id) select id, k, 'member', '${PAC}' from o, unnest(array['sent']) k;`);
  return num;
};
const op = (n, c) => sql(`select ${c} from operations where number = '${n}'`);
const pasos = (n) => sql(`select string_agg(e.kind, ',' order by e.id) from operation_events e join operations o on o.id = e.operation_id where o.number = '${n}'`);

(async () => {
  limpiar();
  sql(`insert into licenses (business_id, kind, title, status, city_id, member_id, checked_at, expires_on, status_reason) select '${S}', 'pac', '{"es":"Prueba","en":"Test"}', 'valid', 'hzl', '${MED}', clock_timestamp(), current_date + 365, 'prueba-doc-no-llego' where not exists (select 1 from licenses where business_id = '${S}' and member_id = '${MED}' and status = 'valid')`);
  require('../lib/negocio-nuevo.cjs').sinTopeDeCitas(TEL);
  sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = '${PAC}' and business_id = '${S}' and status in ('pending', 'change_proposed', 'confirmed')`);
  const antes = sql(`select count(*) from operations where user_id = '${PAC}' and business_id = '${S}' and kind = 'appointment' and status = 'done'`);
  const b = await chromium.launch(); const err = [];
  const M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); if (tel) await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), con = await abre('5705550244', D);
  const det = con.locator('[data-screen-label="Panel v2 · detalle"]');
  const foto = (p, n) => p.screenshot({ path: OUT + `docnl-${n}.png`, fullPage: true });
  const ficha = () => m.goto(B + `/n/${S}?tab=svc`);
  const FALTAS = /No llegaste a 3 citas aquí en los últimos 6 meses/;
  // Lo que contesta el servidor aunque la pantalla no lo ofrezca: la misma petición que manda «Enviar», repetida con otra clave.
  let envio = null; m.on('request', (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && /"clave"/.test(r.postData() || '')) envio = { a: r.headers()['next-action'], d: JSON.parse(r.postData()) }; });
  const pedir = async () => { const n0 = sql(`select count(*) from operations where user_id = '${PAC}'`), d = JSON.parse(JSON.stringify(envio.d)); d[1].clave = require('crypto').randomUUID();
    const t = await m.evaluate(async ([a, d]) => (await fetch(location.href, { method: 'POST', headers: { 'next-action': a, accept: 'text/x-component', 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(d) })).text(), [envio.a, d]);
    return { t, creo: sql(`select count(*) from operations where user_id = '${PAC}'`) !== n0 }; };

  try {
    console.log('0 · Una cita de verdad, para tener su petición');
    await ficha(); await clic(m.getByText(NOM, { exact: true })); await clic(m.getByRole('button', { name: 'Elegir hora' })); await m.waitForURL(/\/consulta\?/);
    await clic(m.getByText('No tengo seguro', { exact: true })); await clic(m.getByText('Para mí', { exact: true })); await clic(m.getByRole('button', { name: 'Continuar' }));
    await clic(m.locator('[role="radio"]:not([aria-disabled="true"])').filter({ hasText: /^\s*\d{1,2}:\d{2} (AM|PM)\s*$/ })); await clic(m.getByRole('button', { name: 'Continuar' }));
    await clic(m.getByRole('button', { name: /^(Enviar solicitud|Confirmar cita)$/ })); await m.waitForURL(/\/cita\/C-\d+/); const real = m.url().match(/C-\d+/)[0];
    sql(`update operations set details = details || '{"vc":"nl"}', status = 'cancelled', cancelled_by = 'user', cancelled_at = now() where number = '${real}'`); ok(!!envio, 'la petición quedó guardada');

    console.log('A · Lo que lee quien no llegó');
    const v = cita(); await m.goto(B + `/cita/${v}`); await visE(m.getByText('No llegaste a tu cita'));
    const t = await m.locator('body').innerText(); ok(!/Pagaste|terminada|Calificas|¿Cómo te quedó\?|Copago/i.test(t) && /No se cobró nada en la app/.test(t) && /No llegaste: no se cobró nada/.test(t), 'dice que no llegó; ni «pagaste», ni «terminada», ni estrellas'); await foto(m, 'cita-m');
    const e = await abre(TEL, D); await e.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await e.goto(B + `/cita/${v}`); await foto(e, 'cita-d'); await visE(e.getByText(/You missed your visit|No llegaste a tu cita/)); ok(true, 'también en computadora');

    console.log('B · A la tercera');
    cita(); poner('call_after_noshow', true); await ficha(); await visE(m.getByText(/Booking es una solicitud/)); ok(true, 'con dos, pide como siempre');
    const v3 = cita(); poner('call_after_noshow', false); await ficha(); await visE(m.getByText(/Booking es una solicitud/)); ok((await m.getByText(FALTAS).count()) === 0, 'con tres y el consultorio sin encenderlo, nada cambia');
    await con.goto(B + `/panel/${S}/vendes/herramienta`); await visE(con.getByText('Que llame si faltó 3 veces')); await foto(con, 'panel-d');
    const fila = con.getByText('Que llame si faltó 3 veces').locator('xpath=ancestor::*[.//button[@role="switch"] or .//*[@role="switch"]][1]'); await clic(fila.getByRole('switch'));
    await hasta(() => sql(`select call_after_noshow from health_settings where business_id = '${S}'`) === 't', 'encenderlo'); ok(sql(`select after->>'llamar_si_no_llego' from audit_entries where target_id = '${S}' and action = 'herramienta.salud' order by id desc limit 1`) === 'sí', 'el consultorio lo enciende y queda en la auditoría');
    await ficha(); await visE(m.getByText(FALTAS)); await foto(m, 'ficha-m'); ok(true, 'la ficha lo dice');
    await clic(m.getByText(NOM, { exact: true })); await visE(m.getByRole('button', { name: /Llama para tu cita|Pide tu cita en el local/ })); ok((await m.getByRole('button', { name: 'Elegir hora' }).count()) === 0, 'y en vez de «Elegir hora», llama');
    let r = await pedir(); ok(!r.creo && /No llegaste a 3 citas con/.test(r.t), 'el servidor lo rechaza aunque la pantalla se salte');
    await m.goto(B + `/n/${S}/consulta?s=${SVC}`); ok(!/\/consulta/.test(m.url()), 'el enlace directo vuelve a la ficha');

    console.log('C · Solo lo de este consultorio, y sin lo discutido');
    sql(`update operations set business_id = '${OTRO}', member_id = null where number = '${v3}'`); await ficha(); await visE(m.getByText(/Booking es una solicitud/)); ok((await m.getByText(FALTAS).count()) === 0, 'la falta en otro consultorio no cuenta');
    sql(`update operations set business_id = '${S}' where number = '${v3}'`); await ficha(); await visE(m.getByText(FALTAS));
    sql(`insert into help_requests (number, operation_id, user_id, business_id, city_id, reason, wants, body, status) select 'AY-NL${Date.now() % 1e6}', id, user_id, business_id, city_id, 'noatendio', 'avisar', 'Sí fui', 'resolved' from operations where number = '${v3}'`);
    await ficha(); await visE(m.getByText(/Booking es una solicitud/)); ok(true, 'la que la persona discutió («No me atendieron») tampoco');
    sql(`update help_requests set reason = 'sifui', status = 'open' where operation_id = (select id from operations where number = '${v3}')`); await ficha(); await visE(m.getByText(/Booking es una solicitud/)); ok(true, 'ni la que dice que sí fue, mientras se resuelve');

    console.log('D · Solo mis pacientes');
    poner('call_after_noshow', false); poner('new_patients', false); sql(`update operations set details = details || '{"vc0":1}', status = 'cancelled' where user_id = '${PAC}' and business_id = '${S}' and kind = 'appointment' and status = 'done' and coalesce(status_detail, '') <> 'noshow'`);
    await ficha(); await visE(m.getByText(/Por ahora solo atiende a sus pacientes\. Si ya eres paciente, llama/)); r = await pedir(); ok(!r.creo && /solo atienden a quien ya fue antes/.test(r.t), 'quien solo faltó no es paciente: ni la ficha ni el servidor');
    sql(`update operations set details = details || jsonb_build_object('nl', jsonb_build_object('hasta', now() - interval '1 day')) where number = '${v3}'; update help_requests set status = 'resolved', closed_by = 'system', resolved_at = now() where operation_id = (select id from operations where number = '${v3}')`);
    await ficha(); await visE(m.getByText(/si ya eres paciente, pide tu cita aquí/)); ok(true, 'quedó que sí fue: es paciente de ahí'); sql(`update operations set details = details - 'nl' where number = '${v3}'`);
    const fue = cita({ detail: null }); await ficha(); await visE(m.getByText(/si ya eres paciente, pide tu cita aquí/)); await clic(m.getByText(NOM, { exact: true })); await visE(m.getByRole('button', { name: 'Elegir hora' })); r = await pedir(); ok(r.creo, 'quien ya fue pide su cita aquí');
    sql(`update operations set details = details || '{"vc":"nl"}' where user_id = '${PAC}' and business_id = '${S}' and status in ('pending', 'confirmed')`); poner('new_patients', true);

    const barrido = async (n) => { for (let i = 0; i < 45 && op(n, 'status') !== 'expired'; i++) { await m.goto(B + `/cita/${fue}`); await m.waitForTimeout(2000); } }; // el de la app: una vez por minuto
    console.log('E · A los 6 meses se borra');
    const vieja = cita({ hace: '6 months 2 days' }), avisoDe = (n, hace) => sql(`insert into notifications (user_id, tpl, title, body, href, ref_kind, ref_id, created_at) values ('${PAC}', 'sal_cita_noshow', 'x', 'x', '/cita/${n}', 'appointment', '${n}', now() - interval '${hace}')`), hayAviso = (n) => sql(`select count(*) from notifications where tpl = 'sal_cita_noshow' and ref_id = '${n}'`), casi = cita({ hace: '5 months 20 days' }), hecha = cita({ detail: null, hace: '8 months' });
    avisoDe(vieja, '6 months 2 days'); avisoDe(casi, '5 months 20 days');
    sql(`update operations set details = details || jsonb_build_object('nl', jsonb_build_object('hasta', now() - interval '6 months')) where number = '${vieja}'`);
    await barrido(vieja); for (let i = 0; i < 45 && hayAviso(vieja) !== '0'; i++) { await m.goto(B + `/cita/${fue}`); await m.waitForTimeout(2000); } ok(op(vieja, `details ? 'nl'`) === 'f', 'su espera se borra con ella'); ok(hayAviso(vieja) === '0' && hayAviso(casi) === '1', 'S-121 · su aviso se va con la marca; el que no cumplió su plazo sigue'); sql(`delete from notifications where tpl = 'sal_cita_noshow' and ref_id = '${casi}'`);
    ok(op(vieja, `status || '|' || status_detail || '|' || (done_at is null) || '|' || (updated_at < now() - interval '1 minute')`) === 'expired|sinmarcar|true|true', 'la marca ya no está; la cita sigue');
    ok(op(casi, 'status_detail') === 'noshow' && op(hecha, 'status') === 'done', 'lo que no llegó a su plazo, y lo demás, igual');
    await m.goto(B + `/cita/${vieja}`); await visE(m.getByText('Tu cita ya pasó')); ok(!/no marcó|No llegaste|sin marcar/i.test(await m.locator('body').innerText()), 'y la persona lee que ya pasó, nada más'); await foto(m, 'vieja-m');

    console.log('F · A la vez que «Voy tarde»');
    sql(`update booking_policies set tolerance_min = 5 where business_id = '${S}'`);
    const f = cita({ st: 'confirmed', detail: null, hace: '0 minutes', min: 9 });
    await m.goto(B + `/cita/${f}`); await clic(m.getByRole('button', { name: 'Voy tarde' })); const min = await visE(m.getByRole('button', { name: /10 min/ }));
    await con.goto(B + `/panel/${S}/hoy?det=cita:${f}`); const nl = await visE(det.getByRole('button', { name: 'No llegó', exact: true }));
    await nl.click(); const seguro = await visE(det.getByRole('button', { name: 'Sí, no llegó', exact: true })); await Promise.all([min.click(), seguro.click()]); await new Promise((x) => setTimeout(x, 2500));
    let fin = op(f, `coalesce(status_detail, '-') || '|' || coalesce(details->>'late', '-')`); if (fin === '-|-') { const env = m.getByRole('button', { name: /Avisar|Enviar/ }); if (await env.count()) { await (await visE(env)).click(); await new Promise((x) => setTimeout(x, 1500)); fin = op(f, `coalesce(status_detail, '-') || '|' || coalesce(details->>'late', '-')`); } }
    ok(fin === 'noshow|-' || fin === '-|10', `gana una sola (${fin})`);
    const h = cita({ st: 'confirmed', detail: null, hace: '0 minutes', min: 9 }); await con.goto(B + `/panel/${S}/hoy?det=cita:${h}`); await clic(det.getByRole('button', { name: 'No llegó', exact: true })); await clic(det.getByRole('button', { name: 'Sí, no llegó', exact: true })); await hasta(() => op(h, 'status_detail') === 'noshow', 'marcarlo');
    ok(sql(`select string_agg(action || ' ' || after::text, ';') from audit_entries where target_id = '${S}' and after->>'cita' = '${h}'`) === `cita.cerrada {"cita": "${h}", "estado": "Cerrada"}`, 'la auditoría, que no se borra, dice «Cerrada» y no quién faltó'); ok(pasos(h) === 'sent,done' && !/llegó|no-show/i.test(sql(`select string_agg(coalesce(e.note::text, ''), ' ') from operation_events e join operations o on o.id = e.operation_id where o.number = '${h}'`)), 'la línea de tiempo tampoco');
    const g = cita({ st: 'confirmed', detail: null, hace: '0 minutes', min: 9 }); sql(`update operations set details = details || '{"late":10}' where number = '${g}'`);
    await con.goto(B + `/panel/${S}/hoy?det=cita:${g}`); await clic(det.getByRole('button', { name: 'No llegó', exact: true })); await clic(det.getByRole('button', { name: 'Sí, no llegó', exact: true })); await visE(con.getByText(/Espera hasta las/)); ok(op(g, 'status') === 'confirmed', 'avisó que llega tarde: el consultorio espera esos minutos');
    ok(!err.length, 'sin errores en el navegador ' + err.join(' · '));
  } catch (e) { for (const [n, p] of [['m', m], ['con', con]]) await p.screenshot({ path: OUT + `docnl-FALLO-${n}.png` }).catch(() => 0); throw e; }
  finally { sql(`update operations set status = 'done', details = details - 'vc0' where details ? 'vc0'`); limpiar(true); await b.close(); }
  if (sql(`select count(*) from operations where user_id = '${PAC}' and business_id = '${S}' and kind = 'appointment' and status = 'done'`) !== antes) throw new Error('la prueba no dejó la historia como estaba');
  console.log(`\n${bien} comprobaciones ✓`);
})().catch((e) => { console.error(e.message); process.exit(1); });
