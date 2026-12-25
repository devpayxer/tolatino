// 24 dic (Va-1h; D2 y D3) · El estimado «para tu estado y con tu carro a cambio»: lo calcula el servidor, es aparte y no toca el total del anuncio. Contra la base de verdad, sin servidor.
//   1. La cuenta: su estado, otro estado, un estado sin impuesto, y cuándo el carro a cambio baja el impuesto.
//   2. Con un carro del lote: la tasa del estado que se elige; sin dato no hay número; un valor que no cabe o un carro que no se ve, tampoco.
// Imprime ✓ / ✗. Uso: node pruebas/e2e/autos-para-ti.cjs
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
(async () => {
  const H = arnes(), { P, q1, db, ok, igual } = H, K = cargar('apps/web/lib/autos-para-ti-comun.ts'), L = P.accion('lib/autos-para-ti'), TAG = 'P1H'; let x = null;
  try {
    console.log('1 · La cuenta');
    const c = { precio: 2000000, cargo: 30000, placas: 15000 }, si = { mode: 'cap', num: 6625, alt: 1 }, noB = { mode: 'cap', num: 5000, alt: 0 };
    let r = K.cuentaParaTi(c, true, 600, { mode: 'cap', num: 6000, alt: 1 }, 500000);
    igual([r.impuesto, r.baja, r.placas, r.total], [90000, true, 15000, 1635000], 'en el mismo estado: 6 % sobre $15,000, con placas');
    r = K.cuentaParaTi(c, true, 700, null, 500000); igual([r.impuesto, r.baja, r.total], [140000, null, 1685000], 'sin saber si el cambio lo baja, no lo baja');
    r = K.cuentaParaTi(c, false, 600, si, 0); igual([r.tasaBp, r.impuesto, r.placas, r.total], [662.5, 132500, null, 2162500], 'otro estado: 6.625 % exacto y placas aparte');
    igual([K.pctFino(662.5, true), K.pctFino(600, false)], ['6.625 %', '6%'], 'y se lee entero');
    r = K.cuentaParaTi(c, false, 600, noB, 500000); igual([r.impuesto, r.baja, r.total], [100000, false, 1630000], 'donde no lo baja, el impuesto es sobre todo el precio');
    r = K.cuentaParaTi(c, false, 600, { mode: 'none', num: null, alt: null }, 0); igual([r.impuesto, r.total], [0, 2030000], 'un estado que no cobra');
    igual([K.cuentaParaTi(c, false, 600, null, 0), K.cuentaParaTi(c, true, 600, si, 2000001), K.cuentaParaTi(c, true, 600, si, -1)], [null, null, null], 'sin dato, o con un valor que no cabe, no hay cuenta');

    console.log('2 · Con un carro del lote');
    x = await q1(`select v.item_id::text as id, v.business_id as b, v.price_cents as p, v.doc_fee_cents as fee, v.tags_cents as tags, v.tax_bp as bp, v.otd_cents as otd, ci.state as st
      from vehicle_listings v join items i on i.id = v.item_id join businesses b on b.id = v.business_id join cities ci on ci.id = b.city_id join dealer_settings s on s.business_id = b.id
      where v.status = 'lot' and i.status = 'live' and i.sell and i.removed_at is null and b.status = 'active' and b.category_id = 'NEG-DEALER' and s.trade and v.price_cents > 600000 order by v.item_id limit 1`);
    ok(!!x, 'hay un carro que acepta otro a cambio');
    const regla = (st, num, alt) => db.query(`insert into dealer_rules (scope, topic, mode, num, alt, as_of, expires_on, source) values ($1, 'car_tax', 'cap', $2, $3, current_date - 1, current_date + 300, $4)`, [st, num, alt, TAG]);
    await db.query(`delete from dealer_rules where source = $1`, [TAG]); await regla('ND', 5000, 1);
    let y = await L.paraTi(x.id, x.st, 0); igual([y.ok, y.c?.total, y.c?.casa], [true, x.otd, true], 'en su estado y sin carro a cambio, es el total del anuncio');
    y = await L.paraTi(x.id, 'ND', 100000); igual([y.c?.impuesto, y.c?.placas, y.c?.fuente], [Math.round((x.p - 100000) * 500 / 10000), null, TAG], 'en otro estado, su tasa, con la fuente'); igual(y.c.total, x.p + y.c.impuesto + x.fee - 100000, 'y el total cuadra');
    const mal = async (a, t, por) => igual(await L.paraTi(...a), { ok: false, por }, t);
    await mal([x.id, 'SD', 0], 'sin dato de ese estado no hay número', 'estado'); await mal([x.id, 'ZZ', 0], 'un estado que no existe', 'estado'); await mal([x.id, 'constructor', 0], 'ni un nombre raro', 'estado');
    await mal([x.id, 'ND', x.p + 100], 'un carro que vale más que este', 'valor'); await mal([x.id, 'ND', -100], 'un valor negativo', 'valor'); await mal([x.id, 'ND', '100'], 'ni un texto', 'valor'); await mal(["1' or 1=1", 'ND', 0], 'un id que no es', 'carro');
    await db.query(`update dealer_rules set as_of = current_date - 10, expires_on = current_date - 1 where source = $1`, [TAG]); await mal([x.id, 'ND', 0], 'una regla vencida no cuenta', 'estado');
    await db.query(`update dealer_settings set trade = false where business_id = $1`, [x.b]);
    await mal([x.id, x.st, 100000], 'si el dealer no recibe carros, no se le descuenta uno', 'valor'); await db.query(`update dealer_settings set trade = true where business_id = $1`, [x.b]);
    await db.query(`update vehicle_listings set status = 'hidden' where item_id = $1::bigint`, [x.id]); await mal([x.id, x.st, 0], 'un carro oculto no se calcula', 'carro'); await db.query(`update vehicle_listings set status = 'lot' where item_id = $1::bigint`, [x.id]);
    igual((await q1(`select otd_cents as o from vehicle_listings where item_id = $1::bigint`, [x.id])).o, x.otd, 'el total del anuncio no se movió');
  } catch (e) { H.cae(e); } finally {
    await db.query(`delete from dealer_rules where source = $1`, [TAG]).catch(() => undefined);
    if (x) { await db.query(`update dealer_settings set trade = true where business_id = $1`, [x.b]).catch(() => undefined); await db.query(`update vehicle_listings set status = 'lot' where item_id = $1::bigint`, [x.id]).catch(() => undefined); }
  }
  await H.fin();
})();
