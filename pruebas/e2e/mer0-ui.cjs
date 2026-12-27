// MER-0a (Seguridad · S-48, Mercados) · Lo que ven el cliente y el mercado, a 390 y a 1360, contra la app servida:
//  1 · Al enviar: el precio subió con la pantalla abierta → no se envía, enseña el de ahora, y con ese sí.
//  2 · El mercado pesa y manda → el cliente ve el total → el mercado pesa otra vez: el panel dice «Falta mandarlo» y al cliente, con la pantalla de antes, el toque no le
//      cobra: «El mercado está corrigiendo tu pedido» (y su aviso, una vez).
//  3 · El mercado pide el OK por más → el total cambia con la pantalla abierta: el toque no retiene ni cobra, enseña lo nuevo → con lo nuevo, retiene y cobra justo eso.
//  4 · Mi cuenta dice lo cobrado; Transacciones, lo retenido = cobrado + liberado, en ES y EN.
// Precondiciones propias (la clienta y el Admin son teléfonos 555 libres; el pedido es suyo); lo que cambia del mercado se devuelve al terminar.
// Capturas: en ENT.OUT, o en la carpeta MER0_CAP.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const crypto = require('crypto');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { tarjeta, abiertoTodoElDia, medios } = require('../lib/negocio-nuevo.cjs');
const money = require('../lib/usd.cjs');
const OUT = process.env.MER0_CAP ? process.env.MER0_CAP.replace(/\/?$/, '/') : ENT.OUT, B = ENT.B, MERC = 'supermercado-la-cosecha', DUENO = '5705550288', FOTO = ENT.rec('fotos') + '/portada.jpg';
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }), v = await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); if (!v.ok) throw new Error('no entró ' + tel); };
let n = 0; const ok = (c, m, x) => { if (!c) throw new Error('ASSERT ' + m + (x === undefined ? '' : ' · ' + JSON.stringify(x))); n++; console.log('  ✓', m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const texto = async (p) => (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
const verV = async (l, veces = 60) => { for (let i = 0; i < veces; i++) { const x = await vis(l); if (x) return x; await dormir(250); } throw new Error('no visible: ' + l + ' · la página dice: ' + (await texto(l.page())).slice(0, 300) + ' … ' + (await l.page().locator('[role="alert"]').allInnerTexts()).join(' | ')); };
const clic = async (l) => (await verV(l)).click();
const espera = async (f, v, veces = 60) => { for (let i = 0; i < veces && f() !== v; i++) await dormir(250); return f(); };
const TEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }, DESK = { viewport: { width: 1360, height: 900 }, locale: 'es-US' };
const ID = crypto.randomBytes(3).toString('hex'), PIERNA = 'Pierna de cerdo';

(async () => {
  const CLI = telefonoLibre('5705558'), ADM = telefonoLibre('5705556');
  sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${CLI}', now(), 'Celia', 'Mer0${ID}', 'hzl', 'es', true), ('+1${ADM}', now(), 'Adela', 'Mer0${ID}', 'hzl', 'es', true) on conflict (phone) do nothing;`);
  const AU = sql(`select id from users where phone = '+1${ADM}'`);
  sql(`insert into staff_members (user_id, role, status) values ('${AU}', 'admin', 'active') on conflict (user_id) do update set role = 'admin', status = 'active';
       insert into staff_mfa_pruebas (phone, note) values ('+1${ADM}', 'mer0-ui · Admin propio de la corrida') on conflict do nothing;`);
  tarjeta(CLI);
  const IT = sql(`select id from items where business_id = '${MERC}' and name->>'es' = '${PIERNA}' and removed_at is null`), precio0 = sql(`select price_cents from items where id = ${IT}`), cap0 = sql(`select slot_cap from retail_settings where business_id = '${MERC}'`);
  const pone = (c) => sql(`update items set price_cents = ${c} where id = ${IT}`);
  sql(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where business_id = '${MERC}'; update retail_settings set slot_cap = 20 where business_id = '${MERC}';`); pone(249);
  const volverHorario = abiertoTodoElDia(MERC), b = await chromium.launch(), err = []; let N = '-';
  const mk = async (o, nombre, sesion) => { const cx = await b.newContext({ ...o, ...(sesion ? { storageState: await sesion.context().storageState() } : {}) }); await medios(cx); const p = await cx.newPage(); p.on('pageerror', (e) => err.push(`${nombre}: ${e.message}`)); return p; };
  const foto = async (p, que) => { await dormir(900); return p.screenshot({ path: `${OUT}mer0-${que}.png`, fullPage: true }); };
  try {
    const c = await mk(TEL, 'cliente'), h = await mk(DESK, 'panel'), a = await mk(DESK, 'admin');
    await entrar(c, CLI); await entrar(h, DUENO); await entrar(a, ADM);
    const cd = await mk(DESK, 'cliente-1360', c), hm = await mk(TEL, 'panel-390', h);
    const Dt = h.locator('aside[data-screen-label="Panel v2 · detalle"]');
    const dos = async (que, ruta) => { await foto(c, `${que}-390`); await cd.goto(B + ruta); await dormir(800); await foto(cd, `${que}-1360`); };

    console.log('1 · Al enviar');
    await c.goto(B + `/n/${MERC}`); await c.evaluate(([bz, l]) => localStorage.setItem('tl-mercado', JSON.stringify({ biz: bz, lines: l })), [MERC, [{ item: IT, q: 5, o: 1 }]]);
    await c.goto(B + `/n/${MERC}/mercado`); await verV(c.getByText('1 · Tu pedido'));
    await clic(c.getByRole('radio', { name: /Recoger/ })); await clic(c.getByRole('button', { name: 'Mañana', exact: true }));
    await clic(c.locator('[role="radiogroup"][aria-label="Hora"] [role="radio"]:not([disabled])').first());
    pone(299); await clic(c.getByRole('button', { name: 'Enviar pedido' })); await verV(c.getByText(/El precio cambió: ahora el total es \$/));
    ok(sql(`select count(*) from operations o join users u on u.id = o.user_id where u.phone = '+1${CLI}'`) === '0', 'subió con la pantalla abierta: no se envía ni se retiene, y enseña el de ahora');
    await dormir(1500); await foto(c, 'enviar-cambio-390');
    await clic(c.getByRole('button', { name: 'Enviar pedido' })); await c.waitForURL(/\/mercado\/M-\d+/, { timeout: 30000 });
    N = c.url().match(/M-\d+/)[0]; const op = sql(`select id from operations where number = '${N}'`), ret = Number(sql(`select held_cents from payments where operation_id = ${op}`));
    ok(ret > 1495, `con el precio de ahora sí (${N}: ${money(ret)} retenidos)`);

    console.log('2 · El mercado corrige');
    const det = () => sql(`select status_detail from operations where id = ${op}`), lb = () => sql(`select weight_final::float from operation_lines where operation_id = ${op}`), ficha = () => h.goto(B + `/panel/${MERC}/hoy?det=merc:${N}`);
    await ficha(); await clic(Dt.getByRole('button', { name: 'Aceptar' })); ok(await espera(det, 'preparando') === 'preparando', 'el mercado acepta');
    const pesar = async (x) => { await ficha(); await (await verV(Dt.getByLabel(`PESO REAL · LB · ${PIERNA.toUpperCase()}`))).fill(String(x)); const [fc] = await Promise.all([h.waitForEvent('filechooser'), clic(Dt.getByText(`Foto de ${PIERNA}`, { exact: true }))]); await fc.setFiles(FOTO);
      const g = Dt.getByRole('button', { name: `Guardar peso de ${PIERNA}` }); for (let i = 0; i < 60 && !(await g.isEnabled().catch(() => false)); i++) await dormir(250); await clic(g); if (await espera(lb, String(x)) !== String(x)) throw new Error('no guardó el peso ' + x); };
    await pesar(5); await ficha(); await clic(Dt.getByRole('button', { name: 'Mandar al cliente' })); ok(await espera(det, 'pesado') === 'pesado', 'pesa 5 lb y lo manda');
    await c.goto(B + `/mercado/${N}`); await verV(c.getByText('ASÍ LO PESARON')); const boton = c.getByRole('button', { name: /^Está bien, cobrar \$/ }), dice = async () => (await (await verV(boton)).innerText()).trim();
    const antes = await dice(); await dos('cliente-total', `/mercado/${N}`);
    await pesar(5.2); ok(det() === 'preparando', 'vuelve a pesar: el pedido vuelve a «preparando»');
    await ficha(); await verV(Dt.getByText(/Cambiaste algo después de mandarlo/)); ok(/FALTA MANDARLO/.test(await texto(h)), 'el panel dice que falta mandarlo');
    await foto(h, 'panel-falta-mandar-1360'); await hm.goto(B + `/panel/${MERC}/hoy?det=merc:${N}`); await verV(hm.getByText(/Cambiaste algo después de mandarlo/)); await foto(hm, 'panel-falta-mandar-390');
    if (await vis(boton)) await (await vis(boton)).click().catch(() => undefined); // si la pantalla todavía no se había actualizado sola
    await verV(c.getByText('El mercado está corrigiendo tu pedido', { exact: true }));
    ok(sql(`select count(*) from payments where operation_id = ${op} and status <> 'held'`) === '0', `el toque de antes («${antes}») no cobra: «El mercado está corrigiendo tu pedido»`);
    ok(sql(`select count(*) from notifications where tpl = 'merc_corrige' and ref_id = '${N}'`) === '1', 'le llega el aviso, una vez');
    await dos('corrigiendo', `/mercado/${N}`);

    console.log('3 · El OK por más, y cambia con la pantalla abierta');
    await pesar(7); await ficha(); await clic(Dt.getByRole('button', { name: /^Pedir OK por \$/ })); ok(await espera(det, 'pesado') === 'pesado', 'pesa 7 lb y pide el OK por más');
    await c.goto(B + `/mercado/${N}`); await verV(c.getByText(/PIDEN TU OK POR \$/)); await dos('ok-por-mas', `/mercado/${N}`);
    const viejo = await dice(); sql(`update operation_lines set weight_final = 8 where operation_id = ${op}`); await clic(boton);
    await verV(c.getByText(/El precio cambió: ahora el total es \$.*se retienen además \$/)); ok(sql(`select count(*) || '|' || min(status) from payments where operation_id = ${op}`) === '1|held', 'cambió: no retiene ni cobra, y dice los dos montos');
    let nuevo = viejo; for (let i = 0; i < 60 && nuevo === viejo; i++) { await dormir(250); nuevo = await dice(); } ok(nuevo !== viejo, `la pantalla trae lo nuevo sola (${viejo} → ${nuevo})`); await dos('cambio', `/mercado/${N}`);
    await clic(boton); await verV(c.getByText(/^Cobrado \$/)); const pagado = Number(sql(`select sum(amount_cents) from payments where operation_id = ${op} and status = 'captured'`));
    ok(nuevo.endsWith(money(pagado)) && sql(`select count(*) from payments where operation_id = ${op}`) === '2' && sql(`select details->>'approved_total' from operations where id = ${op}`) === String(pagado), `cobra justo lo que vio (${money(pagado)}), entre las dos retenciones`);

    console.log('4 · Mi cuenta y Transacciones');
    await c.goto(B + '/cuenta/pedidos'); await verV(c.getByText(new RegExp(`#${N}`))); ok((await texto(c)).includes(money(pagado)), 'Mi cuenta dice lo cobrado'); await dos('mi-cuenta', '/cuenta/pedidos');
    await a.goto(B + `/admin/transacciones?tab=merc&q=${N}`); const tx = await verV(a.getByText(new RegExp(`retenido \\$[\\d.]+ · cobrado \\$${(pagado / 100).toFixed(2).replace('.', '\\.')}`))), l = await tx.innerText();
    const d = (k) => Math.round(Number(new RegExp(`${k} \\$([\\d.]+)`).exec(l)?.[1] ?? 0) * 100); ok(d('retenido') === d('cobrado') + d('liberado') + d('sigue retenido'), 'Transacciones: retenido = cobrado + liberado + lo que sigue', l); await foto(a, 'transacciones-1360');
    const am = await mk(TEL, 'admin-390', a); await am.goto(B + `/admin/transacciones?tab=merc&q=${N}`); await dormir(1200); await foto(am, 'transacciones-390');
    ok(!err.length, 'sin errores en las páginas', err);
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${N}' and status = 'pending';
         update operations set status = 'done', status_detail = 'done', stage = 'picked_up', done_at = now() where number = '${N}' and status = 'confirmed';
         update retail_settings set slot_cap = ${cap0 || 'null'} where business_id = '${MERC}'; update staff_members set status = 'removed' where user_id = '${AU}';`);
    pone(precio0); volverHorario(); await b.close();
  }
  if (!process.exitCode) console.log(`OK mer0-ui · ${n} ✓`);
})();
