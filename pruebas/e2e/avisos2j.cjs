const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122'); // lo que Marisol pidió en otras pruebas no cuenta en su tope de hoy (24 dic)
// 9b-1 · El SMS que se espera sale de la regla del servidor (de noche, lo que no es crítico espera: «silencio»).
const { smsEsperado } = require('../lib/negocio-nuevo.cjs');
const { fila: filaDe, botonDeFila } = require('../lib/fila.cjs');
const { hidratado } = require('../lib/hidratado.cjs'); // 9 dic · clic antes de hidratar = clic perdido (WebKit da «load» antes; CI 48248898324, iPad)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 20; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
// 9 dic (CI 48248898324) · Lo que este arranque vence a mano (respond_by al pasado) solo avisa cuando un barrido lo cierra; si ese barrido llega
// después de dejar la bandeja leída (la portada barre las mesas de Marisol), cae un aviso de más («rsv_exp» de una mesa que otra prueba dejó
// pendiente) y «2 avisos sin leer» da 3. Se cierra aquí con el barrido central, ANTES de dejar la bandeja limpia.
const barrido = () => JSON.parse(execSync(`curl -s -X POST -H 'x-barrido-token: ${ENT.TOK}' ${B}/api/interno/barrido`).toString());
const visible = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const MARISOL = "(select id from users where phone='+15705550122')", PEDRO = "(select id from users where phone='+15705550133')", ANA = "(select id from users where phone='+15705550199')";
// 23 dic (revisión del plazo) · El texto que sale en «Nueva solicitud de cita» (0599): la prueba lo edita y apaga su push, y lo deja como lo pone la migración.
const PLAZO_ES = '{cliente} pide {servicio} el {dia} a las {hora}{con}. Contesta antes de {vence}.';
const citaDeFabrica = () => sql(`update notif_templates set body_plazo = jsonb_set(body_plazo, '{es}', to_jsonb('${PLAZO_ES}'::text)), push = true, edited_by = null where key = 'biz_cita'`);
const restaurar = () => { try { sql(`update business_hours set ranges='[["11:00","21:00"]]'::jsonb where business_id='${BIZ}' and module=''`); sql(`update users set notif_prefs = notif_prefs - 'ord' - 'quiet' where id = ${MARISOL}`); sql(`update notif_templates set body = jsonb_set(body, '{es}', to_jsonb('{negocio} aceptó tu pedido #{num}. Listo a las {hora}.'::text)), edited_by = null where key = 'ord_ok'`); citaDeFabrica(); } catch {} };
(async () => {
  sql(`update business_hours set ranges='[["00:00","00:00"]]'::jsonb, open=true where business_id='${BIZ}' and module=''`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id='${BIZ}'`);
  sql(`update menu_settings set pause_until = null where business_id='${BIZ}'`);
  sql(`update operations set respond_by = now() - interval '1 minute' where user_id = ${MARISOL} and status = 'pending'`);
  sql(`update delivery_settings set auto_accept=false where business_id='${BIZ}'`);
  const br = barrido(); if (!br.corrio) throw new Error('el barrido central no corrió: ' + JSON.stringify(br));
  // 8c · Un aviso que ya tuvo push no se borra (push_outbox / push_deliveries lo referencian, solo inserción): se deja leído.
  const limpiar = () => {
    sql(`delete from notifications n where user_id in (${MARISOL}, ${PEDRO}, ${ANA}) and not exists (select 1 from push_outbox o where o.notification_id = n.id)`);
    sql(`update notifications set read_at = coalesce(read_at, now()) where user_id in (${MARISOL}, ${PEDRO}, ${ANA})`);
  };
  sql(`update users set notif_prefs = notif_prefs || '{"quiet": false}'::jsonb - 'ord' where id = ${MARISOL}`);
  const b = await chromium.launch(); const err = [];
  const watch = (p, tag) => { p.on('pageerror', e => err.push(tag + ' ' + e.message)); p.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push(tag + ' console ' + x.text()); }); };
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); watch(m, 'cliente'); globalThis.__p = [m];
  await entrar(m, '5705550122');
  const pedir = async (lines) => {
    await m.goto(B + '/n/' + BIZ); await m.evaluate((l) => localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: l } })) || localStorage.setItem('tl-modo-v1', JSON.stringify({ 'sabor-dominicano': 'pickup' })), lines); /* 9b-1 · Recoger a propósito: sin elegir, sale el primer modo del negocio (Delivery si otra prueba lo encendió) */
    await m.goto(B + '/n/' + BIZ + '/pagar'); await (await hidratado(m.locator('[data-screen-label="Checkout · barra"]').getByText(/Enviar pedido/))).click();
    await m.waitForURL(/\/pedido\/\d+$/); return m.url().split('/').pop();
  };
  const FLAN = { id: '16', ch: {}, q: 1, nt: '', k: {} };
  // 9 dic (inest1) · El barrido central vence el pedido que nadie contestó aunque nadie abra una página: antes pedidos.vencer({}) salía sin hacer
  // nada con el filtro vacío (lo retenido seguía retenido). Fuera de toda página (about:blank) para que ningún barrido perezoso lo haga por él.
  const n0 = await pedir([FLAN]); await m.goto('about:blank');
  sql(`update operations set respond_by = now() - interval '1 minute' where kind = 'order' and number = '${n0}' and status = 'pending'`);
  const b0 = barrido();
  ok(b0.corrio && sql(`select o.status || '|' || (select count(*) from operation_events e where e.operation_id = o.id and e.kind = 'expired') from operations o where o.kind = 'order' and o.number = '${n0}'`) === 'expired|1', `el barrido central vence el pedido #${n0} que nadie contestó (sin abrir ninguna página), una vez`);
  limpiar();
  const n1 = await pedir([FLAN]);
  ok(await espera(() => sql(`select count(*) from notifications where user_id = ${PEDRO} and tpl = 'biz_req' and ref_id = '${n1}'`), '1') === '1', 'el negocio recibe «Nueva solicitud» (biz_req)');
  // Panel acepta → aviso al cliente
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); watch(d, 'panel'); globalThis.__p.push(d);
  await entrar(d, '5705550133'); await d.goto(B + P + '/hoy'); await d.getByText(new RegExp(`^Pedido #${n1} · Recoger$`)).first().waitFor();
  const fila = d.locator('div', { has: d.getByText(new RegExp(`^Pedido #${n1} · Recoger$`)) }).filter({ has: d.getByText('Aceptar', { exact: true }) }).last();
  await (await hidratado(fila.getByText('Aceptar', { exact: true }))).click(); await d.getByText('Marisol ya lo ve en su pedido.').waitFor();
  ok(await espera(() => sql(`select tpl || '|' || sms_status || '|' || (body like 'Sabor Dominicano aceptó tu pedido #${n1}. Listo a las %') from notifications where user_id = ${MARISOL} and ref_id = '${n1}'`), `ord_ok|${smsEsperado('ord_ok', `${MARISOL}`)}|true`) === `ord_ok|${smsEsperado('ord_ok', `${MARISOL}`)}|true`, 'aceptar → aviso ord_ok con el texto lleno; SMS «en modo pruebas»');
  // Preferencia apagada → SMS apagado (la bandeja igual)
  sql(`update users set notif_prefs = notif_prefs || '{"ord": false}'::jsonb where id = ${MARISOL}`);
  await d.goto(B + P + '/hoy?det=ped:' + n1); const det = d.locator('aside[data-screen-label="Panel v2 · detalle"]'); await hidratado(det.getByText('HISTORIAL'));
  await clic(det.getByText('Listo para recoger', { exact: true }));
  ok(await espera(() => sql(`select sms_status from notifications where user_id = ${MARISOL} and tpl = 'ord_ready' and ref_id = '${n1}'`), 'apagado') === 'apagado', 'con «Pedidos» apagado: queda en la bandeja, SMS apagado');
  // Campana con punto y bandeja
  await m.goto(B + '/'); await m.waitForTimeout(400);
  ok(sql(`select count(*) from notifications where user_id = ${MARISOL} and read_at is null`) === '2', '2 avisos sin leer');
  await m.screenshot({ path: OUT + 'j1-campana-m.png' });
  await clic(m.getByRole('button', { name: /Notificaciones|Avisos|Notifications/ }));
  await m.waitForURL(/\/avisos$/); await m.getByText('Pedido aceptado').first().waitFor();
  ok(!!(await vis(m.getByText('NUEVA').first())) && !!(await vis(m.getByText('Nuevas', { exact: true }).first())), 'bandeja: los nuevos en «Nuevas», con NUEVA');
  await m.screenshot({ path: OUT + 'j2-bandeja-m.png', fullPage: true });
  // 18 dic · Como Facebook: abrir la bandeja apaga el número (vistos); cada aviso sigue sin leer hasta tocarlo.
  ok(await espera(() => sql(`select count(*) from notifications where user_id = ${MARISOL} and read_at is null and seen_at is null`), '0') === '0'
    && sql(`select count(*) from notifications where user_id = ${MARISOL} and read_at is null`) === '2', 'abrir la bandeja los deja vistos (el número se apaga); siguen sin leer');
  await clic(m.getByText('Tu pedido está listo', { exact: true })); await m.waitForURL(new RegExp(`/pedido/${n1}$`)); ok(true, 'tocar el aviso lleva al pedido');
  ok(sql(`select count(*) from notifications where user_id = ${MARISOL} and read_at is null`) === '1', 'y ese aviso queda leído (el otro, no)');
  // Admin: plantillas, editar, probar, envíos
  const a = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); watch(a, 'admin'); globalThis.__p.push(a);
  await entrar(a, '5705550199'); await a.goto(B + '/admin/notificaciones'); await a.getByText('PEDIDOS, RESERVACIONES Y SOLICITUDES').first().waitFor();
  await a.screenshot({ path: OUT + 'j3-admin-tpl-d.png', fullPage: true });
  const tarjeta = a.locator('div', { has: a.getByText('Pedido aceptado', { exact: true }) }).filter({ has: a.getByText('Editar español', { exact: true }) }).last();
  await (await hidratado(tarjeta.getByText('Editar español', { exact: true }))).click();
  const area = await visible(a.locator('textarea')); await area.fill('{negocio} aceptó tu pedido #{num}. Listo a las {hora}. {propina}');
  await (await vis(a.getByRole('textbox').last())).fill('Prueba de texto');
  await clic(a.getByText('Guardar', { exact: true })); await a.getByText(/no conoce \{propina\}/).first().waitFor(); ok(true, 'editar: rechaza una variable que no existe');
  await area.fill('{negocio} aceptó tu pedido #{num}. Estará listo a las {hora}.');
  await clic(a.getByText('Guardar', { exact: true })); await a.getByText(/Guardada/).first().waitFor();
  ok(sql(`select body->>'es' from notif_templates where key = 'ord_ok'`) === '{negocio} aceptó tu pedido #{num}. Estará listo a las {hora}.', 'editar: guardada');
  ok(sql(`select count(*) from audit_entries where action = 'notificaciones.plantilla' and at > now() - interval '1 minute'`) !== '0', 'editar: queda en la auditoría');
  await a.getByText('EDITADA').first().waitFor();
  const t2 = a.locator('div', { has: a.getByText('Pedido aceptado', { exact: true }) }).filter({ has: a.getByText('Probar en mi teléfono', { exact: true }) }).last();
  await t2.getByText('Probar en mi teléfono', { exact: true }).click(); await a.getByText(/Enviada a tu bandeja/).first().waitFor();
  ok(sql(`select body from notifications where user_id = ${ANA} and tpl = 'ord_ok' order by id desc limit 1`) === 'Sabor Dominicano aceptó tu pedido #1042. Estará listo a las 7:30 PM.', 'probar: llega a mi bandeja con valores de muestra');
  // 23 dic (0599) · Lo que se ve y se edita en «Nueva solicitud de cita» es lo que recibe el negocio, con {vence}; y tocar «Push» no lo cambia por el de los minutos.
  citaDeFabrica(); await a.goto(B + '/admin/notificaciones'); await a.getByText('PEDIDOS, RESERVACIONES Y SOLICITUDES').first().waitFor();
  const CITA = /^\{cliente\} pide \{servicio\} (para )?el \{dia\}/, deCita = (b) => botonDeFila(a, CITA, b);
  const probada = async (re, m) => { const n0 = sql(`select coalesce(max(id), 0) from notifications where user_id = ${ANA}`); await (await hidratado(deCita('Probar en mi teléfono'))).click();
    const cuerpo = () => sql(`select body from notifications where user_id = ${ANA} and tpl = 'biz_cita' and id > ${n0} order by id desc limit 1`); let x = ''; for (let i = 0; i < 40 && !(x = cuerpo()); i++) await new Promise((r) => setTimeout(r, 250)); ok(re.test(x) && !/[{}]/.test(x), `${m}: «${x}»`); };
  ok((await filaDe(a, CITA).innerText()).includes(PLAZO_ES), 'cita: se ve el texto que sale, «Contesta antes de {vence}»');
  await (await hidratado(deCita('Apagar push'))).click(); await (await visible(a.getByRole('textbox').last())).fill('Prueba de push'); await clic(a.getByText('Guardar', { exact: true })); 
  ok(await espera(() => sql(`select push || '|' || (edited_by is not null) from notif_templates where key = 'biz_cita'`), 'false|true') === 'false|true', 'cita: push apagado'); await a.goto(B + '/admin/notificaciones');
  await probada(/Contesta antes de las 4:30 PM del 14\/11\.$/, 'tocar «Push» no cambia el texto');
  await (await hidratado(deCita('Editar español'))).click(); const areaC = await visible(a.locator('textarea')); ok((await areaC.inputValue()) === PLAZO_ES, 'editar: abre con el texto que sale');
  await areaC.fill('{cliente} pide {servicio} el {dia} a las {hora}{con}. Responde en {min} minutos.'); await (await vis(a.getByRole('textbox').last())).fill('Prueba de texto');
  await clic(a.getByText('Guardar', { exact: true })); await a.getByText(/no conoce \{min\}/).first().waitFor(); ok(true, 'editar: rechaza los minutos, que ya no son su plazo');
  await areaC.fill('{cliente} pide {servicio} para el {dia} a las {hora}{con}. Tienes hasta antes de {vence}.'); await clic(a.getByText('Guardar', { exact: true })); await a.getByText(/Guardada/).first().waitFor();
  ok(sql(`select (body_plazo->>'es') || '|' || (body->>'es' like '%{min}%') from notif_templates where key = 'biz_cita'`) === '{cliente} pide {servicio} para el {dia} a las {hora}{con}. Tienes hasta antes de {vence}.|true', 'editar: guarda el texto que sale; el de respaldo no se toca');
  ok(sql(`select (before->>'es') like '%{vence}.' and (after->>'es') like '%Tienes hasta%' from audit_entries where action = 'notificaciones.plantilla' and target_id = 'biz_cita' order by id desc limit 1`) === 't', 'editar: la auditoría dice el antes y el después');
  await a.goto(B + '/admin/notificaciones'); await probada(/para el 14\/11 a las 7:30 PM con Luis\. Tienes hasta antes de las 4:30 PM del 14\/11\.$/, 'probar: sale el texto editado');
  citaDeFabrica();
  await a.goto(B + '/admin/notificaciones?tab=log'); await a.getByText('SMS EN PRUEBAS').first().waitFor(); ok(!!(await vis(a.getByText('SMS APAGADO').first())), 'envíos: estado del SMS por aviso');
  await a.screenshot({ path: OUT + 'j4-admin-log-d.png', fullPage: true });
  await a.goto(B + '/admin/notificaciones?tab=rules'); await a.getByText('Horas de silencio').first().waitFor(); ok(true, 'reglas');
  // Móvil admin
  const am = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); watch(am, 'admin-m'); globalThis.__p.push(am);
  await entrar(am, '5705550199'); await am.goto(B + '/admin/notificaciones'); await am.getByText('Pedido aceptado').first().waitFor(); await am.screenshot({ path: OUT + 'j5-admin-m.png' }); // 4 dic: sin fullPage: con los avisos de 9w la lista en teléfono pasa el alto que Chromium puede capturar («Unable to capture screenshot», dos veces en main 47337047441); la captura es evidencia, no una comprobación
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); restaurar(); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png' }); console.log('url', p.url()); } } catch {} restaurar(); process.exit(1); });
