// C-6 · «Vendido hoy» (lib/cobros.ts › vendidoHoy, 0857) contra la base, sin servidor: qué entra, qué no, y la cuenta al centavo. Todo en una transacción que se deshace.
// Uso: node pruebas/e2e/c6-vendido-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` · ${JSON.stringify(d).slice(0, 500)}`}`); } };
const POOL = cargar('apps/web/lib/db.ts').db();
let W = null, SP = 0;
const tx = async (fn) => { const n = `v_${++SP}`; await W.query(`savepoint ${n}`); try { const r = await fn(W); await W.query(`release savepoint ${n}`); return r; } catch (e) { await W.query(`rollback to savepoint ${n}`); throw e; } };
const V = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': { db: () => W, tx } });
const NEG = 'sabor-dominicano';

(async () => {
  W = await POOL.connect();
  try {
    await W.query('begin');
    const q = async (t, v) => (await W.query(t, v)).rows;
    const [b] = await q(`select b.city_id, c.timezone as tz, coalesce(b.owner_user_id, (select id from users order by created_at, id limit 1)) as yo from businesses b join cities c on c.id = b.city_id where b.id = $1`, [NEG]);
    // Se aparta lo que la base ya tuviera cerrado: la cuenta empieza en cero. Los disparadores no se prueban aquí.
    await W.query(`set local session_replication_role = replica`);
    await W.query(`update operations set done_at = done_at - interval '10 days' where business_id = $1 and done_at is not null`, [NEG]);
    // La primera hora de hoy en la ciudad: la prueba no depende de la hora a la que corre.
    const HOY = `((now() at time zone '${b.tz}')::date::timestamp at time zone '${b.tz}')`;
    let N = 0;
    const op = async (x = {}, cuando = HOY) => {
      const v = { number: `V${++N}${Date.now() % 1e6}`, kind: 'order', city_id: b.city_id, business_id: NEG, user_id: b.yo, status: 'done', total_cents: 1000, pay_mode: 'app', client_key: crypto.randomUUID(), ...x };
      // Los cargos van después: la 0415 exige al crear los de la regla de la ciudad, y aquí se quieren montos redondos.
      const { service_fee_cents: serv = 0, small_order_fee_cents: peq = 0 } = v; delete v.service_fee_cents; delete v.small_order_fee_cents;
      const k = Object.keys(v);
      const id = (await q(`insert into operations (${k.join(', ')}, done_at) values (${k.map((_, i) => `$${i + 1}`).join(', ')}, ${cuando}) returning id`, Object.values(v)))[0].id;
      if (serv || peq) await W.query(`update operations set service_fee_cents = $2, small_order_fee_cents = $3 where id = $1`, [id, serv, peq]);
      return id;
    };
    const pago = async (id, cents, x = {}) => {
      const v = { operation_id: id, user_id: b.yo, business_id: NEG, amount_cents: cents, status: 'captured', ...x };
      const k = Object.keys(v);
      return (await q(`insert into payments (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(v)))[0].id;
    };
    const dev = (p, cents, keep = true) => q(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key, keep_transfer) values ($1, $2, 'admin', 'done', $3, $4)`, [p, cents, `vendido-${++N}`, keep]);
    const caso = async (nombre, cents, n, fn) => {
      const s = `c_${++SP}`;
      await W.query(`savepoint ${s}`);
      await fn();
      const r = await V.vendidoHoy(NEG);
      ok(r.cents === cents && r.n === n, nombre, { espero: { cents, n }, r });
      await W.query(`rollback to savepoint ${s}`);
    };

    console.log('Qué entra');
    await caso('sin nada cerrado: $0', 0, 0, async () => {});
    await caso('un pedido cerrado hoy, en efectivo', 1000, 1, () => op({ pay_mode: 'entrega' }));
    await caso('una cita cerrada hoy cuenta igual', 4500, 1, () => op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local' }));
    // AUT-83, HGR-15 · Un taller o un oficio solo tiene citas: cobradas en la app y en efectivo, las dos cuentan.
    await caso('solo citas: una cobrada en la app y otra en efectivo', 14500, 2, async () => { const id = await op({ kind: 'appointment', total_cents: 10000, pay_mode: 'app' }); await pago(id, 10000); await op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local' }); });
    await caso('enviado hace tres días y cerrado hoy: entra hoy', 1000, 1, async () => { const id = await op(); await W.query(`update operations set sent_at = now() - interval '3 days' where id = $1`, [id]); });
    await caso('dos pedidos: se suman', 2500, 2, async () => { await op(); await op({ total_cents: 1500 }); });

    console.log('Qué no entra');
    for (const st of ['pending', 'confirmed', 'declined', 'expired', 'cancelled']) await caso(`${st}: no`, 0, 0, () => op({ status: st }));
    for (const k of ['plan', 'quote', 'tickets']) await caso(`${k}: no es de aquí`, 0, 0, () => op({ kind: k }));
    const nadie = async (x, cuando = HOY) => { const id = await op({ status: 'cancelled', cancel_reason: 'no_recogido', ...x }); await W.query(`update operations set done_at = null, cancelled_at = ${cuando} where id = $1`, [id]); return id; };
    await caso('nadie lo recogió y pagaba en el local: no entró dinero', 0, 0, () => nadie({ pay_mode: 'local' }));
    await caso('nadie lo recogió y se cobró: lo que el negocio se queda, menos los cargos', 900, 1, async () => { await pago(await nadie({ service_fee_cents: 100 }), 1000); });
    await caso('nadie lo recogió y volvió el alcohol: el resto', 600, 1, async () => { await pago(await nadie({}), 1000, { status: 'partially_refunded', refunded_cents: 400 }); });
    await caso('nadie lo recogió, cerrado ayer: no', 0, 0, async () => { await pago(await nadie({}, `${HOY} - interval '1 second'`), 1000); });
    await caso('cerrado ayer, un segundo antes de la medianoche de la ciudad: no', 0, 0, () => op({}, `${HOY} - interval '1 second'`));
    await caso('otro negocio: no', 0, 0, async () => { const id = await op(); await W.query(`update operations set business_id = (select id from businesses where id <> $1 order by id limit 1) where id = $2`, [NEG, id]); });

    console.log('La cuenta');
    await caso('los cargos de To’Latino no son del negocio', 900, 1, async () => { await pago(await op({ service_fee_cents: 70, small_order_fee_cents: 30 }), 1000); });
    await caso('devuelto a medias: sale lo devuelto', 600, 1, async () => { await pago(await op(), 1000, { status: 'partially_refunded', refunded_cents: 400 }); });
    await caso('devuelto entero: $0, nunca menos', 0, 1, async () => { await pago(await op({ service_fee_cents: 100 }), 1000, { status: 'refunded', refunded_cents: 1000 }); });
    await caso('a medias y con cargos: el cargo baja en proporción', 540, 1, async () => { await pago(await op({ service_fee_cents: 100 }), 1000, { status: 'partially_refunded', refunded_cents: 400 }); });
    await caso('lo que To’Latino puso de su bolsillo no le baja al negocio', 1000, 1, async () => { await dev(await pago(await op(), 1000, { status: 'partially_refunded', refunded_cents: 400 }), 400); });
    await caso('una parte de cada uno: baja solo la del negocio', 700, 1, async () => { const p = await pago(await op(), 1000, { status: 'partially_refunded', refunded_cents: 400 }); await dev(p, 100); await dev(p, 300, false); });
    await caso('un extra cobrado después sube el total', 1300, 1, async () => { const id = await op(); await pago(id, 1000); await pago(id, 300, { kind: 'extra', seq: 2 }); });
    await caso('depósito en la app y el resto en el local: el total entero', 1000, 1, async () => { await pago(await op({ kind: 'appointment', pay_mode: 'local' }), 200, { kind: 'deposit' }); });
    // 24 dic (Belleza) · Lo que se cerró sin darse, y la silla rentada.
    await caso('«No llegó» con depósito: solo el depósito, nunca el total', 1000, 1, async () => { await pago(await op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', status_detail: 'noshow' }), 1000, { kind: 'deposit' }); });
    await caso('«No llegó» con el depósito devuelto a medias: lo que queda', 600, 1, async () => { await pago(await op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', status_detail: 'noshow' }), 1000, { kind: 'deposit', status: 'partially_refunded', refunded_cents: 400 }); });
    await caso('«No llegó» sin depósito: no es una venta', 0, 0, () => op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', status_detail: 'noshow' }));
    await caso('Profesionales: la consulta se dio y no contrató: la consulta sí cuenta', 7500, 1, () => op({ kind: 'appointment', total_cents: 7500, pay_mode: 'local', status_detail: 'nohire', details: JSON.stringify({ rubro: 'pro' }) }));
    await caso('Profesionales: el trámite se cerró antes de terminar: el total escrito no se cobró', 0, 0, () => op({ kind: 'appointment', total_cents: 150000, pay_mode: 'local', status_detail: 'sinterminar', details: JSON.stringify({ rubro: 'pro' }) }));
    await caso('y si algo se cobró en la app, solo eso', 5000, 1, async () => { await pago(await op({ kind: 'appointment', total_cents: 150000, pay_mode: 'local', status_detail: 'sinterminar', details: JSON.stringify({ rubro: 'pro' }) }), 5000, { kind: 'deposit' }); });
    // El alcohol que volvió a la tienda: dos botellas de $5.25 al 6 %. Comida redondea la suma (63); el mercado, cada línea (32 + 32).
    const botellas = async (id) => { for (let i = 0; i < 2; i++) await W.query(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, alcohol_class, alcohol_ml, returned_at) values ($1, '{"es":"Vino","en":"Wine"}', 1, 525, 525, 6, 'vino', 750, now())`, [id]); return id; };
    const CV = cargarApp('apps/web/lib/alcohol-entrega.ts', { 'apps/web/lib/db.ts': { db: () => W, tx } }).cuentaDeLaVuelta, dos = [{ total: 525, tax: 6 }, { total: 525, tax: 6 }];
    await caso('alcohol devuelto, en efectivo: sale con su impuesto', 4000 - CV(dos, 0), 1, async () => { await botellas(await op({ total_cents: 4000, pay_mode: 'entrega', status_detail: 'devuelto' })); });
    await caso('en el mercado, igual, línea por línea', 4000 - CV(dos, 0, true), 1, async () => { await botellas(await op({ kind: 'market_order', total_cents: 4000, pay_mode: 'entrega', status_detail: 'devuelto' })); });
    await caso('pagado en la app no se quita dos veces', 2887, 1, async () => { await pago(await botellas(await op({ total_cents: 4000, status_detail: 'devuelto' })), 4000, { status: 'partially_refunded', refunded_cents: 1113 }); });
    await caso('un total que nadie aceptó (mudanza, fiesta): no', 0, 0, () => op({ kind: 'appointment', total_cents: 7500, pay_mode: 'local', status_detail: 'nohire' }));
    const gente = async (kind) => (await q(`insert into business_members (business_id, kind, display_name, status) values ($1, $2, 'Prueba', 'active') returning id`, [NEG, kind]))[0].id;
    await caso('la cita con alguien del equipo es del local', 4500, 1, async () => op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', member_id: await gente('staff') }));
    await caso('la de una silla rentada, no', 0, 0, async () => op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', member_id: await gente('renter') }));
    await caso('la de quien rentaba pero cobró el local, sí', 4500, 1, async () => op({ kind: 'appointment', total_cents: 4500, pay_mode: 'local', member_id: await gente('renter'), details: JSON.stringify({ cuenta: 'negocio' }) }));
    await caso('un pago soltado o fallido no cuenta como cobrado', 1000, 1, async () => { const id = await op(); await pago(id, 5000, { status: 'released' }); await pago(id, 5000, { status: 'failed', seq: 2 }); });

    console.log('Hace siete días, a esta misma hora de la ciudad (Panel nuevo)');
    const H7 = `((now() at time zone '${b.tz}' - interval '7 days') at time zone '${b.tz}')`, antes = async (nombre, cents, fn) => { const s = `a_${++SP}`; await W.query(`savepoint ${s}`); await fn(); const r = await V.semanaPasadaHoy(NEG); ok(r === cents, nombre, { espero: cents, r }); await W.query(`rollback to savepoint ${s}`); };
    const DIA7 = `(((now() at time zone '${b.tz}')::date - 7)::timestamp at time zone '${b.tz}')`; // la primera hora de aquel día
    await antes('sin ventas ese día: nada con qué comparar', null, async () => { await op(); });
    await antes('lo cerrado ese día hasta esta hora', 2500, async () => { await op({}, DIA7); await op({ total_cents: 1500 }, H7); });
    await antes('lo que se cerró ese día más tarde, no', 1000, async () => { await op({}, DIA7); await op({}, `${H7} + interval '1 second'`); });
    await antes('lo del día antes, no', null, () => op({}, `${DIA7} - interval '1 second'`));
    await antes('con lo devuelto después, y sin los cargos', 540, async () => { await pago(await op({ service_fee_cents: 100 }, DIA7), 1000, { status: 'partially_refunded', refunded_cents: 400 }); });
    await antes('nadie lo recogió ese día y se cobró: sí; y el que se cerró más tarde, no', 900, async () => { await pago(await nadie({ service_fee_cents: 100 }, DIA7), 1000); await pago(await nadie({}, `${H7} + interval '1 second'`), 1000); });
    { const [o2] = await q(`select id from users where id <> $1 order by created_at, id limit 1`, [b.yo]), cambio = (cuando) => q(`insert into business_owner_changes (business_id, from_owner, to_owner, at) values ($1, $2, $3, ${cuando})`, [NEG, o2.id, b.yo]);
      const vende = async (cuando) => { const id = await op({}, cuando); await W.query(`update operations set sent_at = ${cuando} where id = $1`, [id]); };
      await antes('lo que vendió el dueño anterior no se le dice al de hoy', null, async () => { await vende(DIA7); await cambio(`now() - interval '2 days'`); });
      await caso('lo que vendió hoy el dueño de antes, tampoco', 0, 0, async () => { await vende('now()'); await cambio('clock_timestamp()'); }); await caso('y lo suyo de hoy, sí', 1000, 1, async () => { await cambio(`now() - interval '1 second'`); await vende('now()'); });
      await antes('lo suyo, después del cambio, sí', 1000, async () => { await vende(DIA7); await cambio(`now() - interval '30 days'`); }); }
    ok((await q(`select 1 from pg_indexes where indexname = 'operations_cerradas_idx'`)).length === 1, 'el índice de la 0857 está');
  } catch (e) { fallas++; console.log('  ✗ se cayó:', e.stack); } finally { await W.query('rollback').catch(() => {}); W.release(); await POOL.end(); }
  console.log(`\n${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
