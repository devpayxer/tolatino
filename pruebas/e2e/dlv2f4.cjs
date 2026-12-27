const ENT = require('../lib/entorno.cjs'); // 9a · rutas del repo, salida y secretos de la corrida (nunca en el repo)
require('../lib/negocio-nuevo.cjs').sinTopeDePedidos('5705550122'); // lo que Marisol pidió en otras pruebas no cuenta en su tope de hoy (24 dic)
const { chromium, devices } = require('playwright'); const { execSync } = require('child_process');
const OUT = ENT.S + '/cap/', B = ENT.B, BIZ = 'sabor-dominicano', P = '/panel/' + BIZ;
const sql = (q) => execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -At -c "${q.replace(/"/g, '\\"')}"`).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const shot = async (p, n, full = false) => { await p.waitForTimeout(600); await p.screenshot({ path: OUT + n, fullPage: full }); };
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const espera = async (f, v) => { for (let i = 0; i < 40; i++) { if (f() === v) return v; await new Promise((r) => setTimeout(r, 250)); } return f(); };
const MARISOL = "(select id from users where phone='+15705550122')";
// 28 nov · El detalle del panel: entre 1024 y 1199 (iPad, 1194) es una ventana encima de Hoy y Hoy tiene sus propios botones debajo (los mismos textos);
// lo que se toca del detalle se busca DENTRO de él. En escritorio ancho es la columna de la derecha, con la misma marca.
const { detalle } = require('../lib/detalle.cjs');
const op = (n, c) => sql(`select ${c} from operations where number='${n}'`);
(async () => {
  // Delivery encendido: 3 mi, envío $3, gratis desde $40, mínimo $15, propina, efectivo al entregar con mi equipo.
  // Abierto ~22 h alrededor de la hora actual de la ciudad (que no caiga justo en el cierre).
  const H = Number(sql(`select extract(hour from now() at time zone 'America/New_York')::int`)), hh = (x) => String((x + 24) % 24).padStart(2, '0') + ':00';
  sql(`update business_hours set ranges='[["${hh(H - 2)}","${hh(H - 4)}"]]'::jsonb, open=true where business_id='${BIZ}' and module=''`);
  sql(`update menu_settings set pause_until = null where business_id='${BIZ}'`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id='${BIZ}' and id in (9,10,7,2)`);
  // Paga en el local o en efectivo: la semilla 0080 deja a este negocio cobrando con tarjeta. Al terminar queda como estaba.
  const tarjeta0 = sql(`select pay_card from delivery_settings where business_id = 'sabor-dominicano'`) === 't'; 
  sql(`update delivery_settings set pay_card=false, delivery=true, pickup=true, pay_cash_delivery=true, ask_tip=true, zone_mi=3, fee_cents=300, free_over_cents=4000, min_order_cents=1500, travel_min=15, last_delivery_min=0, who='team', external_app=null, auto_accept=false where business_id='${BIZ}'`);
  sql(`update businesses set modules_off = modules_off - 'delivery' where id='${BIZ}'`);
  sql(`update operations set status='cancelled' where user_id=${MARISOL} and status='pending'`);
  // Calles de prueba (en este contenedor no hay datos del Censo): una junto al negocio y otra a ~12 mi.
  sql(`delete from geo_streets where county = 'prueba'`);
  sql(`insert into geo_streets (name, norm, l_from, l_to, r_from, r_to, zip_l, zip_r, county, geom) values
    ('N Wyoming St', dir_abrev('N Wyoming St'), 401, 499, 400, 498, '18201', '18201', 'prueba', st_geomfromtext('LINESTRING(-75.9782 40.9540, -75.9782 40.9570)', 4326)),
    ('Main St', dir_abrev('Main St'), 1, 99, 2, 100, '18202', '18202', 'prueba', st_geomfromtext('LINESTRING(-76.2000 40.9600, -76.1990 40.9600)', 4326))`);
  sql(`update user_addresses set removed_at = now() where user_id = ${MARISOL} and removed_at is null`);
  sql(`insert into user_addresses (user_id, label, street, apt, zip, geo, geo_quality, city_id, is_default) values
    (${MARISOL}, 'casa', '420 N Wyoming St', 'Apt 2', '18201', st_setsrid(st_point(-75.9782, 40.9546), 4326)::geography, 'numero', 'hzl', true),
    (${MARISOL}, 'trabajo', '50 Main St', null, '18202', st_setsrid(st_point(-76.1995, 40.9600), 4326)::geography, 'numero', 'hzl', false)`);
  const b = await chromium.launch(); const err = [];
  const watch = (p, tag) => { p.on('pageerror', e => err.push(tag + ' ' + e.message)); p.on('console', x => { if (x.type() === 'error' && !/Failed to load|404|pexels|ERR_/.test(x.text())) err.push(tag + ' console ' + x.text()); }); };
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); watch(m, 'cliente');
  await entrar(m, '5705550122');
  await m.goto(B + `/n/${BIZ}?tab=menu`); await m.evaluate(() => { localStorage.removeItem('tl-carrito-v1'); localStorage.removeItem('tl-modo-v1'); }); await m.reload();
  const tabs = await vis(m.getByRole('tablist').filter({ hasText: 'Delivery' }));
  ok(!!tabs && (await tabs.innerText()).includes('Delivery') && (await tabs.innerText()).includes('Recoger'), 'menú: Delivery / Recoger');
  ok(!!(await vis(m.getByText(/^LLEGA ENTRE/))), 'delivery primero: «LLEGA ENTRE …»');
  ok(!!(await vis(m.getByText('SOLO RECOGER'))), 'la Limonada dice SOLO RECOGER');
  // Mínimo de delivery: con Tostones ($5) no alcanza
  await (await vis(m.locator('[aria-label="Agregar"]').nth(0))) && null;
  await m.evaluate(() => localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '9', ch: {}, q: 1, nt: '', k: {} }] } })));
  await m.reload(); await m.locator('[data-screen-label="Ficha · barra del pedido"]').click();
  const cart = m.locator('[data-screen-label="Menú · tu pedido"]');
  await cart.getByText(/^Mínimo \$15 · faltan \$10$/).waitFor(); ok(true, 'carrito: «Mínimo $15 · faltan $10»');
  ok(await cart.getByText(/Delivery desde \$15/).isVisible() && await cart.getByText('Envío').isVisible(), 'aviso del mínimo y fila de Envío');
  await shot(m, 'd1-carrito-minimo.png');
  // Con más platos pasa el mínimo
  await m.evaluate(() => localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '9', ch: {}, q: 2, nt: '', k: {} }, { id: '7', ch: {}, q: 1, nt: '', k: {} }] } })));
  await m.reload(); await m.locator('[data-screen-label="Ficha · barra del pedido"]').click();
  await cart.getByText(/Te faltan \$16 para envío gratis\./).waitFor(); ok(true, 'barra de envío gratis: «Te faltan $16…»');
  await cart.getByText(/^Ir a pagar · \$28\.44$/).click(); await m.waitForURL(/\/pagar$/); ok(true, 'Ir a pagar · $28.44 (24 + 1.44 impuestos + 3 envío)');
  // Checkout de delivery
  await m.getByText('Casa · 420 N Wyoming St', { exact: true }).waitFor(); ok(true, 'checkout: ENTREGA en Casa · 420 N Wyoming St');
  ok(await m.getByText('CÓMO TE LO ENTREGAMOS').isVisible() && await m.getByText('PROPINA AL REPARTIDOR').isVisible(), 'cómo te lo entregamos y propina');
  await m.getByText('Dejar en la puerta').click(); await m.getByText('No toques el timbre').click();
  await m.locator('textarea').fill('Portón azul');
  await m.getByRole('button', { name: /^20%/ }).click();
  await shot(m, 'd2-checkout-delivery.png', true);
  ok(await m.locator('[data-screen-label="Checkout · barra"]').getByText(/^Enviar pedido · \$33\.24$/).isVisible(), 'total con propina 20% ($4.80): $33.24');
  await m.locator('[data-screen-label="Checkout · barra"]').getByText(/^Enviar pedido/).click(); await m.waitForURL(/\/pedido\/\d+$/);
  const n1 = m.url().split('/').pop();
  ok(op(n1, "mode||'|'||delivery_cents||'|'||tip_cents||'|'||total_cents||'|'||pay_mode") === 'delivery|300|480|3324|entrega', `pedido #${n1}: delivery, envío 300, propina 480, total 3324, efectivo al entregar`);
  ok(op(n1, "details->'to'->>'street'||'|'||(details->'drop'->>'drop')||'|'||(details->'drop'->>'note')") === '420 N Wyoming St|puerta|Portón azul', 'guarda a dónde y cómo se entrega');
  ok(sql(`select drop_pref->>'drop' from user_addresses where user_id=${MARISOL} and label='casa' and removed_at is null`) === 'puerta', '«Guardar para Casa»: la dirección recuerda «en la puerta»');
  ok(await m.getByText(/PAGAS \$33\.24 EN EFECTIVO AL RECIBIR/).first().isVisible() && await m.getByText('LLEGA').first().isVisible(), 'pedido: LLEGA y PAGAS EN EFECTIVO AL RECIBIR');
  await shot(m, 'd3-pedido-delivery.png', true);
  // Panel: aceptar, salió en camino, entregado
  const d = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); watch(d, 'panel');
  await entrar(d, '5705550133'); await d.goto(B + P + `/hoy?det=ped:${n1}`); await d.getByText('ENTREGA', { exact: true }).first().waitFor();
  ok(await d.getByText('La dirección completa se ve al aceptar.').first().isVisible() && await d.getByText('420 N Wyoming').count() === 0, 'panel, sin aceptar: código postal y millas, no la calle');
  // 19 nov · En el iPad (WebKit) otra pieza tapaba «Aceptar» (30 s). Si pasa otra vez, dice cuál: el elemento que está encima del centro del botón.
  { const ac = detalle(d).getByText('Aceptar', { exact: true }).last();
    // 21 nov · Sonda (ventana del detalle entre 1024 y 1199, el iPad en horizontal): el toque que «no entra» pasa una vez de muchas y solo en
    // WebKit, así que aquí se repite: 12 aperturas, en cada una todo lo que hace un toque menos tocar (desplazar, esperar quieto, mirar quién
    // recibe el punto). Si una falla se anota EN ESE INSTANTE cómo está la ventana (alto, desplazamiento, si es otra ventana que la de antes,
    // animaciones, quién está en el punto) y si un desplazamiento puesto a mano se queda o se devuelve. SONDA_TODO=1 lo imprime aunque pase.
    if (await d.evaluate(() => innerWidth >= 1024 && innerWidth < 1200)) {
      const estado = () => d.evaluate(() => {
        const dlg = document.querySelector('[role="dialog"]'); if (!dlg) return 'sin ventana';
        const es = (e) => (e.textContent || '').trim() === 'Aceptar', hs = [...dlg.querySelectorAll('*')].filter((e) => es(e) && ![...e.children].some(es)), b = hs[hs.length - 1];
        const r = dlg.getBoundingClientRect(), rb = b ? b.getBoundingClientRect() : null, cs = getComputedStyle(dlg), nueva = !dlg.__vista; dlg.__vista = true;
        const pt = rb ? document.elementFromPoint(rb.x + rb.width / 2, rb.y + rb.height / 2) : null;
        const quien = !pt ? 'nada' : `${pt.tagName.toLowerCase()}${pt.getAttribute('role') ? '[' + pt.getAttribute('role') + ']' : ''}${b && (b === pt || b.contains(pt) || pt.contains(b) && dlg.contains(pt)) ? ' (el botón)' : dlg.contains(pt) ? ' (otra pieza de la ventana)' : pt.contains(dlg) ? ' (el fondo)' : ' (fuera de la ventana)'}`;
        return `ventana ${Math.round(r.y)}..${Math.round(r.bottom)}, alto ${dlg.clientHeight} de ${dlg.scrollHeight}, en ${Math.round(dlg.scrollTop)}, max-height ${cs.maxHeight}${nueva ? ', NUEVA' : ''} · botón en y=${rb ? Math.round(rb.y) : '—'} · en su punto: ${quien} · animaciones: ${document.getAnimations().map((a) => `${a.animationName || a.constructor.name}:${a.playState}`).join(',') || 'ninguna'} · página en ${Math.round(scrollY)} · ${innerWidth}×${innerHeight} · ventanas montadas ${window.__sonda ? window.__sonda.dlg : '?'} · cambios de ancho [${window.__sonda ? window.__sonda.res.slice(-8).join(',') : '?'}]`;
      });
      // Cuántas veces se montó la ventana del detalle y qué anchos dijo la página (si el ancho baila alrededor de 1200 la ventana se desmonta y vuelve).
      await d.addInitScript(() => { window.__sonda = { dlg: 0, res: [] }; new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches?.('[role="dialog"]') || n.querySelector?.('[role="dialog"]'))) window.__sonda.dlg++; }).observe(document, { childList: true, subtree: true }); addEventListener('resize', () => window.__sonda.res.push(innerWidth)); });
      const vueltas = [], malas = [];
      for (let i = 0; i < 12; i++) {
        if (i) { await d.reload(); await d.getByText('ENTREGA', { exact: true }).first().waitFor(); }
        const antes = await estado(), t0 = Date.now();
        try { await ac.click({ trial: true, timeout: 2500 }); vueltas.push(`vuelta ${i} bien en ${Date.now() - t0} ms · antes [${antes}] · después [${await estado()}]`); }
        catch (e) {
          const en = await estado().catch((x) => String(x));
          const pega = await d.evaluate(async () => { const dlg = document.querySelector('[role="dialog"]'); if (!dlg) return 'sin ventana'; const de = dlg.scrollTop; dlg.scrollTop = 200; const a = dlg.scrollTop; await new Promise((r) => setTimeout(r, 150)); const b = dlg.scrollTop; await new Promise((r) => setTimeout(r, 700)); const dlg2 = document.querySelector('[role="dialog"]'); return `a mano: de ${Math.round(de)} a 200 → ${Math.round(a)} → ${Math.round(b)} → ${Math.round(dlg.scrollTop)}${dlg2 !== dlg ? ' (la ventana es OTRA)' : ''}`; }).catch((x) => String(x));
          const porque = [...new Set(String(e.message).split('\n').filter((l) => /intercepts|not stable|outside of the viewport|not visible|not enabled|detached|scrolling|done scrolling/.test(l)).map((l) => l.trim().slice(0, 200)))].slice(0, 6).join(' | ');
          const l = `vuelta ${i} MAL · antes [${antes}] · al fallar [${en}] · ${pega} · ${porque}`; vueltas.push(l); malas.push(l);
        }
      }
      if (malas.length || process.env.SONDA_TODO) { for (const l of vueltas) console.log('  · sonda ' + l); }
      if (malas.length) throw new Error(`sonda del detalle: ${malas.length} de 12 aperturas no dejaron tocar «Aceptar» · ${malas[0].slice(0, 1500)}`);
      if (process.env.SONDA_TODO) throw new Error('sonda del detalle: SONDA_TODO pide ver las 12 vueltas (arriba)');
      console.log('  ✓ ventana del detalle (1024–1199): 12 aperturas seguidas dejan tocar «Aceptar»');
    }
    try { await ac.click({ timeout: 10000 }); } catch (e) {
      const encima = await ac.evaluate((el) => { const r = el.getBoundingClientRect(), x = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        const camino = []; for (let n = x; n && camino.length < 4; n = n.parentElement) camino.push(`${n.tagName.toLowerCase()}${n.getAttribute('data-screen-label') ? '[' + n.getAttribute('data-screen-label') + ']' : ''}.${String(n.className).slice(0, 60)}`);
        return `botón en ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)} de ${innerWidth}×${innerHeight}; encima: ${camino.join(' < ')} «${(x?.textContent || '').trim().slice(0, 40)}»`; }).catch(() => '');
      // 20 nov · Volvió dos veces seguidas en el iPad (CI 44778631725) y aquí no se reproduce sin WebKit: ahora dice también por qué Playwright
      // no pudo (tapado, moviéndose o fuera de la pantalla) y cuánto se desplazó la hoja.
      const hoja = await ac.evaluate((el) => { for (let n = el.parentElement; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return `hoja desplazada ${Math.round(n.scrollTop)} de ${n.scrollHeight - n.clientHeight}`; return 'sin hoja que se desplace'; }).catch(() => '');
      const porque = String(e.message).split('\n').filter((l) => /intercepts|not stable|outside of the viewport|not visible|not enabled|detached/.test(l)).slice(-3).map((l) => l.trim().slice(0, 160)).join(' | ');
      throw new Error(`«Aceptar» tapado: ${encima} · ${hoja} · ${porque}`); } }
  await d.getByText(/ya lo ve en su pedido/).waitFor();
  await detalle(d).getByText('Salió en camino').last().waitFor();
  ok(await d.getByText('420 N Wyoming St, Apt 2').first().isVisible() && await d.getByText('Dejar en la puerta').first().isVisible(), 'panel, aceptado: a dónde y «Dejar en la puerta»');
  await detalle(d).getByText('Salió en camino').last().click(); await d.getByText(/ya ve que va en camino/).waitFor();
  ok(await espera(() => op(n1, "status||'|'||stage"), 'confirmed|on_the_way') === 'confirmed|on_the_way', 'Salió en camino → on_the_way');
  await shot(d, 'd4-panel-encamino.png');
  await m.reload(); ok(!!(await vis(m.getByText('En camino'))), 'el cliente ve «En camino»');
  // 11 dic · Hoy va por pestañas (Por aceptar abre primero si hay alguno): el pedido en camino está en su pestaña «En camino», con el detalle abierto.
  await d.goto(B + P + `/hoy?h=camino&q=${n1}&det=ped:${n1}`); await d.getByText(`Pedido #${n1} · Delivery`).first().waitFor();
  ok(await d.getByText('EN CAMINO', { exact: true }).first().isVisible() && await d.locator('[role="tab"][aria-selected="true"]').first().innerText().then((t) => /^En camino\s+\d+$/.test(t.trim())), 'Hoy: el delivery en camino sigue en Hoy (pestaña «En camino»)');
  // Anchos: tras recargar, ?det= sigue abierto; entre 1024 y 1199 es una ventana sobre la lista (no se toca lo de atrás): si ya es este pedido, no se vuelve a abrir.
  if (!(await d.locator('[data-screen-label="Panel v2 · detalle"]').getByText(`#${n1}`).count())) await d.getByText(`Pedido #${n1} · Delivery`).first().click();
  await detalle(d).getByText('Entregado', { exact: true }).last().click(); await d.getByText('Anotado · Entregado.').waitFor();
  ok(await espera(() => op(n1, "status||'|'||stage"), 'done|delivered') === 'done|delivered', 'Entregado → done/delivered');
  // Fuera de la zona: la predeterminada a ~12 mi
  sql(`update user_addresses set is_default = false where user_id=${MARISOL} and removed_at is null`); sql(`update user_addresses set is_default = true where user_id=${MARISOL} and removed_at is null and label = 'trabajo'`);
  await m.goto(B + `/n/${BIZ}?tab=menu`); await m.locator('[data-screen-label="Ficha · barra del pedido"]').click().catch(() => {});
  await m.evaluate(() => localStorage.setItem('tl-carrito-v1', JSON.stringify({ 'sabor-dominicano': { at: Date.now(), lines: [{ id: '7', ch: {}, q: 2, nt: '', k: {} }] } })));
  await m.reload(); await m.locator('[data-screen-label="Ficha · barra del pedido"]').click();
  await cart.getByText('No llega a tu dirección').waitFor(); ok(await cart.getByText(/lleva hasta 3 mi\. Pide para recoger\./).isVisible(), 'fuera de la zona: «No llega a tu dirección»');
  // Cambia a Pickup y se puede
  await cart.getByRole('tab', { name: 'Recoger' }).click(); await cart.getByText(/^Ir a pagar · \$29\.68$/).waitFor(); ok(true, 'cambiando a Recoger se puede pedir (sin envío)');
  sql(`update user_addresses set is_default = false where user_id=${MARISOL} and removed_at is null`);
  sql(`update user_addresses set is_default = true where user_id=${MARISOL} and removed_at is null and label = 'casa'`);
  ok(err.length === 0, 'sin errores en consola: ' + err.join(' | '));
  sql(`delete from geo_streets where county = 'prueba'`);
  sql(`update delivery_settings set delivery=false, pay_cash_delivery=false, pay_card=${tarjeta0} where business_id='${BIZ}'`);
  sql(`update business_hours set ranges='[["11:00","21:00"]]'::jsonb where business_id='${BIZ}' and module=''`);
  await b.close(); console.log('OK');
})().catch(e => { console.error(e); try { execSync(`docker exec ${ENT.DB} psql -U tolatino -d tolatino -c "update delivery_settings set delivery=false, pay_cash_delivery=false where business_id='sabor-dominicano'; update business_hours set ranges='[[\\"11:00\\",\\"21:00\\"]]'::jsonb where business_id='sabor-dominicano' and module=''"`); } catch {} process.exit(1); });
