// 23 dic · Cupones por monedas en Free: un negocio que baja a Free sigue validando los códigos que los vecinos ya canjearon, hasta que venza el último; no crea ni renueva.
// Al bajar recibe un aviso con cuántos le quedan y hasta cuándo (ninguno si no queda). Teléfono 390 y escritorio 1360. Negocio: sabor-dominicano (dueño Pedro).
// Deja: el cupón de la corrida terminado, sin códigos vivos suyos, y el negocio en Pro, como estaba. Cada comprobación escribe «✓ …».
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const { entrarComo } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT, BIZ = 'sabor-dominicano', PEDRO = '5705550133', ADM = '5705550190';
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt -c "${q.replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`, { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true; } catch { /* sigue */ } await new Promise((r) => setTimeout(r, 250)); } return false; };
const TAG = Date.now().toString(36).slice(-5);
const DUENO = sql(`select id from users where phone = '+1${PEDRO}'`);
const avisos = () => sql(`select count(*) || '|' || coalesce(max(body), '') from notifications where user_id = '${DUENO}' and tpl = 'biz_cupon_free'`);
const plan = () => sql(`select plan from business_stats_cache where business_id = '${BIZ}'`);
const porTerminar = () => { sql(`delete from subscriptions where business_id = '${BIZ}'`); sql(`insert into subscriptions (business_id, status, trial_started_at, trial_ends_at, current_period_end, payer_user_id) values ('${BIZ}', 'canceling', now() - interval '60 days', now() - interval '30 days', now() - interval '1 minute', '${DUENO}')`); sql(`update business_stats_cache set plan = 'pro' where business_id = '${BIZ}'`); };
const vencer = (w) => sql(`alter table coupon_redemptions disable trigger coupon_redemptions_guardia; update coupon_redemptions set expires_at = now() - interval '1 minute' where status = 'issued' and ${w}; alter table coupon_redemptions enable trigger coupon_redemptions_guardia; select count(*) from cup_vencer(500)`);

