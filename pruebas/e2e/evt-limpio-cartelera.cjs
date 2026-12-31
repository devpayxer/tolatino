// 30 dic (MF) · La cartelera, la ficha del evento, «esta noche» y publicar, con la app nueva (cliente.limpio encendido), en teléfono 390 y computadora 1440:
// días, géneros, filtros y orden por su enlace · la ficha gratis: cuántos van, RSVP y «Ya no voy» (lo que queda en la base) · guardar · el evento agotado: anotarse en la
// lista de espera y salir · publicar un evento: le falta algo, se envía y queda en revisión · sin cuenta · en inglés · y apagado, la de siempre.
// Deja el interruptor y los datos como estaban (eventos de prueba cancelados). Ninguna fecha depende del día en que corre.
const ENT = require('../lib/entorno.cjs');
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
const desborde = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const TAG = `[lce ${Date.now().toString(36)}]`, C1 = '5705550122', C2 = '5705550299', ORG = '5705550133', ADM = '5705550199', NEG = 'la-terraza-night', FL = 'cliente.limpio';

(async () => {
  const antes = sql(`select enabled from feature_flags where key = '${FL}'`), ADMID = uid(ADM), U1 = uid(C1);
  const pon = (x) => sql(`update feature_flags set enabled = ${x} where key = '${FL}'`);
  const limpiar = () => {
    sql(`update ticket_holds set status = 'released' where status = 'held' and event_id in (select id from events where title->>'es' like '%[lce %')`);
    sql(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where status = 'open' and queue = 'evt' and subject_id in (select id::text from events where title->>'es' like '%[lce %')`);
    sql(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin', cancel_reason = 'prueba', pending = null, pending_status = null where title->>'es' like '%[lce %' and status <> 'cancelled'`);
  };
  const evento = (nombre, entrada, tk) => {
    const id = sql(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, submitted_at, approved_at, approved_by, doors_before_min, created_by, min_age, rsvp_capacity, party_max, tickets_cfg)
      values ('', 'hzl', '${NEG}', 'noche', '{"es":"${nombre} ${TAG}","en":"${nombre} EN ${TAG}"}', (now() at time zone 'America/New_York')::date + 4, 1200, 1380, '${entrada}', 'live', now(), now(), '${ADMID}', 60, '${ADMID}', 0, ${entrada === 'rsvp' ? '30, 4' : '0, 1'}, '${tk}'::jsonb) returning id`).split('\n')[0];
    sql(`select evt_sincronizar_fechas(${id})`);
    return { id, F: sql(`select id from event_dates where event_id = ${id}`), SLUG: sql(`select slug from events where id = ${id}`) };
  };
  limpiar(); pon(true);
  const R = evento('Karaoke nuevo', 'rsvp', '[]'), A = evento('Cupo lleno', 'tickets', JSON.stringify([{ id: 'uno', n: { es: 'Entrada', en: 'Entry' }, s: { es: '', en: '' }, p: 1200, cap: 1, off: false }]));
  const br = await chromium.launch(), fallos = [];
  const persona = async (tel, w) => { const c = await br.newContext({ viewport: { width: w, height: w < 700 ? 844 : 1000 }, isMobile: w < 700, hasTouch: w < 700 }), p = await c.newPage(); p.on('pageerror', (e) => fallos.push(e.message)); if (tel) await entrar(p, tel); return p; };
  const van = () => sql(`select coalesce(max(party), 0) from rsvps where user_id = '${U1}' and event_date_id = ${R.F} and status = 'going'`);
  try {
    const p1 = await persona(C1, 390);
    // 1 · La cartelera
    await p1.goto(`${B}/eventos`);
    ok(!!(await vis(p1.locator('[data-lc] h1', { hasText: 'Eventos en Hazleton' }))), 'la cartelera nueva, con su título');
    const total = Number(await p1.locator('[data-resultados]').getAttribute('data-resultados')); ok(total >= 2 && await p1.locator('[data-lista="eventos"] article').count() > 0, 'dice cuántos eventos hay y los enseña');
    ok(await desborde(p1) <= 0, 'no se desborda en el teléfono');
    await p1.screenshot({ path: OUT + 'lce-cartelera-m.png', fullPage: true });
    const dia = p1.locator('[data-tl="CarruselDias"] a[data-dia]').first(), quiere = Number(await dia.locator('i').innerText()); await dia.click();
    ok(await espera(async () => Number(await p1.locator('[data-resultados]').getAttribute('data-resultados')) === quiere), 'tocar un día deja los eventos que ese día decía tener');
    ok(await p1.locator('[data-tl="CarruselDias"] a[data-dia-on]').count() === 1, 'el día marcado se ve, uno solo'); await clic(btn(p1, /^Filtros/)); await clic(p1.getByRole('dialog', { name: 'Filtros' }).getByText('Borrar', { exact: true }));
    ok(await espera(async () => Number(await p1.locator('[data-resultados]').getAttribute('data-resultados')) === total), 'Borrar vuelve a todos');
    await clic(btn(p1, /^Filtros/)); ok(!!(await vis(p1.getByRole('dialog', { name: 'Filtros' }))), 'los filtros se abren en su hoja');
    const fil = p1.getByRole('dialog', { name: 'Filtros' }).locator('fieldset').first().locator('a').first(), cuantos = Number(await fil.locator('small').innerText()); await fil.click();
    ok(await espera(async () => Number(await p1.locator('[data-resultados]').getAttribute('data-resultados')) === cuantos), 'un filtro deja los que decía su número');
    // 2 · La ficha gratis: personas, RSVP, guardar y arrepentirse
    await p1.goto(`${B}/eventos/${R.SLUG}?fecha=${R.F}`);
    ok(await contiene(p1, 'Karaoke nuevo') && await contiene(p1, '¿Cuántos van?') && await desborde(p1) <= 0, 'la ficha: el evento y cuántos van, sin desborde');
    await clic(p1.getByRole('button', { name: 'Uno más' })); await clic(p1.locator('[data-screen-label="Ficha del evento · barra"] .lc-gde'));
    ok(await espera(() => van() === '2') && await contiene(p1, 'Vas a este evento'), 'RSVP por 2: queda así en el servidor y la pantalla lo dice');
    await clic(p1.getByRole('button', { name: /^Guardar/ }));
    ok(await espera(() => sql(`select count(*) from favorites where user_id = '${U1}' and target_id = '${R.id}'`) === '1'), 'el corazón lo guarda');
    await p1.reload(); await clic(p1.getByRole('button', { name: /^Quitar de guardados/ }));
    ok(await espera(() => sql(`select count(*) from favorites where user_id = '${U1}' and target_id = '${R.id}'`) === '0'), 'y lo quita');
    await clic(btn(p1, 'Ya no voy')); ok(await espera(() => van() === '0'), 'Ya no voy: se quita');
    // 3 · Agotado: la lista de espera
    const p2 = await persona(C2, 1440); await p2.goto(`${B}/eventos/${A.SLUG}/boletos?fecha=${A.F}`);
    await clic(p2.getByRole('button', { name: 'Uno más' })); await clic(p2.getByRole('button', { name: /^Continuar/ })); await p2.waitForURL(/\/eventos\/pagar\//);
    await p1.goto(`${B}/eventos/${A.SLUG}?fecha=${A.F}`);
    ok(await contiene(p1, 'Se agotó. Anótate') && !(await vis(p1.locator('a[href*="/boletos?"]'))), 'agotado: la lista de espera, sin comprar');
    await p1.screenshot({ path: OUT + 'lce-agotado-m.png', fullPage: true });
    await clic(btn(p1, 'Anotarme en la lista'));
    ok(await espera(() => sql(`select count(*) from waitlist where user_id = '${U1}' and event_date_id = ${A.F} and status = 'waiting'`) === '1') && await contiene(p1, 'Estás en la lista, número'), 'anotarse: queda en la lista y dice el lugar');
    await clic(btn(p1, 'Salir de la lista')); ok(await espera(() => sql(`select count(*) from waitlist where user_id = '${U1}' and event_date_id = ${A.F} and status = 'waiting'`) === '0'), 'y se puede salir');
    // 4 · Publicar un evento
    const p3 = await persona(ORG, 390); await p3.goto(`${B}/eventos/publicar`);
    ok(await contiene(p3, 'Quién lo organiza') && await desborde(p3) <= 0, 'publicar: la pantalla nueva, sin desborde');
    await clic(p3.getByRole('button', { name: /^Enviar a revisión/ })); ok(await contiene(p3, 'Falta el nombre'), 'sin llenarlo no se envía: dice qué falta');
    await clic(p3.locator('[data-screen-label="Publica tu evento · quién"]').getByText('Sabor', { exact: false }));
    await clic(p3.locator('[data-screen-label="Publica tu evento · el evento"] .lc-opp')); await p3.locator('[data-screen-label="Publica tu evento · el evento"] input:not([type="file"])').first().fill(`Tarde nueva ${TAG}`);
    await p3.locator('input[aria-label="Subir cartel"]').setInputFiles(ENT.rec('fotos') + '/portada.jpg'); ok(await espera(async () => await p3.locator('.lc-car1 img').count() === 1), 'el cartel se sube y se ve');
    await clic(p3.getByText('Entrada libre', { exact: true })); await p3.locator('[data-screen-label="Publica tu evento · cuándo y dónde"] .lc-pdias button').nth(5).click();
    await clic(p3.getByRole('button', { name: /^Enviar a revisión/ }));
    if (!(await contiene(p3, 'Tu evento está en revisión'))) throw new Error('no se envió: ' + (await p3.locator('[role="alert"]').allInnerTexts()).join(' | ').replace(/\s+/g, ' '));
    ok(await contiene(p3, 'Tu evento está en revisión') && sql(`select status || '|' || business_id || '|' || entry from events where title->>'es' = 'Tarde nueva ${TAG}'`) === 'review|sabor-dominicano|free', 'se envía: queda en revisión, del negocio escogido');
    ok((await p1.goto(`${B}/eventos/${sql(`select slug from events where title->>'es' = 'Tarde nueva ${TAG}'`)}`)).status() === 404, 'y nadie lo ve hasta que se apruebe');
    // 5 · Esta noche, sin cuenta y en inglés
    const p0 = await persona(null, 1440); await p0.goto(`${B}/eventos/esta-noche`); ok(await p0.locator('[data-pantalla="APP-EVT-NOCHE"]').count() === 1 && await desborde(p0) <= 0, 'esta noche se abre sin cuenta, en computadora');
    await p0.goto(`${B}/eventos/${R.SLUG}?fecha=${R.F}`); await clic(p0.locator('[data-screen-label="Ficha del evento · columna"] .lc-gde')); await p0.waitForURL(/\/entrar/); ok(true, 'sin cuenta, el RSVP lleva a entrar');
    await p0.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]); await p0.goto(`${B}/eventos`);
    ok(await contiene(p0, 'Events in Hazleton') && !/Publica tu|Ordenar|Filtros|Esta noche/.test(await texto(p0)), 'la cartelera en inglés, sin restos en español');
    ok(!fallos.length, `ninguna pantalla lanzó un error (${fallos.join(' | ')})`);
    // 6 · Apagado: la de siempre
    pon(false); await p0.goto(`${B}/eventos`); ok(await p0.locator('[data-lc]').count() === 0 && await p0.locator('[data-resultados]').count() > 0, 'con el interruptor apagado sale la cartelera de siempre');
    console.log(`\n✓ evt-limpio-cartelera: ${n} comprobaciones`);
  } finally { await br.close(); pon(antes === 't'); limpiar(); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
