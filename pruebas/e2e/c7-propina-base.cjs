// C-7a (docs/diseno/plan/comida-parte-4.md, P1 a P5; 1501) · La propina al recoger y la de después, con los archivos REALES contra la base y el simulador, sin servidor.
// Datos propios; los interruptores vuelven a como estaban. Uso: node pruebas/e2e/c7-propina-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
const B = `c7prop-${crypto.randomBytes(4).toString('hex')}`;
const DBM = cargarApp('apps/web/lib/db.ts'), db = DBM.db(), q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const S = { 'apps/web/lib/db.ts': DBM }, L = (n) => cargarApp(`apps/web/lib/${n}.ts`, S);
const PEDIR = L('pedir'), PED = L('pedidos'), COB = L('cobros'), PD = L('propina-despues'), MARG = L('margenes'), MC = L('margenes-calculo'), GAN = L('repartidor-ganancias');
const FL = ['comida.propina_recoger', 'comida.propina_despues'], VISA = 'pm_sim_visa_4242';
const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Propina') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
const flag = (k, cities) => q(`update feature_flags set enabled = $2, scope = 'city', cities = $3::text[] where key = $1`, [k, !!cities, cities ?? []]);
const mueve = async (id, sql, v = []) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(sql, [id, ...v]); await c.query("commit"); } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); } };
const tips = (id) => q(`select id::text, status, amount_cents as n, fee_cents as fee, coalesce(service_cents, 0) as ser, refunded_cents as dev, stripe_payment_intent as pi from payments where operation_id = $1::bigint and kind = 'tip' order by payments.id`, [id]);
const avisos = (num, tpl) => q(`select body, user_id::text as uid from notifications where ref_id = $1 and tpl = $2`, [num, tpl]);
const rechaza = async (f) => { try { await f(); return null; } catch (e) { return e.hint ?? e.message; } };

