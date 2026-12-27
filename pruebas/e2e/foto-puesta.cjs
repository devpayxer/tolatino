// 23 dic (Seguridad · S-29) · La foto que sostiene un cobro se pone una sola vez, por las funciones REALES (lib/mercado.ts › pesarLinea, lib/rentas.ts › rentaNegocio):
//   el peso de la balanza y el daño de una renta van con una foto nueva de quien la manda; corregir el peso de una línea puede usar la suya; dos a la vez, una sola;
//   y la base no deja que una foto ya puesta cambie de dueño. Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/foto-puesta.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify;

(async () => {
  const P = new Pool({ connectionString: ENT.DBURL, max: 6 });
  const tx = async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
  const D = { db: () => P, tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const ME = cargarApp('apps/web/lib/mercado.ts', { 'apps/web/lib/db.ts': D }), RE = cargarApp('apps/web/lib/rentas.ts', { 'apps/web/lib/db.ts': D });
  const q = async (t, p) => (await P.query(t, p)).rows, v1 = async (t, p) => (await q(t, p))[0];
  const { telNuevo } = require('../lib/telefono-libre.cjs');
  const persona = async (n) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await telNuevo(v1), n])).id;
  let S; const negocios = [];
  try {
    S = await P.connect(); await S.query('set session_replication_role = replica'); // el que siembra: pone cada cosa en el estado que hace falta
    const DUENA = await persona('Dueña'), OTRA = await persona('Otra'), CLI = await persona('Cliente');
    const negocio = async (k, cat) => { const b = `fpu-${RUN}-${k}`; negocios.push(b);
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, owner_user_id) values ($1, 'hzl', $2, $3, 'active', '{pedidos}', $4::uuid)`, [b, cat, `Foto ${k} ${RUN}`, DUENA]);
      await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Dueña', 'active', '{all}')`, [b, DUENA]); return b; };
    const M = await negocio('m', 'NEG-MERC'), H = await negocio('h', 'NEG-HOGAR');
    let num = 600000000 + Number.parseInt(RUN.slice(0, 5), 16) * 50;
    const item = async (b, n, c) => (await v1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, sell, status, tax_pct) values ($1, 'shop', $2::jsonb, $3, $4, $5, 'none', true, 'live', 0) returning id::text`, [b, J({ es: n, en: n }), c, b === M ? 'peso' : 'unid', b === M ? 'lb' : 'u'])).id;
    const CARNE = await item(M, `Carne ${RUN}`, 500), ESC = await item(H, `Escalera ${RUN}`, 1000);
    const op = async (b, kind, det = null) => { const n = `${kind === 'rental' ? 'T' : 'M'}-${++num}`;
      const id = (await S.query(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, total_cents, pay_mode, sent_at, confirmed_at, scheduled_at, client_key, is_test, service_fee_cents, small_order_fee_cents)
        values ($1, $2, 'hzl', $3, $4::uuid, 'confirmed', $5, '{}'::jsonb, 2000, 'none', now(), now(), now() + interval '1 day', $6::uuid, true, 0, 0) returning id::text`, [n, kind, b, CLI, det, randomUUID()])).rows[0].id; return { id, n }; };
    const linea = async (o) => (await S.query(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, tax_pct_exact, options, weight_est) values ($1::bigint, $2::bigint, $3::jsonb, 2, 500, 1000, 0, 0, '[]'::jsonb, 2) returning id::text`, [o.id, CARNE, J({ es: 'Carne', en: 'Meat' })])).rows[0].id;
    const foto = async (quien = DUENA, hace = '0 hours', kind = 'user', owner = quien) => { const id = randomUUID();
      await q(`insert into media (id, owner_kind, owner_id, url, uploaded_by, status, private, created_at) values ($1::uuid, $2, $3, $4, $5::uuid, 'visible', true, now() - $6::interval)`, [id, kind, owner, `/api/medios/privada/${id}`, quien, hace]); return id; };
    const peso = async (l) => (await v1(`select weight_final::float as w, weigh_photo_id::text as f from operation_lines where id = $1::bigint`, [l]));
    const pesa = (o, l, w, f) => ME.pesarLinea(M, o.n, l, w, f, DUENA);

    console.log('La balanza');
    const A = await op(M, 'market_order', 'preparando'), B = await op(M, 'market_order', 'preparando'), a1 = await linea(A), a2 = await linea(A), b1 = await linea(B), F1 = await foto();
    const r1 = await pesa(A, a1, 2.1, F1);
    ok(r1.ok && (await peso(a1)).w === 2.1 && (await peso(a1)).f === F1, 'una foto nueva: el peso queda con ella', r1);
    ok((await pesa(A, a1, 1.9, F1)).ok && (await peso(a1)).w === 1.9, 'corregir el peso de esa misma línea con su foto');
    const no = async (que, o, l, f) => { const r = await pesa(o, l, 2, f), x = await peso(l); ok(!r.ok && r.msg?.es === 'Vuelve a tomar la foto de la balanza.' && x.w === null && x.f === null, `${que}: pide otra foto y no guarda el peso`, { r, x }); };
    await no('la de otra línea del mismo pedido', A, a2, F1);
    await no('la de una línea de otro pedido', B, b1, F1);
    await no('una de hace dos días', A, a2, await foto(DUENA, '2 days'));
    await no('la de otra persona', A, a2, await foto(OTRA));
    await no('una puesta en una reseña', A, a2, await foto(DUENA, '0 hours', 'review', '1'));
    ok((await v1(`select owner_id from media where id = $1::uuid`, [F1])).owner_id === a1, 'la foto sigue en su línea');
    const F2 = await foto(), dos = await Promise.all([pesa(A, a2, 2, F2), pesa(B, b1, 2, F2)]);
    ok(dos.filter((r) => r.ok).length === 1 && [await peso(a2), await peso(b1)].filter((x) => x.f === F2).length === 1, 'dos líneas a la vez con la misma: una sola', dos);

    const AG = await negocio('a', 'NEG-MERC'), F5 = await foto(), F6 = await foto(); await q(`update businesses set subcategory_ids = '{NEG-MERC-18}' where id = $1`, [AG]);
    const PU = (await S.query(`insert into mercado_puestos (business_id, city_id, nombre, foto_media) values ($1, 'hzl', 'Finca', $2::uuid) returning id::text`, [AG, F5])).rows[0].id;
    await S.query(`insert into puesto_productos (puesto_id, business_id, city_id, nombre, por, price_cents, foto_media) values ($1::bigint, $2, 'hzl', '{"es":"Tomate","en":"Tomato"}', 'unidad', 500, $3::uuid)`, [PU, AG, F6]);
    const b2 = await linea(B); await no('la de un puesto del mercado', B, b2, F5); await no('la de un producto de un puesto', B, b2, F6);

    console.log('El daño de una renta');
    const renta = async () => { const o = await op(H, 'rental'); const id = (await S.query(`insert into rentals (operation_id, business_id, user_id, city_id, item_id, item_name, price_cents, deposit_cents, days, rent_cents, pick_on, due_on, expires_at, status, payment_method, out_at)
        values ($1::bigint, $2, $3::uuid, 'hzl', $4::bigint, $5::jsonb, 1000, 5000, 1, 1000, current_date - 1, current_date + 2, now() + interval '2 days', 'out', 'pm_prueba_fpu', now()) returning id::text`, [o.id, H, CLI, ESC, J({ es: 'Escalera', en: 'Ladder' })])).rows[0].id; return { ...o, id }; };
    const dano = (r, f) => RE.rentaNegocio(H, r.n, { que: 'dano', cents: 1000, nota: 'Peldaño roto', foto: f }, DUENA);
    const st = async (r) => (await v1(`select status || '|' || coalesce(damage_photo::text, '') as s from rentals where id = $1::bigint`, [r.id])).s;
    const R1 = await renta(), R2 = await renta(), R3 = await renta(), F3 = await foto(), d1 = await dano(R1, F3);
    ok(d1.ok && await st(R1) === `back|${F3}`, 'una foto nueva: el daño queda con ella', d1);
    for (const [que, f] of [['la de otro daño', F3], ['la de una línea pesada', F1], ['una de hace dos días', await foto(DUENA, '2 days')]]) { const r = await dano(R2, f); ok(!r.ok && r.msg?.es === 'Vuelve a subir la foto.' && await st(R2) === 'out|', `${que}: pide otra foto y la renta sigue afuera`, r); }
    const F4 = await foto(), dd = await Promise.all([dano(R2, F4), dano(R3, F4)]);
    ok(dd.filter((r) => r.ok).length === 1 && [await st(R2), await st(R3)].filter((x) => x === 'out|').length === 1, 'dos daños a la vez con la misma: uno solo', dd);
    const C = await op(M, 'market_order', 'preparando'), c1 = await linea(C);
    await no('la de un daño, en la balanza', C, c1, F3);

    console.log('La base');
    const mueve = async (f, k) => { try { await q(`update media set owner_kind = $2, owner_id = '1' where id = $1::uuid`, [f, k]); return 'pasó'; } catch (e) { return e.hint; } };
    ok(await mueve(F1, 'support') === 'foto_puesta' && await mueve(F1, 'line') === 'foto_puesta', 'la de una línea no cambia de dueño');
    ok(await mueve(F3, 'support') === 'foto_puesta', 'la de un daño tampoco');
    ok(await mueve(await foto(), 'support') === 'pasó', 'una sin poner, sí');
    await q(`update media set status = 'removed', purged_at = now() where id = $1::uuid`, [F1]); ok(true, 'quitarla sigue igual');
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${e.stack ?? e}`); }
  finally {
    if (S) { await S.query(`update operations set status = 'cancelled', cancelled_at = now() where business_id = any($1::text[]) and status = 'confirmed'`, [negocios]).catch(() => 0); await S.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios]).catch(() => 0); S.release(true); }
    await P.end();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones`); process.exit(fallas ? 1 : 0);
})();
