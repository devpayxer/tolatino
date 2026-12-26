// P-2b (plan docs/diseno/plan/productos-p2b.md) · La entrega de los encargos con fecha (Comida), del lado del servidor y con los archivos REALES contra la
// base y el simulador de pagos, sin servidor. Cada comprobación del plan:
//  1. Dirección fuera de zona, sin punto en el mapa o de otra persona: no se encarga; quién ofrece entrega.  2-3. Total visto = retenido = cobrado (envío,
//     propina, impuesto y cupón); con otro precio no se retiene; solo tarjeta y en la mano.  5. Antes de su día o sin «Listo» nadie lo toma, ni DoorDash.
//  6. Cancelar o no poder entregar devuelve todo, una vez.  8. Sin día, «Listo» o cobro no sale ni se entrega: por el panel, el repartidor y la base.
//  9. El repartidor no lee lo personalizado; el panel no ve la dirección antes de aceptar; la cuenta borrada la conserva hasta terminar.
//  10. Cambio de hora, medianoche y franja al cierre.  11. Un pedido normal no cambia. Y: se apaga la entrega, se quita al repartidor, la franja pasa sin
//     salir, «No me llegó», «No se pudo entregar» (12: cuánto vuelve, una vez, quién lo dice, avisos y alerta), la foto de la ayuda a su plazo (13), sin reposición, la reseña y los avisos.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/prd2b-entrega.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`, d === undefined ? '' : JSON.stringify(d)?.slice(0, 600)); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `prd2b-${RUN}`, SECRETO = `Feliz dia Zoraida ${RUN}`, CALLE = `118 E Broad St ${RUN}`, TZ = 'America/New_York';

const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D });
const cobrarReal = PAS.pasarela.cobrar.bind(PAS.pasarela); let decir = null;
PAS.pasarela.cobrar = async (...a) => decir ?? cobrarReal(...a);
const RED = { ok: false, codigo: 'red', mensaje: { es: 'x', en: 'x' } };
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const PEDIR = L('pedir'), PED = L('pedidos'), CXN = L('pedido-cancelar'), CICLO = L('encargos-ciclo'), PANEL = L('encargos-panel'), MARG = L('margenes'), MC = L('margenes-calculo'), REP = L('repartidor'), OF = L('repartidor-ofertas'),
  AUTO = L('repartidor-auto'), RUTA = L('ruta'), DRIVE = L('drive-despacho'), AYU = L('ayuda'), NOENT = L('encargo-no-entregado'), COB = L('cobros'), ENCS = L('encargos'), ATX = L('admin-tx'), RES = L('resenas'), AV = L('avisos'), COMUN = L('encargos-comun'), PURGA = L('datos/purgar'), FP = L('fotos-privadas');

const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Prd2b') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
  await q(`update users set home_city_id = 'hzl' where id = $1::uuid`, [id]); return id; };
