// C-6, piezas 9 y 10 (docs/diseno/plan/comida-parte-4.md, reglas C1 y C2; 1500) · Cobrar combos, opciones en dos pasos, cantidad por opción y medias libras, con los archivos REALES
// contra la base, sin servidor. Apagado: los totales son los de siempre, al centavo. Encendido: el total que enseña la función del precio es el que se cobra; cada parte descuenta su
// inventario y vuelve una sola vez. Datos propios; el interruptor vuelve a como estaba. Uso: node pruebas/e2e/c6-cobro-base.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
const B = `c6cobro-${crypto.randomBytes(4).toString('hex')}`;
const D = cargarApp('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const S = { 'apps/web/lib/db.ts': D }, PEDIR = cargarApp('apps/web/lib/pedir.ts', S), PED = cargarApp('apps/web/lib/pedidos.ts', S), MARG = cargarApp('apps/web/lib/margenes.ts', S), MC = cargarApp('apps/web/lib/margenes-calculo.ts', S), LM = cargarApp('apps/web/lib/linea-menu.ts', S);
const FL = ['menu_completo', 'comida.cobro_completo'];

(async () => {
  const antes = (await db.query(`select key, enabled, scope, cities from feature_flags where key = any($1)`, [FL])).rows;
  const flag = (k, on, cities = null) => db.query(`update feature_flags set enabled = $2, scope = case when $3::text[] is null then 'all' else 'city' end, cities = coalesce($3::text[], '{}') where key = $1`, [k, on, cities]);
  try {
    ok(antes.length === 2 && antes.every((x) => !x.enabled), 'los dos interruptores nacen apagados', antes);
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on, geo) values ($1, 'hzl', 'NEG-FOOD', 'Cobro de combos', 'active', '{menu,pedidos,delivery}', st_setsrid(st_makepoint(-75.97, 40.96), 4326)::geography)`, [B]);
    const plan = (p) => db.query(`insert into business_stats_cache (business_id, plan) values ($1, $2) on conflict (business_id) do update set plan = $2`, [B, p]);
    await plan('pro');
    for (let d = 0; d < 7; d++) await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]')`, [B, d]);
    await db.query(`insert into delivery_settings (business_id, pickup, pay_cash_pickup) values ($1, true, true) on conflict (business_id) do update set pay_cash_pickup = true`, [B]);
    await db.query(`insert into menu_settings (business_id, last_min) values ($1, 0) on conflict (business_id) do update set last_min = 0`, [B]);
    const SEC = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const plato = async (n, cents, x = {}) => { const v = { business_id: B, module: 'menu', section_id: SEC, name: JSON.stringify({ es: n, en: `${n} EN` }), price_cents: cents, tax_class: 'comida_preparada', channels: '{pick,dlv}', stock_mode: 'none', ...x }, k = Object.keys(v);
      return (await q1(`insert into items (${k.join(', ')}) values (${k.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`, Object.values(v))).id; };
    const grupo = async (n, req, max, o) => (await q1(`insert into option_groups (business_id, name, required, max_pick, options) values ($1, jsonb_build_object('es', $2::text, 'en', $2::text), $3, $4, $5::jsonb) returning id::text`, [B, n, req, max, JSON.stringify(o.map((x) => ({ es: x[0], en: x[0], cents: x[1], on: true, ...x[2] })))])).id;
    const persona = async () => (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Pide', 'Combo') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1)])).id;
    const queda = async (id) => (await q1(`select stock_left as n from items where id = $1::bigint`, [id])).n;
    const RC = await MARG.reglaCargos(db, 'hzl');
    // Pide como la pantalla: el total que se ve sale del menú público con cuentaLinea; el servidor tiene que cobrar ese mismo.
    const mira = async (lineas) => { const m = await PEDIR.menuPublico(B, 'es', null); let sub = 0; const imp = [];
      for (const l of lineas) { const it = m.items[l.item]; const r = LM.cuentaLinea({ cents: it.cents, grp: it.grp, lb: it.lb }, m.grps, { ch: l.ch ?? {}, q: l.q ?? 1, lb: l.lb ?? null }); sub += r.total; imp.push(r.total * it.tax / 100); }
      const tax = Math.round(imp.reduce((a, x) => a + x, 0) + 1e-9), k = MC.cargosDe(RC, sub, false); return { sub, tax, total: sub + tax + k.servicio + k.pequeno }; };
    const manda = (U, lineas, total, x = {}) => PEDIR.crearPedido(U, { negocio: B, lineas: lineas.map((l) => ({ ch: {}, q: 1, ...l })), cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'efectivo' }, regla: RC.regla, visto: { envio: 0, propina: 0, total }, ...x }, 'pruebas');
    const pide = async (lineas, U) => { const v = await mira(lineas); U ??= await persona(); const r = await manda(U, lineas, v.total); const o = r.ok ? await q1(`select id::text, subtotal_cents as sub, total_cents as total from operations where number = $1`, [r.numero]) : null; return { r, v, o, U }; };
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n;
    const niega = async (lineas, re, m, total = 100) => { const n = await cuantos(), r = await manda(await persona(), lineas, total); ok(!r.ok && re.test(r.msg?.es ?? '') && !!r.msg?.en && (await cuantos()) === n, m, r); };

    const TERM = await grupo('Término', true, 1, [['Medio', 0], ['Con hueso', 50]]);
    const PROT = await grupo('Proteína', true, 1, [['Pollo', 0], ['Queso frito', 175]]);
    const EXTRA = await grupo('Extras', false, 3, [['Queso', 75, { max: 2 }], ['Aguacate', 150]]);
    const CORTE = await grupo('Corte', true, 1, [['Res', 200, { sub: TERM }], ['Pollo', 0]]);
    const ARROZ = await plato('Arroz', 1037, { group_ids: `{${PROT},${EXTRA}}` });

    console.log('Apagado: los totales de siempre');
    for (const [ch, q, sub] of [[{ [PROT]: [0] }, 1, 1037], [{ [PROT]: [1], [EXTRA]: [0, 1] }, 3, (1037 + 175 + 75 + 150) * 3], [{ [PROT]: [1], [EXTRA]: [1] }, 7, (1037 + 175 + 150) * 7]]) {
      const p = await pide([{ item: ARROZ, ch, q }]);
      ok(p.r.ok && p.o.sub === sub && p.o.total === p.v.total, `subtotal ${sub}: el de antes, al centavo`, p);
    }
    const viejo = await persona(), doble = await manda(viejo, [{ item: ARROZ, ch: { [PROT]: [0], [EXTRA]: [0, 0] } }], (await mira([{ item: ARROZ, ch: { [PROT]: [0], [EXTRA]: [0] } }])).total);
    ok(doble.ok, 'una opción repetida se cuenta una vez, como antes', doble);
    await niega([{ item: ARROZ, ch: {} }], /Elige una opción en «Proteína» de «Arroz»/, 'sin la obligatoria, lo mismo de antes');
    await niega([{ item: ARROZ, ch: { [PROT]: [9] } }], /El menú cambió/, 'una opción que no existe');
    await niega([{ item: ARROZ, ch: { [PROT]: [0], [TERM]: [0] } }], /El menú cambió/, 'un grupo que no es de ese plato');

    const LECHON = await plato('Lechón', 899, { unit: 'lb', lb_step: 0.5, stock_mode: 'qty', stock_left: 10 });
    const RES = await plato('Res', 1200, { group_ids: `{${CORTE}}`, stock_mode: 'qty', stock_left: 9 });
    const POLLO = await plato('Pollo', 900, { stock_mode: 'qty', stock_left: 3 }), TOST = await plato('Tostones', 400, { stock_mode: 'qty', stock_left: 20 });
    const COMBO = await plato('Combo familiar', 1999);
    const hueco = async (n, min, max, P, pos) => { const s = (await q1(`insert into combo_slots (item_id, business_id, name, required, min_pick, max_pick, position) values ($1::bigint, $2, $3::jsonb, true, $4, $5, $6) returning id::text`, [COMBO, B, JSON.stringify({ es: n, en: `${n} EN` }), min, max, pos])).id;
      for (const [i, [p, extra, veces]] of P.entries()) await db.query(`insert into combo_slot_items (slot_id, item_id, extra_cents, max_times, position) values ($1::bigint, $2::bigint, $3, $4, $5)`, [s, p, extra, veces, i]); return `c${s}`; };
    const H1 = await hueco('Carne', 1, 1, [[RES, 300, 1], [POLLO, 0, 1]], 0), H2 = await hueco('Lados', 2, 2, [[TOST, 25, 2], [ARROZ, 0, 1]], 1);
    const conPollo = { [H1]: [1], [H2]: [0, 0] };
    await niega([{ item: COMBO, ch: conPollo }], /no se puede pedir ahora/, 'apagado, el combo no se pide');
    await flag('menu_completo', true);
    await niega([{ item: COMBO, ch: conPollo }], /no se puede pedir ahora/, 'con el del panel encendido y el del cobro apagado, tampoco');
    await flag('comida.cobro_completo', true, ['abe']);
    await niega([{ item: COMBO, ch: conPollo }], /no se puede pedir ahora/, 'encendido en otra ciudad, tampoco');
    await flag('comida.cobro_completo', true, ['hzl']);

    console.log('Combo');
    let p = await pide([{ item: COMBO, ch: conPollo, q: 1 }]);
    ok(p.r.ok && p.o.sub === 1999 + 50 && p.o.total === p.v.total, 'su precio más lo que suma cada parte; pantalla y servidor, iguales', p);
    ok(await queda(POLLO) === 2 && await queda(TOST) === 18, 'cada parte descuenta lo suyo', [await queda(POLLO), await queda(TOST)]);
    const ln = await q1(`select qty, unit_price_cents as u, line_total_cents as t, options from operation_lines where operation_id = $1::bigint`, [p.o.id]);
    ok(ln.u === 2049 && ln.t === 2049 && ln.options.map((o) => o.p).join() === [POLLO, TOST, TOST].join() && ln.options.reduce((a, o) => a + o.cents, 1999) === ln.t, 'la línea guarda las partes y suma lo cobrado', ln);
    let car = await PED.lineasComoCarrito(p.U, p.r.numero);
    ok(JSON.stringify(car[0].ch) === JSON.stringify(conPollo), 'volver a pedir trae las mismas partes', car);
    await flag('comida.cobro_completo', false);
    let x = await PED.cancelarDelCliente(p.U, p.r.numero, 'cambio'); x = [x, await PED.cancelarDelCliente(p.U, p.r.numero, 'cambio')];
    ok(x[0].ok && await queda(POLLO) === 3 && await queda(TOST) === 20, 'apagado después, cancelar devuelve cada parte; dos veces no devuelve de más', [x, await queda(POLLO), await queda(TOST)]);
    await flag('comida.cobro_completo', true, ['hzl']);

    const corte = `${H1}/0/${CORTE}`, term = `${corte}/0/${TERM}`;
    p = await pide([{ item: COMBO, ch: { [H1]: [0], [corte]: [0], [term]: [1], [H2]: [0, 1], [`${H2}/1/${PROT}`]: [1] }, q: 2 }]);
    ok(p.r.ok && p.o.sub === (1999 + 300 + 200 + 50 + 25 + 175) * 2 && p.o.total === p.v.total && await queda(RES) === 7 && await queda(TOST) === 18, 'las opciones de cada parte también se cobran, por dos', p);
    car = await PED.lineasComoCarrito(p.U, p.r.numero);
    const otra = await pide(car.map((l) => ({ item: l.id, ch: l.ch, k: l.k, q: l.q })), await persona());
    ok(otra.r.ok && otra.o.total === p.o.total, 'y repetirlo cuesta lo mismo', otra);
    await niega([{ item: COMBO, ch: { [H1]: [0], [H2]: [0, 0] } }], /Elige una opción en «Corte»/, 'la res sin su corte no se cobra');
    await niega([{ item: COMBO, ch: { [H1]: [1], [H2]: [0] } }], /Elige 2 opciones en «Lados»/, 'faltan partes');
    await niega([{ item: COMBO, ch: { [H1]: [1], [H2]: [0, 0, 1], [`${H2}/1/${PROT}`]: [0] } }], /Elige 2 opciones en «Lados»/, 'sobran partes');
    await niega([{ item: COMBO, ch: { [H1]: [1], [H2]: [1, 1] } }], /«Arroz» va hasta 1/, 'una parte más veces de las que se puede');
    await niega([{ item: COMBO, ch: {} }], /Elige una opción en «Carne»/, 'un combo sin sus partes');
    await niega([{ item: COMBO, ch: conPollo, k: { [H1]: ['Res'] } }], /El menú cambió/, 'la parte ya no es la que vio');
    await niega([{ item: COMBO, ch: conPollo, q: 4 }], /«Pollo»: solo quedan 3/, 'más combos que inventario de una parte');
    await niega([{ item: COMBO, ch: conPollo, q: 2 }, { item: POLLO, q: 2 }], /«Pollo»: solo quedan 3/, 'la parte suelta y la del combo cuentan juntas');
    const barato = await manda(await persona(), [{ item: COMBO, ch: conPollo }], 100);
    ok(!barato.ok && barato.precio?.total > 2049, 'un total visto más bajo no se cobra: se enseña el de verdad', barato);

    console.log('Dos a la vez y lo que cambia');
    await db.query(`update items set stock_left = 1 where id = $1::bigint`, [POLLO]);
    const v = await mira([{ item: COMBO, ch: conPollo }]), U2 = [await persona(), await persona(), await persona()], R = await Promise.all(U2.map((u) => manda(u, [{ item: COMBO, ch: conPollo }], v.total)));
    ok(R.filter((r) => r.ok).length === 1 && await queda(POLLO) === 0, 'la última parte la llevan tres a la vez: entra uno', R);
    let m = await PEDIR.menuPublico(B, 'es', null);
    ok(m.grps[H1].o[1].off && !m.items[COMBO].ago, 'agotada una parte, sale apagada y el combo sigue por la otra');
    await niega([{ item: COMBO, ch: conPollo }], /«Pollo» se agotó/, 'y no se cobra con ella');
    await db.query(`update items set sold_out = true, sold_out_at = now(), sold_out_until = 'manual' where id = $1::bigint`, [RES]);
    m = await PEDIR.menuPublico(B, 'es', null); ok(m.items[COMBO].ago, 'sin ninguna carne, el combo está agotado');
    await niega([{ item: COMBO, ch: conPollo }], /no está disponible/, 'y no se pide');
    await db.query(`update items set sold_out = false, stock_left = greatest(stock_left, stock_par), stock_day = null where id = $1::bigint`, [RES]); await db.query(`update items set stock_left = 50 where id = $1::bigint`, [POLLO]);
    await plan('free'); await niega([{ item: COMBO, ch: conPollo }], /no se puede pedir ahora|ya no está en el menú/, 'si el negocio deja Pro, no se vende'); await plan('pro');
    await db.query(`update items set channels = '{dlv}' where id = $1::bigint`, [POLLO]);
    await niega([{ item: COMBO, ch: conPollo }], /«Pollo» se agotó/, 'una parte solo a domicilio no va para recoger');
    await db.query(`update items set channels = '{pick,dlv}' where id = $1::bigint`, [POLLO]);

    console.log('Dos pasos, doble y libras');
    p = await pide([{ item: ARROZ, ch: { [PROT]: [0], [EXTRA]: [0, 0, 1] }, q: 2 }]);
    ok(p.r.ok && p.o.sub === (1037 + 150 + 150) * 2 && p.o.total === p.v.total, 'queso doble y aguacate', p);
    await niega([{ item: ARROZ, ch: { [PROT]: [0], [EXTRA]: [1, 1] } }], /«Aguacate» va hasta 1/, 'el aguacate no va doble');
    p = await pide([{ item: RES, ch: { [CORTE]: [0], [`${CORTE}/0/${TERM}`]: [1] } }]);
    ok(p.r.ok && p.o.sub === 1450, 'opción dentro de opción', p);
    p = await pide([{ item: LECHON, lb: 1.5 }]);
    const l2 = await q1(`select name->>'es' as n, qty, lb::float as lb, line_total_cents as t from operation_lines where operation_id = $1::bigint`, [p.o.id]);
    ok(p.r.ok && p.o.sub === 1349 && p.o.total === p.v.total && l2.lb === 1.5 && l2.qty === 1 && l2.t === 1349 && l2.n === 'Lechón · 1½ lb', 'libra y media: 8.99 × 1.5, redondeado una vez', [p, l2]);
    ok(await queda(LECHON) === 8 && (await PED.lineasComoCarrito(p.U, p.r.numero))[0].lb === 1.5, 'gasta dos del contador (hacia arriba) y se repite igual');
    x = await PED.cancelarDelCliente(p.U, p.r.numero, 'cambio'); ok(x.ok && await queda(LECHON) === 10, 'al cancelar vuelven las dos', x);
    for (const lb of [0.25, 0, -1, 51, 'NaN']) await niega([{ item: LECHON, lb }], /Revisa la cantidad/, `libras ${lb}: no`);
    await niega([{ item: LECHON, lb: 1.5, q: 2 }], /Revisa la cantidad/, 'libras y unidades no se multiplican');
    await niega([{ item: ARROZ, ch: { [PROT]: [0] }, lb: 1 }], /El menú cambió/, 'lo que no va por libra no lleva libras');
    p = await pide([{ item: LECHON, q: 2 }]); ok(p.r.ok && p.o.sub === 1798, 'libras enteras, como hoy', p);

    console.log('Para otro día');
    const F = await PEDIR.fechasOtroDia(B, [{ item: COMBO, ch: conPollo, q: 1 }]); ok(typeof F.ok === 'boolean', 'las fechas se pueden pedir con un combo', F);
    const LP = cargarApp('apps/web/lib/linea-pedido.ts', S), CO = cargarApp('apps/web/lib/combos.ts', S), planas = LP.lineasConPartes({ on: true, combos: await CO.leerCombos(db, B) }, [{ item: COMBO, ch: conPollo, q: 2 }, { item: LECHON, q: 1, lb: 1.5 }]);
    ok(JSON.stringify(planas) === JSON.stringify([{ item: COMBO, q: 2 }, { item: POLLO, q: 2 }, { item: TOST, q: 4 }, { item: LECHON, q: 2 }]), 'el motor de otro día mira cada parte como un plato', planas);
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally {
    for (const a of antes) await db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [a.key, a.enabled, a.scope, a.cities]).catch((e) => console.log(e.message));
    await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} c6-cobro-base: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
