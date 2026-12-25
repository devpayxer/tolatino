// repartidor2-6 (24 dic, 1282) · Pasar un pedido que ya salió a otro repartidor, en la pantalla real: el mercado lo pide en su panel, quien lo lleva lo ve, quien lo recibe toca «Ya lo tengo»
// y el panel lo dice. Teléfono y computadora. Precondiciones propias (dos repartidores y un pedido de esta corrida); al final el pedido queda cancelado y los dos fuera del equipo.
const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs'); const { medios } = require('../lib/negocio-nuevo.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B; const CLI = '5705550122';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, PIE = ''; const ok = (c, m) => { if (!c) throw new Error('✗ ' + m); n++; console.log('  ✓', m); };
const V = (l) => l.filter({ visible: true }).first(), shot = async (p, k) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + k.replace('.png', `${PIE}.png`) }); }, cabe = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const AL = () => 90000000 + Math.floor(Math.random() * 9999999), CASOS = [ // el mismo cambio en un pedido del mercado y en uno de comida
  { MERC: 'supermercado-la-cosecha', DUE: '5705550288', PRE: 'merc', KIND: 'market_order', DET: 'camino', num: `M-${AL()}`, pie: '' },
  { MERC: 'sabor-dominicano', DUE: '5705550133', PRE: 'ped', KIND: 'order', DET: null, num: `9${AL()}`, pie: '-comida' }];