const casa = async (u, punto, calle = CALLE, pred = true) => (await q1(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1::uuid, 'casa', $2, '3B', '18201', 'hzl', $4, st_geogfromtext($3), 'numero') returning id::text`, [u, calle, punto, pred])).id;
const rep = async (n, online = true) => { const u = await persona(n); return { u, id: (await q1(`insert into delivery_drivers (business_id, user_id, display_name, phone, vehicle, status, online, online_at, accepted_at) select $1, id, $3, phone, 'auto', 'active', $4, now(), now() from users where id = $2::uuid returning id::text`, [B, u, n, online])).id }; };
const estado = (n) => q1(`select o.id::text, o.status, o.stage, o.total_cents as total, o.driver_id::text as drv, o.scheduled_at, o.ready_at, o.delivery_cents as envio, o.tip_cents as propina, o.discount_cents as cupon, o.tax_cents as tax, o.details as det,
  (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago, (select p.amount_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as cobro, (select p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as ref,
  (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id) as devs from operations o where o.number = $1`, [n]);
const avisos = (n, tpl) => q(`select title, body, user_id::text as uid from notifications where ref_id = $1 and tpl = $2 order by id`, [n, tpl]);
// Mover un encargo en el tiempo (la fecha no se cambia: se hace como la base, sin sus disparadores). min: minutos de ahora a que empieza su franja.
const alDia = async (n, min = 0) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica');
  await c.query(`update operations set scheduled_at = now() + make_interval(mins => $2::int), ready_at = now() + make_interval(mins => $2::int - 15),
      promised_at = promised_at + (now() + make_interval(mins => $2::int) - scheduled_at) where number = $1`, [n, min]); // su primera promesa viaja con la hora: es el reloj el que se mueve
  await c.query(`update operation_encargos set fecha = (now() at time zone '${TZ}')::date, prep_from = now() - interval '1 minute', cancel_until = now() - interval '1 minute' where operation_id = (select id from operations where number = $1)`, [n]); await c.query('commit'); } finally { c.release(); } };
const lanza = async (f, hint) => { const c = await db.connect(); try { await c.query('begin'); await c.query(`select set_config('tl.acceso', 'sistema:prueba', true)`); await f(c); return false; } catch (e) { return !hint || e.hint === hint ? true : `${e.hint}: ${e.message}`; } finally { await c.query('rollback'); c.release(); } };

(async () => {
  let subida, mal;
  try {
    const RC = await MARG.reglaCargos(db, 'hzl'), PTO = 'POINT(-75.9746 40.9584)';
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo, address) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}', st_geogfromtext($3), '1 W Broad St, Hazleton, PA 18201')`, [B, `Pasteles ${RUN}`, PTO]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_delivery, fee_cents, free_over_cents, min_order_cents, zone_mi, travel_min, last_delivery_min, ask_tip, auto_offer) values ($1, true, true, true, true, 400, 20000, 1500, 3, 15, 30, true, true)
      on conflict (business_id) do update set delivery = true, pay_card = true, pay_cash_delivery = true, fee_cents = 400, free_over_cents = 20000, min_order_cents = 1500, zone_mi = 3, travel_min = 15, last_delivery_min = 30, auto_offer = true`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await q(`insert into encargo_settings (business_id, city_id, dias_max, efectivo) values ($1, 'hzl', 30, true)`, [B]);
    const U = await persona('Encarga'), U2 = await persona('Otra'), DU = await persona('Duena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const item = async (es, ch = '{pick,dlv}') => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels) values ($1, 'menu', $2::bigint, $3::jsonb, 2000, 6, $4) returning id::text`, [B, sec, JSON.stringify({ es, en: es }), ch])).id;
    const PASTEL = await item('Pastel'), SOLO = await item('Pastel de tres pisos', '{pick}'), CAFE = await item('Cafe');
    for (const i of [PASTEL, SOLO]) await q(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, campos) values ($1::bigint, $2, 'hzl', true, 2, '[{"k":"msg","tipo":"texto","es":"Mensaje","en":"Message","req":false,"tope":60}]')`, [i, B]);
    const TAX = (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [PASTEL])).t;
    const CASA = await casa(U, PTO), LEJOS = await casa(U, 'POINT(-75.2 40.9584)', 'Lejos 1', false), SINPUNTO = await casa(U, null, 'Sin punto 1', false), AJENA = await casa(U2, PTO, 'Ajena 1');

    console.log('1 · Quién ofrece entrega y a dónde');
    const lin = [{ item: PASTEL, q: 1 }], fe = (x) => PEDIR.fechasEncargo(B, lin, { userId: U, ...x });
    let f = await fe({ modo: 'delivery' });
    ok(!f.ok && /no entrega encargos/.test(f.msg.es) && !!f.msg.en, 'sin un repartidor activo no se ofrece', f);
    const R1 = await rep('Repa'), R2 = await rep('Repo');
    f = await fe({ modo: 'delivery' });
    ok(f.ok && f.modo === 'delivery' && f.entrega.ofrece && f.entrega.dir?.id === CASA && !f.entrega.dirNo && f.entrega.envio === 400 && f.entrega.franjaMin === 60 && !f.efectivo, 'con su equipo sí: dirección, envío y franja', f.ok ? f.entrega : f);
    const fl = await fe({ modo: 'delivery', direccion: LEJOS }), fs = await fe({ modo: 'delivery', direccion: SINPUNTO }), fa = await fe({ modo: 'delivery', direccion: AJENA });
    ok(/lleva hasta 3 mi/.test(fl.entrega?.dirNo?.es) && /en el mapa/.test(fs.entrega?.dirNo?.es) && fa.entrega.dir === null && /Agrega/.test(fa.entrega.dirNo.es), 'la zona se dice al elegir la dirección: lejos, sin punto y ajena', [fl.entrega, fs.entrega, fa.entrega]);
    const f0 = await PEDIR.fechasEncargo(B, [{ item: SOLO, q: 1 }], { userId: U });
    ok(f0.ok && f0.modo === 'pickup' && !f0.entrega.ofrece && /solo para recoger/.test(f0.entrega.porque.es) && !(await PEDIR.fechasEncargo(B, [{ item: SOLO, q: 1 }], { modo: 'delivery' })).ok, 'un producto solo para recoger no se entrega, y dice cuál', f0.entrega);
    const quita = async (set, vuelve) => { await q(`update delivery_settings set ${set} where business_id = $1`, [B]); const r = await fe({ modo: 'delivery' }); await q(`update delivery_settings set ${vuelve} where business_id = $1`, [B]); return !r.ok; };
    ok(await quita(`who = 'external', external_app = 'doordash'`, `who = 'team', external_app = null`) && await quita('delivery = false', 'delivery = true'), 'ni con una app externa ni con la entrega apagada');
    await q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, business_cap_cents, created_by) select $1, 'hzl', 'always', customer_mode, 599, 1000, $2::uuid from (select 'fixed' as customer_mode) x`, [B, DU]).catch((e) => console.log('   (regla de DoorDash:', e.message, ')'));
    const siempre = (await q1(`select (drive_regla_negocio($1)).drive_mode as m`, [B])).m; f = await fe({ modo: 'delivery' });
    ok(siempre === 'always' && !f.ok, '«DoorDash siempre»: no la ofrece', siempre);
    await q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, created_by) select business_id, city_id, 'fallback', customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, created_by from business_drive_rules where business_id = $1 order by id desc limit 1`, [B]);
    f = await fe({ modo: 'delivery' }); ok(f.ok, 'con DoorDash solo de respaldo, sí (lo lleva su equipo)', f);

    const dia = (n, h = '12:00') => ({ fecha: f.dias[n].fecha, hora: h });
    const pedir = async (u, enc, o = {}) => {
      const it = o.item ?? PASTEL, n = o.q ?? 1, sub = 2000 * n, off = o.off ?? 0, modo = o.modo ?? 'delivery', ef = !!o.efectivo, k = MC.cargosDe(RC, sub - off, !ef);
      const envio = modo === 'delivery' ? 400 : 0, propina = modo === 'delivery' && !o.sinPropina ? Math.round(sub * 0.18) : 0, tax = Math.round(Math.round(sub * TAX / 100) * (sub - off) / sub);
      await q(`update operations set sent_at = sent_at - interval '1 day' where user_id = $1::uuid and business_id = $2 and sent_at > now() - interval '1 day'`, [u, B]); // el tope de 8 en 24 horas lo prueba c4a-plazo
      return PEDIR.crearPedido(u, { negocio: B, lineas: [{ item: it, ch: {}, q: n, ...(it === PASTEL ? { campos: { msg: SECRETO } } : {}) }], cuando: 'asap', clave: crypto.randomUUID(), modo, direccion: o.dir ?? CASA, propina: propina ? { k: 'p18' } : undefined,
        pago: ef ? { tipo: 'efectivo' } : { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla, visto: { envio, propina, total: sub - off + tax + envio + propina + k.servicio + k.pequeno }, ...(enc ? { encargo: enc } : {}), ...(o.p ?? {}) }, 'pruebas'); };
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n;
    const no1 = [await pedir(U, dia(3), { dir: LEJOS }), await pedir(U, dia(3), { dir: SINPUNTO }), await pedir(U, dia(3), { dir: AJENA }), await pedir(U, dia(3), { item: SOLO }), await pedir(U, dia(3), { q: 1, p: { visto: { envio: 0, propina: 360, total: 3000 } } }),
      await pedir(U, dia(3), { efectivo: true }), await pedir(U, dia(3), { p: { entrega: { drop: 'puerta', at: [], note: '' } } })];
    ok(no1.every((r) => !r.ok && r.msg.es && r.msg.en) && (await cuantos()) === 0, 'fuera de zona, sin punto, ajena, solo para recoger, otro precio, efectivo y «en la puerta»: no se guarda nada', no1);
    ok(no1[4].cargos === true && no1[4].precio?.envio === 400 && no1[5].tarjeta === true, 'el precio cambiado se avisa con el nuevo; en efectivo pide tarjeta aunque el negocio la acepte al recoger', [no1[4], no1[5]]);

    console.log('2-3 · El dinero');
    const post = await q1(`insert into business_posts (business_id, city_id, kind, title, coupon_code, coupon_off_cents, coupon_min_cents, coupon_uses, ends_at) values ($1, 'hzl', 'cupon', 'Cupon', 'PASTEL5', 500, 600, 10, now() + interval '5 days') returning id::text`, [B]).catch((e) => { console.log('   cupón:', e.message); return null; });
    await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'business', $2)`, [U, B]);
    const a = await pedir(U, dia(3), { off: 500, p: { cupon: 'PASTEL5', entrega: { drop: 'mano', at: ['timbre'], note: `Porton ${RUN}` } } });
    ok(!!post && a.ok, `con cupón, impuesto, envío y propina entra (${a.msg?.es ?? a.numero})`, a); let x = await estado(a.numero);
    const esp = await q1(`select (e.fecha + time '12:00') at time zone '${TZ}' as para, e.modo, e.prep_from from operation_encargos e where operation_id = $1::bigint`, [x.id]);
    ok(x.pago === 'held' && x.cobro === x.total && x.envio === 400 && x.propina === 360 && x.cupon === 500 && x.tax > 0, 'lo retenido es lo que vio, entero', x);
    ok(esp.modo === 'delivery' && +x.scheduled_at === +esp.para && x.scheduled_at - x.ready_at === 15 * 60e3 && x.det.eta.d1 === 720 && x.det.eta.d2 === 780 && x.scheduled_at - esp.prep_from >= 47 * 3600e3, 'promete su franja de una hora; el viaje adelanta «listo», no los días de anticipación', x.det);
    ok((await q1(`select count(*)::int as n from operation_drive_splits where operation_id = $1::bigint`, [x.id])).n === 0, 'sin la regla de DoorDash');

    console.log('9 · La dirección, hasta aceptar');
    let det = await PED.pedidoNegocio(B, a.numero);
    ok(det.entrega.to === null && det.entrega.drop === null && det.telCliente === null && det.entrega.cerca?.zip === '18201' && !JSON.stringify(det).includes(CALLE) && !JSON.stringify(det).includes(`Porton ${RUN}`), 'sin aceptar, el panel ve el código postal y las millas', det.entrega);
    let ag = await PANEL.agendaEncargos(B), e0 = ag.dias.flatMap((d) => d.encargos).find((e) => e.numero === a.numero);
    ok(e0.modo === 'delivery' && e0.franja === '12:00 PM–1:00 PM' && e0.cerca.zip === '18201' && e0.sale === '11:45 AM' && !JSON.stringify(ag).includes(CALLE), 'la agenda dice que es entrega, su franja y a qué hora sale, sin la calle', e0);
    await CICLO.avisarEncargoNuevo(a.numero); const an = (await avisos(a.numero, 'biz_enc_req'))[0];
    ok(/entrega de 12:00 PM–1:00 PM/.test(an?.body) && !an.body.includes(CALLE), `el aviso al negocio: «${an?.body}»`);
    const ac = await PED.cambiarPaso(B, a.numero, 'aceptar', DU); x = await estado(a.numero); det = await PED.pedidoNegocio(B, a.numero);
    ok(ac.cobro === 'cobrado' && x.pago === 'captured' && x.cobro === x.total && det.entrega.to.street === CALLE && !!det.telCliente && det.entrega.cerca === null, 'aceptado: se cobra eso mismo y la dirección se ve completa', [ac, x]);
    const mio = await PEDIR.pedidoDe(U, a.numero, 'es');
    ok(mio.encargo.entrega && mio.encargo.franja === '12:00 PM–1:00 PM' && !mio.encargo.noSalio && !!mio.rep9n.codigo && /12:00 PM–1:00 PM/.test(mio.encargo.para), 'quien encargó ve su franja y su código', mio.encargo);

    console.log('5 · Antes de su día nadie lo toma');
    const nadie = async (n, r) => { const id = (await estado(n)).id; await AUTO.asignarSolos({ negocio: B, numero: n }); const o = await OF.ofrecer(B, n, DU, null), as = await REP.asignarRepartidor(B, n, r.id, DU), k = await db.connect(); let ruta;
      try { await k.query('begin'); await k.query('set local session_replication_role = replica'); await k.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [id, r.id]); ruta = await RUTA.empezar(k, id, r.u, 'empezar'); } finally { await k.query('rollback'); k.release(); }
      return { of: !o.ok && !!o.msg.en, as: !as.ok && !!as.msg.en, filas: (await q1(`select count(*)::int as n from delivery_offers where operation_id = $1::bigint`, [id])).n, mis: (await OF.misOfertas(r.u)).length, drv: (await estado(n)).drv, ruta }; };
    const limpio = (z) => z.of && z.as && z.filas === 0 && z.mis === 0 && z.drv === null && z.ruta === null;
    let z = await nadie(a.numero, R1); ok(limpio(z), 'días antes: ni oferta, ni asignación a mano o sola, ni ruta', z);
    await q(`update operation_encargos set modo = modo where operation_id = $1::bigint`, [x.id]);
    const k0 = await db.connect(); await k0.query('begin'); await k0.query('set local session_replication_role = replica'); await k0.query(`update operation_encargos set prep_from = now() - interval '1 minute', cancel_until = now() - interval '1 minute' where operation_id = $1::bigint`, [x.id]); await k0.query('commit'); k0.release();
    const li = await PED.cambiarPaso(B, a.numero, 'listo', DU); await AV.avisarPedido(a.numero, 'ord_ready'); z = await nadie(a.numero, R1);
    ok(li.ok && limpio(z) && (await avisos(a.numero, 'enc_listo')).length === 0, '«Listo» vale con entrega; marcado días antes, tampoco lo toma nadie ni se le dice que lo recoja', [li, z]);
    // Uno asignado a la fuerza antes de su día (como si la regla no hubiera estado): no lo ve, no cuenta como activo y no avanza.
    const fuerza = async (n, r) => { const k = await db.connect(); try { await k.query('begin'); await k.query('set local session_replication_role = replica'); await k.query(`update operations set driver_id = $2::bigint where number = $1`, [n, r ? r.id : null]); await k.query('commit'); } finally { k.release(); } };
    await fuerza(a.numero, R1);
    const activos = async (r) => (await REP.repartidoresDe(B)).find((y) => y.id === r.id).hoy.activos, pasos = [await REP.pasoRepartidor(R1.u, a.numero, 'empezar'), await REP.pasoRepartidor(R1.u, a.numero, 'recogi')], enc = await PED.cambiarPaso(B, a.numero, 'encamino', DU);
    ok((await REP.misEntregas(R1.u)).length === 0 && (await activos(R1)) === 0 && pasos.every((p) => !p.ok && /otro día/.test(p.msg.es)) && !enc.ok && /otro día/.test(enc.msg.es) && (await estado(a.numero)).stage === 'ready', 'ni lo ve, ni cuenta, ni sale: por el repartidor y por el panel', [pasos, enc]);
    ok(await lanza((c) => c.query(`update operations set stage = 'on_the_way' where number = $1`, [a.numero]), 'encargo_dia') === true && await lanza((c) => c.query(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = $1`, [a.numero]), 'encargo_dia') === true, 'y la base tampoco lo deja');
    await fuerza(a.numero, null); await DRIVE.barridoDrive().catch(() => 0);
    ok(!(await DRIVE.respaldoDrive(B, a.numero, 'nadie_acepta')) && (await q1(`select count(*)::int as n from drive_deliveries where operation_id = $1::bigint`, [x.id])).n === 0, 'DoorDash nunca lo toma');

    console.log('Su día · la oferta, la ruta y la entrega en la mano');
    await alDia(a.numero, 40); await AUTO.asignarSolos({ negocio: B, numero: a.numero });
    const mo = await OF.misOfertas(R1.u); ok(mo.length === 1 && mo[0].numero === a.numero && !JSON.stringify(mo).includes(SECRETO), 'listo y en su día: se ofrece solo', mo);
    const [t1, t2] = await Promise.all([OF.aceptarOferta(R1.u, mo[0].id), OF.aceptarOferta(R2.u, mo[0].id)]), G = t1.ok ? R1 : R2, P = t1.ok ? R2 : R1;
    ok([t1, t2].filter((t) => t.ok).length === 1, 'dos a la vez: lo toma uno', [t1, t2]);
    const me = (await REP.misEntregas(G.u))[0];
    ok(me?.calle === CALLE && me.pidePrueba && me.entrega.drop === 'mano' && me.llega && (await activos(G)) === 1 && !JSON.stringify(me).includes(SECRETO) && (await REP.misEntregas(P.u)).length === 0, 'quien lo lleva ve la dirección, en la mano y con prueba; nunca lo personalizado', me);
    // COM-11 · Si es para hoy, solo la franja; si el cliente aceptó otra hora de mañana, también el día. 26 horas y no 24: la franja empieza una hora antes de «listo» y recién pasada la medianoche todavía sería hoy.
    const enc0 = me.encargo, hoyY = (await q1(`select (now() at time zone '${TZ}')::date::text as h, (scheduled_at at time zone '${TZ}')::date::text as d from operations where number = $1`, [a.numero]));
    ok(enc0 && (hoyY.h === hoyY.d ? enc0.dia === null && mo[0].encargo?.dia === null : !!enc0.dia), 'la oferta y el pedido llevan su franja, y el día solo si no es hoy', [enc0, mo[0].encargo, hoyY]);
    await q(`insert into operation_delays (operation_id, business_id, city_id, new_at, proposed_at, proposed_by, accepted_at, times) select id, business_id, city_id, now() + interval '1 day 2 hours', now(), $2::uuid, now(), 1 from operations where number = $1`, [a.numero, DU]);
    const meD = (await REP.misEntregas(G.u))[0]; ok(!!meD.encargo.dia?.es && !!meD.encargo.dia?.en, 'pasó a mañana: el repartidor ve el día en su pedido', meD.encargo);
    await REP.asignarRepartidor(B, a.numero, null, DU); const asD = await REP.asignarRepartidor(B, a.numero, G.id, DU);
    ok(asD.ok && asD.aviso.vars.calle.es.includes(meD.encargo.dia.es) && asD.aviso.vars.calle.en.includes(meD.encargo.dia.en), 'y en el aviso', asD.aviso);
    await REP.asignarRepartidor(B, a.numero, null, DU); const ofD = await OF.ofrecer(B, a.numero, DU, G.id), moD = await OF.misOfertas(G.u);
    ok(ofD.ok && ofD.avisos[0].vars.calle.es.includes(meD.encargo.dia.es) && moD[0]?.encargo?.dia?.es === meD.encargo.dia.es, 'y en la oferta y su aviso', [ofD, moD[0]?.encargo]);
    ok((await OF.aceptarOferta(G.u, moD[0].id)).ok, 'la toma otra vez'); await db.query(`delete from operation_delays where operation_id = (select id from operations where number = $1)`, [a.numero]);
    const rc = await REP.pasoRepartidor(G.u, a.numero, 'recogi'); await AV.avisarPedido(a.numero, rc.aviso?.tpl); const ew = await avisos(a.numero, 'enc_camino');
    ok(rc.ok && (await estado(a.numero)).stage === 'on_the_way' && ew.length === 1 && !/[{}]/.test(ew[0].body) && !ew[0].body.includes(CALLE) && (await avisos(a.numero, 'ord_way')).length === 0, `va en camino, con su aviso: «${ew[0]?.body}»`, rc);
    await REP.pasoRepartidor(G.u, a.numero, 'llegue'); const sp = await REP.pasoRepartidor(G.u, a.numero, 'entregado'), malo = await REP.pasoRepartidor(G.u, a.numero, 'entregado', undefined, { codigo: mio.rep9n.codigo === '1111' ? '2222' : '1111' });
    ok(!sp.ok && /en la mano/.test(sp.msg.es) && !malo.ok && await lanza((c) => c.query(`update operations set status = 'done', stage = 'delivered', done_at = now() where number = $1`, [a.numero]), 'sin_prueba') === true, 'sin el código o la foto no se entrega, aunque el negocio no pida prueba; la base tampoco', [sp, malo]);
    const en = await REP.pasoRepartidor(G.u, a.numero, 'entregado', undefined, { codigo: mio.rep9n.codigo }); x = await estado(a.numero);
    ok(en.ok && x.status === 'done' && x.ref === 0 && x.cobro === x.total, 'con el código del cliente, entregado; no se cobra otra vez', en);
    // La reseña: contra el final de su franja, en su día (no el día en que lo encargó).
    await q(`update operations set sent_at = now() - interval '9 days' where number = $1`, [a.numero]); const pe = await RES.paraEscribir(B, U, a.numero).catch((e) => ({ e: e.message }));
    ok(pe?.hechos && Math.abs(pe.hechos.late + 100) <= 2, `la reseña mide contra su franja (${pe?.hechos?.late} min)`, pe?.hechos ?? pe);

    console.log('8 · El cobro pendiente');
    const listoHoy = async (u, n, cobro = null) => { const r = await pedir(u, dia(n), { dir: u === U2 ? AJENA : CASA, sinPropina: true }); if (!r.ok) throw new Error(r.msg.es); decir = cobro; await PED.cambiarPaso(B, r.numero, 'aceptar', DU); await alDia(r.numero, 40); const l = await PED.cambiarPaso(B, r.numero, 'listo', DU); if (!l.ok) throw new Error(l.msg.es); return r.numero; };
    const b = await listoHoy(U, 4, RED); let y = await estado(b);
    ok(y.pago === 'held' && y.stage === 'ready', 'listo, con el cobro pendiente', y);
    const o1 = await OF.ofrecer(B, b, DU, null), o2 = await REP.asignarRepartidor(B, b, R1.id, DU), o3 = await PED.cambiarPaso(B, b, 'encamino', DU), o4 = await PED.cambiarPaso(B, b, 'entregado', DU); await fuerza(b, R1);
    const o5 = await REP.pasoRepartidor(R1.u, b, 'recogi'); await db.query('select 1');
    const o6 = await lanza((c) => c.query(`update operations set stage = 'on_the_way' where number = $1`, [b]), 'encargo_cobro');
    ok([o1, o2, o3, o4, o5].every((o) => !o.ok && /El pago no está confirmado/.test(o.msg.es) && !/tarjeta/.test(o.msg.es)) && o6 === true, 'ni se ofrece, ni se asigna, ni sale, ni se entrega: por las dos puertas y en la base', [o1, o2, o3, o4, o5, o6]);
    const k1 = await db.connect(); await k1.query('begin'); await k1.query('set local session_replication_role = replica'); await k1.query(`update operations set stage = 'on_the_way' where number = $1`, [b]); await k1.query('commit'); k1.release();
    const cod = (await q1(`select cliente from delivery_codes where operation_id = $1::bigint`, [y.id])).cliente, o7 = await REP.pasoRepartidor(R1.u, b, 'entregado', undefined, { codigo: cod });
    ok(!o7.ok && /El pago no está confirmado: este encargo todavía no puede salir ni entregarse/.test(o7.msg.es) && (await estado(b)).status === 'confirmed', 'aunque ya fuera en camino, no lo entrega', o7);
    decir = null; const o8 = await REP.pasoRepartidor(R1.u, b, 'entregado', undefined, { codigo: cod }); y = await estado(b);
    ok(o8.ok && y.status === 'done' && y.pago === 'captured', 'el repartidor lo intenta cobrar otra vez y, cobrado, sí', [o8, y]);
    const sl = await pedir(U, dia(4), { sinPropina: true }); await PED.cambiarPaso(B, sl.numero, 'aceptar', DU); await alDia(sl.numero, 40);
    const s1 = await PED.cambiarPaso(B, sl.numero, 'encamino', DU), s2 = await PED.cambiarPaso(B, sl.numero, 'entregado', DU);
    ok(!s1.ok && !s2.ok && /Listo/.test(s1.msg.es) && /Listo/.test(s2.msg.es) && await lanza((c) => c.query(`update operations set stage = 'on_the_way' where number = $1`, [sl.numero]), 'encargo_listo') === true, 'sin «Listo» no sale ni se entrega', [s1, s2]);

    console.log('Lo que cambia después de aceptar');
    await PED.cambiarPaso(B, sl.numero, 'listo', DU); await REP.asignarRepartidor(B, sl.numero, R1.id, DU); await REP.quitarRepartidor(B, R1.id, 'prueba'); await q(`update delivery_settings set delivery = false where business_id = $1`, [B]);
    y = await estado(sl.numero); const r2 = await REP.asignarRepartidor(B, sl.numero, R2.id, DU);
    ok(y.drv === null && y.status === 'confirmed' && r2.ok, 'se quita al repartidor y se apaga la entrega: el encargo sigue y se asigna a otro', [y, r2]);
    ok(!(await pedir(U, dia(5))).ok, '… y uno nuevo ya no entra'); await q(`update delivery_settings set delivery = true where business_id = $1`, [B]);
    await REP.pasoRepartidor(R2.u, sl.numero, 'recogi'); const nr = await REP.problemaRepartidor(R2.u, sl.numero, 'noresponde', ''), mos = await PED.cambiarPaso(B, sl.numero, 'entregado', DU); y = await estado(sl.numero);
    ok(nr.ok && mos.ok && y.status === 'done' && y.ref === 0 && y.envio === 400 && (await q1(`select kind from delivery_proofs where operation_id = $1::bigint`, [y.id])).kind === 'negocio', 'nadie abre: se anota y el negocio lo entrega en su local, con su prueba y sin mover montos', [nr, mos, y]);

    console.log('La franja pasa sin salir');
    const t = await listoHoy(U, 5); await alDia(t, -30); await CICLO.barrerEncargos(); const antes = (await avisos(t, 'biz_enc_tarde')).length, ay0 = await AYU.ayudaDePedido(U, t);
    await alDia(t, -61); await Promise.all([CICLO.barrerEncargos(), CICLO.barrerEncargos()]); await CICLO.barrerEncargos(); const ta = await avisos(t, 'biz_enc_tarde');
    ok(antes === 0 && ta.length === 1 && !/[{}]/.test(ta[0].body), `dentro de su franja no; después, el negocio lo sabe una vez: «${ta[0]?.body}»`, ta);
    ag = await PANEL.agendaEncargos(B); e0 = ag.dias.flatMap((d) => d.encargos).find((e) => e.numero === t);
    ok(e0.noSalio && e0.puedeSalir && (await PEDIR.pedidoDe(U, t, 'es')).encargo.noSalio, 'la agenda y su pedido lo dicen, y todavía puede salir', e0);
    const ay = await AYU.ayudaDePedido(U, t), h1 = await AYU.pedirAyuda(U, t, { reason: 'frio', items: [{ n: 'Pastel', q: 1 }], wants: 'devolver' }), h2 = await AYU.pedirAyuda(U, t, { reason: 'nollego', wants: 'reponer' }), h3 = await AYU.pedirAyuda(U2, t, { reason: 'nollego', wants: 'devolver' });
    ok(!ay0.puede && ay.puede && ay.soloNoLlego && !ay.repone && !h1.ok && !h2.ok && !h3.ok, 'pasada la franja se abre «No me llegó» y nada más; sin reposición y solo la suya', [ay0, ay, h1, h2, h3]);
    const h4 = await AYU.pedirAyuda(U, t, { reason: 'nollego', wants: 'devolver' }), rp = await AYU.reponerPedido(B, t, 'Te lo mando hoy mismo', DU), n0 = await cuantos();
    ok(h4.ok && !rp.ok && /devuelve/.test(rp.msg.es) && (await AYU.ayudaPanel(B, t)).encargo === true && (await cuantos()) === n0, 'la pide; el negocio no lo repone con un pedido para hoy', [h4, rp]);
    ok((await PED.cambiarPaso(B, t, 'encamino', DU)).ok, 'aun tarde, el negocio lo puede mandar');
    await PED.cambiarPaso(B, t, 'entregado', DU);

    console.log('La foto de lo que llegó mal');
    {
    const entregado = async (u) => { const n = await listoHoy(u, 5); for (const p of ['encamino', 'entregado']) { const r = await PED.cambiarPaso(B, n, p, DU); if (!r.ok) throw new Error(r.msg.es); } return n; };
    subida = async (u, x = {}) => { const id = crypto.randomUUID(), priv = x.priv ?? true;
      await q(`insert into media (id, owner_kind, owner_id, url, w, h, uploaded_by, status, private, rev_sin_c2) values ($1::uuid, 'user', $2::text, $3, 10, 10, $2::text::uuid, $4, $5, $5)`, [id, u, priv ? FP.urlPrivada(id) : `/medios/n/${id}.jpg`, x.st ?? 'visible', priv]); return id; };
    mal = (u, n, foto, reason = 'danado') => AYU.pedirAyuda(u, n, { reason, items: [{ n: 'Pastel', q: 1 }], wants: 'devolver', body: SECRETO, foto }); const nAyudas = async () => (await q1(`select count(*)::int as n from help_requests where business_id = $1`, [B])).n;
    const g1 = await entregado(U), g2 = await entregado(U), F1 = await subida(U), hA = await nAyudas();
    const malas = [await mal(U, g1, await subida(U2)), await mal(U, g1, await subida(U, { priv: false })), await mal(U, g1, await subida(U, { st: 'review' })), await mal(U, g1, 'no-es-una-foto'), await mal(U, g1, F1, 'frio'), await mal(U2, g1, await subida(U2))];
    ok(malas.every((x) => !x.ok && x.msg.en) && (await nAyudas()) === hA, 'ajena, pública, en revisión, sin forma, en otro motivo o en el pedido de otra persona: no, y no queda una ayuda a medias', malas);
    const dos = await Promise.all([mal(U, g1, F1), mal(U, g2, F1)]), gan = dos[0].ok ? g1 : g2, per = dos[0].ok ? g2 : g1;
    ok(dos.filter((x) => x.ok).length === 1 && !(await mal(U, per, F1)).ok, 'la misma foto en dos ayudas a la vez: una sola', dos);
    ok((await AYU.ayudaDePedido(U, gan)).conFoto && (await AYU.ayudaDePedido(U, gan)).a.foto === FP.urlPrivada(F1) && (await AYU.ayudaPanel(B, gan)).foto === FP.urlPrivada(F1) && (await mal(U, per, null)).ok && (await AYU.ayudaPanel(B, per)).foto === null, 'la ven quien la pidió y el negocio; sin foto también se pide');
    const EQ = await persona('Equipo'), SIN = await persona('Sin permiso'), CON = await persona('Con permiso'), OTRO = await persona('Otro negocio');
    for (const [u, pa] of [[SIN, '{cat}'], [CON, '{ord}']]) await q(`insert into business_members (business_id, user_id, kind, status, display_name, panel_access) values ($1, $2, 'staff', 'active', 'Equipo', $3)`, [B, u, pa]);
    await q(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-FOOD', 'Otro', 'active')`, [`${B}-o`]); await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Otro')`, [`${B}-o`, OTRO]);
    const ve = async (u, eq) => { const p = await FP.permisoFotoPrivada(db, F1, { userId: u, equipo: eq ? async () => ({ id: u, colas: ['sop'], ciudades: ['hzl'], vidrio: async () => false, ...eq }) : undefined }); return p.ok ? p.por : null; };
    ok(await ve(U) === 'subio' && await ve(DU) === 'negocio' && await ve(CON) === 'negocio', 'quien la subió, el dueño y quien lleva «Pedidos» la abren');
    ok(!(await ve(SIN)) && !(await ve(OTRO)) && !(await ve(U2)) && !(await ve(null)) && !(await ve(R1.u)) && !(await ve(R2.u)), 'sin ese permiso, otro negocio, otra persona, sin sesión y el repartidor: no');
    ok(!(await ve(EQ, {})), 'el equipo, sin el caso en Colas: no');
    await AYU.responderAyuda(B, gan, 'Lo revisamos', DU); await AYU.pedirRevisionAyuda(U, gan); const pe = await FP.permisoFotoPrivada(db, F1, { userId: EQ, equipo: async () => ({ id: EQ, colas: ['sop'], ciudades: ['hzl'], vidrio: async () => false }) });
    ok(pe.ok && pe.por === 'equipo' && pe.caso.cola === 'sop' && !(await ve(EQ, { colas: ['renta'] })) && !(await ve(EQ, { ciudades: ['zzz'] })), 'con el caso abierto, quien ve esa cola y esa ciudad (y la ruta deja constancia)', pe);
    const H = (await q1(`select h.id::text as id from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [gan])).id, cierra = (d) => q(`update help_requests set status = 'resolved', resolved_at = now() - make_interval(days => $2::int) where id = $1::bigint`, [H, d]);
    await q(`update queue_items set status = 'decided' where subject_kind = 'help_request' and subject_id = $1`, [H]);
    await cierra(29); const d29 = [await ve(DU), !!(await AYU.ayudaPanel(B, gan)).foto]; await cierra(31); const d31 = [await ve(DU), await ve(CON), (await AYU.ayudaPanel(B, gan)).foto];
    ok(d29[0] === 'negocio' && d29[1] && !d31[0] && !d31[1] && d31[2] === null && await ve(U) === 'subio' && !(await ve(EQ, {})), '30 días después de resolverse el negocio deja de verla; el equipo, al cerrar el caso; quien la subió, sigue', [d29, d31]);
    const nor = await pedir(U, null, { item: CAFE, sinPropina: true }); await PED.cambiarPaso(B, nor.numero, 'aceptar', DU); await REP.asignarRepartidor(B, nor.numero, R2.id, DU); for (const p of ['recogi', 'entregado']) await REP.pasoRepartidor(R2.u, nor.numero, p);
    const pn = { reason: 'danado', items: [{ n: 'Cafe', q: 1 }], wants: 'avisar' }, n1 = await AYU.pedirAyuda(U, nor.numero, { ...pn, foto: await subida(U) }), n2 = await AYU.pedirAyuda(U, nor.numero, pn);
    ok(!n1.ok && n2.ok && !(await AYU.ayudaDePedido(U, nor.numero)).conFoto, 'un pedido de hoy: sin foto, como siempre', [n1, n2]);
    const W = await persona('Purga'), WC = await casa(W, PTO), wp = await pedir(W, dia(5), { dir: WC, sinPropina: true }); await PED.cambiarPaso(B, wp.numero, 'aceptar', DU); await alDia(wp.numero, 10); for (const p of ['listo', 'encamino', 'entregado']) await PED.cambiarPaso(B, wp.numero, p, DU);
    const F2 = await subida(W), wh = await mal(W, wp.numero, F2); await q(`update users set status = 'deleted', delete_at = now() - interval '1 minute' where id = $1::uuid`, [W]); const fuera = [], medios = { mediosListos: () => true, borrarObjeto: async (k) => { fuera.push(k); }, leerObjeto: async () => { throw new Error('almacenamiento 404: NoSuchKey'); }, existeObjeto: async () => false };
    const pw = await cargarApp('apps/web/lib/datos/purgar.ts', { ...S, 'apps/web/lib/medios.ts': medios }).purgarCuenta(W), mw = await q1(`select url, status, purged_at from media where id = $1::uuid`, [F2]), cola = await q(`select 1 from media_deletions where media_id = $1::uuid or url = $2`, [F2, FP.urlPrivada(F2)]);
    ok(wh.ok && pw.ok && mw.url === 'privado/borrada' && !!mw.purged_at && cola.length === 1 && fuera.includes(FP.llavePrivada(F2)) && !(await AYU.ayudaPanel(B, wp.numero)).foto && !(await FP.permisoFotoPrivada(db, F2, { userId: DU })).ok, 'con la cuenta borrada, la foto sale del almacén y nadie la abre', [wh, pw, mw, cola, fuera]);
    const viva = await pedir(U, dia(6), { sinPropina: true }); await PED.cambiarPaso(B, viva.numero, 'aceptar', DU); await q(`update businesses set status = 'suspended' where id = $1`, [B]); const ina = (await L('encargos-admin').encargosAdmin({ id: DU, cities: ['hzl'] })).negocioInactivo.filas.find((x) => x.numero === viva.numero); await q(`update businesses set status = 'active' where id = $1`, [B]);
    ok(ina?.modo === 'delivery' && ina.hora === '12:00', 'el Super Admin ve el modo y la franja de uno de un negocio inactivo', ina);
    }

    console.log('6 · Cancelar devuelve todo, una vez');
    const c1 = await pedir(U, dia(6)); await PED.cambiarPaso(B, c1.numero, 'aceptar', DU); await Promise.all([1, 2].map(() => PED.cancelarDelCliente(U, c1.numero, 'otra'))); y = await estado(c1.numero); det = await PED.pedidoNegocio(B, c1.numero);
    ok(y.status === 'cancelled' && y.ref === y.total && y.devs === 1 && y.envio === 400 && det.entrega.to === null && !!det.telCliente, 'quien encargó: envío y propina incluidos; el panel deja de ver la dirección', y);
    await q(`update operations set cancelled_at = now() - interval '60 days' where number = $1`, [c1.numero]); det = await PED.pedidoNegocio(B, c1.numero);
    ok(!!det && det.telCliente === null && det.entrega.to === null, 'pasadas las horas de la regla (S-74), tampoco ve el teléfono de quien canceló', !!det?.telCliente);
    const c2 = await listoHoy(U, 6), as2 = await REP.asignarRepartidor(B, c2, R2.id, DU); await Promise.all([1, 2].map(() => CXN.cancelarAceptadoNegocio({ negocio: B, numero: c2, userId: DU, motivo: 'agotado', texto: '', puedeDrive: true }))); y = await estado(c2);
    ok(as2.ok && y.status === 'cancelled' && y.ref === y.total && y.devs === 1 && (await avisos(c2, 'drv_ord_cx')).length === 1 && (await avisos(c2, 'enc_cx_neg')).length === 1, 'el negocio no puede entregar: lo mismo, y el repartidor se entera', [as2, y]);

    console.log('12 · Salió y no se pudo entregar');
    { const salio = async (n, propina = true) => { const r = await pedir(U, dia(n), { sinPropina: !propina }); if (!r.ok) throw new Error(r.msg.es); await PED.cambiarPaso(B, r.numero, 'aceptar', DU); await alDia(r.numero, 40); await PED.cambiarPaso(B, r.numero, 'listo', DU); const s = await REP.asignarRepartidor(B, r.numero, R2.id, DU), g = await REP.pasoRepartidor(R2.u, r.numero, 'recogi'); if (!s.ok || !g.ok) throw new Error(JSON.stringify([s, g])); return r.numero; };
    const cierra = (n, motivo, visto, neg = B) => NOENT.noEntregado({ negocio: neg, numero: n, userId: DU, motivo, visto }), ve = async (n) => (await PED.pedidoNegocio(B, n)).noEntrega;
    const viejo = (n) => q(`update operations set updated_at = now() - interval '10 minutes' where number = $1`, [n]);
    const n1 = await salio(5); let v0 = await ve(n1), a0 = await estado(n1); const FUERA = a0.envio + a0.propina;
    ok(v0.empezo === false && v0.negocio === a0.total && v0.nadie === a0.total - FUERA && a0.envio === 400 && a0.propina === 360, `el panel enseña cuánto vuelve: total ${a0.total}, nadie lo recibió ${v0.nadie}, no pudimos ${v0.negocio}`, v0);
    const pronto = await cierra(n1, 'enc_nadie', v0.nadie), raro = await cierra(n1, 'agotado', v0.nadie), ajeno = await cierra(n1, 'enc_nadie', v0.nadie, 'otro-negocio');
    ok([pronto, raro, ajeno].every((r) => !r.ok && r.msg.en) && /franja/.test(pronto.msg.es) && (await estado(n1)).status === 'confirmed', 'antes de su franja, con otro motivo o desde otro negocio: no', [pronto, raro, ajeno]);
    await alDia(n1, -5); await REP.problemaRepartidor(R2.u, n1, 'noresponde', ''); const mal1 = await cierra(n1, 'enc_nadie', a0.total);
    ok(!mal1.ok && mal1.cambio === v0.nadie && (await estado(n1)).devs === 0, 'con otro monto del que se calcula no se hace nada y se dice el nuevo', mal1);
    const gan0 = (await REP.misGanancias(R2.u))[0] ?? { entregas: 0, propinas: 0 }, dos = await Promise.all([cierra(n1, 'enc_nadie', v0.nadie), cierra(n1, 'enc_nadie', v0.nadie)]); y = await estado(n1);
    ok(dos.every((r) => r.ok) && dos.filter((r) => r.ya).length === 1 && y.status === 'cancelled' && y.ref === a0.total - FUERA && y.devs === 1 && y.pago === 'partially_refunded', `nadie lo recibió: vuelven ${y.ref} de ${y.total} (se quedan envío y propina), una vez con dos toques`, [dos, y]);
    const ev1 = (await q1(`select note from operation_events where operation_id = $1::bigint and kind = 'not_delivered'`, [y.id])).note, au = await q(`select after, actor_id from audit_entries where action = 'pedido.no_entregado' and target_id = $1`, [y.id]);
    ok(/Lo dice Duena; Repo avisó a las \d\d:\d\d que nadie contestaba/.test(ev1.es) && au.length === 1 && au[0].actor_id === DU && au[0].after.repartidor.rep === 'Repo' && au[0].after.devuelve === y.ref, `queda quién lo dice: «${ev1.es}»`, [ev1, au]);
    const w1 = await avisos(n1, 'enc_no_entregado'); ok(w1.length === 1 && w1[0].body.includes(`$${(y.ref / 100).toFixed(2)}`) && /envío y la propina no se devuelven/.test(w1[0].body) && /Ayuda con el pedido/.test(w1[0].body) && !/[{}]|\.\./.test(w1[0].body) && (await avisos(n1, 'drv_ord_cx')).length === 1, `el aviso: «${w1[0]?.body}»`, w1);
    await viejo(n1); await ENCS.barrerEncargosSinDevolver(); await CICLO.barrerEncargos(); const cx1 = await CXN.cancelarAceptadoNegocio({ negocio: B, numero: n1, userId: DU, motivo: 'agotado', texto: '', puedeDrive: true }), en1 = await PED.cambiarPaso(B, n1, 'entregado', DU), rp1 = await REP.pasoRepartidor(R2.u, n1, 'entregado', undefined, { codigo: '0000' }); y = await estado(n1);
    ok(!cx1.ok && !en1.ok && !rp1.ok && y.ref === a0.total - FUERA && y.devs === 1, 'ni el barrido, ni cancelar, ni «Entregado» después mueven más dinero', [cx1, en1, rp1, y]);
    const gan1 = (await REP.misGanancias(R2.u))[0]; const lib1 = (await L('repartidor-ganancias').misGananciasLibro(R2.u)).entregasFijo; ok(gan1.propinas === gan0.propinas + a0.propina && gan1.entregas === gan0.entregas && lib1.propinasHoy === gan1.propinas && lib1.hoy === gan1.entregas && (await REP.misEntregas(R2.u)).every((e) => e.numero !== n1), 'el repartidor queda libre y su propina, que se cobró, le cuenta', [gan0, gan1]);
    const pn1 = await PED.pedidoNegocio(B, n1), pu1 = await PEDIR.pedidoDe(U, n1, 'es'), tx1 = (await ATX.listaTx({ id: DU, cities: ['hzl'], puede: () => true }, ATX.leerFiltrosTx({ q: n1 })).catch((e) => ({ e: e.message })));
    ok(pn1.cxNeg.m === 'enc_nadie' && pn1.cxNeg.dinero === 'hecha' && pn1.cxNeg.monto === y.ref && pn1.entrega.to === null && pu1.noEntregado === 'enc_nadie' && pu1.cxNeg === 'Nadie lo recibió', 'el panel y su pedido dicen el motivo y lo que volvió', [pn1.cxNeg, pu1.cxNeg]);
    ok(JSON.stringify(tx1).includes('"noEnt":"enc_nadie"'), 'el Super Admin ve el motivo en Transacciones', JSON.stringify(tx1).slice(0, 300));
    const ay1 = await AYU.ayudaDePedido(U, n1), mm = await AYU.pedirAyuda(U, n1, { reason: 'frio', items: [{ n: 'Pastel', q: 1 }], wants: 'devolver' }), rr = await AYU.pedirAyuda(U, n1, { reason: 'nollego', wants: 'reponer' }), si = await AYU.pedirAyuda(U, n1, { reason: 'nollego', wants: 'devolver', body: 'Yo estaba en casa' });
    ok(ay1.puede && ay1.noEntregado && !ay1.soloNoLlego && !mm.ok && !rr.ok && si.ok, 'si no está de acuerdo, pide ayuda (sin reposición)', [ay1, mm, rr, si]);

    await AYU.responderAyuda(B, n1, 'Fuimos y nadie salió.', DU); await AYU.pedirRevisionAyuda(U, n1); const col = (await q1(`select k.id::text from queue_items k join help_requests h on h.id::text = k.subject_id join operations o on o.id = h.operation_id where k.subject_kind = 'help_request' and o.number = $1`, [n1])).id;
    const cop = await L('compa/contexto-copiloto').contextoCopiloto({ id: DU, role: 'admin', cities: [], colas: ['sop'], puede: () => true }, { cola: col }).catch((e) => ({ e: e.message }));
    ok(/NO se repone/.test(cop?.datos?.encargo_con_fecha), 'el borrador de El Compa en Colas sabe que un encargo no se repone', cop);

    const parcial = async (n, cents, manda = true) => { const pid = (await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1`, [n])).id, r = await D.tx((c) => COB.anotarDevolucionPago(c, { paymentId: pid, centavos: cents, por: 'business', actorId: DU, motivo: 'prueba', idem: `prd2b-${n}-${cents}` })); if (!r.ok) throw new Error(r.msg.es); if (manda) await COB.ejecutarDevolucionPago(r.id); return r.id; };
    const n2 = await salio(6); await alDia(n2, -5); await parcial(n2, 500); v0 = await ve(n2); a0 = await estado(n2); const b2 = await cierra(n2, 'enc_no_llevado', v0.negocio); y = await estado(n2);
    ok(v0.negocio === a0.total - 500 && v0.nadie === a0.total - 500 - FUERA && b2.ok && y.ref === y.total && y.devs === 2 && y.pago === 'refunded', `no pudimos llevarlo, con 500 ya devueltos: vuelven ${v0.negocio} más (todo)`, [v0, b2, y]);
    const w2 = (await avisos(n2, 'enc_no_entregado'))[0]; ok(/no pudo llevarlo/.test(w2.body) && !/no se devuelven/.test(w2.body) && (await REP.misGanancias(R2.u))[0].propinas === gan1.propinas, `su aviso, y la propina devuelta no cuenta: «${w2.body}»`);
    const n3 = await salio(6); await alDia(n3, -5); const pend = await parcial(n3, 300, false); v0 = await ve(n3); const b3 = await cierra(n3, 'enc_nadie', v0.nadie); y = await estado(n3);
    ok(!b3.ok && y.status === 'confirmed' && y.stage === 'on_the_way' && y.devs === 1, 'con otra devolución en camino no se cierra ni se devuelve', [b3, y]);
    await COB.ejecutarDevolucionPago(pend); const carrera = await Promise.all([cierra(n3, 'enc_nadie', v0.nadie), PED.cambiarPaso(B, n3, 'entregado', DU)]); y = await estado(n3);
    ok(carrera.filter((r) => r.ok).length === 1 && (carrera[0].ok ? y.status === 'cancelled' && y.ref === 300 + v0.nadie : y.status === 'done' && y.ref === 300), `«No se pudo entregar» y «Entregado» a la vez: gana uno (${y.status})`, [carrera, y]);
    const n4 = await salio(6); await alDia(n4, -5); v0 = await ve(n4); a0 = await estado(n4); const real = PAS.pasarela.devolver; PAS.pasarela.devolver = async () => ({ ok: false, codigo: 'charge_disputed' }); const b4 = await cierra(n4, 'enc_nadie', v0.nadie); PAS.pasarela.devolver = real; await viejo(n4); await ENCS.barrerEncargosSinDevolver(); y = await estado(n4);
    ok(b4.ok && b4.devolucion.e === 'fallida' && y.status === 'cancelled' && y.ref === 0 && (await PED.pedidoNegocio(B, n4)).cxNeg.dinero === 'fallida' && (await q1(`select count(*)::int as n from money_alerts where kind = 'refund_stuck' and business_id = $1`, [B])).n >= 1, 'si el banco dice que no, se dice, el equipo se entera y no se devuelve de más', [b4, y]);

    const n5 = await salio(6), cuenta5 = async () => [(await avisos(n5, 'biz_enc_camino')).length, (await q1(`select count(*)::int as n from money_alerts where kind = 'encargo_stuck' and subject_id = 'encargo:' || $1`, [(await estado(n5)).id])).n].join();
    await alDia(n5, -175); await CICLO.barrerEncargos(); const c0 = await cuenta5(); await alDia(n5, -181); await Promise.all([CICLO.barrerEncargos(), CICLO.barrerEncargos()]); await CICLO.barrerEncargos(); const c1b = await cuenta5(); await alDia(n5, -25 * 60 - 1); await CICLO.barrerEncargos(); await CICLO.barrerEncargos(); const c2b = await cuenta5(), w5 = await avisos(n5, 'biz_enc_camino');
    const quien5 = w5.map((x) => x.uid).sort().join(), les5 = (await q(`select user_id::text as u from business_members where business_id = $1 and status = 'active' and (kind = 'owner' or 'ord' = any (panel_access))`, [B])).map((x) => x.u).sort(); // E-3 · a la dueña y a quien lleva Pedidos, uno a cada quien; a quien solo lleva el catálogo, no
    ok(c0 === '0,0' && les5.length === 2 && c1b === '2,0' && c2b === '2,1' && quien5 === les5.join() && !/[{}]/.test(w5[0].body), `sigue en camino: a las 2 horas el negocio, una vez; a las 24, el equipo: «${w5[0]?.body}»`, [c0, c1b, c2b, quien5]);
    v0 = await ve(n5); await cierra(n5, 'enc_no_llevado', v0.negocio); await CICLO.barrerEncargos(); ok((await q1(`select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.subject_id = 'encargo:' || $1 order by n.id desc limit 1`, [(await estado(n5)).id]))?.action === 'resuelta_sola', 'al cerrarlo, la alerta se cierra sola');

    const p7 = await pedir(U, dia(8), { sinPropina: true }), s0 = (await PED.pedidoNegocio(B, p7.numero)).sinQuien; await q(`update delivery_settings set delivery = false where business_id = $1`, [B]); const s1b = (await PED.pedidoNegocio(B, p7.numero)).sinQuien; await q(`update delivery_settings set delivery = true where business_id = $1`, [B]);
    await q(`update delivery_drivers set status = 'removed', removed_at = now(), online = false where business_id = $1 and status = 'active'`, [B]); const s2b = (await PED.pedidoNegocio(B, p7.numero)).sinQuien; await q(`update delivery_drivers set status = 'active', removed_at = null, online = true where id = $1::bigint`, [R2.id]); const ac7 = await PED.cambiarPaso(B, p7.numero, 'aceptar', DU);
    ok(s0 === null && s1b === 'apagada' && s2b === 'sin_repartidor' && ac7.ok, 'antes de aceptar sin quien lo lleve, el panel lo advierte y no lo impide', [s0, s1b, s2b, ac7]);
    await q(`update delivery_settings set pickup = false where business_id = $1`, [B]); const fp = await PEDIR.fechasEncargo(B, lin, { modo: 'pickup' }), fn = await PEDIR.fechasEncargo('no-existe', lin, { modo: 'pickup' }); await q(`update delivery_settings set pickup = true where business_id = $1`, [B]);
    ok(!fp.ok && fp.sinRecoger === true && !fn.ok && !fn.sinRecoger, 'el servidor dice claro cuándo no hay recoger, y no lo confunde con otro fallo', [fp, fn]); }

    console.log('13 · La foto de la ayuda, a su plazo');
    { const sacadas = [], medios = { mediosListos: () => true, borrarObjeto: async (k) => { sacadas.push(k); }, leerObjeto: async () => { throw new Error('almacenamiento 404: NoSuchKey'); }, existeObjeto: async () => false }, AC = cargarApp('apps/web/lib/ayuda-cita.ts', { ...S, 'apps/web/lib/medios.ts': medios });
    const conFoto = async () => { const n = await listoHoy(U2, 9); for (const p of ['encamino', 'entregado']) await PED.cambiarPaso(B, n, p, DU); const id = await subida(U2), h = await mal(U2, n, id); if (!h.ok) throw new Error(h.msg.es); return { id, h: (await q1(`select h.id::text from help_requests h join operations o on o.id = h.operation_id where o.number = $1`, [n])).id, n }; };
    const cerrar = (h, d) => q(`update help_requests set status = 'resolved', resolution = 'Listo', resolved_at = now() - make_interval(days => $2::int) where id = $1::bigint`, [h, d]), queda = async (id) => (await q1(`select url, status, purged_at from media where id = $1::uuid`, [id]));
    const f1 = await conFoto(), f2 = await conFoto(), f3 = await conFoto(), dias = (await q1(`select cfg_int('sp_fotos_ayuda_dias') as n`)).n; await cerrar(f1.h, dias + 1); await cerrar(f2.h, dias - 1); await cerrar(f3.h, dias + 1);
    const linea = (await q1(`select l.id::text from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 limit 1`, [f3.n])).id, kr = await db.connect(); await kr.query('begin'); await kr.query('set local session_replication_role = replica'); await kr.query(`update operation_line_encargo set texto = null, media_id = $2::uuid where line_id = $1::bigint`, [linea, f3.id]); await kr.query('commit'); kr.release();
    await AC.purgarFotosAyuda(); const g1 = await queda(f1.id), g2 = await queda(f2.id), g3 = await queda(f3.id), base1 = FP.llavePrivada(f1.id);
    ok(g1.url === 'privado/borrada' && g1.status === 'removed' && !!g1.purged_at && sacadas[0] !== undefined && sacadas.includes(base1) && sacadas.some((k) => k.startsWith(`privado/o/${f1.id}.w`)), 'pasado el plazo, la foto y sus variantes salen del almacén', [g1, sacadas.slice(0, 6)]);
    ok(!g2.purged_at && !g3.purged_at && !sacadas.some((k) => k.includes(f2.id) || k.includes(f3.id)), 'antes del plazo, o si otra cosa la usa, no', [g2, g3]); }

    console.log('9 · La cuenta borrada');
    const V = await persona('Borrada'), VC = await casa(V, PTO), v = await pedir(V, dia(7), { dir: VC, sinPropina: true }); await PED.cambiarPaso(B, v.numero, 'aceptar', DU);
    await q(`update users set status = 'deleted', delete_at = now() - interval '1 minute' where id = $1::uuid`, [V]); const p1 = await PURGA.purgarCuenta(V), v1 = await estado(v.numero);
    ok(!p1.ok && p1.pendientes > 0 && v1.det.to.street === CALLE && !!v1.det.drop, 'con el encargo vivo, la dirección se queda y la purga queda pendiente', [p1, v1.det]);
    await PED.cambiarPaso(B, v.numero, 'listo', DU); await alDia(v.numero, 10); await PED.cambiarPaso(B, v.numero, 'listo', DU); await PED.cambiarPaso(B, v.numero, 'encamino', DU); const ve = await PED.cambiarPaso(B, v.numero, 'entregado', DU), p2 = await PURGA.purgarCuenta(V), v2 = await estado(v.numero);
    ok(ve.ok && p2.ok && !v2.det.to?.street && !v2.det.drop, 'entregado: se vacía y la purga termina', [ve, p2, v2.det]);

    console.log('10 · La franja, el cierre y el cambio de hora');
    const HE = (h, a2, vi, ma) => COMUN.horasDeEntrega(h, a2, vi, ma).map(COMUN.horaTexto);
    ok(HE([['09:00', '18:00']], [], 15, 30).join() === '09:30,10:00,10:30,11:00,11:30,12:00,12:30,13:00,13:30,14:00,14:30,15:00,15:30,16:00,16:30', 'de abrir más el viaje a cerrar menos el margen, y la franja cabe entera');
    ok(HE([['18:00', '02:00']], [['18:00', '02:00']], 15, 30).join() === '00:00,00:30,18:30,19:00,19:30,20:00,20:30,21:00,21:30,22:00,22:30,23:00,23:30' && HE([['09:00', '10:00']], [], 15, 0).length === 0, 'un horario que pasa de medianoche; y uno en que no cabe');
    ok(COMUN.franjaTexto('23:30') === '11:30 PM–12:30 AM', 'la franja que cruza la medianoche se dice bien');
    const E = L('encargos'), c3 = await db.connect();
    try { // El 14 de marzo de 2027 no existen las 2:00: ni la franja que empieza ahí ni la que terminaría ahí.
      const enEl = { query: (t3, p) => c3.query(String(t3).replace(/\bnow\(\)|clock_timestamp\(\)/g, `timestamptz '2027-03-05 12:00Z'`), p) }, fx = await E.fechasPosibles(enEl, B, lin, { viaje: 15, margen: 30 }), mz = fx.dias.find((d) => d.fecha === '2027-03-14')?.horas ?? [];
      ok(mz.includes('00:30') && !mz.includes('01:00') && !mz.includes('02:00') && !mz.includes('02:30') && mz.includes('03:00'), 'el día del cambio de hora', mz.slice(0, 8));
      const pz = await E.plazos(c3, { negocio: B, tz: TZ, fecha: '2027-03-14', hora: '03:00', lead: 1, responderH: 24, viaje: 15 }); ok(new Date(pz.para) - new Date(pz.listo) === 15 * 60e3, 'el viaje se cuenta en minutos de verdad');
    } finally { c3.release(); }

    console.log('11 · Lo normal no cambia');
    const pk = await pedir(U, dia(8), { modo: 'pickup' }), pe2 = await estado(pk.numero); ok(pk.ok && pe2.envio === 0 && +pe2.ready_at === +pe2.scheduled_at && pe2.det.to === undefined, 'un encargo para recoger, igual', [pk, pe2]);
    const nm = await pedir(U, null, { item: CAFE, sinPropina: true }); let w = await estado(nm.numero); ok(nm.ok && w.pago === 'held' && w.det.drop === null && w.det.eta.d2 - w.det.eta.d1 === 15, 'un delivery de hoy: su hora de siempre', [nm, w?.det]);
    det = await PED.pedidoNegocio(B, nm.numero); ok(det.entrega.to === null && !det.telCliente && det.entrega.cerca?.zip === '18201', 'sin aceptar, el panel ve el código postal; la dirección, al aceptar (lib/lugar-pedido.ts)', det.entrega);
    await PED.cambiarPaso(B, nm.numero, 'aceptar', DU); const nl = await PED.cambiarPaso(B, nm.numero, 'listo', DU), nas = await REP.asignarRepartidor(B, nm.numero, R2.id, DU), nre = await REP.pasoRepartidor(R2.u, nm.numero, 'recogi'), ne = await REP.pasoRepartidor(R2.u, nm.numero, 'entregado');
    ok(!nl.ok && nas.ok && nre.ok && ne.ok && nre.aviso.tpl === 'ord_way' && (await estado(nm.numero)).status === 'done', '«Listo» sigue sin valer; se asigna en cocina, sale y se entrega sin prueba', [nl, nas, nre, ne]);

    const fuga = await q1(`select (select count(*)::int from notifications n join operations o on o.number = n.ref_id and o.business_id = $1 where n.title || n.body like $2) as a, (select count(*)::int from operation_events e join operations o on o.id = e.operation_id where o.business_id = $1 and e.note::text like $2) as e`, [B, `%${SECRETO}%`]);
    ok(fuga.a === 0 && fuga.e === 0, 'lo personalizado no salió en avisos ni eventos', fuga);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} prd2b-entrega: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