(async () => {
  let b, cup;
  try {
    vencer(`business_id = '${BIZ}'`); // de aquí en adelante, los códigos vivos del negocio son los de esta corrida
    sql(`delete from notifications where user_id = '${DUENO}' and tpl = 'biz_cupon_free'`);
    const staff = sql(`select user_id from staff_members where user_id not in (select user_id from business_members where business_id = '${BIZ}') order by user_id limit 1`) || DUENO;
    cup = sql(`insert into coupons (business_id, city_id, title, monthly_stock, valid_days, cost_coins, status, approved_by, approved_at) select id, city_id, '{"es":"Postre gratis ${TAG}","en":"Free dessert ${TAG}"}'::jsonb, 10, 30, 80, 'live', '${staff}', now() from businesses where id = '${BIZ}' returning id`);
    const V = sql(`select p.user_id from community_profiles p join users u on u.id = p.user_id where u.home_city_id is not null and p.user_id not in (select user_id from staff_members) and not exists (select 1 from business_members m where m.business_id = '${BIZ}' and m.user_id = p.user_id) order by p.user_id limit 2`).split('\n');
    const canjea = (u) => { sql(`select mon_ajustar('${u}', 80, '${staff}', 'prueba cupon-free: para un canje')`); return sql(`select codigo from cup_canjear('${u}', ${cup})`); };
    const C1 = canjea(V[0]), C2 = canjea(V[1]);
    ok(V.length === 2 && C1 && C2, 'dos vecinos canjean el cupón mientras el negocio está en Pro');

    b = await chromium.launch(); const err = [];
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await cx.newPage(); p.on('pageerror', (e) => err.push(e.message));
    await entrarComo(p, PEDRO);
    porTerminar(); await p.goto(`${B}/panel/${BIZ}/cobros/plan`);
    ok(await espera(() => plan() === 'free'), 'termina el período: el negocio pasa a Free');
    ok(await espera(() => avisos().startsWith('1|')) && /Cupones ya canjeados que todavía valen: 2\. El último vence el \S+ \d+ \S+\./.test(avisos()), 'recibe un aviso con cuántos cupones le quedan por validar y hasta cuándo');
    await p.reload(); ok(avisos().startsWith('1|'), 'el aviso sale una sola vez');

    await p.goto(`${B}/panel/${BIZ}/pagina/cup`); await p.getByLabel('CÓDIGO DEL VECINO').waitFor();
    const t = await texto(p);
    ok(t.includes('Quedan 2 cupones canjeados por validar') && t.includes('Escanear cupón'), 'en Free, Cupones por monedas conserva el campo y «Escanear cupón», y dice cuántos quedan');
    ok(t.includes('Ofrece cupones por monedas') && t.includes('Ver Pro') && await p.getByRole('button', { name: 'Crear', exact: true }).count() === 0 && !t.includes('TUS CUPONES'), 'no crea ni edita: el resto sigue con el candado de Pro');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'teléfono: sin scroll horizontal');
    await p.waitForTimeout(900); await p.screenshot({ path: OUT + 'cupfree-m.png', fullPage: true });
    await p.goto(`${B}/panel/${BIZ}/pagina/cup?det=cup:new`); await p.waitForTimeout(800);
    ok(!(await texto(p)).includes('CUÁNTOS Y POR CUÁNTO TIEMPO'), 'el editor de cupón nuevo no abre en Free');

    await p.goto(`${B}/panel/${BIZ}/pagina/cup`); await p.getByLabel('CÓDIGO DEL VECINO').fill(C1); await p.getByRole('button', { name: 'Validar', exact: true }).click();
    ok(await espera(async () => (await texto(p)).includes('ya quedó usado.')) && sql(`select status from coupon_redemptions where code = '${C1}'`) === 'used', 'valida un código en Free: queda usado');
    ok(await espera(async () => (await texto(p)).includes('Queda 1 cupón canjeado por validar')), 'y la cuenta baja a 1');

    const cd = await b.newContext({ viewport: { width: 1360, height: 900 } }), d = await cd.newPage(); await entrarComo(d, PEDRO);
    await d.goto(`${B}/panel/${BIZ}/hoy`); 
    ok(await espera(async () => (await texto(d)).includes('VALIDAR UN CÓDIGO')), 'escritorio: el campo también sigue en Hoy');
    await d.goto(`${B}/panel/${BIZ}/pagina/cup`); await d.getByLabel('CÓDIGO DEL VECINO').waitFor(); await d.waitForTimeout(900); await d.screenshot({ path: OUT + 'cupfree-pc.png' });

    vencer(`code = '${C2}'`);
    await p.goto(`${B}/panel/${BIZ}/pagina/cup`); await p.getByText('Ofrece cupones por monedas').first().waitFor();
    ok(!(await texto(p)).includes('VALIDAR UN CÓDIGO'), 'vencido el último código, queda solo el candado de Pro');
    await d.goto(`${B}/panel/${BIZ}/hoy`); await d.waitForTimeout(800); ok(!(await texto(d)).includes('VALIDAR UN CÓDIGO'), 'y en Hoy ya no sale');

    sql(`delete from notifications where user_id = '${DUENO}' and tpl = 'biz_cupon_free'`); porTerminar();
    await p.goto(`${B}/panel/${BIZ}/cobros/plan`); ok(await espera(() => plan() === 'free'), 'otra vez a Free, ahora sin códigos'); await p.waitForTimeout(1500);
    ok( avisos().startsWith('0|'), 'sin códigos por validar, pasar a Free no manda ese aviso');
    ok(!err.length, `sin errores en la página${err.length ? ': ' + err[0] : ''}`);
    console.log(`\n✓ cupon-free: ${n}/${n}`);
  } catch (e) { console.error('✗ cupon-free:', e.message); process.exitCode = 1; } finally {
    if (b) await b.close();
    try { vencer(`business_id = '${BIZ}'`); if (cup) sql(`update coupons set status = 'ended', ended_by = 'business', ended_at = now() where id = ${cup}`); } catch (e) { console.error('limpieza:', e.message); }
    sql(`delete from subscriptions where business_id = '${BIZ}'`); sql(`update business_stats_cache set plan = 'pro' where business_id = '${BIZ}'`);
  }
})();