const uno = async ({ MERC, DUE, PRE, KIND, DET, num, pie }) => {
  PIE = pie; console.log(`· ${KIND}`);
  const T1 = telefonoLibre('5705557'), T2 = telefonoLibre('5705556'), who = sql(`select coalesce(who, 'team') from delivery_settings where business_id = '${MERC}'`), LUGAR = 'Gasolinera de Broad y Church';
  const nuevo = (t, nombre) => sql(`with u as (insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${t}', now(), '${nombre}', 'Prueba', 'hzl', 'es', true) returning id)
    insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind, vehicle, online, accepted_at) select '${MERC}', 'hzl', id, '${nombre}', '+1${t}', 'active', 'fixed', 'auto', true, now() from u returning id`);
  const R1 = nuevo(T1, 'Beto'), R2 = nuevo(T2, 'Carla'), b = await chromium.launch(), err = [];
  try {
    sql(`update delivery_settings set who = 'team' where business_id = '${MERC}';
      insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, confirmed_at, scheduled_at, client_key, is_test, driver_id, details)
      select '${num}', '${KIND}', 'hzl', '${MERC}', id, 'confirmed', ${DET ? `'${DET}'` : 'null'}, 'on_the_way', 'delivery', 'app', 2400, 0, 2400, now(), now(), now() + interval '30 minutes', gen_random_uuid(), true, ${R1}, '{"to":{"street":"418 Diamond Ave","zip":"18201"}}'::jsonb from users where phone = '+1${CLI}'`);
    const abre = async (o, tel, k) => { const cx = await b.newContext(o); await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(`${k} ${e.message}`)); await entrar(p, tel); return p; };
    const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }, TL = { ...devices['iPhone 13'], locale: 'es-US' };
    const t = await abre(TL, DUE, 'panel-tel'), d = await abre(PC, DUE, 'panel-pc'), r1 = await abre(TL, T1, 'beto'), r2 = await abre(TL, T2, 'carla'), r2pc = await abre(PC, T2, 'carla-pc');
    // DIAGNÓSTICO 3 (rama suelta): la pantalla de computadora diez veces, con el sitio del botón cada 16 ms (con reloj, no con cuadros, para no despertar nada).
    await d.addInitScript(() => { const R = window.__sitio = []; let u = ''; const t0 = Date.now(); setInterval(() => { const x = [...document.querySelectorAll('[role=button],button')].find((e) => e.textContent.includes('Pasar a otro repartidor') && e.getBoundingClientRect().width); const b = x && x.getBoundingClientRect(); const s = b ? [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 10) / 10).join(',') + ' s' + Math.round(scrollY) : 'no está'; if (s !== u) { u = s; R.push((Date.now() - t0) + 'ms ' + s); if (R.length > 400) R.splice(0, 200); } }, 16); });
    for (let i = 0; i < 10; i++) { await d.goto(B + `/panel/${MERC}/hoy?det=${PRE}:${num}`); const bt = V(d.getByRole('button', { name: 'Pasar a otro repartidor' })), t0 = Date.now();
      const r = await bt.click({ timeout: 9000 }).then(() => 'sí', (e) => 'NO ' + e.message.replace(/\s+/g, ' ').slice(-260));
      const m = await Promise.race([d.evaluate(() => { const R = window.__sitio; const x = [...document.querySelectorAll('[role=button],button')].find((e) => e.textContent.includes('Pasar a otro repartidor')); const b = x && x.getBoundingClientRect(), p = b && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { cambios: R.length, primeros: R.slice(0, 6), ultimos: R.slice(-6), encima: p ? (x.contains(p) ? 'el botón' : p.outerHTML.slice(0, 140)) : 'fuera de la vista', vista: [innerWidth, innerHeight] }; }), new Promise((q) => setTimeout(() => q('no contesta'), 6000))]);
      console.log(`  DIAG3 ${i} clic ${r} en ${Date.now() - t0} ms ${JSON.stringify(m)}`);
      if (r !== 'sí') { for (const [n, f] of [['otra vez', async () => {}], ['al frente', () => d.bringToFront()], ['a la vista', () => bt.evaluate((x) => x.scrollIntoView({ block: 'center' }))]]) { await f(); const q = await bt.click({ trial: true, timeout: 5000 }).then(() => 'sí', () => 'no'); console.log(`  DIAG3 ${i} ${n}: ${q}`); if (q === 'sí') break; } } }
    for (const [p, k] of [[t, 'tel'], [d, 'pc']]) {
      await p.goto(B + `/panel/${MERC}/hoy?det=${PRE}:${num}`); await V(p.getByRole('button', { name: 'Pasar a otro repartidor' })).click();
      await V(p.getByText('¿QUIÉN LO RECIBE?')).waitFor(); await V(p.getByText(/^Carla/)).click(); await V(p.getByText('Falló su vehículo', { exact: true })).click();
      ok(await V(p.getByRole('button', { name: 'Pasar a Carla' })).isDisabled(), `sin decir dónde, no se puede (${k})`);
      await V(p.getByLabel('¿DÓNDE SE ENCUENTRAN?')).fill(LUGAR); await V(p.getByText('¿QUIÉN LO RECIBE?')).scrollIntoViewIfNeeded(); await shot(p, `pase-pedir-${k}.png`); ok(await cabe(p), `no se desborda (${k})`);
    }
    await V(d.getByRole('button', { name: 'Pasar a Carla' })).click(); await V(d.getByText('Esperamos que confirme en su app', { exact: false })).waitFor(); await V(d.getByText('Esperamos que confirme en su app', { exact: false })).scrollIntoViewIfNeeded(); await shot(d, 'pase-espera-pc.png');
    ok(sql(`select h.status || '|' || h.reason || '|' || h.meet || '|' || (o.driver_id = ${R1})::text from delivery_handoffs h join operations o on o.id = h.operation_id where o.number = '${num}'`) === `open|vehiculo|${LUGAR}|true`, 'pedido: sigue siendo de Beto');
    await t.reload(); const e = V(t.getByText('Esperamos que confirme en su app', { exact: false })); await e.waitFor(); await e.scrollIntoViewIfNeeded(); await shot(t, 'pase-espera-tel.png');
    await r1.goto(B + '/repartidor'); await V(r1.getByText('Sigue siendo tuyo hasta que confirme', { exact: false })).waitFor(); await shot(r1, 'pase-lo-lleva-tel.png'); ok(true, 'Beto ve a quién dárselo y dónde');
    for (const [p, k] of [[r2pc, 'pc'], [r2, 'tel']]) { await p.goto(B + '/repartidor'); await V(p.getByText('Te pasan un pedido', { exact: true })).waitFor(); await shot(p, `pase-recibe-${k}.png`); ok(await cabe(p) && !(await p.content()).includes('418 Diamond'), `Carla ve de quién, dónde y la calle sin número (${k})`); }
    await V(r2.getByRole('button', { name: 'Ya lo tengo' })).click(); await r2.waitForURL(new RegExp(`p=${num}`)); await V(r2.getByText('418 Diamond', { exact: false })).waitFor(); await shot(r2, 'pase-ya-es-suyo-tel.png');
    ok(sql(`select (driver_id = ${R2})::text || '|' || stage from operations where number = '${num}'`) === 'true|on_the_way' && sql(`select count(*) from notifications where ref_id = '${num}' and tpl = 'drv_cambio'`) === '1', '«Ya lo tengo»: es de Carla, en camino, y el cliente lo sabe');
    await d.reload(); await V(d.getByText('Carla', { exact: true })).waitFor(); await r1.reload(); await r1.waitForTimeout(800); ok((await r1.getByText(num, { exact: false }).count()) === 0, 'a Beto ya no le sale');
    throw new Error('DIAGNÓSTICO: a propósito, para que salga el registro');
    ok(!err.length, `sin errores en la página (${err.join(' · ').slice(0, 200)})`);
  } finally {
    sql(`update operations set status = 'cancelled', cancelled_at = now() where number = '${num}'; update delivery_drivers set status = 'removed', online = false where id in (${R1}, ${R2}); update delivery_settings set who = '${who}' where business_id = '${MERC}'`);
    await b.close();
  }
};
(async () => { for (const c of CASOS) await uno(c); console.log(`✓ repartidor-pase-ui: ${n}/${n}`); })().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 6).join(' | ')); process.exit(1); });
