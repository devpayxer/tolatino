// S-89 en mayoreo (plan docs/diseno/plan/s89-mayoreo.md) · Un pedido por caja aceptado que pasa su hora, y el armado que nadie recoge, con los archivos REALES (pedido-tarde, mayoreo-tarde,
// mayoreo, encargos, cobros…) contra la base y una pasarela de mentira, sin servidor. Comprueba el reloj, la otra hora, que solo cancela quien pidió, que vuelve todo UNA vez con la llave
// ccx-<pedido>, que las cajas vuelven al inventario una vez, los avisos con su página, la disputa y las carreras. Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/c6-tarde-mayoreo-base.cjs
const ENT = require('../lib/entorno.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ` → ${JSON.stringify(d)?.slice(0, 700)}`}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `tmay-${RUN}`, OTRO = `tmay2-${RUN}`;
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v = []) => db.query(s, v), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
// Los avisos: una vez por llave, como los de verdad.
const mandados = [], llaves = new Set();
let falla = null; // la plantilla que «no sale» en esta vuelta
const manda = (quien) => async (a, tpl, v, o = {}) => { if (tpl === falla) return false; const k = o.unaVez && `${o.unaVez}:${a}`; if (k && llaves.has(k)) return true; if (k) llaves.add(k); mandados.push({ quien, a, tpl, v, href: o.href }); return true; };
const avisos = { avisar: manda('persona'), avisarNegocio: manda('negocio'), avisarMuchos: async () => undefined };
const de = (num, tpl) => mandados.filter((x) => x.tpl === tpl && x.v.num === num);
let nPi = 0;
const P = completarPasarela({
  modo: () => 'simulador', cobros: [], devueltas: [], liberadas: [], cliente: async () => null,
  async retener() { return { ok: true, pi: `pi_tmay_${RUN}_${++nPi}`, estado: 'retenido', marca: 'visa', ultimos4: '4242', huella: null }; },
  async cobrar(pi, n, fee) { this.cobros.push({ pi, n, fee }); return { ok: true, cobrado: n }; },
  async liberar(pi) { const c = this.cobros.find((x) => x.pi === pi); if (c) return { ok: false, codigo: 'ya_cobrado', cobrado: c.n }; this.liberadas.push(pi); return { ok: true }; },
  async devolver(pi, n, llave) { if (!this.devueltas.some((x) => x.llave === llave)) this.devueltas.push({ pi, n, llave }); return { ok: true, id: `re_tmay_${llave}` }; },
}, D);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': { pasarela: P }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false }, 'apps/web/lib/admin.ts': { auditar: async () => undefined }, 'apps/web/lib/soporte.ts': { avisarCaso: async () => undefined },
  'apps/web/lib/correo/recibos.ts': { reciboPedido: async () => undefined, reciboEncargoApartado: async () => undefined } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const M = L('mayoreo'), C = L('mayoreo-comun'), T = L('pedido-tarde'), CX = L('pedido-cancelar'), ENC = L('encargos');
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name, home_city_id) values ($1, $2, 'Tmay', 'hzl') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const est = (n) => q1(`select o.id::text, o.status, o.stage, o.cancelled_by as por, o.cancel_reason as motivo, p.status as pago, p.amount_cents as cobro, p.refunded_cents as ref, (select count(*)::int from refunds r where r.payment_id = p.id) as devs,
    (select string_agg(r.idem_key, ',') from refunds r where r.payment_id = p.id) as llave, (select count(*)::int from audit_entries a where a.target_kind = 'operation' and a.target_id = o.id::text and a.action in ('pedido.cancelar_tarde', 'pedido.no_recogido')) as aud
  from operations o left join payments p on p.operation_id = o.id and p.kind = 'full' where o.number = $1`, [n]);
const mueve = async (n, f) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await f(c, (await c.query('select id from operations where number = $1', [n])).rows[0].id); await c.query('commit'); } finally { c.release(); } };
// El pedido era para hace `min` minutos (y ya no se puede cancelar por el plazo de siempre).
const era = (n, min) => mueve(n, async (c, id) => { await c.query(`update operations set scheduled_at = now() - make_interval(mins => $2::int) where id = $1`, [id, min]);
  await c.query(`update operation_encargos set fecha = (now() at time zone 'America/New_York')::date, prep_from = now() - interval '2 days', cancel_until = now() - interval '2 days' where operation_id = $1`, [id]); });
