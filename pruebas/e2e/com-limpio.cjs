// 30 dic (MF) · Comunidad con la app nueva (cliente.limpio encendido), en teléfono 390 y computadora 1440: el muro sin cuenta y con cuenta · publicar una pregunta con foto
// (la vista previa se ve; un teléfono se rechaza) · la conversación: comentar, Me gusta, responder, «Me sirvió», editar, borrar con Deshacer · votar la publicación y una encuesta ·
// reportar · el perfil, seguir y escribirle; el chat llega sin leer · rango, tabla, monedas y Hoy en los dos anchos · en inglés · y apagado, lo de siempre.
// Cada cosa se comprueba en la base. Deja el interruptor, los datos y las cuentas como estaban.
const ENT = require('../lib/entorno.cjs'), { medios } = require('../lib/negocio-nuevo.cjs'); // medios: aquí no hay nginx que sirva las fotos
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const B = ENT.B, OUT = ENT.S + '/cap/';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { let x = null; await espera(async () => (x = await vis(l)) && await x.isEnabled()); if (!x) throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page())).slice(0, 400)); await x.click(); };
const btn = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const uid = (tel) => sql(`select id from users where phone = '+1${tel}'`);
// Lo que se sale de lado, en px; si hay, dice qué elemento (en WebKit no se puede mirar en la máquina de trabajo).
const { desborde: quien, quieta } = require('../lib/desborde.cjs'); // al cambiar de pantalla la nueva entra deslizando 26 px (limpio/Pasos.tsx): se mide ya quieta
const desborde = async (p) => { await quieta(p); const d = await quien(p); if (d.exceso > 0) console.log(`  · desborde +${d.exceso}px: ${d.quien.join(' | ') || '(nada visible)'}`); return d.exceso; };
const T0 = Date.now().toString(36), TAG = `[lco ${T0}]`, A = '5705550299', BB = '5705550288', FL = 'cliente.limpio';

