// 24 dic · Super Admin › Negocios › Precios: lo que cambió de precio diez veces o más de una vez, con su historial. Solo se mira. A 390 y a 1440, en ES y EN.
//   Comparado con Shopify (historial de cambios del producto) y Square (registro de cambios del catálogo).
//   1. La base lo anota sola (1168): un cambio chico no es salto; diez veces justas, sí, arriba y abajo; de $0 no; un porcentaje o cambiar de clase, no; solo inserción.
//   2. La lista: el más reciente primero, con el antes y el después; «SIGUE ASÍ» o «YA CAMBIÓ»; el historial con todos los pasos y el enlace al servicio y al negocio.
//   3. Permisos: quien ve otra ciudad no lo ve, ni en la lista ni pidiendo el historial por su dirección; sin permiso de Negocios, no entra.
//   4. «Muy por encima de lo suyo»: diez veces o más la mediana de lo demás de su menú, tienda o servicios; con pocos precios, casas, vehículos, extras y pie², no. Solo avisa.
// La pregunta al negocio («Sí, guardar» / «Corregir») es de ADM-10: pruebas/e2e/numero-ambiguo.cjs.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, BIZ = 'sabor-dominicano', T = crypto.randomBytes(3).toString('hex');
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
const falla = (q) => { try { sql(q); return false; } catch { return true; } };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const tels = {}, gente = [];
const persona = (rol, cities) => { const tel = telefonoLibre('5705552'); const id = sql(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ('+1${tel}', 'Eva', 'P${T}', 'hzl', now()) returning id`).split('\n')[0];
  sql(`insert into staff_members (user_id, role, cities, status) values ('${id}', '${rol}', '${cities}', 'active'); insert into staff_mfa_pruebas (phone, note) values ('+1${tel}', 'precios-diez-veces') on conflict do nothing`); gente.push(id); tels[id] = tel; return id; };
(async () => {
  const br = await chromium.launch(), err = [];
  const sec = sql(`select section_id from items where business_id = '${BIZ}' and module = 'menu' and status = 'live' and removed_at is null and section_id is not null limit 1`);
  const it = (n, cents, extra = ['', '']) => sql(`insert into items (business_id, module, section_id, name, price_cents${extra[0]}) values ('${BIZ}', 'menu', ${sec}, '{"es": "${n} ${T}", "en": "${n} ${T} EN"}', ${cents}${extra[1]}) returning id`).split('\n')[0];
  const A = it('Mangú', 1275), C = it('Sopa', 2000), Z = it('Agua', 0, [', sell', ', false']);
  const lej = [], pone = (id, c) => sql(`update items set price_cents = ${c} where id = ${id}`), log = (id) => sql(`select was_cents || '>' || now_cents || ':' || jump from item_price_log where item_id = ${id} order by id`).split('\n').filter(Boolean).join(' ');
  try {
    console.log('1 · La base lo anota sola');
    pone(A, 1300); pone(A, 1300); pone(A, 12999); pone(A, 1300); pone(A, 13000);
    ok(log(A) === '1275>1300:false 1300>12999:false 12999>1300:false 1300>13000:true', 'cada cambio una vez; diez veces justas es salto, un centavo menos no', log(A));
    pone(C, 200); pone(C, 2100); ok(log(C) === '2000>200:true 200>2100:true', 'hacia abajo también', log(C));
    pone(Z, 900); ok(log(Z) === '0>900:false', 'de $0 a un precio no es un salto', log(Z));
    sql(`begin; set local session_replication_role = replica; update items set svc_kind = 'pct' where id = ${Z}; commit`); const z0 = log(Z);
    sql(`update items set price_cents = 9 where id = ${Z}`); ok(log(Z) === z0, 'un porcentaje no es un precio');
    ok(falla(`update item_price_log set now_cents = 5 where item_id = ${A}`) && falla(`delete from item_price_log where item_id = ${A}`) && falla('truncate item_price_log'), 'nada se cambia ni se borra');

    console.log('2 · La lista y el historial');
    const abre = async (id, vp, lang = 'es') => { const c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tels[id]}'`); const r = await api(p, '/api/cuenta/codigo', { telefono: tels[id] }); await api(p, '/api/cuenta/verificar', { telefono: tels[id], codigo: r.codigoPrueba }); return p; };
    const adm = persona('admin', '{}'), p = await abre(adm, { width: 390, height: 844 });
    const txt = (q) => q.locator('body').innerText(), ancho = (q) => q.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await p.goto(B + '/admin/negocios?vista=px'); await p.getByText(`Mangú ${T}`).first().waitFor(); let t = await txt(p);
    ok(t.includes(`Mangú ${T} · $13 → $130`) && t.includes('SIGUE ASÍ') && t.includes('YA CAMBIÓ') && t.includes(`Sopa ${T} · $2 → $21`), 'el antes y el después, y si sigue así');
    ok(!t.includes(`Agua ${T}`) && t.indexOf('$2 → $21') < t.indexOf(`Mangú ${T}`), 'sin los que no saltaron; el más reciente primero');
    ok(await ancho(p), 'sin scroll de lado'); await p.screenshot({ path: ENT.OUT + '/precios-lista-390.png' });
    await p.getByText(`Mangú ${T}`).first().click(); await p.waitForURL(/item=/); await p.getByText('HISTORIAL DEL PRECIO').waitFor(); t = await txt(p);
    ok(['$13 → $130', '$129.99 → $13', '$13 → $129.99', '$12.75 → $13'].every((x) => t.includes(x)) && t.includes('Hoy cuesta $130'), 'el historial entero, con los cambios chicos', t.slice(0, 900));
    ok(await ancho(p), 'sin scroll de lado'); await p.screenshot({ path: ENT.OUT + '/precios-historial-390.png', fullPage: true });
    const [nueva] = await Promise.all([p.context().waitForEvent('page'), p.getByRole('button', { name: 'Ver el servicio' }).first().click()]);
    ok(nueva.url().includes(`/n/${BIZ}?plato=${A}`), 'abre el servicio en la página del negocio', nueva.url()); await nueva.close();
    await p.getByRole('button', { name: 'Volver a la lista' }).first().click(); await p.waitForURL((u) => !u.search.includes('item=')); ok(true, 'vuelve a la lista');
    const d = await abre(adm, { width: 1440, height: 900 }, 'en'); await d.goto(B + '/admin/negocios?vista=px'); await d.getByText(`Mangú ${T} EN`).first().waitFor(); t = await txt(d);
    ok(t.includes('STILL SO') && t.includes('Services, dishes and items') && !/SIGUE ASÍ|YA CAMBIÓ|Suele ser/.test(t), 'en inglés, sin español'); await d.screenshot({ path: ENT.OUT + '/precios-lista-1440.png' });
    await d.goto(B + `/admin/negocios?vista=px&item=${A}`); await d.getByText('PRICE HISTORY').waitFor(); await d.screenshot({ path: ENT.OUT + '/precios-historial-1440.png' });

    console.log('3 · Permisos');
    const otra = await abre(persona('admin', '{allentown}'), { width: 390, height: 844 });
    await otra.goto(B + '/admin/negocios?vista=px'); await otra.getByText('TODOS LOS NEGOCIOS').waitFor(); ok(!(await txt(otra)).includes(T), 'de otra ciudad: no sale en la lista');
    await otra.goto(B + `/admin/negocios?vista=px&item=${A}`); await otra.getByText('Sin historial de precio').waitFor(); ok(!(await otra.content()).includes(`Mangú ${T}`), 'ni pidiéndolo por su dirección, ni en el HTML');
    await p.goto(B + '/admin/negocios?vista=px&item=1%20or%201=1'); await p.getByText('Sin historial de precio').waitFor(); ok(true, 'una dirección mal escrita: vacío, sin error');
    console.log('4 · Muy por encima de lo suyo');
    // Un negocio de prueba propio: cuatro precios más y el suyo. La mediana de $10, $11, $13 y $20 es $12: a $120 salta y a $119.99 no.
    const cat = (c) => sql(`select id from businesses where status = 'active' and category_id = '${c}' and city_id = 'hzl' and id not like 'alta%' and exists (select 1 from items i where i.business_id = businesses.id and i.module = 'svc' and i.removed_at is null) order by id limit 1`);
    const nuevo = (biz, mod, n, c, col = '', val = '') => { const id = sql(`insert into items (business_id, module, name, price_cents, unit${col}) values ('${biz}', '${mod}', '{"es": "${n} ${T}", "en": "${n} ${T} EN"}', ${c}, 'semana'${val}) returning id`).split('\n')[0]; lej.push(id); return id; };
    // La unidad («semana», que ningún servicio de ejemplo usa) separa este grupo de lo que el negocio ya tiene.
    const AUTO = cat('NEG-AUTO'); for (const c of [1000, 1100, 1300]) nuevo(AUTO, 'svc', 'Normal', c);
    const X = nuevo(AUTO, 'svc', 'Bujías', 12000), lista = async (q) => { await q.goto(B + '/admin/negocios?vista=px&de=lejos'); let s = ''; for (let i = 0; i < 40; i++) { await q.getByText('Muy por encima de lo suyo').waitFor(); s += await txt(q); const sig = q.getByRole('button', { name: /Siguiente/ }); if (!(await sig.count()) || !(await sig.isEnabled())) break; const u = q.url(); await sig.click(); await q.waitForURL((x) => x.href !== u); } return s; };
    ok(!(await lista(p)).includes(`Bujías ${T}`), 'con tres precios más, no dice nada');
    nuevo(AUTO, 'svc', 'Normal', 2000); t = await lista(p); ok(new RegExp(`Bujías ${T} · \\$120[\\s\\S]{0,160}cerca de \\$12\\b`).test(t) && t.includes('10 VECES'), 'con cuatro, a diez veces justas sale, con lo de los demás', t.slice(0, 700));
    ok(!t.includes(`Normal ${T}`), 'los demás no salen');
    await p.goto(B + `/admin/negocios?vista=px&de=lejos&item=${X}`); await p.getByText('Sin cambios de precio').waitFor(); t = await txt(p);
    ok(t.includes('Hoy cuesta $120') && t.includes('la mitad de sus otros 4 precios no pasa de $12'), 'su ficha: por qué sale, sin historial', t.slice(0, 700)); ok(await ancho(p), 'sin scroll de lado'); await p.screenshot({ path: ENT.OUT + '/precios-lejos-ficha-390.png' });
    sql(`update items set price_cents = 11999 where id = ${X}`); ok(!(await lista(p)).includes(`Bujías ${T}`), 'un centavo menos: no');
    sql(`update items set price_cents = 12000, is_extra = true where id = ${X}`); ok(!(await lista(p)).includes(`Bujías ${T}`), 'un extra, no');
    sql(`update items set is_extra = false, svc_kind = 'area' where id = ${X}`); ok(!(await lista(p)).includes(`Bujías ${T}`), 'lo que se cobra por pie² no se compara con lo demás');
    sql(`update items set svc_kind = null, status = 'hidden' where id = ${X}`); ok(!(await lista(p)).includes(`Bujías ${T}`), 'lo que no se vende, no'); sql(`update items set status = 'live' where id = ${X}`);
    for (const [c, k] of [['NEG-INMUEBLE', 'venta'], ['NEG-DEALER', 'auto']]) { const b = cat(c); for (const v of [1000, 1100, 1300, 2000]) nuevo(b, 'svc', 'Trámite', v); nuevo(b, 'svc', k === 'auto' ? 'Carro' : 'Casa', 9000000, ', svc_kind', `, '${k}'`); }
    t = await lista(p); ok(t.includes(`Bujías ${T}`) && !t.includes(`Casa ${T}`) && !t.includes(`Carro ${T}`), 'casas y vehículos, nunca');
    await p.goto(B + '/admin/negocios?vista=px&de=lejos'); await p.getByText('Muy por encima de lo suyo').waitFor(); ok(await ancho(p), 'sin scroll de lado'); await p.screenshot({ path: ENT.OUT + '/precios-lejos-390.png' });
    await d.goto(B + '/admin/negocios?vista=px&de=lejos'); await d.getByText('Far above their own').waitFor(); t = await txt(d); ok(t.includes('What sells today for ten times') && !/VECES|lo demás de/.test(t), 'en inglés, sin español'); await d.screenshot({ path: ENT.OUT + '/precios-lejos-1440.png' });
    ok(!(await lista(otra)).includes(T), 'de otra ciudad: no sale'); await otra.goto(B + `/admin/negocios?vista=px&de=lejos&item=${X}`); await otra.getByText('Sin historial de precio').waitFor(); ok(true, 'ni su ficha');
    ok(!err.length, 'sin errores en el navegador', err);
  } finally {
    sql(`update items set removed_at = now(), status = 'hidden' where id in (${[A, C, Z, ...lej].join(',')}); update staff_members set status = 'removed' where user_id in (${gente.map((x) => `'${x}'`).join(',') || 'null'})`);
    await br.close();
  }
  console.log(`${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