const demora = (n, set, v) => mueve(n, (c, id) => c.query(`update operation_delays set ${set} where operation_id = $1`, [id, ...v]));
const avisado = (n, min) => demora(n, 'warned_at = now() - make_interval(mins => $2::int)', [min]);
const listoHace = (n, min) => mueve(n, (c, id) => c.query(`update operation_events set at = now() - make_interval(mins => $2::int) where operation_id = $1 and kind = 'ready'`, [id, min]));
// Se le recordó hace una hora y lo que se le dijo ya pasó.
const vence = (n) => mueve(n, async (c, id) => { await c.query(`insert into notif_once (key, at) values ('ord_sin_recoger:' || $1::text, now() - interval '60 minutes') on conflict (key) do update set at = excluded.at`, [id]); await c.query(`update operation_delays set hold_until = now() - interval '1 minute' where operation_id = $1`, [id]); });

// COM-26 · Como el panel: se manda la hora que decía el botón.
const propon = async (b, n, u, min) => T.proponerHora(b, n, u, min, (await T.tardeDelPanel(b, n))?.propone?.find((o) => o.min === min)?.at ?? null);
(async () => {
  try {
    const PTO = 'POINT(-75.9746 40.9584)';
    for (const b of [B, OTRO]) {
      await q(`insert into businesses (id, city_id, category_id, subcategory_ids, name, status, modules_on, geo, geo_publico, address) values ($1, 'hzl', 'NEG-MERC', array['NEG-MERC-17'], $2, 'active', '{pedidos}', st_geogfromtext($3), st_geogfromtext($3), '1 W Broad St, Hazleton, PA 18201')`, [b, `Mayorista ${RUN}`, PTO]);
      await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [b, `acct_sim_${b}`]);
      await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card, zone_mi, fee_cents, min_order_cents) values ($1, true, true, true, 10, 1500, 12000)`, [b]);
      await q(`insert into retail_settings (business_id, slot_cap) values ($1, 6) on conflict (business_id) do update set slot_cap = 6`, [b]);
      for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [b, d]);
    }
    const DUENA = await persona('Duena'), AJENA = await persona('Ajena');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DUENA]);
    const COLA = (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status) values ($1, 'shop', '{"es":"Cola","en":"Cola"}', 1800, 'unid', 'u', 'qty', 500, true, 'live') returning id::text`, [B])).id;
    await q(`insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values ($1::bigint, $2, 'hzl', true, 'caja', 24, '{"es":"latas","en":"cans"}', 1, '[]'::jsonb)`, [COLA, B]);
    await q(`insert into mayoreo_settings (business_id, city_id, enabled, min_cents, local_tarjeta) values ($1, 'hzl', true, 9000, true)`, [B]);
    const quedan = async () => (await q1(`select stock_left::int as n from items where id = $1::bigint`, [COLA])).n;
    let U = null, nH = 0, nU = 0;
    // Un pedido de 10 cajas aceptado (y pagado, si es con tarjeta). Una persona nueva cada tres, por el tope de pedidos vivos.
    const pide = async (o = {}) => {
      if (nU++ % 3 === 0) { U = await persona('Compra'); }
      const cat = await M.catalogoMayoreo(B, U), dia = cat.dias.at(-1), H = dia.recoger.filter((h) => h >= '08:00' && h <= '20:00'), k = cat.cargos, tarj = !o.local, envio = o.envio ? 1500 : 0;
      const s = C.sumar([{ q: 10, unit: 1800, tax: cat.productos.find((p) => p.id === COLA).tax }]), serv = tarj ? Math.min(k.max, Math.max(k.min, Math.floor((s.sub * k.bp + 5000) / 10000))) : 0;
      const dir = o.envio ? (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state, is_default, geo, geo_quality) values ($1::uuid, 'casa', '22 N Church St', '18201', 'hzl', 'PA', false, st_geogfromtext($2), 'numero') returning id::text`, [U, PTO])).id : null;
      const hora = o.envio ? (dia.entregar ?? H)[nH++ % (dia.entregar ?? H).length] : H[nH++ % H.length];
      const r = await M.crearPedidoMayoreo(U, { negocio: B, clave: crypto.randomUUID(), lineas: [{ item: COLA, q: 10, visto: 1800 }], modo: o.envio ? 'delivery' : 'pickup', fecha: dia.fecha, hora, pago: tarj ? { tipo: 'tarjeta', pm: 'pm_tmay_visa' } : { tipo: 'local', forma: 'efectivo' },
        direccion: dir, regla: k.regla, total: s.sub + s.tax + serv + (tarj && s.sub < k.bajo ? k.pequeno : 0) + envio }, 'pruebas');
      if (!r.ok) throw new Error(`no se pidió: ${JSON.stringify(r)}`);
      if (o.sinContestar) return r.numero;
      const a = await M.pasoMayoreo(B, r.numero, 'aceptar', DUENA, undefined, true); if (!a.ok) throw new Error(`no se aceptó: ${JSON.stringify(a)}`);
      return r.numero;
    };
    const barre = () => T.barrerPedidosTarde();

    console.log('1 · Pasó su hora sin estar armado');
    let q0 = await quedan(), n = await pide(), x = await est(n);
    ok(x.pago === 'captured' && x.cobro > 0 && (await quedan()) === q0 - 10, 'aceptado: cobrado y con sus 10 cajas apartadas', x);
    ok(!(await CX.cancelarTardeCliente(U, n)).ok && (await T.tardeDelCliente(U, n)) === null, 'antes de su hora no hay nada que cancelar por tarde');
    await era(n, 1); await barre();
    ok(de(n, 'biz_tarde').length === 1 && de(n, 'biz_tarde')[0].href === `/panel/${B}/hoy?det=merc:${n}` && de(n, 'ord_tardando').length === 0, 'a su hora: al mayorista, a su pedido; al cliente todavía no', mandados.slice(-3));
    ok(!(await CX.cancelarTardeCliente(U, n)).ok, 'recién pasada, el cliente no cancela todavía');
    const lista = (await M.mayoreoPanel(B, false)).find((z) => z.numero === n); ok(lista.tarde === true, 'en Hoy sale «Va tarde»', lista);
    await era(n, 31); await barre(); let t = await T.tardeDelCliente(U, n);
    ok(t?.puede && de(n, 'ord_tardando').length === 1 && de(n, 'ord_tardando')[0].href === `/mercado/${n}`, 'a los 30 minutos el cliente lo sabe y ya puede cancelar', t);

    console.log('2 · Otra hora');
    const p = await T.tardeDelPanel(B, n); ok(p.propone.length > 0 && !(await propon(B, n, DUENA, 7)).ok && !(await propon(OTRO, n, DUENA, p.propone[0].min)).ok, 'solo una hora de la lista, y solo su mayorista', p);
    ok((await propon(B, n, DUENA, p.propone[0].min)).ok && de(n, 'ord_otra_hora')[0]?.href === `/mercado/${n}`, 'la propone y el cliente la ve');
    t = await T.tardeDelCliente(U, n); ok(!(await T.aceptarHora(AJENA, n, t.visto)).ok && !(await T.aceptarHora(U, n, '2020-01-01 00:00')).ok && (await T.aceptarHora(U, n, t.visto)).ok && de(n, 'biz_otra_hora_ok').length === 1, 'la acepta quien pidió, y la que vio');
    ok(!(await CX.cancelarTardeCliente(U, n)).ok, 'con la hora aceptada, no se cancela mientras no pase');
    await demora(n, "new_at = now() - interval '31 minutes', proposed_at = now() - interval '91 minutes'", []); ok((await T.tardeDelCliente(U, n)).puede, 'si también pasa, otra vez puede');

    console.log('3 · El cliente lo cancela: vuelve todo, una vez');
    ok(!(await CX.cancelarTardeCliente(AJENA, n)).ok && (await est(n)).status === 'confirmed', 'otra persona no');
    const dos = await Promise.all([CX.cancelarTardeCliente(U, n), CX.cancelarTardeCliente(U, n)]); x = await est(n);
    ok(dos.every((r) => r.ok) && x.status === 'cancelled' && x.por === 'user' && x.motivo === 'sin_listo' && x.ref === x.cobro && x.devs === 1 && x.llave.startsWith(`ccx-${x.id}-p`) && x.aud === 1, 'dos toques a la vez: una devolución completa con la llave de los encargos y una línea en la auditoría', [dos, x]);
    ok(P.devueltas.filter((z) => z.llave.includes(`ccx-${x.id}`) || z.n === x.cobro).length === 1 && (await quedan()) === q0, 'las 10 cajas vuelven una vez', await quedan());
    ok(de(n, 'ord_cx_tarde').length === 1 && de(n, 'biz_cx_tarde').length === 1 && de(n, 'biz_cx_tarde')[0].href.includes('det=merc:'), 'un aviso a cada quien, a su página');
    const ct = await T.cierreTarde({ usuario: U }, n), cn = await T.cierreTarde({ negocio: B }, n); ok(ct?.cliente.por === 'user' && /\$/.test(ct.cliente.dinero.es) && !!cn && (await T.cierreTarde({ usuario: AJENA }, n)) === null, 'la página dice qué pasó y cuánto vuelve', ct);
    await ENC.barrerEncargosSinDevolver(); await barre(); ok((await est(n)).devs === 1 && (await quedan()) === q0, 'los barridos no devuelven otra vez');

    console.log('4 · Nadie contestó: se cancela solo');
    n = await pide(); await era(n, 24 * 60 + 5); await barre(); ok((await est(n)).status === 'confirmed' && de(n, 'biz_tarde').length === 1, 'sin haber avisado antes, primero avisa');
    await avisado(n, 24 * 60); await barre(); x = await est(n); ok(x.status === 'cancelled' && x.por === 'system' && x.ref === x.cobro && x.devs === 1 && (await quedan()) === q0, 'a las 24 horas: todo de vuelta y las cajas también', x);
    n = await pide({ envio: true }); await era(n, 60 + 120 + 31); await M.pasoMayoreo(B, n, 'listo', DUENA); const c1 = await CX.cancelarTardeCliente(U, n); x = await est(n); ok(c1.ok && x.motivo === 'sin_salir' && x.ref === x.cobro, 'con entrega, armado y sin salir también cuenta', [c1, x]);
    n = await pide({ envio: true }); await era(n, 24 * 60 + 200); await M.pasoMayoreo(B, n, 'listo', DUENA); await M.pasoMayoreo(B, n, 'salio', DUENA); await avisado(n, 24 * 60).catch(() => 0); await barre(); ok((await est(n)).status === 'confirmed' && !(await CX.cancelarTardeCliente(U, n)).ok, 'ya en camino no es de este reloj');
    await M.pasoMayoreo(B, n, 'entregado', DUENA); q0 = await quedan();
    n = await pide({ local: true }); await era(n, 31); const c2 = await CX.cancelarTardeCliente(U, n); x = await est(n); ok(c2.ok && x.status === 'cancelled' && !x.devs && !/\$/.test(de(n, 'ord_cx_tarde')[0].v.dinero.es) && (await quedan()) === q0, 'el que se paga en el local: se cancela sin hablar de dinero', [c2, x, de(n, 'ord_cx_tarde')[0]?.v]);

    console.log('5 · Con una disputa no se cancela por aquí');
    n = await pide(); await era(n, 24 * 60 + 5); await barre(); await avisado(n, 24 * 60);
    const pid = (await q1(`select p.id::text from payments p join operations o on o.id = p.operation_id where o.number = $1`, [n])).id;
    const dp = (await q1(`insert into disputes (payment_id, stripe_dispute_id, status, amount_cents, reason) values ($1::bigint, $2, 'needs_response', 100, 'fraudulent') returning id::text`, [pid, `dp_tmay_${RUN}`])).id;
    ok(!(await CX.cancelarTardeCliente(U, n)).ok && !(await CX.cancelarTardeSolo(n)).ok && (await est(n)).status === 'confirmed', 'ni el cliente ni el reloj');
    await q(`update disputes set status = 'won' where id = $1::bigint`, [dp]); ok((await CX.cancelarTardeSolo(n)).ok && (await est(n)).devs === 1, 'ganada la disputa, sí'); q0 = await quedan();

    console.log('6 · Armado y nadie lo recoge');
    n = await pide(); await era(n, 61); await M.pasoMayoreo(B, n, 'listo', DUENA); await listoHace(n, 61); ok(!(await CX.cancelarTardeCliente(U, n)).ok, 'armado: ya no va tarde');
    falla = 'biz_sin_recoger'; await barre(); falla = null; const sinAviso = await T.sinRecogerDelPanel(B, n); ok(de(n, 'ord_sin_recoger').length === 0 && !sinAviso.puede, 'si el aviso al mayorista no sale, no corre el reloj: se reintenta', sinAviso);
    await barre(); const rb = de(n, 'biz_sin_recoger'); ok(rb.length === 1 && /todo/.test(rb[0].v.dinero.es) && rb[0].href.includes(`det=merc:${n}`), 'al mayorista también, por si ya se lo llevaron', rb);
    const r1 = de(n, 'ord_sin_recoger'); ok(r1.length === 1 && /se cancela y se te devuelve/.test(r1[0].v.que.es) && r1[0].href === `/mercado/${n}`, 'se le recuerda, con hasta cuándo y qué pasa después', r1);
    let sr = await T.sinRecogerDelPanel(B, n); ok(sr?.devuelve && !sr.puede && !!sr.hasta && !(await T.cerrarNoRecogido({ negocio: B, userId: DUENA }, n)).ok, 'antes de esa hora no se cierra', sr);
    ok((await T.guardarMas(B, n, DUENA)).ok && !(await T.guardarMas(OTRO, n, DUENA)).ok, 'el mayorista le da más tiempo');
    await vence(n); ok(!(await T.cerrarNoRecogido({ negocio: OTRO, userId: DUENA }, n)).ok, 'otro mayorista no lo cierra');
    const tres = await Promise.all([T.cerrarNoRecogido({ negocio: B, userId: DUENA }, n), T.cerrarNoRecogido({ negocio: B, userId: DUENA }, n)]); x = await est(n);
    ok(tres.every((r) => r.ok) && x.por === 'business' && x.motivo === 'no_recogido' && x.ref === x.cobro && x.devs === 1 && x.aud === 1 && (await quedan()) === q0 && de(n, 'ord_no_recogido').length === 1, 'dos toques a la vez: vuelve todo una vez, y las cajas', [tres, x, await quedan()]);
    // Cerrado sin recoger: quien lo pagó tiene 7 días para decir qué pasó (Ayuda con el pedido); después, ya no; otra persona, nunca.
    const AC = L('ayuda-cita'), ot = await persona('Ajeno'), av = await AC.ayudaDeCita(U, n), pideA = (u) => AC.pedirAyudaCita(u, n, { reason: 'otro', wants: 'avis', body: 'Fui a tiempo y estaba cerrado.' });
    ok(av?.puede && av.motivos.join() === 'otro' && (await AC.ayudaDeCita(ot, n)) === null && !(await pideA(ot)).ok, 'cerrado sin recoger: solo quien compró puede pedir ayuda', av);
    await mueve(n, (c, id) => c.query(`update operations set updated_at = now() - interval '8 days', cancelled_at = now() - interval '8 days' where id = $1`, [id])); ok(!(await AC.ayudaDeCita(U, n)).puede && !(await pideA(U)).ok, 'a los 8 días ya no');
    await mueve(n, (c, id) => c.query(`update operations set updated_at = now(), cancelled_at = now() where id = $1`, [id])); const pa = await pideA(U); ok(pa.ok && (await q1(`select count(*)::int as n from help_requests where operation_id = $1::bigint`, [x.id])).n === 1 && (await est(n)).devs === 1, 'dentro de los 7 días, sí; y no mueve dinero', pa);
    n = await pide(); await era(n, 61); await M.pasoMayoreo(B, n, 'listo', DUENA); await listoHace(n, 61); await barre(); await vence(n); await barre(); x = await est(n); ok(x.status === 'cancelled' && x.por === 'system' && x.motivo === 'no_recogido' && x.ref === x.cobro && de(n, 'biz_no_recogido').length === 1 && de(n, 'biz_cx_tarde').length === 0, 'el reloj lo cierra solo y se lo dice al mayorista', x);
    n = await pide(); await era(n, 61); await M.pasoMayoreo(B, n, 'listo', DUENA); await listoHace(n, 61); await barre(); await vence(n); falla = 'ord_no_recogido'; await T.cerrarNoRecogido({ negocio: B, userId: DUENA }, n); falla = null;
    await mueve(n, (c, id) => c.query(`update operations set cancelled_at = now() - interval '3 minutes' where id = $1`, [id])); await barre(); x = await est(n); ok(de(n, 'ord_no_recogido').length === 1 && x.devs === 1 && x.por === 'business' && de(n, 'biz_no_recogido').length === 0, 'lo cerró el mayorista y el aviso no salió: el barrido lo manda, sin devolver otra vez', [x, de(n, 'ord_no_recogido')]);
    n = await pide(); await era(n, 61); await M.pasoMayoreo(B, n, 'listo', DUENA); await listoHace(n, 61); await barre(); await vence(n);
    const car = await Promise.all([M.pasoMayoreo(B, n, 'entregado', DUENA), T.cerrarNoRecogido({ sistema: true }, n)]); x = await est(n); ok(car.filter((r) => r.ok).length === 1 && (x.status === 'done' ? x.devs === 0 : x.ref === x.cobro), '«Lo recogió» y el cierre a la vez: gana uno', [car, x]);

    console.log('7 · Tres sin recoger en 90 días: el mayorista lo sabe antes de aceptar');
    nU = 0; const dejado = async (dias) => { const z = await pide(); await mueve(z, (c, id) => c.query(`update operations set status = 'cancelled', cancel_reason = 'no_recogido', cancelled_by = 'system', cancelled_at = now() - make_interval(days => $2::int) where id = $1`, [id, dias])); return z; };
    await dejado(1); await dejado(2); const V = U; nU = 1; await dejado(91); nU = 1;
    ok(U === V && (await M.catalogoMayoreo(B, U)).sinRecoger === null, 'dos en 90 días y uno de antes: no se dice nada');
    n = await pide({ sinContestar: true }); ok((await M.vistaMayoreo(n, { negocio: B })).sinRecoger === null && (await M.pasoMayoreo(B, n, 'rechazar', DUENA)).ok, 'y el mayorista contesta como siempre'); nU = 1;
    await dejado(3); nU = 1; const cs = (await M.catalogoMayoreo(B, U)).sinRecoger; ok(cs?.veces === 3 && cs.dias === 90, 'con el tercero, quien compra lo lee antes de enviar', cs);
    n = await pide({ sinContestar: true }); const vm = await M.vistaMayoreo(n, { negocio: B }); ok(vm.sinRecoger?.veces === 3, 'y el mayorista lo lee en el pedido', vm.sinRecoger);
    const sinSaber = await M.pasoMayoreo(B, n, 'aceptar', DUENA), menos = await M.proponerMenos(B, n, [{ linea: vm.lineas[0].id, q: 6 }], DUENA);
    ok(!sinSaber.ok && /sin recoger 3/.test(sinSaber.msg.es) && !menos.ok && /sin recoger 3/.test(menos.msg.es) && (await est(n)).status === 'pending', 'sin decir que lo sabe, ni lo acepta ni le ofrece menos', [sinSaber, menos]);
    ok((await M.pasoMayoreo(B, n, 'aceptar', DUENA, undefined, true)).ok && (await est(n)).status === 'confirmed' && (await M.vistaMayoreo(n, { negocio: B })).sinRecoger === null, 'diciendo que lo sabe, sí');
    const W = await persona('Otra'); ok((await M.catalogoMayoreo(B, W)).sinRecoger === null && (await M.catalogoMayoreo(B, null)).sinRecoger === null, 'a otra persona no le toca');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    await q(`update businesses set status = 'suspended' where id = any($1)`, [[B, OTRO]]).catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} c6-tarde-mayoreo-base: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
