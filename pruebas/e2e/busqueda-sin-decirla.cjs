// 24 dic (S-75, datos personales) · Lo que se escribe en un buscador del Super Admin o del panel no queda en la dirección, y buscar funciona igual que antes: recargar, volver atrás y
// pasar de filtro conservan la búsqueda. Una búsqueda vencida, cortada o de otra cuenta se dice, y no exporta nada. Un enlace viejo (?q=) cambia solo; el número de una operación sigue a la vista.
// Teléfono y computadora, ES y EN. Con dos del equipo (equipo()) y una cuenta nueva. Guardián busquedaSinDecirla. Uso: node pruebas/e2e/busqueda-sin-decirla.cjs
const ENT = require('../lib/entorno.cjs'), crypto = require('crypto');
const { chromium } = require('playwright'), { cargarApp } = require('../lib/ts-servidor.cjs');
const { entrarComo, equipo, sql, telLibre } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.S + '/cap/', TAG = `Bq${[...crypto.randomBytes(6)].map((x) => String.fromCharCode(97 + (x % 26))).join('')}`;
let n = 0, mal = 0; const ok = (x, m, d) => { n++; if (!x) mal++; console.log(`  ${x ? '✓' : '✗'} ${m}${x || d === undefined ? '' : ` → ${JSON.stringify(d).slice(0, 300)}`}`); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, t = 12000) => { const fin = Date.now() + t; for (;;) { if (await f().catch(() => false)) return true; if (Date.now() > fin) return false; await new Promise((r) => setTimeout(r, 200)); } };
const contiene = (p, x) => espera(async () => (await texto(p)).includes(x));
(async () => {
  const b = await chromium.launch();
  try {
    console.log('1 · La llave');
    { const L = cargarApp('apps/web/lib/busqueda.ts', { 'next/navigation': { redirect: (u) => { throw new Error('va:' + u); } } }), u = crypto.randomUUID(), v = crypto.randomUUID(), k = L.sellarBusqueda('Rosa Peña', u);
      ok(L.abrirBusqueda(k, u) === 'Rosa Peña' && L.abrirBusqueda(k, v) === null && L.abrirBusqueda(k.slice(0, -4), u) === null, 'abre para quien la pidió; para otra persona o cortada, no');
      ok(k.length === L.sellarBusqueda('x', u).length && k !== L.sellarBusqueda('Rosa Peña', u), 'el largo no dice cuánto se escribió, y dos veces lo mismo no se parecen');
      const ya = Date.now; Date.now = () => ya() + 13 * 3600e3; const venc = L.abrirBusqueda(k, u); Date.now = ya; ok(venc === null, 'a las 13 horas ya no abre');
      ok(L.filtrosConBusqueda({ b: 'x'.repeat(60) }, u) === null && L.filtrosConBusqueda({ q: '5705550123' }, u).q === undefined && L.filtrosConBusqueda({ q: 'C-20931' }, u).q === 'C-20931', 'exportar con una llave mala: nada; un teléfono a la vista no se usa; el número de un pedido sí'); }

    const T1 = '5705550199', T2 = '5705550188', V = telLibre(); equipo(T2);
    const tel = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await tel.newPage(), dirs = [];
    p.on('request', (r) => dirs.push(r.url()));
    await entrarComo(p, T1);
    const esc = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }), q = await esc.newPage();
    await entrarComo(q, T2);
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${V}', now(), '${TAG}', 'Peña', 'hzl', true)`);
    const limpia = () => dirs.every((x) => !decodeURIComponent(x).includes(TAG) && !x.includes(V));

    console.log('2 · Usuarios, en el teléfono');
    await p.goto(B + '/admin/usuarios'); const caja = p.locator('input[placeholder]').first();
    const antes = await texto(p); await caja.fill(TAG); await caja.press('Enter');
    ok(await espera(async () => /[?&]b=/.test(p.url())) && await contiene(p, `${TAG} Peña`), 'busca por nombre y la dirección lleva una llave', p.url().slice(0, 120));
    const u1 = p.url(); await p.screenshot({ path: OUT + 'bq-buscado-390.png' });
    await p.reload(); ok(await contiene(p, `${TAG} Peña`) && await p.locator('input[placeholder]').first().inputValue() === TAG, 'al recargar sigue, con lo escrito en la caja');
    await p.goto(B + '/admin/colas'); await p.goBack(); ok(await contiene(p, `${TAG} Peña`), 'al volver atrás, también');
    await p.locator('input[placeholder]').first().fill(V); await p.locator('input[placeholder]').first().press('Enter');
    ok(await espera(async () => p.url() !== u1 && /[?&]b=/.test(p.url())) && await contiene(p, `${TAG} Peña`), 'por teléfono, lo mismo');
    ok(limpia(), 'ninguna dirección que pidió el navegador llevó el nombre ni el teléfono', dirs.filter((x) => decodeURIComponent(x).includes(TAG)).slice(0, 2));
    ok(antes.length > 0 && !/bv=/.test(p.url()), 'y sin aviso de vencida');

    console.log('3 · Vencida, cortada o de otra cuenta');
    await q.goto(u1.replace(/b=[^&]*/, (x) => x)); ok(await contiene(q, 'Esa búsqueda venció') && /bv=1/.test(q.url()) && !/[?&]b=/.test(q.url()), 'la de otra persona no abre: se dice', q.url().slice(0, 100));
    ok(!(await texto(q)).includes(`«${TAG}»`), 'y no enseña qué buscó'); await q.screenshot({ path: OUT + 'bq-vencida-1360.png' });
    await p.goto(u1.slice(0, -8)); ok(await contiene(p, 'Esa búsqueda venció'), 'cortada al copiarla: se dice'); await p.screenshot({ path: OUT + 'bq-vencida-390.png' });
    await p.locator('input[placeholder]').first().fill(TAG); await p.locator('input[placeholder]').first().press('Enter');
    ok(await espera(async () => /[?&]b=/.test(p.url()) && !/bv=/.test(p.url())) && await contiene(p, `${TAG} Peña`), 'al buscar otra vez, el aviso se va');

    ok(limpia(), 'hasta aquí, ninguna dirección llevó el dato'); dirs.length = 0;
    console.log('4 · Enlaces');
    await p.goto(`${B}/admin/usuarios?q=${TAG}`); ok(/[?&]b=/.test(p.url()) && !p.url().includes(TAG) && await contiene(p, `${TAG} Peña`), 'uno viejo con el nombre cambia solo a su llave y busca lo mismo', p.url().slice(0, 100));
    await p.goto(`${B}/admin/transacciones?q=841443`); ok(/q=841443/.test(p.url()), 'el número de un pedido sigue a la vista');
    { const c = await b.newContext(), s = await c.newPage(); await s.goto(`${B}/admin/usuarios?q=${TAG}`); ok(/entrar/.test(s.url()) && !decodeURIComponent(s.url()).includes(TAG), 'sin sesión, la dirección de entrar no lleva lo buscado', s.url()); await c.close(); }

    console.log('5 · Exportar, en computadora');
    await q.goto(B + '/admin/transacciones'); await q.locator('input[placeholder]').first().fill(TAG); await q.locator('input[placeholder]').first().press('Enter'); await q.waitForURL(/[?&]b=/);
    const filas = () => sql(`select coalesce(max(id), 0) from audit_entries where action = 'transacciones.exportar'`), f0 = filas();
    await q.evaluate(() => { const u = new URL(location.href); u.searchParams.set('b', 'x'.repeat(340)); history.replaceState(null, '', u); });
    await q.getByRole('button', { name: /Exportar/ }).first().click(); ok(await contiene(q, 'Tu búsqueda venció') && filas() === f0, 'con la búsqueda vencida no baja la lista entera: lo dice');

    console.log('6 · En inglés, y el buscador de todo');
    for (const [pg, idi] of [[q, 'en']]) { await pg.context().addCookies([{ name: 'tl_lang', value: idi, url: B }]); sql(`update users set lang = 'en' where phone = '+1${T2}'`); await pg.goto(`${B}/admin/buscar?b=${'x'.repeat(340)}`); ok(await contiene(pg, 'That search expired'), 'el aviso, en inglés'); }
    await q.locator('input[placeholder]').first().fill(TAG); ok(await contiene(q, `${TAG} Peña`) && /[?&]b=/.test(q.url()) && /USERS/.test(await texto(q)), 'el buscador de todo, igual y en inglés', q.url().slice(0, 100)); await q.screenshot({ path: OUT + 'bq-todo-1360-en.png' });
  } catch (e) { mal++; console.log('✗', String(e.stack ?? e).slice(0, 900)); }
  await b.close(); console.log(`\n${n - mal}/${n} comprobaciones · ${mal ? 'FALLA' : 'OK'}`); process.exit(mal ? 1 : 0);
})();
