// admin-menores · Hallazgos de la revisión de pantallas (23 dic), un paso por punto, en pantalla: ADM-1 (casos de eventos ya decididos, cerrados en la semilla) ·
// ADM-3 (ÚLTIMA VEZ de quien usa la app) · ADM-8 (código de boletos en Transacciones) · ADM-9 (hoja «Devolver»: título, monto debajo, teclado decimal, sin
// contador) · ADM-12 (auditoría sin «[object Object]») · ADM-13 («Take next») · ADM-14 (la caja sigue a ?q=) · TAR-5 («1 VOTO») · TAR-6 (pestaña de Vecinos).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); return api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
const clic = async (l) => { ok(await espera(async () => !!(await vis(l))), `se ve ${l}`); await (await vis(l)).click(); };
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);

(async () => {
  const { requiere } = require('../lib/requiere.cjs');
  const { telefonoLibre } = require('../lib/telefono-libre.cjs');
  // Lo que otras pruebas dejan hecho (flujo real): un boleto con código, un depósito con tarjeta y una encuesta con un solo voto.
  const conCodigo = () => sql(`select o.number || '|' || d.code from operations o join ticket_holds h on h.operation_id = o.id join discount_codes d on d.id = h.code_id where o.kind = 'tickets' and o.discount_cents > 0 and o.sent_at > now() - interval '60 days' order by o.id desc limit 1`);
  const [BOL, CODIGO] = requiere('evt6c', conCodigo, { que: 'una orden de boletos con código' }).split('|');
  const INS = requiere('ins4e', () => sql(`select o.number from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit' where o.kind = 'enrollment' and p.status in ('captured', 'partially_refunded') and p.amount_cents - p.refunded_cents >= 1000 and o.sent_at > now() - interval '60 days' order by o.id desc limit 1`), { que: 'un depósito cobrado' });
  // La encuesta con UN voto se hace aquí (com5a borra la suya al terminar): copia de una de la semilla, con el voto por su tabla (las reglas de la base lo cuentan).
  const VOTANTE = telefonoLibre('5705557');
  const VID = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${VOTANTE}', now(), 'Vera', 'Vota', 'hzl', 'es', true) returning id`).split('\n')[0];
  sql(`insert into community_profiles (user_id) values ('${VID}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = now(), adult = true, adult_ok_at = now(), welcome_at = now() where user_id = '${VID}'`);
  const ENC = sql(`insert into com_posts (city_id, author_kind, author_user_id, geom, kind, body, status, poll_options, poll_counts, poll_ends_at) select city_id, author_kind, author_user_id, geom, 'encuesta', body, 'visible', poll_options, array_fill(0, array[cardinality(poll_options)]), now() + interval '1 day' from com_posts where kind = 'encuesta' and status = 'visible' and author_kind = 'user' order by id limit 1 returning id`).split('\n')[0];
  sql(`insert into com_poll_votes (post_id, user_id, opt) values (${ENC}, '${VID}', 0)`);

  const b = await chromium.launch(); const err = [];
  const nueva = async (w, h, lang) => { const c = await b.newContext({ viewport: { width: w, height: h } }); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const ad = await nueva(1360, 900); await entrar(ad, '5705550199');
  const mov = await nueva(390, 844); await entrar(mov, '5705550199');

  // ADM-1 · La semilla cierra los casos de los eventos que ya decidió.
  await ad.goto(B + '/admin/colas?cola=evt'); await ad.locator('body').waitFor();
  ok(sql(`select count(*) from queue_items q join events e on e.id::text = q.subject_id join businesses bz on bz.id = e.business_id where q.queue = 'evt' and q.subject_kind = 'event' and q.status = 'open' and bz.is_demo and e.title->>'es' in ('Jueves de Bachata en Vivo', 'Festival del Sancocho', 'Taller gratis: inglés para tu entrevista de trabajo') and e.status in ('live', 'changes') and e.pending_status is distinct from 'review'`) === '0', 'ADM-1: ningún caso abierto de un evento de ejemplo ya decidido');
  ok(!(await texto(ad)).includes('Taller gratis: inglés para tu entrevista'), 'ADM-1: la cola no los ofrece');

  // ADM-3 · La actividad de la sesión escribe users.last_seen_at (solo si tiene más de 10 min) y el 360° ya no dice «nunca».
  const TEL = telefonoLibre('5705556'), v = await nueva(390, 844); await entrar(v, TEL);
  const U = uid(TEL);
  ok(sql(`select last_seen_at is not null from users where id = '${U}'`) === 't', 'ADM-3: el alta pone la última vez');
  sql(`update users set last_seen_at = null where id = '${U}'`);
  await v.goto(B + '/avisos'); await v.locator('body').waitFor();
  ok(await espera(() => sql(`select last_seen_at > now() - interval '1 minute' from users where id = '${U}'`) === 't'), 'ADM-3: usar la app la pone');
  sql(`update users set last_seen_at = now() - interval '3 minutes' where id = '${U}'`);
  await v.goto(B + '/cuenta'); await v.locator('body').waitFor();
  ok(sql(`select last_seen_at < now() - interval '2 minutes' from users where id = '${U}'`) === 't', 'ADM-3: con menos de 10 min no se vuelve a escribir');
  await mov.goto(B + `/admin/usuarios/${U}`);
  ok(await contiene(mov, 'ÚLTIMA VEZ') && !/ÚLTIMA VEZ\s*nunca/i.test(await texto(mov)), 'ADM-3: el 360° no dice «nunca»');

  // ADM-8 · El código de boletos, nunca «cupón null».
  await ad.goto(B + `/admin/transacciones?tab=bol&q=${BOL}`);
  ok(await contiene(ad, `cupón ${CODIGO}`) && !(await texto(ad)).includes('cupón null'), 'ADM-8: la fila dice el código usado');
  await ad.screenshot({ path: OUT + 'am-adm8-d.png', fullPage: true });

  // ADM-9 · Devolver: el título primero, el monto debajo, teclado decimal y sin contador.
  await mov.goto(B + `/admin/transacciones?tab=insc&q=${INS}`);
  await clic(mov.getByRole('button', { name: 'Devolver' }));
  const monto = mov.getByLabel('MONTO EN DÓLARES', { exact: true });
  ok(await espera(async () => !!(await vis(monto))), 'ADM-9: está el campo del monto (rótulo sin contador)');
  const m = await vis(monto), h = await vis(mov.locator('h1'));
  ok((await h.boundingBox()).y < (await m.boundingBox()).y, 'ADM-9: el título va antes que el monto');
  ok((await m.getAttribute('inputmode')) === 'decimal', 'ADM-9: teclado decimal');
  ok(!/MONTO EN DÓLARES\s*·\s*\d+\/\d+/.test(await texto(mov)), 'ADM-9: sin contador de letras');
  await mov.screenshot({ path: OUT + 'am-adm9-m.png', fullPage: true });

  // ADM-12 · Auditoría con objetos y listas dentro: en palabras y solo lo que cambió.
  const MOTIVO = `prueba admin-menores ${Date.now().toString(36)}`;
  sql(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, before, after, reason) values ('staff', '${uid('5705550199')}', 'cms.home', 'city_home', 'hzl', '{"aviso": null, "bloques": [{"key": "hoy", "on": true}], "igual": {"a": 1}}', '{"aviso": {"es": "Aviso de prueba", "en": "Test notice"}, "bloques": [{"key": "hoy", "on": false}], "igual": {"a": 1}}', '${MOTIVO}')`);
  await ad.goto(B + '/admin/sistema');
  ok(await contiene(ad, MOTIVO), 'ADM-12: la entrada está en Auditoría');
  const t12 = await texto(ad);
  ok(!t12.includes('[object Object]') && t12.includes('Aviso de prueba') && t12.includes('Hoy en el barrio (apagado)'), 'ADM-12: en palabras, sin [object Object]');
  ok(!t12.includes('igual:'), 'ADM-12: lo que no cambió no sale');
  await ad.screenshot({ path: OUT + 'am-adm12-d.png' });

  // ADM-13 · «Take next» con el admin en inglés.
  const en = await nueva(1360, 900, 'en'); await entrar(en, '5705550199');
  await en.goto(B + '/admin');
  ok(await contiene(en, 'Take next') && !(await texto(en)).includes('Tomar siguiente'), 'ADM-13: la barra lateral en inglés');

  // ADM-14 · Atrás: la caja dice lo que muestra la lista.
  await ad.goto(B + '/admin/usuarios');
  const caja = ad.getByLabel('Buscar usuario');
  for (const q of ['Lucía', 'Héctor']) { const de = ad.url(); await caja.fill(q); await caja.press('Enter'); ok(await espera(() => ad.url() !== de && /[?&]b=/.test(ad.url())) && !decodeURIComponent(ad.url()).includes(q), `ADM-14: busca ${q}, sin decirlo en la dirección (S-75)`); }
  await ad.goBack();
  ok(await espera(async () => !decodeURIComponent(ad.url()).includes('Lucía') && (await caja.inputValue()) === 'Lucía'), 'ADM-14: tras «Atrás», la caja dice Lucía');

  // TAR-5 · Un voto, en singular (ES y EN).
  const voto = await nueva(390, 844); await entrar(voto, VOTANTE.replace(/^\+1/, ''));
  await voto.goto(B + `/comunidad/p/${ENC}`);
  ok(await espera(async () => /\b1 VOTO\b/.test(await texto(voto))), 'TAR-5: «1 VOTO»');
  await voto.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await voto.reload();
  ok(await espera(async () => /\b1 VOTE\b/.test(await texto(voto))), 'TAR-5: «1 VOTE»');

  // TAR-6 · Tocar la pestaña «Bloqueados y silenciados» trae la lista.
  const [TV, OTRO] = sql(`select u.phone || '|' || o.id from users u join community_profiles cp on cp.user_id = u.id and cp.adult and cp.welcome_at is not null and cp.rules_ok_at is not null, lateral (select x.id from users x where x.id <> u.id and x.first_name is not null and x.status = 'active' order by x.created_at, x.id limit 1) o where u.status = 'active' and u.first_name is not null and u.phone like '+1570555%' order by u.created_at, u.id limit 1`).split('|');
  sql(`insert into user_blocks (user_id, target_user_id, kind) values ('${uid(TV.slice(2))}', '${OTRO}', 'mute') on conflict (user_id, target_user_id, kind) where removed_at is null do nothing`);
  const vec = await nueva(390, 844); await entrar(vec, TV.slice(2));
  await vec.goto(B + '/cuenta/vecinos');
  await clic(vec.getByText('Bloqueados y silenciados', { exact: true }));
  ok(await contiene(vec, 'SILENCIADO') && !(await texto(vec)).includes('No has bloqueado ni silenciado'), 'TAR-6: la pestaña trae la lista sin recargar');
  sql(`update user_blocks set removed_at = now() where user_id = '${uid(TV.slice(2))}' and target_user_id = '${OTRO}' and kind = 'mute' and removed_at is null`);

  ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
  await b.close(); console.log('OK admin-menores');
})().catch((e) => { console.error(e); process.exit(1); });
