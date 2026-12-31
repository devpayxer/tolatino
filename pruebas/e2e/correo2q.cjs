const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const { requiere } = require('../lib/requiere.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 24; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await l.page().locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)); };
const MARI = "(select id from users where phone='+15705550122')";
const EMAIL = 'marisol.prueba@example.com';
const prev = { email: sql(`select coalesce(email::text, '') from users where id = ${MARI}`), verif: sql(`select email_verified from users where id = ${MARI}`), prefs: sql(`select notif_prefs::text from users where id = ${MARI}`) };
const restaurar = () => { try { sql(`update users set email = nullif('${prev.email}', ''), email_verified = ${prev.verif === 't'}, notif_prefs = '${prev.prefs}'::jsonb where id = ${MARI}`); } catch {} };
(async () => {
  sql(`update users set email = null, email_verified = false where id = ${MARI}`);
  sql(`delete from email_verifications where user_id = ${MARI}`); // base local de pruebas: el límite de 3 por hora empieza de cero
  const b = await chromium.launch(); const err = [];
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true })).newPage(); globalThis.__p = [m];
  m.on('pageerror', e => err.push(e.message)); m.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push('console ' + x.text()); });
  await entrar(m, '5705550122'); await m.goto(B + '/cuenta/perfil'); await m.getByText('CORREO').first().waitFor();
  await (await vis(m.getByPlaceholder('ana@correo.com'))).fill(EMAIL); await clic(m.getByRole('button', { name: 'Guardar cambios' }));
  await m.getByText('Confirma tu correo').first().waitFor(); ok(sql(`select email::text || '|' || email_verified from users where id = ${MARI}`) === `${EMAIL}|false`, 'correo guardado sin verificar');
  await clic(m.getByText('Mandar el enlace', { exact: true })); await m.getByText('Abrir el enlace', { exact: true }).first().waitFor();
  ok(sql(`select status from email_outbox where tpl = 'verify' and user_id = ${MARI} order by id desc limit 1`) === 'pruebas', 'el correo de confirmar queda en modo pruebas (no sale)');
  await m.screenshot({ path: OUT + 'q1-perfil-m.png', fullPage: true });
  await clic(m.getByText('Abrir el enlace', { exact: true })); await m.getByText('Tu correo está confirmado').first().waitFor();
  ok(sql(`select email_verified from users where id = ${MARI}`) === 't', 'correo confirmado'); const url = m.url();
  await m.goto(url); await m.getByText('Ese enlace no sirve').first().waitFor(); ok(true, 'el enlace sirve una sola vez');
  await m.screenshot({ path: OUT + 'q2-enlace-m.png', fullPage: true });
  // recibo de pedido: Pedro marca Entregado
  // 20 nov · Un pedido para recoger de Marisol en Sabor Dominicano: lo hace menu2b de punta a punta (con el CI repartido en partes, menu2b
  // puede correr en otra base).
  const num = requiere('menu2b', () => sql(`select number from operations where user_id = ${MARI} and business_id = '${BIZ}' and kind = 'order' and mode = 'pickup' order by id desc limit 1`), { que: 'un pedido para recoger de Marisol' });
  const op = sql(`select id from operations where number = '${num}' and business_id = '${BIZ}'`);
  sql(`update operations set status = 'confirmed', stage = 'ready', done_at = null where id = ${op}`); sql(`delete from email_outbox where idem_key = 'rcpt-ord-${op}'`);
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p.push(p); p.on('pageerror', e => err.push(e.message));
  await entrar(p, '5705550133'); await p.goto(B + `/panel/${BIZ}/clientes?det=ped:${num}`); await clic(p.locator('[data-screen-label="Panel v2 · detalle"]').getByRole('button', { name: 'Entregado' })); await p.getByText('Anotado · Entregado.').first().waitFor();
  ok(sql(`select status || '|' || tpl from email_outbox where idem_key = 'rcpt-ord-${op}'`) === 'pruebas|receipt_order', 'recibo del pedido en la bandeja');
  ok(sql(`select subject from email_outbox where idem_key = 'rcpt-ord-${op}'`).startsWith(`Recibo de tu pedido #${num}`), 'asunto del recibo');
  // reservación confirmada
  // 9b-3 · Una reservación futura de Marisol en Sabor Dominicano: la hace rsv2e de punta a punta (antes se daba por hecho que ya había corrido).
  const rn = requiere('rsv2e', () => sql(`select number from operations where user_id = ${MARI} and business_id = '${BIZ}' and kind = 'table' and scheduled_at > now() order by id desc limit 1`), { que: 'una reservación futura de Marisol' });
  // 9b-3 · Pendiente de verdad: sin respuesta y con tiempo para contestar (la de rsv2e podía venir ya contestada o vencida).
  sql(`update operations set status = 'pending', status_detail = null, cancelled_at = null, answered_at = null, confirmed_at = null, scheduled_at = ((now() at time zone 'America/New_York')::date + 2 + time '19:00') at time zone 'America/New_York', respond_by = now() + interval '30 minutes' where number = '${rn}'`);
  // 26 dic · A las 7 PM, con el restaurante abierto: rsv2e la deja a la hora en que corre, y de mañana, con el local cerrado, el panel hace bien en no confirmarla.
  // 21 nov · La confirmación de mesa lleva su llave (rcpt-tbl-<operación>-<hora>): en la segunda vuelta sobre la misma base la reservación es la misma
  // y el correo ya estaba, así que no salía otro. Como con el recibo del pedido de arriba, se quita el de la vuelta anterior.
  sql(`delete from email_outbox where idem_key like 'rcpt-tbl-' || (select id from operations where number = '${rn}' and business_id = '${BIZ}') || '-%'`);
  await p.goto(B + `/panel/${BIZ}/clientes?t=rsv&det=rsv:${rn}`); await clic(p.locator('[data-screen-label="Panel v2 · detalle"]').getByRole('button', { name: 'Confirmar' })); await p.waitForTimeout(1500);
  ok(sql(`select count(*) from email_outbox where tpl = 'receipt_table' and user_id = ${MARI} and created_at > now() - interval '1 minute'`) === '1', 'confirmación de mesa por correo');
  // Recibos apagado: no llega
  sql(`update users set notif_prefs = notif_prefs || '{\"mailR\": false}'::jsonb where id = ${MARI}`);
  sql(`update operations set status = 'confirmed', stage = 'ready', done_at = null where id = ${op}`); sql(`delete from email_outbox where idem_key = 'rcpt-ord-${op}'`);
  await p.goto(B + `/panel/${BIZ}/clientes?det=ped:${num}`); await clic(p.locator('[data-screen-label="Panel v2 · detalle"]').getByRole('button', { name: 'Entregado' })); await p.getByText('Anotado · Entregado.').first().waitFor();
  ok(sql(`select count(*) from email_outbox where idem_key = 'rcpt-ord-${op}'`) === '0', 'con Recibos apagado no se manda');
  // Super Admin › Correos
  const a = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); globalThis.__p.push(a); a.on('pageerror', e => err.push(e.message));
  await entrar(a, '5705550199'); await a.goto(B + '/admin/notificaciones?tab=mail'); await a.getByText('Mesa confirmada', { exact: true }).first().waitFor();
  ok(!(await vis(a.getByText(EMAIL).first())), 'el correo sale enmascarado en la lista'); ok(!!(await vis(a.getByText('m***@example.com').first())), 'máscara m***@example.com');
  await a.screenshot({ path: OUT + 'q3-admin-correos-d.png', fullPage: true });
  ok(!(await vis(a.getByText('Mesa confirmada · Sabor Dominicano').first())), 'la lista dice el tipo de correo, no su asunto (S-73)');
  await clic(a.getByText('Confirma tu correo', { exact: true }).first()); await a.getByText('NOTIFICACIONES · CORREO').first().waitFor();
  ok(await a.locator('iframe').count() === 0 && !/correo\?t=/.test(await a.content()), 'lo que dice el correo no se le enseña al equipo, tampoco el enlace de confirmar (S-73)');
  await a.goto(B + '/admin/notificaciones?tab=mail'); await clic(a.getByText('Mesa confirmada', { exact: true }).first()); await a.waitForTimeout(800);
  await a.screenshot({ path: OUT + 'q4-correo-d.png', fullPage: true });
  ok(err.length === 0, 'sin errores: ' + err.join(' | ')); restaurar(); await b.close(); console.log('OK');
})().catch(async e => { console.error(e); try { for (const p of globalThis.__p || []) { await p.screenshot({ path: OUT + 'fail-' + Math.random().toString(36).slice(2, 6) + '.png' }); console.log('url', p.url()); } } catch {} restaurar(); process.exit(1); });
