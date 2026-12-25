// TIE-0 (S1, S2, S5 y S6; docs/diseno/plan/tiendas-completa.md, decisión FL) · «Agotado» cierra el apartado y el encargo; lo de 21+, lo de «solo en la tienda», lo de
// catálogo y lo que va en plan con el plan apagado se ven con su precio y nunca se apartan; los días de cambio, dichos. Con los archivos REALES (apartados,
// apartados-encargo, tienda-vitrina) contra la base y el simulador de pagos, sin servidor y con el rol de la app.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/tie0-tienda.cjs
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0]; // el material, con la dueña de la base
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `tie0-${RUN}`;
const D = cargarApp('apps/web/lib/db.ts'), PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null } };
const APT = cargarApp('apps/web/lib/apartados.ts', S), VIT = cargarApp('apps/web/lib/tienda-vitrina.ts', S);

(async () => {
  try {
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-TIENDA', $2, 'active', '{shop}')`, [B, `Tienda ${RUN}`]);
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["09:00","18:00"]]')`, [B, d]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const U = (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, 'Clienta', 'Tie0', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
    const item = async (es, o = {}) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left, stock_par, shop_kind, age_min, in_store_only, photos)
      values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', 2000, 6, $3, 'live', 'qty', 5, 5, $4, $5, $6, $7) returning id::text`, [B, JSON.stringify({ es, en: es }), o.sell ?? true, o.k ?? null, o.edad ?? 0, o.tienda ?? false, o.fotos ?? []])).id;
    const NORMAL = await item('Bolso', { fotos: ['/a.jpg', '/b.jpg', '/c.jpg'] }), CARTERA = await item('Cartera'), BLUSA = await item('Blusa'), PLACA = await item('Placa'),
      LICOR = await item('Vino', { edad: 21, tienda: true }), JEANS = await item('Jeans', { tienda: true }), CATALOGO = await item('Sofá', { sell: false }), PLAN = await item('Vestido de quince', { k: 'plan' });
    const TALLA = (await q1(`insert into item_variants (business_id, item_id, label, stock_left) values ($1, $2::bigint, 'M', 4) returning id::text`, [B, BLUSA])).id;
    await db.query(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos) values ($1::bigint, $2, 'hzl', true, 2, 1, 1, '[]')`, [PLACA, B]);
    const agotar = (id, hasta = 'manual', cuando = 'now()') => db.query(`update items set sold_out = true, sold_out_until = $2, sold_out_at = ${cuando} where id = $1::bigint`, [id, hasta]);
    const volver = (id) => db.query(`update items set sold_out = false, sold_out_at = null, stock_left = greatest(stock_left, stock_par), stock_day = null where id = $1::bigint`, [id]);
    const lista = async () => APT.tiendaVenta(B, U), de = async (id) => (await lista()).find((x) => x.id === id);
    const O = await APT.opcionesApartar(B, U), DIA = O.dias.find((d) => d.k !== 'hoy' && d.horas.length);
    const aparta = async (lineas) => { const L = await APT.tiendaVenta(B, U); return APT.apartar(U, { negocio: B, lineas, visto: lineas.reduce((s, l) => s + (L.find((x) => x.id === l.item)?.precio ?? 0) * l.qty, 0), dia: DIA.f, hora: DIA.horas[0], clave: crypto.randomUUID() }, 'pruebas'); };
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n;
    const quedan = async (id) => (await q1(`select stock_left as n from items where id = $1::bigint`, [id])).n;
    ok((await D.db().query(`select current_user as u`)).rows[0].u === 'tolatino_app', 'corre con el rol de la app');

    console.log('S1 · «Agotado»');
    ok((await de(CARTERA)).quedan === 5 && (await de(BLUSA)).tallas[0].quedan === 4 && (await de(PLACA)).quedan === 99, 'antes de marcarlo, se aparta y se encarga');
    await agotar(CARTERA); await agotar(BLUSA); await agotar(PLACA);
    const c = await de(CARTERA), b = await de(BLUSA), p = await de(PLACA);
    ok(c.quedan === 0 && b.quedan === 0 && b.tallas.every((t) => t.quedan === 0) && p.quedan === 0, 'marcado, sale en 0: por unidad, por talla y por encargo', { c, b, p });
    const r1 = await aparta([{ item: CARTERA, qty: 1 }]), r2 = await aparta([{ item: BLUSA, qty: 1, v: TALLA }]), r3 = await aparta([{ item: NORMAL, qty: 1 }, { item: CARTERA, qty: 1 }]);
    ok([r1, r2, r3].every((r) => !r.ok && /está agotado/.test(r.msg.es) && /sold out/.test(r.msg.en)) && /Cartera/.test(r3.msg.es), 'apartarlo dice cuál está agotado, solo o con otros', [r1, r2, r3]);
    const f = await APT.apartar(U, { negocio: B, lineas: [{ item: PLACA, qty: 1 }], dia: '', hora: 0, clave: crypto.randomUUID(), pago: { pm: 'pm_sim_visa_4242' }, visto: 2120,
      encargo: await (async () => { await volver(PLACA); const F = await cargarApp('apps/web/lib/apartados-encargo.ts', S).fechasEncargoTienda(B, [{ item: PLACA, q: 1 }]); await agotar(PLACA); if (!F.ok) throw new Error(F.msg.es); return { fecha: F.dias[1].fecha, hora: F.dias[1].horas[0] }; })() }, 'pruebas');
    ok(!f.ok && /«Placa» está agotado/.test(f.msg.es), 'encargarlo, tampoco', f);
    ok((await cuantos()) === 0 && (await quedan(CARTERA)) === 5 && (await quedan(NORMAL)) === 5 && (await q1(`select count(*)::int as n from payments p join operations o on o.id = p.operation_id where o.business_id = $1`, [B])).n === 0, 'nada guardado, nada retenido y las existencias iguales');
    await agotar(CARTERA, 'hoy', `now() - interval '3 days'`);
    ok((await de(CARTERA)).quedan === 5, '«Agotado hoy» de hace tres días ya volvió');
    await agotar(CARTERA, 'hoy');
    ok((await de(CARTERA)).quedan === 0, '«Agotado hoy», de hoy, sigue agotado');
    await volver(CARTERA);
    const bien = await aparta([{ item: CARTERA, qty: 2 }]);
    ok(bien.ok && (await quedan(CARTERA)) === 3, 'al volver a estar disponible se aparta y baja la existencia', bien);

    console.log('S2 y S6 · Se ve y se compra en la tienda');
    let V = await VIT.vitrinaTienda(B, false); const ids = (v) => v.arts.map((x) => x.id).sort().join();
    ok(ids(V) === [LICOR, JEANS, CATALOGO, PLAN].sort().join() && V.arts.every((x) => x.precio === 2000), '21+, solo en la tienda, catálogo y lo que va en plan (con el plan apagado), con su precio', V.arts);
    ok(V.arts.find((x) => x.id === LICOR).edad && V.arts.filter((x) => x.edad).length === 1, 'solo lo de 21+ lo dice');
    const L = await lista(); ok(!L.some((x) => x.id !== PLAN && V.arts.some((y) => y.id === x.id)), 'nada de eso está en la lista de la que se aparta');
    ok(ids(await VIT.vitrinaTienda(B, true)) === [LICOR, JEANS, CATALOGO].sort().join(), 'con el plan encendido, lo que va en plan vuelve a su sitio');
    const rs = []; for (const id of [LICOR, JEANS, CATALOGO, PLAN]) rs.push(await aparta([{ item: id, qty: 1 }]));
    ok(rs.every((r) => !r.ok) && (await cuantos()) === 1, 'apartarlos a mano, no', rs);
    await db.query(`update items set status = 'hidden' where id = $1::bigint`, [JEANS]); await db.query(`update items set removed_at = now() where id = $1::bigint`, [CATALOGO]);
    ok(ids(await VIT.vitrinaTienda(B, true)) === LICOR, 'lo oculto y lo quitado no salen');
    ok((await VIT.vitrinaTienda('no-existe', false)).arts.length === 0, 'otra tienda, nada');

    console.log('S3 y S5 · Fotos y días de cambio');
    ok((await de(NORMAL)).fotos.length === 3 && (await de(CARTERA)).fotos.length === 0, 'el producto trae todas sus fotos');
    ok(V.cambios === null, 'si la tienda nunca puso sus días, no se dice nada en su nombre');
    await db.query(`insert into retail_settings (business_id, returns_days) values ($1, 30)`, [B]);
    ok((await VIT.vitrinaTienda(B, false)).cambios === 30, 'puso 30 días: salen');
    await db.query(`update retail_settings set returns_days = 0 where business_id = $1`, [B]);
    ok((await VIT.vitrinaTienda(B, false)).cambios === 0, 'con 0 llega 0 (la página manda a preguntar)');
  } catch (e) { fallas++; console.log('  ✗ ' + (e.stack || e)); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => {}); }
  console.log(`\n${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
