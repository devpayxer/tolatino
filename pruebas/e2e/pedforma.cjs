// Pedir: la forma de pago del negocio (lib/pedir.ts › crearPedido), con el archivo REAL contra la base y el simulador de pagos, sin servidor. Con cada forma
// encendida el pedido entra; apagada, el servidor contesta en los dos idiomas qué hacer y no guarda ni retiene nada.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/pedforma.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };
const B = `pforma-${crypto.randomBytes(4).toString('hex')}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const S = { 'apps/web/lib/db.ts': D }, PEDIR = cargarApp('apps/web/lib/pedir.ts', S), MARG = cargarApp('apps/web/lib/margenes.ts', S), MC = cargarApp('apps/web/lib/margenes-calculo.ts', S);

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Formas de pago', 'active', '{menu,pedidos,delivery}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [B]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]')`, [B, d]);
    await db.query(`insert into delivery_settings (business_id, pickup) values ($1, true) on conflict (business_id) do nothing`, [B]);
    await db.query(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const U = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Pide', 'Forma') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
    const SEC = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const IT = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode) values ($1, 'menu', $2::bigint, '{"es":"Arroz","en":"Rice"}', 1000, 0, '{pick,dlv}', 'none') returning id::text`, [B, SEC])).id;
    const poner = (o) => db.query(`update delivery_settings set pay_cash_pickup = $2, pay_cash_delivery = $3, pay_card = $4 where business_id = $1`, [B, !!o.recoger, !!o.entregar, !!o.tarjeta]);
    const RC = await MARG.reglaCargos(db, 'hzl');
    const pedir = (tarjeta, modo = 'pickup') => { const k = MC.cargosDe(RC, 1000, tarjeta);
      return PEDIR.crearPedido(U, { negocio: B, lineas: [{ item: IT, opts: {}, q: 1 }], cuando: 'asap', clave: crypto.randomUUID(), modo, pago: tarjeta ? { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' } : { tipo: 'efectivo' }, regla: RC.regla, visto: { envio: 0, propina: 0, total: 1000 + k.servicio + k.pequeno } }, 'pruebas'); };
    const cuantos = async () => (await q1(`select (select count(*) from operations where business_id = $1)::int + (select count(*) from payments where business_id = $1)::int as n`, [B])).n;
    const niega = async (r, re, m) => ok(!r.ok && re.test(r.msg?.es ?? '') && !!r.msg?.en && r.tarjeta === true && (await cuantos()) === 0, m, r);

    await poner({ tarjeta: true }); await niega(await pedir(false), /efectivo al recoger/, 'efectivo al recoger apagado: no entra y nada queda guardado');
    await poner({ recoger: true }); await niega(await pedir(true), /tarjeta ahora/, 'tarjeta apagada: no entra y nada queda retenido');
    await poner({ recoger: true, entregar: true }); let r = await pedir(false); ok(r.ok, 'efectivo al recoger encendido: entra', r);
    await poner({ tarjeta: true }); r = await pedir(true); ok(r.ok && (await q1(`select count(*)::int as n from payments where business_id = $1 and status = 'held'`, [B])).n === 1, 'tarjeta encendida: entra y queda retenida', r);
    // Al entregar: el negocio reparte con su equipo; el efectivo de recoger no sirve para el de entregar.
    const antes = await cuantos(); await db.query(`update delivery_settings set delivery = true where business_id = $1`, [B]);
    await poner({ recoger: true, tarjeta: true }); r = await pedir(false, 'delivery');
    ok(!r.ok && /efectivo al entregar/.test(r.msg.es) && (await cuantos()) === antes, 'efectivo al entregar apagado: no entra, aunque al recoger sí', r);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} pedforma: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
