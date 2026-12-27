// TIE-0 · S3 (docs/diseno/plan/tiendas-completa.md, decisión FL) · El editor del producto en el panel de una tienda, teléfono y escritorio, ES y EN: no ofrece lo que
// un apartado no lee (cuenta del día, tope por pedido, horario propio, grupos de opciones, delivery o pickup, DoorDash, tiempo de cocina); lo que ya venía puesto sale
// para poder quitarlo; en lo de 21+ se puede decir que es tabaco; y al guardar queda lo que se tocó. En un mercado el mismo editor sigue entero.
// Y en Hoy, un apartado por confirmar cuenta en «Esperan tu respuesta» (antes decía 0 y «Nada pendiente» con el apartado debajo).
const ENT = require('../lib/entorno.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const { chromium } = require('playwright'); const { execSync } = require('child_process');
const crypto = require('crypto'); const { cargarApp } = require('../lib/ts-servidor.cjs');
const OUT = ENT.S + '/cap/', B = ENT.B, RUN = crypto.randomBytes(3).toString('hex'), DUE = '5705550299', N = `tie0e-${RUN}`, K = `tie0k-${RUN}`;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q }).toString().trim().split('\n')[0];
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: DUE }); await api(p, '/api/cuenta/verificar', { telefono: DUE, codigo: a.codigoPrueba }); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (l) => { for (let i = 0; i < 48; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l + ' · ' + l.page().url() + ' · ' + (await l.page().locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)); };
const COCINA = /Cuenta del día|MÁXIMO POR PEDIDO|CUÁNDO SE OFRECE|OPCIONES DEL CLIENTE|Pickup|Delivery|DOORDASH|DoorDash|Tiempo extra de cocina|porciones/;
(async () => {
  let b;
  try {
    const DUENO = sql(`select id from users where phone = '+1${DUE}'`);
    for (const [id, cat] of [[N, 'NEG-TIENDA'], [K, 'NEG-MERC']]) {
      sql(`insert into businesses (id, city_id, category_id, name, status, modules_on, address, phone) values ('${id}', 'hzl', '${cat}', 'Editor Prueba ${id}', 'active', '{shop,pedidos}', '12 W Broad St', '+15705550999')`);
      sql(`insert into business_stats_cache (business_id, plan) values ('${id}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
      sql(`insert into business_members (business_id, user_id, kind, status, display_name) values ('${id}', '${DUENO}', 'owner', 'active', 'Dueña')`);
    }
    const sec = (id) => sql(`insert into item_sections (business_id, module, name, sort) values ('${id}', 'shop', '{"es":"Bolsos","en":"Bags"}', 1) returning id`);
    const S = sec(N), SK = sec(K), G = sql(`insert into option_groups (business_id, name, required, max_pick, options) values ('${N}', '{"es":"Color viejo","en":"Old color"}', false, 1, '[{"es":"Rojo","en":"Red","cents":0,"on":true}]') returning id`);
    const item = (id, s, es, col = '', val = '') => sql(`insert into items (business_id, module, section_id, name, descr, price_cents, tax_pct, sell, status, channels${col}) values ('${id}', 'shop', ${s}, '{"es":"${es}","en":"${es} EN"}', '{"es":"","en":""}', 4500, 6, true, 'live', '{dlv,pick}'${val}) returning id`);
    const BOLSO = item(N, S, 'Bolso'), VIEJO = item(N, S, 'Cinturon', ', stock_mode, stock_left, stock_par, max_qty, extra_min, group_ids', `, 'day', 4, 5, 2, 10, '{${G}}'`), VAPE = item(N, S, 'Vape', ', age_min, in_store_only', ', 21, true'), ARROZ = item(K, SK, 'Arroz');
    // Un apartado por confirmar, por la puerta de siempre (cliente de prueba propio).
    const S1 = { 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } }, APT = cargarApp('apps/web/lib/apartados.ts', S1);
    for (let d = 0; d < 7; d++) sql(`insert into business_hours (business_id, module, weekday, open, ranges) values ('${N}', '', ${d}, true, '[["09:00","18:00"]]')`);
    const U = sql(`select id from users where phone = '+15705550122'`), O = await APT.opcionesApartar(N, U), DIA = O.dias.find((x) => x.k !== 'hoy' && x.horas.length);
    const R = await APT.apartar(U, { negocio: N, lineas: [{ item: BOLSO, qty: 1 }], dia: DIA.f, hora: DIA.horas[0], clave: crypto.randomUUID(), ...(await require('../lib/apartado-visto.cjs')(APT, N, U, [{ item: BOLSO, qty: 1 }])) }, 'pruebas'); ok(R.ok, 'un apartado por confirmar' + (R.ok ? '' : ': ' + R.msg.es));
    b = await chromium.launch(); const err = [];
    for (const [cual, opt] of [['m', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['d', { viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 }]]) {
      const cx = await b.newContext(opt), p = await cx.newPage(); await entrar(p); p.on('pageerror', (e) => err.push(e.message));
      const abre = async (neg, id, ancla = 'EN INGLÉS') => { await p.goto(`${B}/panel/${neg}/vendes/productos?det=item:${id}`); ok(!!(await espera(p.getByText(ancla, { exact: true }))), 'el editor abre'); return (await vis(detalleOPagina(p))).innerText(); };
      await p.goto(`${B}/panel/${N}/hoy`); ok(!!(await espera(p.getByText(/APARTADOS · 1 POR CONFIRMAR/))), `Hoy trae el apartado (${cual})`); const hoy = await p.locator('body').innerText();
      ok(/ESPERAN TU RESPUESTA\s*1\b/.test(hoy) && !/Nada pendiente/.test(hoy), `un apartado por confirmar cuenta en Hoy (${cual})`);
      let t = await abre(N, BOLSO), m = t.match(COCINA);
      ok(!m, `la tienda no ofrece lo que el apartado no lee (${cual})${m ? ': …' + t.slice(Math.max(0, m.index - 120), m.index + 80).replace(/\s+/g, ' ') : ''}`);
      ok(/Cantidad en stock/.test(t) && /CÓMO SE COMPRA/.test(t) && /Se aparta en la app/.test(t) && /Se puede apartar ahora/.test(t) && !/TABACO O VAPE/.test(t), `queda lo que sí vale, dicho para una tienda (${cual})`);
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin desborde (${cual})`);
      await (await espera(p.getByText('CÓMO SE COMPRA', { exact: true }))).scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}tie0-editor-${cual}.png` });
      t = await abre(N, VIEJO); ok(/Cuenta del día/.test(t) && /MÁXIMO POR PEDIDO/.test(t) && /OPCIONES DEL CLIENTE/.test(t) && /Color viejo/.test(t) && /Tiempo extra de cocina/.test(t), `lo que ya venía puesto sale para poder quitarlo (${cual})`);
      t = await abre(N, VAPE); ok(/¿ES TABACO O VAPE\?/.test(t) && !/DOORDASH/.test(t), `en lo de 21+ se pregunta si es tabaco, sin DoorDash (${cual})`);
      t = await abre(K, ARROZ); ok(/Cuenta del día/.test(t) && /MÁXIMO POR PEDIDO/.test(t) && /DÓNDE SE PIDE/.test(t) && /Recoger/.test(t) && /DOORDASH/.test(t), `el mercado sigue con su editor entero (${cual})`);
      if (cual === 'm') {
        await abre(N, VAPE); await (await espera(p.locator('div').filter({ has: p.getByText('¿ES TABACO O VAPE?', { exact: true }) }).filter({ has: p.getByRole('button', { name: 'Sí', exact: true }) }).last().getByRole('button', { name: 'Sí', exact: true }))).click();
        await (await espera(p.getByRole('button', { name: 'Guardar', exact: true }))).click();
        const f = () => sql(`select restricted || '|' || age_min || '|' || in_store_only from items where id = ${VAPE}`); for (let i = 0; i < 40 && !/^tabaco/.test(f()); i++) await p.waitForTimeout(250);
        ok(f() === 'tabaco|21|true', 'el tabaco queda guardado, de 21+ y solo en la tienda');
        await abre(N, BOLSO); await (await espera(p.getByRole('button', { name: 'Cantidad en stock', exact: true }))).click(); await (await espera(p.getByRole('button', { name: 'Guardar', exact: true }))).click();
        const g = () => sql(`select stock_mode || '|' || sell || '|' || array_length(channels, 1) from items where id = ${BOLSO}`); for (let i = 0; i < 40 && !/^qty/.test(g()); i++) await p.waitForTimeout(250);
        ok(g() === 'qty|true|2', 'guardar un producto sin ver los canales no pide ni cambia nada');
        sql(`update items set stock_mode = 'none', sold_out = false, sold_out_at = null, stock_left = greatest(stock_left, stock_par), stock_day = null where id = ${BOLSO}`); // contaba desde 0: agotado
        await cx.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); t = await abre(N, BOLSO, 'IN ENGLISH');
        ok(/HOW IT IS BOUGHT/.test(t) && /Can be held in the app/.test(t) && !/Daily count|MAX PER ORDER|DOORDASH|Extra kitchen time/.test(t), 'en inglés, lo mismo');
      }
      await cx.close();
    }
    ok(!err.length, 'sin errores en la página' + (err.length ? ': ' + err[0] : ''));
    console.log('\nTODO BIEN');
  } catch (e) { console.log('  ✗ ' + (e.stack || e)); process.exitCode = 1; }
  finally { try { await cargarApp('apps/web/lib/db.ts').db().end(); } catch { /* cerrada */ } if (b) await b.close(); try { sql(`update businesses set status = 'suspended' where id in ('${N}', '${K}')`); } catch { /* ya no estaban */ } }
})();