(async () => {
  const antes = sql(`select enabled from feature_flags where key = '${FL}'`), UA = uid(A), UB = uid(BB), DOS = `('${UA}', '${UB}')`;
  const pon = (x) => sql(`update feature_flags set enabled = ${x} where key = '${FL}'`);
  const limpiar = () => {
    sql(`update com_comments set status = 'deleted', deleted_at = coalesce(deleted_at, now()), created_at = created_at - interval '2 days' where body like '%[lco %' and status <> 'deleted'`);
    sql(`update com_posts set status = 'deleted', deleted_at = coalesce(deleted_at, now()), created_at = created_at - interval '2 days', publish_at = publish_at - interval '2 days' where body like '%[lco %' and status <> 'deleted'`);
  };
  const SEG = () => sql(`select count(*) from follows where target_kind = 'user' and ended_at is null and ((follower_user_id = '${UA}' and target_id = '${UB}') or (follower_user_id = '${UB}' and target_id = '${UA}'))`);
  limpiar();
  for (const u of [UA, UB]) sql(`insert into community_profiles (user_id) values ('${u}') on conflict do nothing`);
  sql(`update community_profiles set rules_version = 1, rules_ok_at = coalesce(rules_ok_at, now()), adult = true, adult_ok_at = coalesce(adult_ok_at, now()), welcome_at = coalesce(welcome_at, now()) where user_id in ${DOS}`);
  sql(`update user_blocks set removed_at = now() where removed_at is null and user_id in ${DOS} and target_user_id in ${DOS}`);
  const ENTRE = `target_kind = 'user' and ended_at is null and follower_user_id in ${DOS} and target_id in ${DOS}`;
  const yaSeguian = sql(`select follower_user_id || ',' || target_id from follows where ${ENTRE}`).split('\n').filter(Boolean); sql(`delete from follows where ${ENTRE}`);
  const yaLeEscribio = sql(`select count(*) from dm_messages m join dm_threads h on h.id = m.thread_id where m.sender_user_id = '${UA}' and '${UB}' in (h.a_user_id::text, h.b_user_id::text)`); // de otra corrida: los mensajes no se borran
  pon(true);
  const E = sql(`insert into com_posts (city_id, author_kind, author_user_id, kind, body, poll_options, poll_ends_at, publish_at, created_at) values ('hzl', 'user', '${UA}', 'encuesta', '¿Qué día prefieren el mercado? ${TAG}', array['Sábado','Domingo'], now() + interval '1 day', now() - interval '2 hours', now() - interval '2 hours') returning id`).split('\n')[0];
  const br = await chromium.launch(), fallos = [];
  const persona = async (tel, w) => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 1000 }, isMobile: w < 700, hasTouch: w < 700 }); await medios(c); const p = await c.newPage(); p.on('pageerror', (e) => fallos.push(e.message)); if (tel) await entrar(p, tel); return p; };
  const nuevo = async (p) => ok(await p.locator('[data-comunidad-nueva]').count() === 1 && await desborde(p) <= 0, `${new URL(p.url()).pathname.replace(/[0-9a-f-]{30,}/, '…')}: pantalla nueva, sin desborde (${p.viewportSize().width})`);
  const com = (campo, body) => sql(`select ${campo} from com_comments where body like '%${body} ${TAG}%'`);
  try {
    // 1 · Sin cuenta
    const p0 = await persona(null, 390); await p0.goto(`${B}/comunidad`); await nuevo(p0);
    ok(!(await vis(p0.getByRole('button', { name: 'Votar a favor' }))) || await contiene(p0, 'Entra'), 'sin cuenta se mira y se invita a entrar');
    // 2 · Publicar una pregunta con foto
    const a = await persona(A, 390); await a.goto(`${B}/comunidad`); await nuevo(a); await a.goto(`${B}/comunidad/nuevo`); await nuevo(a);
    const pub = a.locator('[data-screen-label="Publicar · barra"] button'); ok(await pub.isDisabled(), 'sin escribir nada no se publica');
    await a.fill('#com-texto', `¿Quién arregla lavadoras? Llamen al 570 555 0123 ${TAG}`); await clic(pub);
    ok(await contiene(a, 'No publiques teléfonos') && sql(`select count(*) from com_posts where body like '%lavadoras%${TAG}%'`) === '0', 'un teléfono se rechaza con su motivo y no se guarda');
    await a.fill('#com-texto', `¿Quién arregla lavadoras en el North End? ${TAG}`);
    await a.locator('input[aria-label="Agregar foto"]').setInputFiles(ENT.rec('fotos') + '/portada.jpg');
    const foto = a.locator('.lc-fts span img'); ok(await espera(async () => await foto.count() === 1 && await foto.evaluate((i) => i.complete && i.naturalWidth > 0), 25000), 'la foto se sube y su vista previa se ve (no sale rota)');
    await clic(pub); await a.waitForURL(/\/comunidad\/p\/\d+/); const Q = a.url().match(/\/p\/(\d+)/)[1];
    ok(await contiene(a, 'Publicado.') && sql(`select kind || '|' || status from com_posts where id = ${Q}`) === 'pregunta|visible', 'publicada: lo dice y queda en la base'); await nuevo(a);
    // 3 · La conversación
    const b = await persona(BB, 1440); await b.goto(`${B}/comunidad/p/${Q}`); await nuevo(b);
    ok(((await b.locator(`[data-pub="${Q}"] header .lc-pqu b`).first().textContent()) ?? '').startsWith(sql(`select first_name from users where id = '${UA}'`)), 'en computadora, quién publica, con su nombre');
    const comenta = async (p, campo, boton, t) => { await p.getByLabel(campo, { exact: true }).fill(`${t} ${TAG}`); await clic(p.locator('[data-screen-label="Publicación · comentar"]').getByRole('button', { name: boton, exact: true })); };
    await comenta(b, 'Tu comentario', 'Comentar', 'Conozco a alguien muy bueno'); ok(await espera(() => com('count(*)', 'Conozco a alguien muy bueno') === '1'), 'comentar: queda en la base');
    const fila = (p, t) => p.locator('[data-tl="FilaComentario"]').filter({ hasText: t }).first();
    ok(await espera(async () => !!(await vis(fila(a, 'Conozco a alguien muy bueno'))) || !!(await vis(a.locator('[data-screen-label="Publicación · comentarios nuevos"]'))), 20000), 'a quien preguntó le llega en vivo');
    await a.goto(`${B}/comunidad/p/${Q}`); await clic(fila(a, 'Conozco a alguien').getByRole('button', { name: 'Me gusta' })); ok(await espera(() => com('up_n', 'Conozco a alguien muy bueno') === '1'), 'Me gusta cuenta uno');
    await clic(fila(a, 'Conozco a alguien').getByRole('button', { name: 'Responder' })); await a.getByLabel('Tu respuesta', { exact: true }).press('End'); await a.getByLabel('Tu respuesta', { exact: true }).pressSequentially(`Gracias, pásame el nombre ${TAG}`); await clic(a.locator('[data-screen-label="Publicación · comentar"]').getByRole('button', { name: 'Responder', exact: true })); ok(await espera(() => com('parent_id is not null', 'Gracias, pásame el nombre') === 't'), 'responder: va dentro de esa conversación');
    ok(await espera(async () => !!(await vis(a.locator('[data-tl="FilaComentario"]').filter({ hasText: 'Gracias, pásame el nombre' }).last().getByText(/^@/)))), 'y se ve a quién le contestas, también en el teléfono');
    await clic(btn(a, 'Me sirvió')); ok(await espera(() => sql(`select (solved_at is not null)::text from com_posts where id = ${Q}`) === 'true') && await contiene(a, 'Resuelta'), '«Me sirvió»: queda resuelta');
    await b.goto(`${B}/comunidad/p/${Q}`); await clic(b.getByRole('button', { name: 'Votar a favor' })); ok(await espera(() => sql(`select up_n from com_posts where id = ${Q}`) === '1'), 'votar la publicación cuenta uno');
    await comenta(b, 'Tu comentario', 'Comentar', 'Este lo borro'); ok(await espera(() => com('count(*)', 'Este lo borro') === '1'), 'otro comentario, para editar y borrar');
    const menu = async (t, op) => { await clic(fila(b, t).getByRole('button', { name: 'Opciones del comentario' })); await clic(b.getByRole('dialog').getByText(op, { exact: true })); };
    await menu('Este lo borro', 'Editar'); await comenta(b, 'Editar tu comentario', 'Guardar cambios', 'Este lo cambio'); ok(await espera(() => com('count(*)', 'Este lo cambio') === '1'), 'editar un comentario propio');
    await b.reload(); await menu('Este lo cambio', 'Borrar'); const si = await vis(b.getByRole('dialog').getByRole('button', { name: /^(Sí, )?[Bb]orrar/ })); if (si) await si.click();
    ok(await espera(() => com('status', 'Este lo cambio') === 'deleted', 20000), 'borrar un comentario propio');
    // 4 · La encuesta y reportar
    await b.goto(`${B}/comunidad/p/${E}`); await clic(b.locator('[data-screen-label="Publicación · encuesta"] button', { hasText: 'Domingo' })); ok(await espera(() => sql(`select coalesce(poll_counts[2], 0) from com_posts where id = ${E}`) === '1') && await contiene(b, '100%'), 'votar la encuesta: cuenta y se ve cómo va');
    await clic(btn(b, 'Opciones')); await clic(b.getByRole('dialog').getByText('Reportar', { exact: true })); ok(!!(await vis(b.locator('[role="dialog"] [data-screen-label*="eportar"], [role="dialog"]'))), 'reportar abre sus pasos'); await b.keyboard.press('Escape');
    // 5 · Perfil, seguir y escribirle
    await b.goto(`${B}/comunidad/v/${UA}`); await nuevo(b); await clic(btn(b, 'Mensaje')); if (yaLeEscribio === '0') { ok(await contiene(b, 'Todavía no le puedes escribir a') && !b.url().includes('/mensajes'), 'sin que te siga ni te haya escrito, no le puedes escribir, y se dice por qué'); } else ok(await espera(() => b.url().includes('/comunidad/mensajes/')), 'si ya te escribió, le puedes contestar'); await b.goto(`${B}/comunidad/v/${UA}`); await clic(btn(b, 'Seguir'));
    ok(await espera(() => SEG() === '1'), 'seguir queda en la base'); await a.goto(`${B}/comunidad/v/${UB}`); await nuevo(a); await clic(btn(a, 'Mensaje')); await a.waitForURL(/\/comunidad\/mensajes\//);
    await a.fill('input[aria-label="Tu mensaje"]', `Hola vecina ${TAG}`); await clic(btn(a, 'Enviar')); ok(await espera(() => sql(`select count(*) from dm_messages where body like '%Hola vecina ${TAG}%'`) === '1'), 'el mensaje se envía'); await nuevo(a);
    await b.goto(`${B}/comunidad/mensajes`); ok(await contiene(b, 'Hola vecina') && await contiene(b, 'Nuevo'), 'a quien lo recibe le sale marcado como nuevo'); await nuevo(b);
    await clic(b.locator('[data-screen-label="Mensajes · conversación"]').first()); ok(await contiene(b, `Hola vecina ${TAG}`), 'y lo abre');
    // 6 · Lo demás, en los dos anchos, y en inglés
    const EN = [['rango', /Tu rango/], ['tabla', /Tabla del/], ['monedas', /Monedas/], ['hoy', /Hoy en el/], ['v/yo', /Mi perfil/]];
    for (const [r, x] of EN) { await a.goto(`${B}/comunidad/${r}`); await nuevo(a); ok(x.test(await texto(a)), `${r}: su título`); await b.goto(`${B}/comunidad/${r}`); await nuevo(b); }
    await a.screenshot({ path: OUT + 'lco-perfil-m.png', fullPage: true });
    await b.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    for (const r of ['', `/p/${Q}`, '/nuevo', '/rango', '/tabla', '/monedas', '/mensajes', '/hoy']) { await b.goto(`${B}/comunidad${r}`); const m = (await b.locator('[data-comunidad-nueva]').innerText()).match(/\b(Publicar|Comentar|Responder|Reglas|Ver más|Tu rango|Monedas|Mensajes|Vecino|Fotos|Tema|Hace)\b/); ok(!m, `en inglés, ${r || 'el muro'} sin restos en español${m ? ` («${m[0]}»)` : ''}`); }
    ok(!fallos.length, `ninguna pantalla lanzó un error (${fallos.join(' | ')})`);
    // 7 · Apagado: lo de siempre
    pon(false); for (const r of ['', '/rango', `/p/${Q}`]) { await a.goto(`${B}/comunidad${r}`); ok(await a.locator('[data-comunidad-nueva]').count() === 0, `apagado, ${r || 'el muro'} es el de siempre`); }
    console.log(`\n✓ com-limpio: ${n} comprobaciones`);
  } finally {
    await br.close(); pon(antes === 't'); limpiar();
    sql(`delete from follows where ${ENTRE}`); for (const x of yaSeguian) { const [de, a] = x.split(','); sql(`insert into follows (follower_user_id, target_kind, target_id) values ('${de}', 'user', '${a}')`); }
  }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
