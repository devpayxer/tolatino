// 22 dic · Dónde vive cada quien, en un pedido (lib/lugar-pedido.ts). Con el código REAL de pedidoNegocio, pedidoCliente y crearPedido, en una transacción que se
// deshace: el negocio recibe la calle y el teléfono solo con el pedido aceptado, un día después de entregarlo o con una ayuda abierta; antes y después, código
// postal y millas; la vista del equipo, nunca. La casa de quien cocina en casa sale al aceptar y hasta un día después. La nota general no lleva teléfonos.
const ENT = require('../lib/entorno.cjs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); let k = 0;
  const conSp = async (f) => { const s = `dp_${++k}`; await C.query(`savepoint ${s}`); try { const r = await f(); await C.query(`release savepoint ${s}`); return r; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } };
  let fila = Promise.resolve(); const q = (t, p) => { const r = fila.then(() => conSp(() => C.query(t, p))); fila = r.catch(() => {}); return r; }; // la ficha lee en paralelo: aquí, de una en una
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const DB = { db: () => ({ query: q, connect: async () => ({ release() {}, query: q }) }), tx: (f) => f({ query: q }), txAuditada: (_g, f) => f({ query: q }) }, ADB = { qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f({ query: q }), ponerAcceso: async () => {}, hayAcceso: async () => true };
  const D = { 'apps/web/lib/db.ts': DB, 'apps/web/lib/acceso-db.ts': ADB };
  try {
    await C.query('begin');
    const biz = await v1(`select id, city_id, address from businesses where category_id = 'NEG-FOOD' and status = 'active' and address is not null and owner_user_id is not null order by created_at, id limit 1`);
    const { id: uid, phone: TEL } = await v1(`select id::text, phone from users where phone is not null and status = 'active' and id <> (select owner_user_id from businesses where id = $1) order by users.created_at, users.id limit 1`, [biz.id]);
    const CALLE = '77 Calle Secreta', det = { to: { label: 'Casa', street: CALLE, apt: '4B', zip: '18201', mi: 1.2, addressId: 'x' }, drop: { drop: 'mano', at: ['timbre'], note: 'La llave está en la maceta' }, eta: { d1: 700, d2: 720 } };
    const nuevo = async (mode, d) => { const num = String(900000000 + Math.floor(Math.random() * 9e7)); const r = await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, respond_by, client_key, is_test, details)
      values ($1, 'order', $2, $3, $4, 'pending', 'sent', $5, 'local', 1000, 60, 1060, now(), now() + interval '10 minutes', gen_random_uuid(), true, $6) returning id::text`, [num, biz.city_id, biz.id, uid, mode, JSON.stringify(d)]); return { id: r.id, num }; };
    const P = cargarApp('apps/web/lib/pedidos.ts', D), o = await nuevo('delivery', det);
    const lee = async (x) => { const v = await P.pedidoNegocio(biz.id, o.num, x); return { t: JSON.stringify(v), v }; };
    const nada = ({ t, v }) => !t.includes('Secreta') && !t.includes('4B') && !t.includes('maceta') && !t.includes(TEL) && !t.includes(TEL.slice(-7)) && v.entrega.cerca?.zip === '18201' && v.entrega.to === null, 
      // S-74 (24 dic) · La calle, 24 horas; el teléfono, 48 (lib/ve-telefono.ts): entre una y otra, solo el teléfono.
      soloTel = ({ v }) => v.telCliente === TEL && nada({ t: JSON.stringify({ ...v, telCliente: null }), v }),
      todo = ({ v }) => v.entrega.to?.street === CALLE && v.telCliente === TEL && !!v.entrega.drop;
    const pone = (s) => q(`update operations set ${s} where id = $1::bigint`, [o.id]);
    ok(nada(await lee()), 'sin aceptar: el panel recibe el código postal y las millas, ni la calle ni el teléfono');
    await pone(`status = 'confirmed', stage = 'accepted', confirmed_at = now()`); ok(todo(await lee()), 'aceptado: la dirección, cómo entregar y el teléfono');
    ok(nada(await lee(true)), 'aceptado, en la vista de solo lectura del equipo: nunca');
    await pone(`status = 'done', stage = 'delivered', done_at = now() - interval '23 hours'`); ok(todo(await lee()), 'entregado hace 23 horas: todavía');
    await pone(`done_at = now() - interval '25 hours'`); ok(soloTel(await lee()), 'entregado hace 25 horas: la calle ya no, el teléfono todavía');
    await pone(`done_at = now() - interval '49 hours'`); ok(nada(await lee()), 'entregado hace 49 horas: ya nada');
    await q(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason) values ('H-DP' || $1, $1::bigint, $2, $3, $4, 'nollego')`, [o.id, biz.id, biz.city_id, uid]);
    ok(todo(await lee()), 'con una ayuda abierta: vuelve, para poder resolverla'); await q(`update help_requests set status = 'answered', reply = 'x', reply_at = now() - interval '2 hours' where operation_id = $1::bigint`, [o.id]); ok(todo(await lee()), 'ayuda contestada hoy: todavía');
    await q(`update help_requests set reply_at = now() - interval '25 hours' where operation_id = $1::bigint`, [o.id]); ok(soloTel(await lee()), 'ayuda contestada ayer y sin más: la calle ya no');
    await q(`update help_requests set reply_at = now() - interval '49 hours' where operation_id = $1::bigint`, [o.id]); ok(nada(await lee()), 'contestada hace dos días: ya nada');
    await q(`update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'user' where operation_id = $1::bigint`, [o.id]); ok(todo(await lee()), 'el cliente pide que la revise el equipo: vuelve');
    await q(`update help_requests set status = 'resolved', resolved_at = now(), resolution = 'x' where operation_id = $1::bigint`, [o.id]); ok(nada(await lee()), 'ayuda resuelta: se va');
    for (const s of ['cancelled', 'declined', 'expired']) { await pone(`status = '${s}', done_at = null, cancelled_by = 'user', cancelled_at = now()`); ok(s === 'cancelled' ? soloTel(await lee()) : nada(await lee()), s === 'cancelled' ? 'cancelado después de aceptarlo: solo el teléfono' : `${s}: nada`); }
    await pone(`status = 'cancelled', cancelled_at = now() - interval '49 hours'`); ok(nada(await lee()), 'cancelado hace 49 horas: nada'); await pone(`cancelled_at = now(), confirmed_at = null`); ok(nada(await lee()), 'cancelado sin llegar a aceptarse: nada');
    // El repartidor: la calle sin número hasta aceptar
    const rep = await v1(`insert into delivery_drivers (business_id, user_id, display_name, status, online, accepted_at) values ($1, $2::uuid, 'Prueba', 'active', true, now()) returning id::text`, [biz.id, uid]);
    const o2 = await nuevo('delivery', det); await q(`update operations set status = 'confirmed', stage = 'ready', confirmed_at = now(), ready_at = now() where id = $1::bigint`, [o2.id]);
    const RO = cargarApp('apps/web/lib/repartidor-ofertas.ts', D), of = await RO.ofrecer(biz.id, o2.num, null, rep.id);
    ok(of.ok && of.avisos[0].vars.calle === 'Calle Secreta', `el aviso de la oferta: la calle sin número (${JSON.stringify(of.msg ?? of.avisos?.[0]?.vars)})`);
    const mia = (await RO.misOfertas(uid)).find((x) => x.numero === o2.num);
    ok(mia && mia.calle === 'Calle Secreta' && mia.mi === 1.2 && !/77 Calle|4B|maceta|5705|Mi casa/.test(JSON.stringify(mia)), 'la oferta: calle sin número y millas, nada más');
    // Tiendas: la calle de un envío
    const AP = cargarApp('apps/web/lib/apartados.ts', D), tienda = await v1(`select id, city_id from businesses where category_id = 'NEG-TIENDA' and status = 'active' and owner_user_id is distinct from $1::uuid order by created_at, id limit 1`, [uid]);
    // su propio apartado con envío: una base recién sembrada no trae ninguno
    const h = await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, delivery_cents, tax_cents, total_cents, sent_at, answered_at, confirmed_at, client_key, is_test, details)
      values ('A-' || (900000000 + floor(random() * 9e7))::int, 'hold', $1, $2, $3, 'confirmed', 'on_the_way', 'delivery', 'app', 2400, 699, 0, 3099, now(), now(), now(), gen_random_uuid(), true, '{"como":"envio","ship":true,"imp":true,"sms":true,"ship_days":"3-5","hold_hours":48,"to":{"label":"casa","street":"1 Main St","zip":"18201"}}'::jsonb)
      returning id::text, number, business_id as biz, user_id::text as uid`, [tienda.city_id, tienda.id, uid]);
    await q(`update operations set details = jsonb_set(details, '{to}', '{"label":"Mi casa","street":"77 Calle Secreta","apt":"4B","zip":"18201"}'::jsonb), customer_note = 'nota vieja 570 555 0101' where id = $1::bigint`, [h.id]);
    const pt = async (s, x) => { await q(`update operations set ${s} where id = $1::bigint`, [h.id]); return AP.apartadoPanel(h.biz, h.number, x); };
    ok((await pt(`status = 'confirmed', done_at = null, respond_by = null`)).to === '77 Calle Secreta, 4B · 18201', 'envío de una tienda, aceptado: calle, apartamento y código postal');
    const eq = await pt(`status = 'confirmed'`, true); ok(eq.to === '18201' && eq.nota === null, 'la vista del equipo: solo el código postal y sin la nota');
    ok((await pt(`status = 'done', done_at = now() - interval '3 days'`)).to === null, 'terminado: la tienda ya no ve a dónde se mandó');
    ok((await AP.apartadoVista(h.uid, h.number)).to === 'Mi casa · 77 Calle Secreta, 4B · 18201', 'quien lo pidió sigue viendo su dirección');
    // La casa de quien cocina en casa
    await q(`update businesses set works_from_home = true where id = $1`, [biz.id]);
    const PE = cargarApp('apps/web/lib/pedir.ts', D), r = await nuevo('pickup', {}), ve = Object.keys(PE).find((x) => /^(pedidoCliente|pedidoDe|verPedido|leerPedido)$/.test(x));
    ok(!!ve, `la lectura del cliente es ${ve}`);
    const casa = async (s) => { await q(`update operations set ${s} where id = $1::bigint`, [r.id]); return (await PE[ve](uid, r.num, 'es')).negocio.direccion; };
    ok((await casa(`status = 'pending'`)) === null, 'cocina en casa, sin aceptar: sin dirección');
    ok((await casa(`status = 'confirmed', stage = 'preparing', confirmed_at = now()`)) === biz.address, 'aceptado: la dirección exacta para ir a recoger');
    ok((await casa(`status = 'done', stage = 'picked_up', done_at = now() - interval '2 hours'`)) === biz.address, 'recogido hoy: todavía');
    ok((await casa(`done_at = now() - interval '2 days'`)) === null, 'recogido hace dos días: ya no');
    ok((await casa(`done_at = null`)) === null, 'cerrado sin fecha: no se enseña');
    const mal = await PE.crearPedido(uid, { negocio: biz.id, clave: require('crypto').randomUUID(), lineas: [{ item: '1', ch: {}, q: 1 }], cuando: 'asap', nota: 'llámame al 570 555 0188' }, 'pruebas');
    ok(mal.ok === false && /teléfonos/.test(mal.msg.es), 'la nota general del pedido no acepta un teléfono');
  } finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`direccion-pedido: ${n} comprobaciones`);
})().catch((e) => { console.error(e); process.exit(1); });
