// C-6 · El freno de los combos en Pedir (lib/pedir.ts), con el archivo REAL contra la base, sin servidor: mientras el pedido no sepa cobrarlos (pieza 9), un combo o un plato con una
// opción que abre otro grupo no se piden, con menu_completo apagado y con los combos ya creados. El carrito viejo y «Volver a pedir» mandan las mismas líneas a crearPedido.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/c6-freno-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };
const B = `c6freno-${crypto.randomBytes(4).toString('hex')}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const S = { 'apps/web/lib/db.ts': D }, PEDIR = cargarApp('apps/web/lib/pedir.ts', S), MARG = cargarApp('apps/web/lib/margenes.ts', S), MC = cargarApp('apps/web/lib/margenes-calculo.ts', S);

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Freno de combos', 'active', '{menu,pedidos,delivery}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [B]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]')`, [B, d]);
    await db.query(`insert into delivery_settings (business_id, pickup) values ($1, true) on conflict (business_id) do nothing`, [B]);
    await db.query(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const U = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Pide', 'Forma') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
    const SEC = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const IT = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [B, SEC])).id;
    await db.query(`update delivery_settings set pay_cash_pickup = true where business_id = $1`, [B]);
    const RC = await MARG.reglaCargos(db, 'hzl'), k = MC.cargosDe(RC, 1000, false);
    const pedir = (item, opts = {}) => PEDIR.crearPedido(U, { negocio: B, lineas: [{ item, opts, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + k.servicio + k.pequeno } }, 'pruebas');
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n;
    const menu = async (id) => (await PEDIR.menuPublico(B, 'es', U)).items[id];
    const niega = async (id, m) => { const n = await cuantos(), r = await pedir(id), it = await menu(id); ok(!r.ok && /no se puede pedir ahora/.test(r.msg?.es ?? '') && /can’t be ordered/.test(r.msg?.en ?? '') && (await cuantos()) === n && it.nosell && it.sinCobro, m, { r, it }); };
    ok((await q1(`select enabled from feature_flags where key = 'menu_completo'`)).enabled === false, 'menu_completo está apagado');
    let r = await pedir(IT); ok(r.ok && (await menu(IT)).sinCobro === false, 'un plato normal entra', r);

    const s1 = (await q1(`insert into combo_slots (item_id, business_id, name) values ($1::bigint, $2, '{"es":"Bebida"}') returning id::text`, [IT, B])).id;
    await niega(IT, 'con partes de combo: no entra, lo dice y no guarda nada');
    if (await fetch(`${ENT.B}/api/salud`).then((x) => x.ok).catch(() => false)) { // con servidor: también en el navegador (el carrito viejo y «Volver a pedir» llevan a este menú)
      const { chromium, devices } = require('playwright'), br = await chromium.launch();
      try {
        const p = await (await br.newContext(devices['iPhone 13'])).newPage(); await p.goto(`${ENT.B}/n/${B}?tab=menu`);
        await p.getByText('NO SE PUEDE PEDIR AHORA').locator('visible=true').first().waitFor(); await p.screenshot({ path: `${ENT.S}/cap/freno-combo-tel.png` });
        await p.getByText('Arroz', { exact: true }).locator('visible=true').first().click(); await p.waitForTimeout(700);
        const bs = p.getByRole('button', { name: /^(Agregar|Añadir)/ }).locator('visible=true');
        ok(!(await bs.count()) || await bs.first().isDisabled(), 'en el menú del cliente lo dice y no se puede agregar', await bs.allInnerTexts());
      } finally { await br.close(); }
    }
    await db.query(`update combo_slots set removed_at = now() where id = $1::bigint`, [s1]);
    r = await pedir(IT); ok(r.ok, 'quitadas las partes, vuelve a entrar', r);

    const g = async (n, o) => (await q1(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, jsonb_build_object('es', $2::text, 'en', $2::text), false, 1, $3::jsonb) returning id::text`, [B, n, JSON.stringify(o)])).id;
    const op = (x, m = {}) => ({ es: x, en: x, cents: 0, on: true, ...m }), g2 = await g('Salsa', [op('Verde')]), g1 = await g('Tamaño', [op('Grande', { sub: g2 }), op('Chico')]);
    await db.query(`update items set group_ids = array[$2::bigint] where id = $1::bigint`, [IT, g1]);
    await niega(IT, 'con una opción que abre otro grupo: no entra');
    await db.query(`update items set group_ids = array[$2::bigint] where id = $1::bigint`, [IT, g2]);
    r = await pedir(IT); ok(r.ok, 'con opciones de un solo paso, entra', r);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} c6-freno-base: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
