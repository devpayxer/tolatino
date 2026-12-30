// DO-3, decisión 8 · Los mensajes con un consultorio se guardan 12 meses desde el último (lib/salud-mensajes.ts, migraciones 1085 y 1086).
//   A · a los 11 meses, un aviso neutro; la lista y las dos conversaciones dicen el día.   B · si alguien escribe, se queda.   C · con el aviso de hace 30 días se borra todo: texto, foto,
//   traducción y copia en los avisos.   D · no se toca: con una cita abierta, reportada, con otra categoría, sin aviso o con un aviso de hace menos de 30 días.
// Uso: node pruebas/e2e/doc-mensajes-plazo.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process'); const crypto = require('crypto');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', { telLibre } = require('../lib/negocio-nuevo.cjs'), TEL = telLibre();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const barrer = async () => { for (let i = 0; i < 40; i++) { const r = await (await fetch(B + '/api/interno/barrido', { method: 'POST', headers: { 'x-barrido-token': ENT.TOK } })).json();
  if (r.corrio) { const f = (r.fallas ?? []).filter((x) => x.tarea === 'saludMensajes'); if (f.length) throw new Error('el barrido falló: ' + JSON.stringify(f)); return; } await new Promise((s) => setTimeout(s, 500)); } throw new Error('el barrido no corrió'); };

const HOGAR = sql(`select id from businesses where category_id = 'NEG-HOGAR' and city_id = 'hzl' and status = 'active' order by id limit 1`), HILOS = [];
const persona = (tel) => sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${tel}', now(), 'Lidia', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
/* Una conversación de hace `hace`, con un mensaje de cada parte; `aviso`: hace cuánto se avisó. */
const hilo = (u, neg, hace, aviso = null) => {
  const t = sql(`insert into chat_threads (user_id, business_id, city_id, last_from, last_text, last_at, context, purge_notice_at) values ('${u}', '${neg}', 'hzl', 'business', 'Texto viejo de prueba', now() - interval '${hace}', '{"es":"Cita #C-1","en":"Booking #C-1"}', ${aviso ? `now() - interval '${aviso}'` : 'null'}) returning id`).split('\n')[0];
  sql(`insert into chat_messages (thread_id, sender, sender_user_id, body, created_at) values (${t}, 'user', '${u}', 'Pregunta vieja de prueba', now() - interval '${hace}'), (${t}, 'business', null, 'Texto viejo de prueba', now() - interval '${hace}')`);
  HILOS.push(t); return t; };
const est = (t) => sql(`select coalesce(last_text, '-') || '|' || (purge_notice_at is not null) || '|' || (select string_agg(coalesce(nullif(body, ''), '-'), ',' order by id) from chat_messages where thread_id = ${t}) from chat_threads where id = ${t}`);
const compa = (t) => { const k = sql(`insert into compa_conversations (number, use, surface, city_id, business_id, user_id, chat_thread_id, outcome, closed_at, is_test) select 'CP-' || (8000000 + ${t}), 'auto_reply', 'business_chat', 'hzl', business_id, user_id, id, 'self_resolved', now(), true from chat_threads where id = ${t} returning id`).split('\n')[0]; sql(`insert into compa_messages (conversation_id, city_id, sender, user_id, text) select ${k}, 'hzl', 'user', user_id, 'Pregunta vieja de prueba' from chat_threads where id = ${t}`); return k; };
const avisos = (t) => sql(`select count(*) from notifications where tpl = 'sal_msg_borrar' and ref_id = '${t}'`), VIVO = 'Texto viejo de prueba|';