(async () => {
  const antes = await q(`select key, enabled, scope, cities from feature_flags where key = any($1)`, [FL]);
  try {
    ok(antes.length === 2 && antes.every((x) => !x.enabled), 'los dos interruptores nacen apagados', antes);
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Cocina de propina', 'active', '{menu,pedidos}', st_geogfromtext('POINT(-75.9746 40.9584)'))`, [B]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]')`, [B, d]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card, pay_cash_pickup, ask_tip) values ($1, true, true, true, true) on conflict (business_id) do update set pay_card = true, pay_cash_pickup = true, ask_tip = true`, [B]);
    await q(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    const DU = await persona('Duena'), OTRA = await persona('Otra');
    await q(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const POLLO = (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_class, channels) values ($1, 'menu', $2::bigint, '{"es":"Pollo","en":"Chicken"}', 2000, 'comida_preparada', '{pick,dlv}') returning id::text`, [B, sec])).id;
    const TAX = Math.round(2000 * (await q1(`select tasa_articulo($1::bigint, 'hzl')::float as t`, [POLLO])).t / 100), RC = await MARG.reglaCargos(db, 'hzl');
    const manda = async (U, o = {}) => { const ef = !!o.efectivo, k = MC.cargosDe(RC, 2000, !ef), pr = o.ve ?? 0;
      return PEDIR.crearPedido(U, { negocio: B, lineas: [{ item: POLLO, ch: {}, q: 1 }], cuando: 'asap', clave: o.clave ?? crypto.randomUUID(), modo: 'pickup', pago: ef ? { tipo: 'efectivo' } : { tipo: 'tarjeta', pm: VISA }, regla: RC.regla,
        propina: o.propina, visto: { envio: 0, propina: pr, total: 2000 + TAX + pr + k.servicio + k.pequeno } }, 'pruebas'); };
    const op = (num) => q1(`select id::text, tip_cents as tip, total_cents as total, 0 as com, (select fee_cents from payments p where p.operation_id = o.id and p.kind = 'full') as fee, (select amount_cents from payments p where p.operation_id = o.id and p.kind = 'full') as cobro from operations o where number = $1`, [num]);

    console.log('Al recoger');
    let U = await persona('Recoge'), r = await manda(U, { propina: { k: 'p18' } }), base = r.ok && await op(r.numero);
    ok(r.ok && base.tip === 0, 'apagado: una propina que llega de una pantalla vieja no se cobra', r);
    await flag('comida.propina_recoger', ['abe']); let m = await PEDIR.menuPublico(B, 'es', U);
    ok(m.estado.propinaRecoger === false, 'encendido en otra ciudad: la pantalla no la ofrece');
    await flag('comida.propina_recoger', ['hzl']); m = await PEDIR.menuPublico(B, 'es', U);
    ok(m.estado.propinaRecoger === true, 'encendido en la suya: sí');
    r = await manda(await persona('Recoge'), { propina: { k: 'p18' }, ve: 360 }); let x = r.ok && await op(r.numero);
    ok(r.ok && x.tip === 360 && x.total === base.total + 360 && x.cobro === x.total, '18 % de $20.00: $3.60 más, retenido junto', { r, x });
    ok(x.fee === base.fee, 'la comisión es la misma con propina que sin ella', { x, base });
    r = await manda(await persona('Recoge'), { propina: { k: 'otro', texto: '5' }, ve: 500 }); ok(r.ok && (await op(r.numero)).tip === 500, '«otra»: $5.00', r);
    r = await manda(await persona('Recoge'), { propina: { k: 'otro', texto: '101' }, ve: 10100 }); ok(!r.ok && /^Propina/.test(r.msg.es), 'más de $100: se dice', r);
    r = await manda(await persona('Recoge'), { propina: { k: 'p18' }, ve: 0 }); ok(!r.ok && /precio cambió/.test(r.msg.es), 'si la pantalla no la enseñó, no se cobra', r);
    r = await manda(await persona('Recoge'), { propina: { k: 'p18' }, efectivo: true }); ok(r.ok && (await op(r.numero)).tip === 0, 'en efectivo no hay propina en la cuenta', r);
    await q(`update delivery_settings set ask_tip = false where business_id = $1`, [B]); ok((await PEDIR.menuPublico(B, 'es', U)).estado.propinaRecoger === false, 'el negocio que no pide propina no la ofrece'); await q(`update delivery_settings set ask_tip = true where business_id = $1`, [B]);

    console.log('Después');
    const hecho = async (o = {}) => { const u = await persona('Come'), z = await manda(u, o); if (!z.ok) throw new Error(z.msg.es);
      const a = await PED.cambiarPaso(B, z.numero, 'aceptar', DU); if (!a.ok) throw new Error(a.msg.es); const id = (await op(z.numero)).id; if (!o.efectivo) await COB.cobrarOperacion(id);
      if (!o.vivo) await mueve(id, `update operations set status = 'done', done_at = now() where id = $1::bigint`); return { u, num: z.numero, id }; };
    const deja = (p, o = {}) => PD.dejarPropina(o.u ?? p.u, { numero: p.num, propina: o.propina ?? { k: 'otro', texto: '3' }, pm: o.pm ?? VISA, clave: o.clave ?? crypto.randomUUID(), visto: o.visto ?? 300 });
    let p = await hecho(), v = await PD.propinaDespuesDe(p.u, p.num);
    ok(v && !v.puede, 'apagado: no se ofrece', v); r = await deja(p); ok(!r.ok && (await tips(p.id)).length === 0, 'apagado: tampoco se cobra', r);
    await flag('comida.propina_despues', ['hzl']); v = await PD.propinaDespuesDe(p.u, p.num);
    ok(v.puede && v.opciones.map((z) => z.centavos).join() === '100,200,500' && v.dejada === null, 'encendido: $1, $2 y $5 (NM)', v);
    ok((await PD.propinaDespuesDe(OTRA, p.num)) === null, 'otra persona no ve nada de ese pedido');
    r = await deja(p, { u: OTRA }); ok(!r.ok && (await tips(p.id)).length === 0, 'ni puede dejarla', r);
    r = await deja(p, { visto: 250 }); ok(!r.ok && /\$3\b/.test(r.msg.es), 'si la pantalla decía otro monto, se dice y no se cobra', r);
    for (const [t, vv] of [['0.50', 50], ['100.01', 10001], ['', 0]]) { r = await deja(p, { propina: { k: 'otro', texto: t }, visto: vv }); ok(!r.ok && !!r.msg.en, `«${t || 'nada'}» no vale: ${r.msg?.es}`, r); }
    for (const z of ['p15', 's300', 's-100', 's100.5']) { r = await deja(p, { propina: { k: z }, visto: 300 }); ok(!r.ok && (await tips(p.id)).length === 0, `un botón que no existe («${z}») no cobra`, r); }
    r = await deja(p, { pm: 'pm_sim_visa_0002' }); ok(!r.ok && (await tips(p.id)).length === 0, 'el banco la rechaza: no queda nada', r);
    const total0 = (await op(p.num)).total, cinco = await Promise.all([0, 1, 2, 3, 4].map(() => deja(p)));
    let t = await tips(p.id); ok(cinco.some((z) => z.ok) && t.filter((z) => z.status === 'captured').length === 1 && t.length === 1, 'cinco toques a la vez: una sola', { cinco, t });
    ok(t[0].n === 300 && t[0].fee === 0 && t[0].ser === 0, 'entera al negocio: sin comisión ni cargo', t);
    const sim = await q1(`select captured_cents as c, status from sim_intents where id = $1`, [t[0].pi]); ok(sim.c === 300 && sim.status === 'succeeded', 'la pasarela cobró justo eso', sim);
    ok((await q1(`select count(*)::int as n from sim_intents where status = 'requires_capture' and id = any(select stripe_payment_intent from payments where operation_id = $1::bigint)`, [p.id])).n === 0, 'y no quedó nada retenido');
    x = await op(p.num); ok(x.total === total0 && x.tip === 0, 'el total del pedido no cambia', x);
    let a = await avisos(p.num, 'biz_propina'); ok(a.length === 1 && a[0].uid === DU && /Come dejó \$3\b/.test(a[0].body), `el negocio se entera una vez: «${a[0]?.body}»`, a);
    r = await deja(p, { propina: { k: 's500' }, visto: 500 }); ok(!r.ok && /Ya dejaste \$3\b/.test(r.msg.es), 'una segunda: se dice que ya dejó', r);
    v = await PD.propinaDespuesDe(p.u, p.num); ok(!v.puede && v.dejada === 300, 'la pantalla enseña lo que dejó', v);

    const vivo = await hecho({ vivo: true }); ok(!(await deja(vivo)).ok, 'antes de recibirlo, no'); const ef = await hecho({ efectivo: true }); ok(!(await deja(ef)).ok, 'pagado en el local, no');
    const viejo = await hecho(); await mueve(viejo.id, `update operations set done_at = now() - interval '7 days 1 minute' where id = $1::bigint`); ok(!(await PD.propinaDespuesDe(viejo.u, viejo.num)).puede && !(await deja(viejo)).ok, 'pasados 7 días, no');

    console.log('La base no deja');
    const mete = (z, o = {}) => rechaza(async () => { const c = await db.connect(); try { await c.query('begin'); await c.query(`set local app.acceso = 'sistema:cobros'`).catch(() => undefined);
      await c.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, fee_cents, status) values ($1::bigint, $2::uuid, $3, 'hzl', 'tip', 9, 'card', $4, $5, $6, 'captured')`, [z.id, o.u ?? z.u, B, `pi_sim_${crypto.randomUUID()}`, o.n ?? 300, o.fee ?? 0]); } finally { await c.query('rollback'); c.release(); } });
    const libre = await hecho();
    ok((await mete(libre)) === null, 'una propina buena sí entra'); ok((await mete(libre, { u: OTRA })) === 'propina_ajena', 'de otra persona'); ok((await mete(libre, { fee: 30 })) === 'propina_forma', 'con comisión');
    ok((await mete(libre, { n: 99 })) === 'propina_monto' && (await mete(libre, { n: 10001 })) === 'propina_monto', 'menos de $1 o más de $100'); ok((await mete(viejo)) === 'propina_tarde', 'fuera de plazo'); ok((await mete(ef)) === 'propina_no_toca' && (await mete(vivo)) === 'propina_no_toca', 'sin cobro en la app o sin terminar');
    const ev = await q1(`select o.id::text, o.user_id::text as u from operations o where o.kind = 'private_event' and o.user_id is not null and not exists (select 1 from payments t where t.operation_id = o.id and t.kind = 'tip') order by o.id limit 1`);
    ok(ev && (await mete(ev)) === 'propina_ajena', 'de un evento que no es un catering con sus propias reglas', ev);
    ok(/payments_una_propina/.test(await mete(p)), 'dos vivas en el mismo pedido', await mete(p));

    console.log('Con repartidor');
    const REP = await persona('Reparte'), drv = (await q1(`insert into delivery_drivers (business_id, city_id, user_id, kind, status, display_name) values ($1, 'hzl', $2::uuid, 'fixed', 'active', 'Luis') returning id::text`, [B, REP])).id;
    const conR = await hecho(); await mueve(conR.id, `update operations set driver_id = $2::bigint, mode = 'delivery' where id = $1::bigint`, [drv]);
    v = await PD.propinaDespuesDe(conR.u, conR.num); ok(v.repartidor === 'Luis', 'la pantalla dice para quién es', v); r = await deja(conR); ok(r.ok, 'se deja', r);
    a = await avisos(conR.num, 'biz_propina'); ok(/Es de Luis, que lo llevó/.test(a[0]?.body ?? ''), `al negocio se le dice de quién es: «${a[0]?.body}»`, a); a = await avisos(conR.num, 'drv_propina'); ok(a.length === 1 && a[0].uid === REP, `y a quien lo llevó: «${a[0]?.body}»`, a);
    const g = await PD.propinasDelRepartidor(REP); ok(g.length === 1 && g[0].propinas === 300 && (await PD.propinasDelRepartidor(OTRA)).length === 0, 'sale en sus ganancias y en las de nadie más', g);

    console.log('Lo que quedó a medias y lo que vuelve');
    const med = await hecho(); r = await deja(med); t = await tips(med.id);
    await mueve(t[0].id, `update payments set status = 'held', captured_at = null, held_at = now() - interval '5 minutes' where id = $1::bigint`); await PD.barrerPropinas(); await PD.barrerPropinas(); t = await tips(med.id);
    ok(t.length === 1 && t[0].status === 'captured' && t[0].n === 300, 'el proceso murió antes de anotar el cobro: el barrido la cierra sin cobrar otra vez', t);
    const full = (await q1(`select id::text, amount_cents as n from payments where operation_id = $1::bigint and kind = 'full'`, [med.id])); await COB.devolverPago({ paymentId: full.id, centavos: 500, por: 'business', actorId: DU, motivo: 'prueba', idem: `t-${crypto.randomUUID()}` });
    await PD.barrerPropinas(); ok((await tips(med.id))[0].dev === 0, 'devuelto en parte: la propina se queda');
    await COB.devolverPago({ paymentId: full.id, centavos: full.n - 500, por: 'business', actorId: DU, motivo: 'prueba', idem: `t-${crypto.randomUUID()}` }); await PD.barrerPropinas(); await PD.barrerPropinas(); t = await tips(med.id);
    ok(t[0].dev === 300 && t[0].status === 'refunded' && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [t[0].id])).n === 1, 'devuelto entero: la propina vuelve, una vez', t); ok(!(await deja(med)).ok, 'y ya no se puede dejar otra');
    console.log('El equipo');
    const AC = L('admin-comida'), JEFE = await persona('Equipo'), eq = (o = {}) => ({ id: o.id ?? JEFE, cities: o.c ?? [], ciudadesRol: o.c ?? [], puede: (m, z) => o.no !== `${m}:${z}` });
    const con = await hecho(); await deja(con); let d = await AC.pedidoComida(eq(), con.num); ok(d?.despues?.cents === 300 && d.despues.devuelto === 0 && d.cartera === null && !d.otraPersona, 've la propina de después de un pedido', d);
    ok((await AC.pedidoComida(eq({ no: 'tx:ver' }), con.num)) === null && (await AC.pedidoComida(eq({ c: ['abe'] }), con.num)) === null, 'sin permiso de dinero, o de otra ciudad: nada');
    const dev = (s, o = {}) => AC.devolverPropinaEquipo(s, { numero: con.num, motivo: 'La dejó sin querer', clave: crypto.randomUUID(), ...o }), nada = async () => (await tips(con.id))[0].dev === 0;
    ok(!(await dev(eq({ no: 'tx:aprobar' }))).ok && !(await dev(eq({ c: ['abe'] }))).ok && !(await dev(eq({ id: con.u }))).ok && !(await dev(eq({ id: DU }))).ok && !(await dev(eq(), { motivo: '' })).ok && (await nada()), 'no la devuelve sin permiso, de otra ciudad, si es suya, si el negocio es suyo ni sin motivo');
    const k = crypto.randomUUID(), dos = await Promise.all([dev(eq(), { clave: k }), dev(eq(), { clave: k })]); t = await tips(con.id); const pf = await q1(`select refunded_cents as d from payments where operation_id = $1::bigint and kind = 'full'`, [con.id]);
    ok(dos.some((z) => z.ok) && t[0].dev === 300 && t[0].status === 'refunded' && pf.d === 0 && (await q1(`select count(*)::int as n from refunds where payment_id = $1::bigint`, [t[0].id])).n === 1, 'dos toques: vuelve entera una vez, y el pedido no se toca', { dos, t, pf });
    ok((await q1(`select pay_status as s, (select count(*)::int from audit_entries a where a.action = 'transacciones.devolver_propina' and a.target_id = o.id::text) as n from operations o where o.id = $1::bigint`, [con.id])).n === 1 && (await q1(`select pay_status as s from operations where id = $1::bigint`, [con.id])).s === 'captured', 'queda en la auditoría, y el pedido sigue pagado', await q1(`select pay_status from operations where id = $1::bigint`, [con.id]));
    const EV = L('stripe-eventos'), ex = await hecho(); await deja(ex); const pe = (await tips(ex.id))[0];
    { await EV.aplicar({ id: `evt_${crypto.randomUUID()}`, type: 'charge.refunded', data: { object: { payment_intent: pe.pi, amount_refunded: 300 } } }); ok((await tips(ex.id))[0].dev === 300 && (await q1(`select pay_status as s from operations where id = $1::bigint`, [ex.id])).s === 'captured', 'devuelta desde Stripe: el pedido sigue pagado', await tips(ex.id)); }
    ok(!(await dev(eq())).ok, 'otra vez: ya no hay nada que devolver');
    await q(`update delivery_settings set tramos = '[{"mi":2,"fee":199,"min":1000},{"mi":4,"fee":399,"min":1500}]', fee_cents = 300 where business_id = $1`, [B]); await q(`insert into cocina_topes (business_id, city_id, pedidos) values ($1, 'hzl', 4)`, [B]);
    let n = await AC.comida360(eq(), B); ok(n && n.pro && n.recoge && n.envio.tramos.length === 2 && n.tope.pedidos === 4 && n.diaEmpieza === 4 && n.mes.pedidos > 5 && n.mes.propinas.n >= 3 && n.flags['comida.propina_despues'] === true && n.flags['pagos.cash_app'] === false, 've lo que el negocio tiene puesto y su mes', n);
    ok((await AC.comida360(eq({ no: 'neg:ver' }), B)) === null && (await AC.comida360(eq({ c: ['abe'] }), B)) === null, 'sin permiso o de otra ciudad: nada');
    const quita = (s, que, m = 'Envío mal puesto') => AC.quitarAjusteComida(s, { negocio: B, que, motivo: m });
    ok(!(await quita(eq({ no: 'neg:retirar' }), 'tramos')).ok && !(await quita(eq({ id: DU }), 'tramos')).ok && !(await quita(eq({ c: ['abe'] }), 'tramos')).ok && !(await quita(eq(), 'tramos', '')).ok && !(await quita(eq(), 'zona')).ok, 'no quita un ajuste sin permiso, si es su negocio, de otra ciudad, sin motivo ni uno que no existe');
    ok((await quita(eq(), 'tramos')).ok && (await quita(eq(), 'tope')).ok, 'los quita'); n = await AC.comida360(eq(), B); ok(n.envio.tramos === null && n.envio.fee === 300 && n.tope === null, 'vuelve a su precio único y sin tope', n);
    a = await q(`select body, href from notifications where user_id = $1::uuid and tpl = 'biz_ajuste_equipo' order by notifications.id`, [DU]); ok(a.length === 2 && /Envío mal puesto/.test(a[0].body) && a[0].href === `/panel/${B}/entrega` && a[1].href === `/panel/${B}/vendes/pedidos` && !(await quita(eq(), 'tope')).ok, `el negocio se entera, y cada aviso abre donde se pone: «${a[0]?.body}»`, a);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    for (const f of antes) await q(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [f.key, f.enabled, f.scope, f.cities]).catch(() => undefined);
    await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} c7-propina-base: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
