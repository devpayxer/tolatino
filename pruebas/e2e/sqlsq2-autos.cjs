// 2.ª tanda de «Consultas que ninguna prueba ejecuta» (30 nov, Sonnet) · lib/autos.ts (Venta de Autos): las 8 consultas que ninguna prueba ejecutaba (la medida de
// pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción (app/panel/acciones-autos.ts: accesoPanel(«cat») y yo() de verdad, sesión real; sin servidor) y
// su EFECTO en la base:
//   1. Editar un vehículo que ya está (VIN con su dígito, año, precio, descripción): el ítem y la ficha del vehículo cambian y el total en la puerta se rehace; uno que ya no está,
//      uno de otro negocio o un VIN repetido se rechazan.
//   2. «Carros en el lote» y el cargo del dealer se corrigen solos al recalcular: un cargo que pasó el tope de PA baja al tope; un lote menor que los carros a la vista sube a ellos.
//   3. Estado: vender baja «Carros en el lote»; volver al lote lo sube; con el mismo VIN ya en el inventario (otro carro vivo) no vuelve.
//   4. Tu herramienta · precio de un carro: el total en la puerta (impuesto, placas, cargo) se rehace con la misma fórmula y se borran los pagos de ejemplo viejos; un vendido o un precio
//      mal puesto se rechazan.
//   5. Permisos: sin sesión, de otro sitio, sin la parte «cat» y el dueño de otro negocio: nada cambia.
// Precondiciones propias (corre dos veces seguidas): su dueño, su negocio y sus vehículos nuevos en cada corrida (VIN nuevo cada vez).
// Uso: node pruebas/e2e/sqlsq2-autos.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, sinAcceso, n1, filas } = H;
  const A = P.accion('app/panel/acciones-autos');
  const C = cargar('apps/web/lib/autos-comun.ts');
  // Un VIN válido (17 caracteres, dígito verificador) del año `anio`: la 10.ª letra la da el ciclo de 30 años de la propia lib.
  const LET = 'ABCDEFGHJKLMNPRSTVWXY123456789';
  const vin = (anio) => {
    const serie = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), base = `1HGCM8260${LET[(((anio - 1980) % 30) + 30) % 30]}A${serie}`;
    for (const d of '0123456789X') { const v = base.slice(0, 8) + d + base.slice(9); if (C.vinValido(v) && C.anioCoincide(v, anio)) return v; }
    throw new Error('no armé un VIN válido');
  };
  const carro = (v, o = {}) => ({ vin: v, year: 2015, make: 'Honda', model: 'Civic', trim: 'LX', body: 'carro', miles: 82000, hours: null, trans: 'automatica', fuel: 'gasolina', drive: 'fwd', title: 'limpio', history: false, historySrc: '',
    inspeccion: false, warranty: 'como_esta', wMonths: null, wMiles: null, street: true, cdl: false, price: 1500000, desc: { es: 'Un solo dueño', en: 'One owner' }, fotos: [], ...o });
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinCat = await H.persona('SinCat');
    const N = await H.negocio('NEG-DEALER', dueno, null, 'pro'), B = N.id, N2 = await H.negocio('NEG-DEALER', otro, null, 'pro'), B2 = N2.id;
    await P.equipoCon(B, sinCat, ['evt'], 'Sin catálogo');
    // S-58 · Un dealer sin su licencia al día no enseña sus carros ni los cuenta en su tarjeta.
    for (const n of [B, B2]) await db.query(`insert into licenses (business_id, city_id, kind, title, status, source, expires_on, checked_at, verified_at) select id, city_id, 'pa_dealer', '{"es":"Dealer","en":"Dealer"}', 'valid', 'panel', current_date + 365, now(), now() from businesses where id = $1`, [n]);
    const ds = async () => q1(`select doc_fee_cents, warranty_default from dealer_settings where business_id = $1`, [B]);
    const car = async (id) => q1(`select v.status, v.vin, v.price_cents, v.tax_cents, v.tags_cents, v.doc_fee_cents, v.otd_cents, v.est_payment_cents, i.price_cents as ip, i.name->>'es' as nombre, i.descr->>'es' as d, i.updated_at > now() - interval '1 minute' as fresco
      from vehicle_listings v join items i on i.id = v.item_id where v.item_id = $1::bigint`, [id]);
    const lote = async () => (await q1(`select category_attrs->'tarjeta'->'eta'->>'es' as t from businesses where id = $1`, [B])).t;
    await P.sesion(dueno);

    console.log('1 · Editar un vehículo que ya está');
    const v1 = vin(2015), v2 = vin(2016), v3 = vin(2017);
    const c1 = await A.autosGuardar(B, 'new', carro(v1)), c2 = await A.autosGuardar(B, 'new', carro(v2, { year: 2016, model: 'Accord', price: 1800000 })), c3 = await A.autosGuardar(B, 'new', carro(v3, { year: 2017, model: 'Fit', price: 1200000 }));
    ok(c1.ok && c2.ok && c3.ok && c1.id && c2.id && c3.id, `crear tres vehículos (${v1}, ${v2}, ${v3})`);
    igual((await car(c1.id)).price_cents, 1500000, 'el primero cuesta $15,000');
    const e1 = await A.autosGuardar(B, c1.id, carro(v1, { price: 1650000, model: 'Civic EX', desc: { es: 'Dos llaves', en: 'Two keys' } }));
    ok(e1.ok && e1.id === c1.id, 'editar el primero (precio, modelo y descripción)');
    const a1 = await car(c1.id);
    igual([a1.price_cents, a1.ip, a1.nombre, a1.d], [1650000, 1650000, '2015 Honda Civic EX LX', 'Dos llaves'], 'el ítem y la ficha tienen el precio, el nombre y la descripción nuevos');
    igual(a1.otd_cents, 1650000 + a1.tax_cents + (a1.tags_cents ?? 0) + a1.doc_fee_cents, 'el total en la puerta es precio + impuesto + placas + cargo (la misma fórmula)');
    igual(await n1(`select count(*)::int as n from vehicle_listings where business_id = $1`, [B]), 3, 'editar no crea otro vehículo');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'autos.carro.editar'`, [B]) === 1, 'la auditoría anota «editar»');
    noOk(await A.autosGuardar(B, '999999999', carro(v1)), 'editar uno que ya no está');
    noOk(await A.autosGuardar(B, c1.id, carro(v2)), 'poner a este carro el VIN de otro del inventario');
    igual((await car(c1.id)).vin, v1, 'el VIN no cambió');
    noOk(await A.autosGuardar(B, c1.id, carro(v1, { price: 5 })), 'un precio que no es de dólares');
    igual((await car(c1.id)).price_cents, 1650000, 'el precio no cambió');
    // El carro de otro negocio: ni se ve ni se edita.
    await P.sinSesion(); await P.sesion(otro);
    const o1 = await A.autosGuardar(B2, 'new', carro(vin(2014), { year: 2014 }));
    ok(o1.ok, 'el otro dueño crea el suyo');
    noOk(await A.autosGuardar(B2, c1.id, carro(v1, { price: 100000 })), 'el otro dueño no edita un carro de este negocio (por su sitio: «ya no está»)');
    noOk(await A.autosGuardar(B, c1.id, carro(v1, { price: 100000 })), 'ni entrando con el id de este negocio (no es miembro)');
    igual((await car(c1.id)).price_cents, 1650000, 'el precio sigue igual');
    await P.sinSesion(); await P.sesion(dueno);

    console.log('2 · El cargo se corrige al recalcular');
    const tope = Number((await q1(`select least(cfg_int('dealer_doc_fee_cap_cents'), dealer_tope('hzl', null)) as v`)).v);
    await db.query(`update dealer_settings set doc_fee_cents = $2 where business_id = $1`, [B, tope]);
    // El tope de PA baja (Configuración): el cargo guardado ya lo pasa. Se pone por la base y se restaura al final.
    const antes = await q1(`select value::text as v from platform_config where key = 'dealer_doc_fee_cap_cents'`);
    await db.query(`insert into platform_config (key, value) values ('dealer_doc_fee_cap_cents', to_jsonb($1::int)) on conflict (key) do update set value = excluded.value`, [tope - 10000]);
    try {
      ok((await A.autosHerramienta(B, { trade: true })).ok, 'un toque cualquiera en Tu herramienta recalcula todo');
      const d = await ds();
      igual(d.doc_fee_cents, tope - 10000, 'el cargo del dealer que pasaba el tope de PA baja al tope nuevo');
      igual(await lote(), '3 carros en el lote', '«carros en el lote» son los 3 que se ven, contados');
      igual((await car(c1.id)).doc_fee_cents, tope - 10000, 'y cada carro lleva el cargo corregido');
    } finally {
      if (antes) await db.query(`update platform_config set value = $1::jsonb where key = 'dealer_doc_fee_cap_cents'`, [antes.v]);
      else await db.query(`delete from platform_config where key = 'dealer_doc_fee_cap_cents'`);
    }

    console.log('3 · Estado: vender y volver al lote');
    ok((await A.autosEstado(B, c2.id, 'sold')).ok, 'marcar el segundo como vendido');
    igual([(await car(c2.id)).status, await lote()], ['sold', '2 carros en el lote'], 'queda vendido y «carros en el lote» baja a 2');
    ok((await A.autosEstado(B, c3.id, 'sold')).ok && (await lote()) === '1 carro en el lote', 'vender el tercero: el lote baja a 1');
    ok((await A.autosEstado(B, c3.id, 'lot')).ok, 'volver el tercero al lote (no hay otro con su VIN)');
    igual([(await car(c3.id)).status, await lote()], ['lot', '2 carros en el lote'], 'está en el lote y «Carros en el lote» sube a 2');
    // Con el mismo VIN ya en el inventario (otro carro vivo), el vendido no vuelve.
    const c4 = await A.autosGuardar(B, 'new', carro(v2, { year: 2016, model: 'Accord', price: 1700000 }));
    ok(c4.ok, 'otro vehículo con el VIN del vendido (se permite: el otro está vendido)');
    noOk(await A.autosEstado(B, c2.id, 'lot'), 'el vendido no vuelve al lote: ese VIN ya está en el inventario');
    igual((await car(c2.id)).status, 'sold', 'sigue vendido');
    noOk(await A.autosEstado(B, c2.id, 'raro'), 'un estado que no existe');
    noOk(await A.autosEstado(B, '999999999', 'lot'), 'un vehículo que no existe');
    ok(await n1(`select count(*)::int as n from audit_entries where target_id = $1 and action = 'autos.carro.estado'`, [B]) === 3, 'la auditoría anota los tres cambios de estado');

    console.log('4 · Tu herramienta: el precio de un carro');
    igual((await q1(`select itin_down_cents as i, bhph_down_cents as d, bhph_week_cents as w, bhph_months as m from dealer_settings where business_id = $1`, [B])), { i: null, d: null, w: null, m: null }, 'un dealer nuevo no trae ni enganche ni plan semanal');
    ok((await A.autosHerramienta(B, { fin: true })).ok && (await A.autosHerramienta(B, { pago: { aprBp: 900, meses: 36, enganche: 150000 } })).ok, 'el dealer financia: tasa 9 % a 36 meses (pago de ejemplo en cada carro)');
    const ant = await car(c1.id);
    ok((await A.autosHerramienta(B, { precio: { item: c1.id, cents: 1800000 } })).ok, 'cambiar el precio del primero a $18,000');
    const n = await car(c1.id);
    igual([n.price_cents, n.ip], [1800000, 1800000], 'la ficha y el ítem tienen el precio nuevo');
    igual(n.otd_cents, 1800000 + n.tax_cents + (n.tags_cents ?? 0) + n.doc_fee_cents, 'el total en la puerta se rehace con la misma fórmula');
    ok(n.tax_cents > ant.tax_cents, 'y el impuesto sube con el precio');
    ok(ant.est_payment_cents > 0 && n.est_payment_cents > ant.est_payment_cents, `y el pago de ejemplo se rehace con el total nuevo (${ant.est_payment_cents} → ${n.est_payment_cents}), no queda el viejo`);
    noOk(await A.autosHerramienta(B, { precio: { item: c2.id, cents: 1800000 } }), 'el vendido no cambia de precio');
    noOk(await A.autosHerramienta(B, { precio: { item: c1.id, cents: 5000 } }), 'un precio menor a $100');
    noOk(await A.autosHerramienta(B, { precio: { item: c1.id, cents: 1800050 } }), 'un precio con centavos');
    noOk(await A.autosHerramienta(B, { precio: { item: '999999999', cents: 1800000 } }), 'un vehículo que no existe');
    igual((await car(c1.id)).price_cents, 1800000, 'el precio quedó en el último bueno');

    const insp = async (o) => { const r = await A.autosGuardar(B, 'new', carro(vin(2013), { year: 2013, model: 'Fit', ...o })); const x = (await q1(`select pa_inspection as i from vehicle_listings where item_id = $1::bigint`, [r.id])).i; await A.autosEstado(B, r.id, 'sold'); return x; };
    igual([await insp({ inspeccion: true }), await insp({ inspeccion: false }), await insp({ inspeccion: true, title: 'salvage', street: false })], [true, false, false], 'la inspección del estado es la que dice el dealer, y con título salvage nunca');

    console.log('4a · Placas y título: los dice el dealer (D1)');
    const pl = async (id) => { const x = await car(id); return [x.tags_cents, x.otd_cents - x.price_cents - x.tax_cents - x.doc_fee_cents]; };
    igual([(await q1(`select tags_cents as t from dealer_settings where business_id = $1`, [B])).t, await pl(c1.id)], [null, [null, 0]], 'un dealer nuevo no trae placas y título: no entran en el total');
    ok((await A.autosHerramienta(B, { placas: 21000 })).ok, 'pone $210 generales'); igual(await pl(c1.id), [21000, 21000], 'y entran en el total del carro');
    const con = async (o) => { const r = await A.autosGuardar(B, 'new', carro(vin(2012), { year: 2012, model: 'Fit', ...o })); if (!r.ok) return r.mensaje.es; const x = await pl(r.id); await A.autosEstado(B, r.id, 'sold'); return x; };
    igual([await con({ placas: 9500 }), await con({ placas: 0 }), await con({ title: 'salvage' }), await con({ body: 'remolque' }), await con({ body: 'bote', hours: 200, placas: 6000 })], [[9500, 9500], [0, 0], [null, 0], [null, 0], [6000, 6000]], 'el suyo manda ($0 también); salvage y remolque no llevan el general; el bote, solo el suyo');
    const t1 = await A.autosTotal(B, 1800000, { placas: null, body: 'carro', calle: true }), t2 = await A.autosTotal(B, 1800000, { placas: 4000, body: 'bote', calle: false }), t3 = await A.autosTotal(B, 1800000, { placas: null, body: 'remolque', calle: true });
    igual([t1.puerta.tags, t2.puerta.tags, t3.puerta.tags], [21000, 4000, null], 'mientras se escribe, la misma cuenta que al guardar');
    for (const v of [-100, 100100, 1550, '210', NaN]) noOk(await A.autosHerramienta(B, { placas: v }), `placas y título que no valen (${v})`);
    ok(typeof (await con({ placas: 100100 })) === 'string', 'ni en el carro');
    let mal = false; try { await db.query(`update vehicle_listings set otd_cents = otd_cents + 100 where item_id = $1::bigint`, [c1.id]); } catch { mal = true; } ok(mal, 'la base rechaza un total que no es la suma');
    // La carrera: un guardado a medias (el dueño le pone $50 a este carro) y el barrido a la vez. El barrido espera y usa lo que el dueño dejó.
    const L = P.accion('lib/autos'), k1 = await db.connect(), k2 = await db.connect();
    try {
      await k1.query('begin'); await k1.query(`select 1 from businesses where id = $1 for update`, [B]);
      await k1.query(`update vehicle_listings set tags_own_cents = 5000, tags_cents = 5000, otd_cents = price_cents + tax_cents + 5000 + doc_fee_cents, est_payment_cents = null, est_down_cents = null, est_apr_bp = null, est_months = null, est_total_cents = null where item_id = $1::bigint`, [c1.id]);
      await k2.query('begin'); const barrido = L.recalcularTotales(k2, B); await new Promise((r) => setTimeout(r, 400));
      await k1.query('commit'); await barrido; await k2.query('commit');
    } finally { k1.release(); k2.release(); }
    igual(await pl(c1.id), [5000, 5000], 'un barrido a la vez que un guardado no publica un total con las placas viejas');
    ok((await A.autosGuardar(B, c1.id, carro(v1, { price: 1800000 }))).ok, 'quitarle el suyo'); igual(await pl(c1.id), [21000, 21000], 'vuelve al general');
    ok((await A.autosHerramienta(B, { placas: null })).ok, 'y las puede quitar'); igual(await pl(c1.id), [null, 0], 'el carro vuelve a decir que se cotizan aparte');

    console.log('4b · Garantía por carro, último carro y tasa (Va-1)');
    ok((await A.autosGuardar(B, c1.id, carro(v1, { price: 1800000, warranty: 'dealer', wMonths: 6, wMiles: 6000 }))).ok, 'el primero con 6 meses de garantía (la de su papel de la ventana)');
    const gar = async () => (await db.query(`select item_id, warranty, warranty_months, warranty_miles from vehicle_listings where business_id = $1 order by item_id`, [B])).rows, g0 = await gar();
    ok((await A.autosHerramienta(B, { garantia: 0 })).ok && (await ds()).warranty_default === 0, 'la herramienta: los nuevos empiezan «como está»');
    igual(await gar(), g0, 'y ningún carro que ya estaba cambia su garantía');
    ok((await A.autosHerramienta(B, { garantia: 3 })).ok, 'ni al poner 3 meses para los nuevos'); igual(await gar(), g0, 'los que ya estaban siguen igual (el que se vende como está, también)');
    const fil = async () => (await q1(`select filter_values as f from businesses where id = $1`, [B])).f;
    ok((await fil()).includes('garantia'), 'el filtro «Con garantía» sale porque un carro la tiene');
    ok((await A.autosGuardar(B, c1.id, carro(v1, { price: 1800000 }))).ok && !(await fil()).includes('garantia'), 'sin ningún carro con garantía, el filtro se va aunque los nuevos empiecen con 3 meses');
    ok((await A.autosHerramienta(B, { pago: null })).ok && (await car(c1.id)).est_payment_cents === null, 'sin la tasa del dealer no hay ningún pago de ejemplo');
    console.log('4c · El plan de pago: el del carro o el general, completo (D7 y D8)');
    const hoy = async () => q1(`select plan_off, est_down_cents as d, est_apr_bp as a, est_months as m, est_payment_cents as p, bhph_down_cents as bd, bhph_week_cents as bw, bhph_weeks as bk, bhph_total_cents as bt, otd_cents as otd from vehicle_listings where item_id = $1::bigint`, [c1.id]);
    const guarda = (plan) => A.autosGuardar(B, c1.id, carro(v1, { price: 1800000, plan }));
    ok((await A.autosHerramienta(B, { fin: true })).ok, 'financia en el lote');
    await db.query(`update dealer_settings set itin_down_cents = null where business_id = $1`, [B]);
    noOk(await A.autosHerramienta(B, { pago: { aprBp: 1290, meses: 48 } }), 'tasa y meses sin enganche no hacen un ejemplo');
    ok((await A.autosHerramienta(B, { pago: { aprBp: 1290, meses: 48, enganche: 200000 } })).ok, 'los tres juntos, sí');
    let x = await hoy(); igual([x.d, x.a, x.m, x.p > 0], [200000, 1290, 48, true], 'el carro usa el general');
    ok((await guarda({ down: 500000, months: 36, aprBp: 990 })).ok, 'un plan propio');
    x = await hoy(); const pmt = (P0, bp, n) => { const r = bp / 10000 / 12; return Math.round((P0 * r) / (1 - Math.pow(1 + r, -n))); };
    igual([x.d, x.a, x.m, x.p], [500000, 990, 36, pmt(x.otd - 500000, 990, 36)], 'el suyo manda, con su cuenta');
    ok((await A.autosHerramienta(B, { enganche: 300000 })).ok, 'cambiar el general'); x = await hoy(); igual([x.d, x.m], [500000, 36], 'no toca el propio');
    igual((await A.autosTotal(B, 1800000, { placas: null, body: 'carro', calle: true, plan: { down: 500000, months: 36, aprBp: 990 } })).est.pago, x.p, 'mientras se escribe, la misma cuenta que al guardar');
    igual((await A.autosTotal(B, 1800000, { placas: null, body: 'carro', calle: true, plan: { down: 500000, months: null, aprBp: 990 } })).est, null, 'a medio escribir no enseña ningún pago');
    for (const [q, t] of [[{ down: 500000, months: 36 }, 'sin tasa'], [{ months: 36, aprBp: 990 }, 'sin enganche'], [{ down: 500000, aprBp: 990 }, 'sin meses'], [{ down: 500000, months: 37, aprBp: 990 }, '37 meses'], [{ down: 500000, months: 36, aprBp: 3010 }, 'tasa de más de 30 %'], [{ down: -100, months: 36, aprBp: 990 }, 'enganche negativo'], [{ down: 9000000, months: 36, aprBp: 990 }, 'un enganche mayor que el total'], [{ down: 500000, months: 36, week: 9500 }, 'uno semanal donde no es compre aquí']]) noOk(await guarda(q), `un plan ${t} no se guarda`);
    igual((await hoy()).p, x.p, 'y el que tenía sigue');
    const dd = Math.floor((x.otd - 1) / 100) * 100; noOk(await guarda({ down: dd, months: 72, aprBp: 0 }), 'si queda menos de $1 por mes no hay plan: se le dice, no se cae');
    ok((await guarda({ off: true })).ok, 'sin plan'); x = await hoy(); igual([x.plan_off, x.p], [true, null], 'el carro no enseña ningún pago aunque haya general');
    let roto = false; try { await db.query(`update vehicle_listings set plan_off = false, plan_down_cents = 100000 where item_id = $1::bigint`, [c1.id]); } catch { roto = true; } ok(roto, 'la base no acepta un plan a medias');
    await db.query(`update dealer_settings set kind_override = 'bhph' where business_id = $1`, [B]);
    ok((await guarda(null)).ok, 'compre aquí, pague aquí: vuelve al general'); x = await hoy(); igual([x.p, x.bt], [null, null], 'sin plan general no hay pagos');
    noOk(await A.autosHerramienta(B, { bhphPlan: { down: 100000, week: 9500 } }), 'el plan general sin meses no se guarda');
    ok((await A.autosHerramienta(B, { bhphPlan: { down: 100000, week: 15000, months: 36 } })).ok, 'completo, sí'); x = await hoy(); igual([x.bd, x.bw, x.bk, x.bt], [100000, 15000, 156, 100000 + 15000 * 156], 'y el carro dice los pagos y el total');
    ok((await guarda({ down: 200000, week: 20000, months: 24 })).ok, 'uno propio'); x = await hoy(); igual([x.bd, x.bt], [200000, 200000 + 20000 * 104], 'el suyo manda');
    noOk(await guarda({ down: 0, week: 2500, months: 12 }), 'uno que no cubre el total en la puerta no se guarda');
    await db.query(`update dealer_settings set kind_override = null where business_id = $1`, [B]); ok((await guarda(null)).ok, 'y vuelve a ser un lote');
    const vivos = (await db.query(`select item_id::text as id from vehicle_listings where business_id = $1 and status in ('lot', 'pending')`, [B])).rows;
    for (const x of vivos) ok((await A.autosHerramienta(B, { estado: { item: x.id, status: 'sold' } })).ok, 'vender desde la herramienta (el último también)');
    igual(await n1(`select count(*)::int as n from vehicle_listings where business_id = $1 and status in ('lot', 'pending')`, [B]), 0, 'el lote queda vacío, como en la vida real');
    ok((await A.autosHerramienta(B, { estado: { item: c1.id, status: 'lot' } })).ok, 'y el primero vuelve');

    console.log('5 · Permisos');
    const antes5 = await car(c1.id);
    await P.sinSesion();
    sinAcceso(await A.autosGuardar(B, c1.id, carro(v1, { price: 900000 })), 'sin sesión no se edita');
    sinAcceso(await A.autosEstado(B, c1.id, 'hidden'), 'sin sesión no se cambia el estado');
    sinAcceso(await A.autosHerramienta(B, { precio: { item: c1.id, cents: 900000 } }), 'sin sesión no se cambia el precio');
    await P.sesion(sinCat);
    sinAcceso(await A.autosGuardar(B, c1.id, carro(v1, { price: 900000 })), 'el equipo sin la parte «cat» no edita');
    sinAcceso(await A.autosHerramienta(B, { precio: { item: c1.id, cents: 900000 } }), 'ni cambia el precio');
    P.otroOrigen(true);
    await P.sinSesion(); await P.sesion(dueno);
    sinAcceso(await A.autosHerramienta(B, { precio: { item: c1.id, cents: 900000 } }), 'una petición de otro sitio no cambia el precio');
    sinAcceso(await A.autosEstado(B, c1.id, 'hidden'), 'ni el estado');
    P.otroOrigen(false);
    // El dueño de OTRO negocio por el SUYO (tiene acceso) con el id de un carro de este: lo frena el filtro «business_id» de cada consulta.
    await P.sinSesion(); await P.sesion(otro);
    noOk(await A.autosEstado(B2, c1.id, 'hidden'), 'por su negocio no cambia el estado de un carro de este');
    noOk(await A.autosHerramienta(B2, { precio: { item: c1.id, cents: 900000 } }), 'ni le cambia el precio');
    noOk(await A.autosGuardar(B2, c1.id, carro(v1, { price: 900000 })), 'ni lo edita');
    noOk(await A.autosHerramienta(B2, { estado: { item: c1.id, status: 'hidden' } }), 'ni lo oculta por Tu herramienta');
    igual(await car(c1.id), antes5, 'nada del primer vehículo cambió');
  } catch (e) { H.cae(e); }
  finally {
    // Lo que queda a la vista: los vehículos de prueba se ocultan (nada se borra) y el negocio sigue; idempotente.
    try {
      await db.query(`update vehicle_listings set status = 'hidden', status_at = now() where business_id like 'sq2-%' and status in ('lot', 'pending')`);
    } catch (e) { console.log('  (limpieza)', String(e.message).slice(0, 200)); }
    await H.fin();
  }
})();