(async () => {
  const U = persona(TEL), otra = () => persona(telLibre()), b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), foto = (p, n) => p.screenshot({ path: OUT + `docmp-${n}.png`, fullPage: true });
  let cita = null;
  try {
    console.log('A · El aviso');
    sql(`update compa_business_settings set enabled = false where business_id = '${S}'`); // que El Compa no conteste por el consultorio
    const a = hilo(U, S, '11 months 10 days'), uv = otra(), v = hilo(uv, S, '13 months', '31 days'), uc = otra(), c = hilo(uc, S, '13 months', '31 days'), r = hilo(otra(), S, '13 months', '31 days'), h = hilo(otra(), HOGAR, '13 months', '31 days'),
      s = hilo(otra(), S, '13 months'), p10 = hilo(otra(), S, '13 months', '10 days'), viejo = hilo(otra(), S, '13 months', '14 months');
    cita = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test)
      values ('C-' || nextval('operations_appt_seq'), 'appointment', 'hzl', '${S}', '${uc}', 'confirmed', now() + interval '3 days', 20, 0, '{"svc":{"es":"Consulta","en":"Visit"},"k":"cons"}', 0, 0, 0, 'local', gen_random_uuid(), true) returning id`).split('\n')[0];
    sql(`insert into content_reports (target_kind, target_id, reporter_user_id, reason) values ('chat', '${r}', '${U}', 'off')`);
    const llave = `privado/m/${crypto.randomUUID()}.jpg`, F = sql(`insert into media (owner_kind, owner_id, url, status, uploaded_by, private) values ('chat', (select min(id)::text from chat_messages where thread_id = ${v}), '${llave}', 'visible', '${uv}', true) returning id`).split('\n')[0];
    sql(`update chat_messages set media_id = '${F}' where id = (select min(id) from chat_messages where thread_id = ${v})`);
    const KV = compa(v);
    sql(`insert into notifications (user_id, tpl, title, body, ref_kind, ref_id) values ('${uv}', 'msg_user', 'Un consultorio te escribió', 'Texto viejo de prueba', 'chat', '${v}')`);
    await barrer();
    ok(avisos(a) === '1' && est(a).startsWith(VIVO + 'true'), 'a los 11 meses, un aviso, y todo sigue');
    const av = sql(`select title || ' ' || body from notifications where tpl = 'sal_msg_borrar' and ref_id = '${a}'`); ok(!/quisqueya|consultorio|m[eé]dic|salud/i.test(av), `el aviso no dice con quién: «${av}»`);
    await barrer(); ok(avisos(a) === '1', 'una sola vez');
    await m.goto(B + '/cuenta/mensajes'); await visE(m.getByText(/SE BORRA EL/)); await foto(m, 'lista'); ok(true, 'la lista dice cuál y qué día');
    await m.goto(B + `/cuenta/mensajes/${S}`); await visE(m.getByText(/No escribas aquí síntomas ni resultados\..*Esta conversación se borra el [a-záé]+, \d+ de [a-z]+, si/)); await foto(m, 'chat'); ok(true, 'la conversación dice qué no escribir y el día');
    const con = await abre('5705550244', D); await con.goto(B + `/panel/${S}/mensajes?det=msg:${a}`); await visE(con.getByText(/se borra el \d+ de [a-z]+, si nadie escribe antes/)); await foto(con, 'panel-d'); ok(true, 'el consultorio también ve el día');
    const en = await abre(TEL, D); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await en.goto(B + `/cuenta/mensajes/${S}`); await visE(en.getByText(/This conversation will be deleted on/)); await foto(en, 'chat-en-d'); ok(true, 'en inglés y en computadora');

    console.log('B · Si alguien escribe, se queda');
    const caja = await visE(m.getByPlaceholder(/^Escribe a /)); await caja.fill('Sigo por aquí'); await (await visE(m.getByRole('button', { name: 'Enviar' }))).click(); await visE(m.getByText('Sigo por aquí')); await m.reload(); await visE(m.getByText('Sigo por aquí'));
    ok(await m.getByText(/Esta conversación se borra el/).count() === 0 && await m.getByText('Texto viejo de prueba').count() > 0, 'ya no dice que se borra, y lo de antes sigue');

    console.log('C · Se borra');
    ok(est(v) === '-|false|-,-', `la vencida quedó vacía (${est(v)})`);
    ok(sql(`select status || '|' || url || '|' || (purged_at is not null) from media where id = '${F}'`) === 'removed|privado/borrada|true', 'su foto también');
    ok(sql(`select title || '|' || body from notifications where ref_kind = 'chat' and ref_id = '${v}' and tpl = 'msg_user'`) === 'Conversación borrada|', 'y la copia que quedó en un aviso');
    ok(sql(`select count(*) || '|' || count(text) from compa_messages where conversation_id = ${KV}`) === '1|0', 'y la que tenía El Compa');
    sql(`update users set phone_verified_at = now() where id = '${uv}'`); const mv = await abre(sql(`select right(phone, 10) from users where id = '${uv}'`), M); await mv.goto(B + `/cuenta/mensajes/${S}`); await visE(mv.getByText(/^Escríbele a /)); ok(await mv.getByText('Mensaje oculto por To’Latino.').count() === 0, 'la conversación se ve nueva, sin restos');
    await (await visE(mv.getByPlaceholder(/^Escribe a /))).fill('Hola otra vez'); await (await visE(mv.getByRole('button', { name: 'Enviar' }))).click(); await visE(mv.getByText('Hola otra vez')); await mv.goto(B + '/cuenta/mensajes'); await visE(mv.getByText(/Hola otra vez/)); ok(true, 'y se puede volver a escribir ahí');

    console.log('D · Lo que no se toca');
    ok(est(c).startsWith(VIVO), 'con una cita abierta'); ok(est(r).startsWith(VIVO), 'con un reporte abierto'); ok(est(h).startsWith(VIVO), 'con un negocio de otra categoría');
    ok(est(s).startsWith(VIVO + 'true') && avisos(s) === '1', 'sin aviso: primero avisa'); ok(est(p10).startsWith(VIVO) && avisos(p10) === '0', 'con el aviso de hace 10 días, espera'); ok(est(viejo).startsWith(VIVO) && avisos(viejo) === '1', 'un aviso de antes del último mensaje no cuenta');
    ok(err.length === 0, `sin errores en la página: ${err.join(' | ')}`);
    console.log('OK');
  } catch (e) { console.error(String(e.stack || e).slice(0, 900)); await foto(m, 'fallo').catch(() => {}); process.exitCode = 1; } finally {
    await b.close();
    sql(`set session_replication_role = replica; delete from notifications where ref_kind in ('chat', 'chat_plazo') and ref_id in ('${HILOS.join("','")}'); delete from content_reports where target_kind = 'chat' and target_id in ('${HILOS.join("','")}');
      delete from compa_messages where conversation_id in (select id from compa_conversations where chat_thread_id in (${HILOS.join(',') || 0})); delete from compa_conversations where chat_thread_id in (${HILOS.join(',') || 0});
      delete from notif_once where key like 'msg_borrar:%'; delete from chat_messages where thread_id in (${HILOS.join(',') || 0}); delete from chat_threads where id in (${HILOS.join(',') || 0}); ${cita ? `delete from operations where id = ${cita};` : ''} set session_replication_role = origin`);
  }
})();
