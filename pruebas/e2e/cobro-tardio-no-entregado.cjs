// 0829 · «No se pudo entregar» con un cobro en efectivo por aclarar: contesta en palabras, sin cerrar ni mover nada; decidido el cobro, sí se puede. Con los archivos REALES contra la
// base, sin servidor. Uso: node pruebas/e2e/cobro-tardio-no-entregado.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 700)); } };
const B = `noent-${crypto.randomBytes(4).toString('hex')}`, D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S), R = L('repartidor'), CT = L('cobro-tardio'), NE = L('encargo-no-entregado');
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Salida', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const mueve = async (f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c); await c.query('commit'); } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const op = (n) => q1(`select o.id::text, o.status, o.cancelled_by as por, o.cancel_reason as motivo from operations o where o.number = $1`, [n]);
const intento = async (f) => { try { return await f(); } catch (e) { return { lanzo: e.message }; } };
const enPalabras = (r, t) => r?.ok === false && t.test(r.msg?.es ?? '') && !!r.msg.en;

(async () => {
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'), '1 W Broad St, Hazleton, PA 18201')`, [B, `Cocina ${B}`]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, who, proof, auto_offer) values ($1, true, true, true, true, 'team', false, false) on conflict (business_id) do update set delivery = true, who = 'team', proof = false, auto_offer = false`, [B]);
    const CLI = await persona('Rosa'), DUE = await persona('Dueña'), ANA = await persona('Ana');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DUE]);
    const drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, display_name, phone, status, kind) select $1, 'hzl', $2::uuid, 'Ana', phone, 'active', 'fixed' from users where id = $2::uuid returning id::text`, [B, ANA])).id;
    // Un pedido en efectivo que iba tarde. cobro: Ana lo tuvo, se le quitó y después subió lo que cobró.
    const pedido = async (stage, cobro = true) => { const n = String(1e11 + crypto.randomInt(0, 8e11));
      await q(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, tip_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, ready_at, driver_id, details)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'confirmed', $4, 'delivery', 2000, 0, 300, 2300, 'entrega', $5, true, now() - interval '9 hours', now() - interval '8 hours', $6::bigint, '{"to":{"street":"112 W Oak St","zip":"18201"}}'::jsonb)`, [n, B, CLI, stage, crypto.randomUUID(), cobro ? drv : null]);
      if (cobro) { await R.asignarRepartidor(B, n, null, DUE); const r = await R.pasoRepartidor(ANA, n, 'entregado', 2300, {}); if (!r.guardado) throw new Error(`no se guardó: ${JSON.stringify(r)}`); }
      return n; };
    const decide = async (n, d = 'no_cobro') => CT.resolverCobro({ negocio: B, userId: DUE, cobros: true }, (await q1(`select l.id::text from delivery_late_steps l join operations o on o.id = l.operation_id where o.number = $1 and l.status = 'open'`, [n])).id, d, { motivo: 'La clienta dice que no pagó' });
    let r, x, n;

    const cierra = (n) => intento(() => NE.noEntregado({ negocio: B, numero: n, userId: DUE, motivo: 'enc_no_llevado', visto: 0 }));
    const rastro = async (n) => (await q1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'not_delivered'`, [n])).n;
    n = await pedido('on_the_way'); r = await cierra(n); x = await op(n); ok(enPalabras(r, /ya cobró/) && x.status === 'confirmed' && !x.motivo && (await rastro(n)) === 0, 'no, en palabras, y el pedido queda igual', [r, x]);
    await decide(n); r = await cierra(n); x = await op(n); ok(r.ok && x.status === 'cancelled' && x.motivo === 'enc_no_llevado' && (await rastro(n)) === 1, 'decidido que no cobró, se cierra', [r, x]);
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack); }
  finally { await db.end().catch(() => undefined); }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} fallas` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
