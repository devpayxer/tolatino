// DO-3 · «Ocultar lo de Doctores en Mi cuenta» (lib/mi-cuenta.ts › resumen, migración 1084): un teléfono que usa más de una persona de la familia.
//   A · apagado, la portada nombra al consultorio.   B · se enciende en Privacidad: ni en la pantalla ni en el HTML sale el consultorio, el servicio ni el mensaje; lo que espera respuesta se dice
//   sin nombre; lo de otras categorías sigue.   C · Reservas y Mensajes no cambian.   D · solo la persona lo cambia; otra cuenta no se entera; se apaga y vuelve.
// Uso: node pruebas/e2e/doc-ocultar.cjs   (base y app arriba).
const ENT = require('../lib/entorno.cjs');
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, S = 'centro-medico-quisqueya', TEL = require('../lib/negocio-nuevo.cjs').telLibre();
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1 -q`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const visE = async (l) => { for (let i = 0; i < 60; i++) { const n = await l.count(); for (let k = 0; k < n; k++) if (await l.nth(k).isVisible()) return l.nth(k); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const hasta = async (f, m, s = 30) => { for (let i = 0; i < s; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 500)); } throw new Error('no pasó: ' + m); };

const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${TEL}', now(), 'Rosa', 'Prueba', 'hzl', true) returning id`).split('\n')[0];
const [HOGAR, HNOM] = sql(`select id || '|' || name from businesses where category_id = 'NEG-HOGAR' and city_id = 'hzl' and status = 'active' order by id limit 1`).split('|');
const SNOM = sql(`select name from businesses where id = '${S}'`), SERV = 'Consulta de prueba reservada', MSG = 'Trae tu tarjeta del plan de prueba';
const cita = (neg, svc, st, dias, detail) => { const num = `C-${sql(`select nextval('operations_appt_seq')`)}`;
  sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, answered_at)
    values ('${num}', 'appointment', 'hzl', '${neg}', '${U}', '${st}', ${detail ? `'${detail}'` : 'null'}, now() + interval '${dias} days', ${st === 'done' ? 'now()' : 'null'}, 30, 0, '{"svc": {"es": "${svc}", "en": "${svc}"}, "k": "fijo", "vc": "ocultar"}'::jsonb, 0, 0, 0, 'local', gen_random_uuid(), true, now())`); return num; };
const limpiar = () => sql(`set session_replication_role = replica; delete from operation_events where operation_id in (select id from operations where details->>'vc' = 'ocultar'); delete from operations where details->>'vc' = 'ocultar';
  delete from chat_threads where user_id = '${U}'; set session_replication_role = origin`);

(async () => {
  limpiar();
  cita(S, SERV, 'confirmed', 3); cita(S, SERV, 'done', -1); cita(HOGAR, 'Destapar un drenaje', 'confirmed', 4);
  sql(`insert into chat_threads (user_id, business_id, city_id, last_from, last_text, user_unread) values ('${U}', '${S}', 'hzl', 'business', '${MSG}', 1)`);
  const b = await chromium.launch(), err = [], M = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, D = { viewport: { width: 1440, height: 900 } };
  const abre = async (tel, o) => { const p = await (await b.newContext(o)).newPage(); await entrar(p, tel); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const m = await abre(TEL, M), foto = (p, n) => p.screenshot({ path: OUT + `dococ-${n}.png`, fullPage: true }), estado = () => sql(`select health_hidden from users where id = '${U}'`);
  const crudo = (p, r) => p.evaluate(async (r) => (await fetch(r, { headers: { accept: 'text/html' } })).text(), r), delata = (h) => [SNOM, S, SERV, MSG].filter((x) => h.includes(x)), fila = (p) => p.getByRole('switch', { name: /Ocultar lo de Doctores|Hide Doctors/ });
  try {
    console.log('A · Apagado');
    await m.goto(B + '/cuenta'); let h = await crudo(m, '/cuenta'); ok(h.includes(SNOM) && h.includes(SERV) && h.includes(MSG) && h.includes(HNOM), 'la portada nombra al consultorio, el servicio y el mensaje');

    console.log('B · Encendido en Privacidad');
    const irA = async (href) => { await m.evaluate((h) => { window.next.router.push(h); }, href); await m.waitForURL('**' + href); };
    await irA('/cuenta/ajustes/privacidad'); await (await visE(fila(m))).click(); await hasta(() => estado() === 't', 'se guardó'); await visE(m.getByText('OCULTO EN LA PORTADA'));
    await m.goBack(); await m.waitForURL('**/cuenta'); await visE(m.getByText('Tienes un mensaje nuevo')); ok(await m.getByText(SNOM).count() === 0, '«Atrás» no enseña la portada de antes'); await m.goto(B + '/cuenta/ajustes/privacidad'); await visE(m.getByText('OCULTO EN LA PORTADA')); await foto(m, 'privacidad');
    h = await crudo(m, '/cuenta'); ok(delata(h).length === 0, `el HTML de la portada no trae nada del consultorio (${delata(h)})`); ok(h.includes(HNOM), 'lo de otra categoría sigue');
    await m.goto(B + '/cuenta'); await visE(m.getByText('Tienes un mensaje nuevo')); ok(true, 'el mensaje se dice sin nombre'); await foto(m, 'portada');
    const alt = cita(S, SERV, 'change_proposed', 5); await m.reload(); await (await visE(m.getByText('Una reserva espera tu respuesta'))).click(); await m.waitForURL('**/cuenta/citas'); ok(true, 'lo que espera respuesta lleva a Reservas, sin decir de quién'); void alt;
    sql(`set session_replication_role = replica; delete from operations where details->>'vc' = 'ocultar' and business_id = '${HOGAR}'; set session_replication_role = origin`);
    await m.goto(B + '/cuenta'); await visE(m.getByText('Lo que viene está en tus accesos')); ok(await m.getByText('Tu semana está libre').count() === 0, 'con solo eso, no dice que la semana está libre');

    console.log('C · Reservas y Mensajes no cambian');
    ok((await crudo(m, '/cuenta/citas')).includes(SNOM), 'la cita sigue en Reservas'); ok((await crudo(m, '/cuenta/mensajes')).includes(MSG), 'el mensaje sigue en Mensajes');

    console.log('D · Quién lo cambia');
    ok(sql(`select count(*) from users where health_hidden and id <> '${U}'`) === '0', 'ninguna otra cuenta cambió');
    const en = await abre(TEL, D); await en.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await en.goto(B + '/cuenta/ajustes/privacidad'); await visE(en.getByText('HIDDEN ON THE FRONT PAGE')); await foto(en, 'privacidad-en-d'); await en.goto(B + '/cuenta'); await visE(en.getByText("What's next is in your shortcuts")); await foto(en, 'portada-en-d'); ok(true, 'en inglés y en computadora');
    await m.goto(B + '/cuenta/ajustes/privacidad'); await (await visE(fila(m))).click(); await hasta(() => estado() === 'f', 'se apagó'); ok((await crudo(m, '/cuenta')).includes(SNOM), 'apagado, vuelve a salir');
    ok(err.length === 0, `sin errores en la página: ${err.join(' | ')}`);
    console.log('OK');
  } catch (e) { console.error(String(e.stack || e).slice(0, 900)); await foto(m, 'fallo').catch(() => {}); process.exitCode = 1; } finally { await b.close(); limpiar(); }
})();
