// 24 dic (Hogar H-2) · La visita que se enseñó es la que se cobra, por las funciones REALES del servidor (lib/solicitudes.ts, lib/visitas.ts, lib/citas.ts):
//   1. «¿A quién se lo mandas?» enseña lo que cobra cada uno y ese número queda con la solicitud; si subió con la lista abierta, no se manda sin enseñarlo.
//   2. El negocio puede bajarla, nunca subirla (tampoco si antes subió el precio de su servicio); vacía, es la misma. «Sin cargo de visita» sigue sin cargo.
//   3. La comparación, las horas del Booking y la cita dicen el mismo número; una pantalla con otro total no reserva.
//   4. Lo pedido antes de guardar ese dato sigue como estaba, y lo que se compara también se cobra.  5. Auto no anuncia la visita: ni se guarda ni cambia nada.
//   6. El depósito de esa visita nunca pasa de lo que cuesta, y gratis no lleva.  7. Es un precio cerrado: no depende de cómo cobre hoy el negocio ese servicio.
// Todo en UNA transacción que se deshace. Uso: node pruebas/e2e/hogar-visita-vista.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify;
const LAT = 41.9, LNG = -76.9, MI = 0.01449; // un punto lejos de la semilla; una milla de latitud

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisos = { __esModule: true, avisar: async () => true, avisarNegocio: async () => true };
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, L = (f, mas = {}) => cargarApp(`apps/web/lib/${f}.ts`, { ...base, ...mas });
  try {
    await C.query('begin');
    const retenido = [], cobros = { __esModule: true, comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined };
    const S = L('solicitudes'), V = L('visitas', { 'apps/web/lib/cobros.ts': cobros, 'apps/web/lib/tarjeta-viva.ts': { tarjetaParaCobrar: async () => ({ ok: true }) }, 'apps/web/lib/pagos/pasarela.ts': { pasarela: { cuentaUsable: (c) => c, cliente: async () => null, retener: async (o) => { retenido.push(o.centavos); return { ok: true, pi: `pi_${randomUUID()}`, estado: 'ok' }; } } } }), TS = L('total-servicio'), SC = L('solicitudes-comun'), CI = L('citas'), tel = require('../lib/telefono-libre.cjs').telNuevo, SUB = 'NEG-HOGAR-21';
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`); await q(`update subcategory_profiles set ask = ask || '{"fotos": "opt"}' where subcategory_id = $1`, [SUB]);
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await tel(v1), nom])).id;
    const casa = async (u) => { const a = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [u, LNG, LAT])).id; await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [u, a]); };
    const DU = await persona('Dora'), nuevo = async () => { const u = await persona('Clara'); await casa(u); return u; };
    const negocio = async (nom, mi) => { const b = `hvv-${RUN}-${++n}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', 'NEG-HOGAR', $2, 'active', '{svc,citas}', $3::text[], '+15705550999', 20, st_setsrid(st_point($4::float8, $5::float8), 4326)::geography)`, [b, `${nom} ${RUN}`, [SUB], LNG, LAT + mi * MI]);
      await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into booking_policies (business_id, auto_approve, deposit_cents) values ($1, true, 0) on conflict (business_id) do update set auto_approve = true, deposit_cents = 0`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
      return b; };
    const servicio = async (b, cents, opts = []) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status, subcategory_id, is_free) values ($1, 'svc', '{"es":"Baño nuevo","en":"New bathroom"}', $2, 'pres', 60, '{}', $3::jsonb, true, 'live', $4, $5) returning id::text`, [b, cents, J(opts), SUB, cents === 0])).id;
    const precio = (id, c) => q(`update items set price_cents = $2, is_free = ($2::int = 0) where id = $1::bigint`, [id, c]);
    const A = await negocio('Cobra', 1), G = await negocio('Gratis', 2), sA = await servicio(A, 4950), sG = await servicio(G, 0), svc = { [A]: sA, [G]: sG };
    const pide = (u, vistas, clave = randomUUID()) => S.pedirPq(u, { negocio: A, svc: sA, negocios: [A, G], areas: ['bano'], nota: 'Cambiar la bañera por una ducha con piso nuevo.', fotos: [], clave, ...(vistas ? { vistas } : {}) });
    const contesta = (b, num, visita, mas = {}) => S.responderSolicitud(b, num, DU, { que: 'rng', lo: 120000, hi: 160000, inc: [], chg: [], nota: '', visita, ...mas });
    const guardada = (num, b) => v1(`select t.shown_visit_cents as vista, t.reply->>'visita' as contesto, t.status as st from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [num, b]);
    const dijo = (r) => r?.msg?.es ?? J(r);
    const compara = async (u, num, b) => { const d = (await S.solicitudVista(u, num)).destinos.find((x) => x.negocio.id === b); return d.reply?.visita ?? d.vista ?? d.precio; };
    const enBooking = async (u, num, b) => { const p = await S.preVigente(u, num, b, svc[b]); const h = await V.horasVisita(b, { svc: svc[b], opts: {}, adds: [], z: null, w: null }, 1, null, true, false, p?.visita ?? null); return [p?.visita, h?.cents]; };
    const reserva = async (u, num, b, total, dep = 0, mas = {}) => { let r; for (let i = 1; i < 8; i++) for (let m = 480; m < 1200; m += 120) { r = await V.enviarVisita(u, b, { svc: svc[b], opts: {}, adds: [], z: null, w: null, visto: { total, dep, u: null, o: [] }, pm: 'pm_prueba', i, m, acceso: 'casa', pre: num, ...mas, clave: randomUUID() }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    const cita = async (u, num) => { const o = await v1(`select total_cents as total, details->'pre' as pre from operations where number = $1`, [num]), l = await v1(`select sum(line_total_cents)::int as t from operation_lines l join operations o on o.id = l.operation_id where o.number = $1`, [num]), c = await CI.citaVista(u, num); return { total: o.total, lineas: l.t, pre: o.pre, ve: c.total, cotizado: c.cotizado }; };

    console.log('1 · Lo que enseña la lista queda con la solicitud');
    const u1 = await nuevo(), C1 = (await S.candidatosPq(u1, A, sA)).filter((x) => x.id === A || x.id === G), vio = Object.fromEntries(C1.map((x) => [x.id, x.visita]));
    ok(vio[A] === 4950 && vio[G] === 0, 'la lista dice $49.50 y «Sin cargo de visita»', C1);
    const q1 = await pide(u1, vio); ok(q1.ok && (await guardada(q1.numero, A)).vista === 4950 && (await guardada(q1.numero, G)).vista === 0, 'y con la solicitud queda lo que vio de cada uno', q1);
    await precio(sA, 8000); const u2 = await nuevo(), q2 = await pide(u2, vio); ok(!q2.ok && /cambió lo que cobra por la visita: ahora son \$80/.test(dijo(q2)) && !!q2.msg.en, 'si subió con la lista abierta, no se manda: dice el precio nuevo', q2);
    await precio(sA, 3000); const q2b = await pide(u2, vio); ok(q2b.ok && (await guardada(q2b.numero, A)).vista === 3000, 'si bajó, sale y queda el más bajo', q2b); await precio(sA, 4950);

    console.log('2 · Al contestar: bajarla sí, subirla no');
    await precio(sA, 20000); // el negocio sube su precio después de recibir la solicitud
    const caro = await contesta(A, q1.numero, 5000), mucho = await contesta(A, q1.numero, 100000, { que: 'see' }); ok(!caro.ok && /vio la visita a \$49\.50/.test(dijo(caro)) && !!caro.msg.en && !mucho.ok && (await guardada(q1.numero, A)).st === 'sent', 'cinco centavos… o mil dólares más: no, tampoco habiendo subido el precio del servicio', [caro, mucho]);
    const cg = await contesta(G, q1.numero, 100); ok(!cg.ok && /«Sin cargo de visita»/.test(dijo(cg)), 'quien enseñó «Sin cargo de visita» no puede cobrarla', cg);
    const b1 = await contesta(A, q1.numero, 2500), g1 = await contesta(G, q1.numero, null); ok(b1.ok && g1.ok && (await guardada(q1.numero, A)).contesto === '2500' && (await guardada(q1.numero, G)).contesto === '0', 'bajarla sí; vacía queda la misma que se enseñó', [b1, g1]);
    const nq = await contesta(A, q2b.numero, null); ok(nq.ok && (await guardada(q2b.numero, A)).contesto === '3000', 'y vacía, con otro precio en el servicio, sigue siendo la que se enseñó', nq);

    console.log('3 · Lo que compara, lo que ve al reservar y lo que se cobra');
    ok((await compara(u1, q1.numero, A)) === 2500 && J(await enBooking(u1, q1.numero, A)) === '[2500,2500]', 'compara $25 y el Booking dice $25, aunque el servicio cueste hoy $200', [await compara(u1, q1.numero, A), await enBooking(u1, q1.numero, A)]);
    const mal = await reserva(u1, q1.numero, A, 20000); ok(!mal.ok && mal.precio === true && (await guardada(q1.numero, A)).st === 'rng', 'una pantalla con el precio de hoy no reserva', mal);
    const r1 = await reserva(u1, q1.numero, A, 2500), c1 = r1.ok ? await cita(u1, r1.numero) : r1; ok(c1.total === 2500 && c1.lineas === 2500 && c1.ve === 2500 && c1.pre.visita === 2500 && c1.pre.lo === 120000 && c1.cotizado === null, 'la cita se guarda a $25, y su pantalla lo dice (el rango del trabajo va aparte)', c1);
    ok((await compara(u2, q2b.numero, A)) === 3000 && J(await enBooking(u2, q2b.numero, A)) === '[3000,3000]', 'sin decir la visita al contestar: lo que se enseñó, $30');
    const r2 = await reserva(u2, q2b.numero, A, 3000), c2 = r2.ok ? await cita(u2, r2.numero) : r2; ok(c2.total === 3000 && c2.lineas === 3000, 'y se cobra $30', c2);
    const u3 = await nuevo(); await precio(sA, 4950); const q3 = await pide(u3, vio); await contesta(G, q3.numero, null); await precio(sG, 9900); const r3 = await reserva(u3, q3.numero, G, 0), c3 = r3.ok ? await cita(u3, r3.numero) : r3; ok(c3.total === 0 && c3.ve === 0, '«Sin cargo de visita» sigue sin cargo aunque después le ponga precio', c3);

    console.log('4 · Lo pedido antes de guardar ese dato');
    const u4 = await nuevo(), q4 = await pide(u4, null); await q(`update request_targets t set shown_visit_cents = null from service_requests r where r.id = t.request_id and r.number = $1`, [q4.numero]);
    const v4 = await contesta(A, q4.numero, 9000); ok(v4.ok && (await compara(u4, q4.numero, A)) === 9000, 'contesta la que quiera, como siempre', v4);
    const r4 = await reserva(u4, q4.numero, A, 9000), c4 = r4.ok ? await cita(u4, r4.numero) : r4; ok(c4.total === 9000, 'y lo que se compara es lo que se cobra', c4);

    console.log('5 · Auto no la anuncia');
    const au = (await q(`select count(*)::int as n from request_targets t join service_requests r on r.id = t.request_id where r.rubro = 'auto' and t.shown_visit_cents is not null`)).rows[0].n; ok(au === 0, 'ninguna solicitud de Auto lleva visita');

    console.log('6 · El depósito no pasa de lo que cuesta la visita');
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, simulated) select x, 'acct_sim_' || x, 'enabled', true, true from unnest($1::text[]) x on conflict (business_id) do update set charges_enabled = true, status = 'enabled'`, [[A, G]]);
    await q(`update booking_policies set deposit_cents = 5000 where business_id = any($1::text[])`, [[A, G]]);
    const ve = async (b, visita, u) => { const op = await L('oficios-publico').oficiosPublico(b, u), s = SC.conVisitaCot(op.servicios.find((x) => x.id === svc[b]), visita); return TS.depositoDe(op.pol, s, s.cents, op.casas[0]?.topes ?? op.topes); };
    const caso = async (que, visita, contesto, espera, prep = async () => {}) => { const u = await nuevo(); await precio(sA, 3000); await precio(sG, 0); const p = await pide(u, { [A]: 3000, [G]: 0 }), b = visita ? A : G; await contesta(b, p.numero, contesto); await prep();
      const total = contesto ?? visita, dice = await ve(b, total, u), antes = retenido.length, r = await reserva(u, p.numero, b, total, dice), g = r.ok ? await v1(`select total_cents as total, coalesce(deposit_cents, 0)::int as dep, pay_mode as modo from operations where number = $1`, [r.numero]) : r;
      ok(dice === espera && g.total === total && g.dep === espera && retenido.length === antes + (espera ? 1 : 0) && (!espera || retenido.at(-1) === espera), que, { dice, g, retenido: retenido.slice(antes) }); };
    await caso('visita de $30 y depósito de $50: se ven, se guardan y se retienen $30', 3000, null, 3000);
    await caso('«Sin cargo de visita»: sin depósito, aunque hoy el servicio tenga precio', 0, null, 0, () => precio(sG, 9900));
    await caso('el negocio la bajó a $0 al contestar: sin depósito', 3000, 0, 0);
    await caso('la bajó a $10: el depósito baja con ella', 3000, 1000, 1000);
    ok(TS.depositoDe({ dep: 5000, kinds: [], min: null, big: null, bigOver: null }, { k: 'pres', a: {} }, 3000, []) === 5000 && TS.depositoDe({ dep: 2000, kinds: [], min: null, big: null, bigOver: null }, SC.conVisitaCot({ k: 'pres', a: {}, cents: 1 }, 3000), 3000, []) === 2000, 'sin una visita comparada, como siempre; y un depósito menor que la visita, entero');

    console.log('7 · La visita es un precio cerrado');
    await q(`update booking_policies set deposit_cents = 0 where business_id = any($1::text[])`, [[A, G]]);
    for (const [que, k, a] of [['por hora con mínimo de 4', 'hora', { mh: 4 }], ['por medida con mínimo de $900', 'area', { u: 'pie2', min: 90000 }], ['de precio fijo por unidad', 'fijo', { per: 'eje' }]]) {
      const u = await nuevo(); await q(`update items set svc_kind = 'pres', svc_attrs = '{}' where id = $1::bigint`, [sA]); await precio(sA, 8000); const p = await pide(u, { [A]: 8000, [G]: 0 }); await contesta(A, p.numero, null);
      await q(`update items set svc_kind = $2, svc_attrs = $3::jsonb where id = $1::bigint`, [sA, k, J(a)]);
      const h = await enBooking(u, p.numero, A), r = await reserva(u, p.numero, A, 8000, 0, { n: 1 }), c = r.ok ? await cita(u, r.numero) : r, d = r.ok ? await v1(`select details->>'u' as u, details->>'k' as k from operations where number = $1`, [r.numero]) : null;
      ok(J(h) === '[8000,8000]' && c.total === 8000 && c.lineas === 8000 && c.ve === 8000 && d.u === null && d.k === 'pres', `el servicio pasa a cobrarse ${que}: la visita sigue en $80`, { h, c, d });
    }
    await C.query('rollback');
  } catch (e) { fallas++; console.log(`  ✗ error: ${e.stack || e.message}`); await C.query('rollback').catch(() => {}); } finally { await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
