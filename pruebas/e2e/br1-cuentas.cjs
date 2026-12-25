// 23 dic (Br-1; plan docs/diseno/plan/bienes-raices-completa.md, D1 a D4, D9 y D10) · Las cuentas de Bienes Raíces en el SERVIDOR real, en una transacción que se deshace:
//   1. la cuota: cada parte y el total, el seguro hipotecario solo con menos del 20 %, la asociación, la casa móvil con lo suyo;
//   2. la referencia: sin fila, vencida, de otro estado o con fecha futura = sin cuota; manda la más reciente, y si esa venció no vuelve la anterior;
//   3. Buscar casa: un grupo por búsqueda, lo que el dueño quitó no sale, lo de mayores solo ya revisado, y el cursor no repite ni pierde ninguna.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/br1-cuentas.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  const DB = { db: () => ({ query: (t, p) => C.query(t, p) }) }, st = { 'apps/web/lib/db.ts': DB }, L = (f) => cargarApp(`apps/web/lib/${f}.ts`, st);
  const v1 = async (t, p) => (await C.query(t, p)).rows[0];
  try {
    await C.query('begin');
    console.log('1 · La cuota');
    const { cuotaCasa, prestamoDe } = L('cuota-casa');
    const R = { tasaBp: 600, meses: 360, miBp: 60, impuestoBp: 120, seguroBp: 36 };
    // $200,000 con 10 %: $180,000 al 6 % a 30 años = $1,079.19 (tabla de amortización); impuesto $200; seguro $60; hipotecario $90.
    const a = cuotaCasa(20000000, 10, R, 5000);
    ok(a.prestamo === 107900 && a.impuesto === 20000 && a.seguro === 6000 && a.hipotecario === 9000 && a.asociacion === 5000 && a.enganche === 2000000, 'cada parte de la cuota sale bien');
    ok(a.total === 107900 + 20000 + 6000 + 9000 + 5000, 'el total es la suma de las partes que se ven');
    ok(cuotaCasa(20000000, 20, R, 0).hipotecario === 0 && cuotaCasa(20000000, 19.5, R, 0).hipotecario > 0, 'el seguro hipotecario solo entra con menos del 20 %');
    const sin = cuotaCasa(20000000, 10, R, null); ok(sin.asociacion === null && sin.total === a.total - 5000, 'sin saber la asociación no se inventa: queda nula y no suma');
    ok(cuotaCasa(12000000, 0, { ...R, tasaBp: 0 }, 0).prestamo === 33300, 'una tasa de 0 no rompe la cuenta');
    ok(cuotaCasa(0, 10, R, 0) === null && cuotaCasa(100, 100, R, 0) === null, 'sin precio o sin préstamo no hay cuota');
    ok(prestamoDe('movil') === 'movil' && prestamoDe('multi') === 'multi' && prestamoDe('venta_casa') === 'casa' && prestamoDe('terreno') === null && prestamoDe('local') === null, 'la casa móvil y el edificio no usan el préstamo de una casa');

    console.log('2 · La referencia');
    const { referenciasCuota } = L('cuota-referencia');
    const ci = await v1(`select id, state, (now() at time zone timezone)::date::text as hoy from cities where state is not null order by (status = 'on') desc, cities.id limit 1`);
    await C.query(`update cities set state = 'ZZ' where id = $1`, [ci.id]); // un estado sin ninguna referencia: la semilla no puede ayudar a pasar
    const tasa = (loan, bp, dias, dura = 30) => C.query(`insert into mortgage_references (loan, rate_bp, months, mi_bp, as_of, expires_on, source) values ($1, $2, 360, 60, $3::date + $4::int, $3::date + $4::int + $5::int, 'Prueba')`, [loan, bp, ci.hoy, dias, dura]);
    const costo = (scope, dias, dura = 300) => C.query(`insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source) values ($1, 120, 36, $2::date + $3::int, $2::date + $3::int + $4::int, 'Prueba')`, [scope, ci.hoy, dias, dura]);
    await tasa('casa', 601, 0);
    ok(!(await referenciasCuota(ci.id)).casa, 'un estado sin su fila no tiene cuota, aunque otros la tengan');
    await costo('ZY', 0); ok(!(await referenciasCuota(ci.id)).casa, 'la de otro estado no vale');
    await costo('ZZ', 0);
    const r1 = (await referenciasCuota(ci.id)).casa; ok(r1.tasaBp === 601 && r1.impuestoBp === 120 && r1.estado === 'ZZ' && r1.fecha === ci.hoy && r1.fuente === 'Prueba', 'con las dos, sale con su fecha y su fuente');
    await tasa('casa', 999, 1); ok((await referenciasCuota(ci.id)).casa.tasaBp === 601, 'la de mañana todavía no cuenta');
    await tasa('casa', 702, 0); ok((await referenciasCuota(ci.id)).casa.tasaBp === 702, 'manda la última que se puso');
    await C.query(`insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source) select 'ZX', 120, 36, $1::date - 40, $1::date + 100, 'Prueba'`, [ci.hoy]);
    await C.query(`insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source) select 'ZX', 130, 36, $1::date - 30, $1::date - 1, 'Prueba'`, [ci.hoy]);
    await C.query(`update cities set state = 'ZX' where id = $1`, [ci.id]);
    ok(!(await referenciasCuota(ci.id)).casa, 'si la última venció, no hay cuota: no vuelve la anterior');
    const mal = async (q, p) => { await C.query('savepoint m'); try { await C.query(q, p); return false; } catch { return true; } finally { await C.query('rollback to savepoint m'); } };
    ok(await mal(`insert into mortgage_references (loan, rate_bp, months, mi_bp, as_of, expires_on, source) values ('casa', 600, 360, 60, current_date, current_date + 61, 'Prueba')`), 'una tasa no puede valer más de 60 días');

    console.log('3 · Buscar casa');
    const { buscarCasas } = L('inventario-buscar'), { GRUPOS_CASA } = L('inventario-grupos');
    const N = await v1(`select b.id, b.city_id from businesses b where b.category_id = 'NEG-INMUEBLE' and b.status = 'active' order by b.id limit 1`);
    const casa = async (kind, cents, o = {}) => { const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, sort) values ($1, 'svc', $2::jsonb, $3, 'renta', $4, 0) returning id::text`, [N.id, JSON.stringify({ es: 'Prueba br1 ' + kind, en: 'x' }), cents, o.sell !== false])).id;
      await C.query(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, addr_public, senior_62, senior_status) values ($1, $2, $3, $4, $5, false, $6, $7)`, [id, N.id, N.city_id, kind, cents, kind === 'mayores', o.st ?? 'none']); return id; };
    const todas = async (grupo, n = 200) => { const F = []; let c = null; do { const r = await buscarCasas(N.city_id, { modo: 'renta', recamaras: 0, max: null, grupo }, c, n); F.push(...r.filas); c = r.mas; } while (c); return F; };
    const apto = await casa('apto', 90000), otro = await casa('apto', 90000), cocina = await casa('cocina', 2500), salon = await casa('salon', 50000), local = await casa('local', 80000);
    const retirada = await casa('apto', 91000, { sell: false }), may = await casa('mayores', 70000, { st: 'review' }), mayOk = await casa('mayores', 71000, { st: 'ok' });
    const V = (await todas()).map((x) => x.id);
    ok(V.includes(apto) && ![cocina, salon, local].some((x) => V.includes(x)), 'Vivienda (la de siempre) no trae la cocina por hora, el salón ni el local');
    ok((await todas('cocina')).some((x) => x.id === cocina) && (await todas('salon')).some((x) => x.id === salon) && (await todas('local')).some((x) => x.id === local), 'cada uno sale en su grupo');
    for (const g of Object.keys(GRUPOS_CASA)) { const F = await todas(g); if (F.some((x) => !GRUPOS_CASA[g].kinds.includes(x.d.kind))) throw new Error('ASSERT el grupo ' + g + ' trae otra cosa'); }
    ok(true, 'ningún grupo trae un tipo que no es suyo');
    ok(!V.includes(retirada), 'lo que el dueño quitó de la venta no sale');
    ok(!V.includes(may) && V.includes(mayOk), 'una vivienda para mayores sale solo cuando el equipo la revisó');
    const uno = (await todas('vivienda', 1)).map((x) => x.id);
    ok(uno.length === V.length && new Set(uno).size === V.length && uno.includes(apto) && uno.includes(otro), 'de una en una salen todas, sin repetir ni perder las del mismo precio');
    console.log('OK br1-cuentas');
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e.stack ?? e); process.exit(1); });
