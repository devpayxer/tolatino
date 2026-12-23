// 23 dic (Br-2; plan bienes-raices-completa.md §5) · Lo que pide cada estado o ciudad a quien renta vivienda (housing_rules, 1042), sobre la base y con la cuenta del servidor:
//   sin fila, vencida, de otro estado o futura = no se sabe; la ciudad manda sobre su estado; un local no tiene tope; sin dato no hay cuota de solicitud; una fila no se cambia ni se borra.
// Uso: node pruebas/e2e/br2-reglas.cjs (solo la base; todo se deshace)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  const V = cargarApp('apps/web/lib/vivienda-estado.ts');
  const pon = (scope, topic, mode, num, d = 0, city = null, dura = 300, note = null) => C.query(`insert into housing_rules (scope, city_id, topic, mode, num, note, as_of, expires_on, source) values ($1, $2, $3, $4, $5, $6::jsonb, current_date + $7::int, current_date + $7::int + $8::int, 'Prueba br2')`, [scope, city, topic, mode, num, note, d, dura]);
  const falla = async (f, m) => { await C.query('savepoint f'); let mal = false; try { await f(); } catch { mal = true; } await C.query('rollback to savepoint f'); ok(mal, m); };
  try {
    // Un estado sin reglas (ZZ), para no depender de la semilla.
    await C.query(`update cities set state = 'ZZ' where id in ('hzl', 'alw')`);
    ok((await C.query(`select 1 from cities where state = 'ZZ'`)).rowCount === 2, 'las dos ciudades de la prueba existen');
    const R = () => V.reglasVivienda('hzl', C);
    ok(Object.keys(await R()).length === 0, 'sin filas del estado no se sabe nada, aunque otro estado las tenga');
    ok(V.topeDeposito({}, true, 100000).cents === null && V.topeDeposito({}, true, 100000).sabe === false, 'sin dato no se aplica ningún tope y se dice que no se sabe');
    ok(!V.cuotaSolicitud({}).puede && !V.voucherObligatorio({}), 'sin dato no hay cuota de solicitud');
    await pon('ZZ', 'deposit', 'cap', 10, -40, null, 30); ok(!(await R()).deposit, 'una regla vencida no se aplica');
    await pon('ZZ', 'deposit', 'cap', 10, 5); ok(!(await R()).deposit, 'una que todavía no empieza, tampoco');
    await pon('ZZ', 'deposit', 'cap', 20, -3); await pon('ZZ', 'deposit', 'cap', 15, -1);
    let r = await R(); ok(V.topeDeposito(r, true, 100001).cents === 150000 && V.topeDeposito(r, true, 100001).meses === 1.5, 'manda la más reciente, y el tope baja a dólares enteros, nunca hacia arriba');
    const l = V.topeDeposito(r, false, 100000); ok(l.cents === null && l.sabe, 'un local, una bodega o un parqueo no tiene tope');
    await pon('ZZ', 'deposit', 'none', null, 0, 'alw'); ok((await R()).deposit.num === 15 && (await V.reglasVivienda('alw', C)).deposit.mode === 'none', 'la de una ciudad manda allí y solo allí');
    for (const [mode, num, puede, tope, solo] of [['cap', 3500, true, 3500, false], ['cost', null, true, null, true], ['banned', null, false, null, false], ['none', null, true, null, false]]) {
      await pon('ZZ', 'app_fee', mode, num); const a = V.cuotaSolicitud(await R()); ok(a.puede === puede && a.tope === tope && a.soloCosto === solo, `cuota de solicitud «${mode}»`); }
    await pon('ZZ', 'voucher', 'must', null); ok(V.voucherObligatorio(await R()), 'donde rechazar el voucher está prohibido, se sabe');
    await pon('ZZ', 'senior', 'from', 55); ok(V.edadMayores(await R()) === 62, 'la de 55 no se enciende sola');
    await falla(() => pon('ZZ', 'deposit', 'cap', null), 'un tope sin número no entra');
    await falla(() => pon('ZZ', 'eviction', 'court', null, 0, null, 300, '{"es":"Hace falta la orden de un juez."}'), 'el texto de desalojo va en los dos idiomas');
    await falla(() => pon('ZZ', 'deposit', 'cap', 20, 0, null, 900), 'ninguna regla vale más de un año y poco');
    await falla(async () => { await C.query('set local role tolatino_app'); await C.query(`update housing_rules set num = 60`); }, 'la app no cambia una fila');
    await falla(async () => { await C.query('set local role tolatino_app'); await C.query(`delete from housing_rules`); }, 'ni la borra');
    console.log('OK br2-reglas');
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
