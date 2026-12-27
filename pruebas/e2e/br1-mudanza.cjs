// 23 dic (Br-1; docs/diseno/plan/bienes-raices-completa.md, D1 a D7 y D11) · Lo que se paga por una casa, por el camino REAL del panel (acciones-inm.ts: accesoPanel(«cat»), sesión
// real; sin servidor) y su efecto en la base:
//   1. Para mudarse: el tope del depósito es el del estado (PA: 2 meses) y suma el de mascota y el último mes; hasta 4 pagos aparte; la solicitud, solo donde se sabe la regla.
//   2. Un estado sin regla no hereda la de otro: sin solicitud y sin tope inventado. Un local no es vivienda: no tiene tope de vivienda.
//   3. Bajar la renta en la herramienta revisa todos los pagos; subir el depósito respeta el tope.
//   4. La herramienta cambia con qué nace una propiedad nueva y deja quieto lo ya puesto; lo de una se cambia en ella, y nunca en la de otro negocio.
//   5. La cuota sale de la referencia del estado y su tipo de préstamo, con la asociación; al cambiar la referencia el barrido la rehace; sin referencia no hay cuota.
// Precondiciones propias: dueño y negocios nuevos en cada corrida; las referencias de prueba se retiran al final.
// Uso: node pruebas/e2e/br1-mudanza.cjs (la base y DATABASE_URL, como las demás). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const { arnes } = require('../lib/sq2-comun.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
const FUENTE = 'Prueba br1 mudanza';
(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, n1 } = H, A = P.accion('app/panel/acciones-inm');
  // La ciudad de la prueba no se queda en la base (otras pruebas las cuentan): lo suyo pasa a Hazleton y se borra.
  const sinCiudad = async () => {
    const T = (await db.query(`select c.table_name as t from information_schema.columns c join information_schema.tables x using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'city_id' and x.table_type = 'BASE TABLE'`)).rows;
    const c = await db.connect(); // la bitácora no se deja cambiar: sin disparadores, solo aquí, en la base de prueba
    try {
      await c.query(`begin; set local session_replication_role = replica`);
      for (const { t } of T) if (await n1(`select count(*)::int as n from ${t} where city_id = 'br1x'`)) await c.query(`update ${t} set city_id = 'hzl' where city_id = 'br1x'`);
      await c.query(`delete from cities where id = 'br1x'; commit`);
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  };
  const limpiar = async () => { await db.query(`delete from mortgage_references where source = $1`, [FUENTE]); await db.query(`delete from home_cost_references where source = $1`, [FUENTE]); };
  const casa = (o = {}) => ({ deal: 'renta', kind: 'apto', name: { es: 'Prueba br1m', en: '' }, desc: { es: '', en: '' }, fotos: [], beds: 2, baths: 1, sqft: null, rent: 100000, price: null, dep: 0, appFee: 0, fees: [], downPct: null,
    disponible: null, furnished: false, pets: false, s8: false, ssnReq: false, utilities: [], parking: false, laundry: 'no', papers: { es: '', en: '' }, lease: { es: '', en: '' }, mayores: false, addr: '312 Alter St', zip: '18201', soloZona: false,
    visitas: [{ dow: 6, min: 600, on: true }], cupo: 1, ...o });
  const venta = (o = {}) => casa({ deal: 'venta', kind: 'venta_casa', rent: null, price: 20000000, downPct: 10, visitas: [], ...o });
  const pago = (es, cents) => ({ label: { es, en: '' }, cents });
  try {
    await limpiar();
    const d = await H.persona('Rentera'), otro = await H.persona('Otra');
    const PA = (await H.negocio('NEG-INMUEBLE', d, null, 'pro')).id, NJ = (await H.negocio('NEG-INMUEBLE', d, null, 'pro')).id, AJ = (await H.negocio('NEG-INMUEBLE', otro, null, 'pro')).id;
    // Una ciudad de un estado sin reglas ni costos cargados, solo de esta prueba.
    await db.query(`insert into cities (id, name, state, status, timezone, center, tax_rate) select 'br1x', 'Br1 Sin Regla', 'WY', 'off', timezone, center, tax_rate from cities where id = 'hzl' on conflict (id) do nothing`);
    await db.query(`update businesses set city_id = 'br1x' where id = $1`, [NJ]);
    const pl = (id) => q1(`select deposit_cents as dep, app_fee_cents as fee, move_in_cents as mov, jsonb_array_length(fees)::int as pagos, pets, ssn_required as ssn, est_payment_cents as cuota, hoa_cents as hoa, utilities, furnished, available_on::text as disp, rent_cents as rent from property_listings where item_id = $1::bigint`, [id]);
    await P.sesion(d);

    console.log('1 · Para mudarse, con la regla del estado');
    noOk(await A.inmGuardar(PA, 'new', casa({ dep: 200100 })), 'PA: depósito de más de 2 meses');
    noOk(await A.inmGuardar(PA, 'new', casa({ dep: 150000, fees: [pago('Depósito de mascota', 60000)] })), 'PA: depósito y depósito de mascota que juntos pasan de 2 meses');
    noOk(await A.inmGuardar(PA, 'new', casa({ dep: 150000, fees: [{ label: { es: 'Mudanza', en: 'Last month' }, cents: 100000 }] })), 'PA: también si solo lo dice en inglés');
    for (const n of ['Fianza', 'Mes por adelantado', 'Primer y último mes', 'Dep\u006f\u0301sito extra', 'Reserva reembolsable', 'Key money', 'Caución', 'Apartado', 'Último pago']) noOk(await A.inmGuardar(PA, 'new', casa({ dep: 200000, fees: [pago(n, 50000)] })), `PA: con el depósito en el tope, «${n}» también cuenta`);
    for (const n of ['Limpieza', 'Parqueo por mes', 'Parqueo reservado']) ok((await A.inmGuardar(PA, 'new', casa({ dep: 200000, fees: [pago(n, 50000)] }))).ok, `y «${n}» no`);
    noOk(await A.inmGuardar(PA, 'new', casa({ fees: [pago('Zelle 5705551234', 5000)] })), 'un número de cuenta o de teléfono en el nombre de un pago');
    noOk(await A.inmGuardar(PA, 'new', casa({ fees: [1, 2, 3, 4, 5].map((n) => pago(`Pago ${n}`, 1000)) })), 'cinco pagos aparte');
    noOk(await A.inmGuardar(PA, 'new', casa({ fees: [pago('Limpieza', 100100)] })), 'un pago aparte de más de un mes');
    const a = await A.inmGuardar(PA, 'new', casa({ dep: 100000, appFee: 4000, fees: [pago('Último mes', 70000), pago('Depósito de mascota', 30000), pago('Limpieza', 15000)] }));
    ok(a.ok, `PA: depósito, último mes y mascota que suman justo 2 meses, más limpieza (${JSON.stringify(a.mensaje ?? '')})`);
    igual(await pl(a.id).then((x) => [x.mov, x.pagos]), [319000 - 4000 + 4000, 3], '«Para mudarte» suma renta, depósito, solicitud y los tres pagos');
    const viejo = await A.inmGuardar(PA, 'new', { ...casa({ dep: 0 }), fees: undefined, fee: pago('Llaves', 5000) });
    ok(viejo.ok && (await pl(viejo.id)).pagos === 1, 'una pantalla abierta de antes (un solo pago) sigue guardando');

    console.log('2 · Un estado sin regla');
    noOk(await A.inmGuardar(NJ, 'new', casa({ appFee: 2000 })), 'sin regla del estado no hay cuota de solicitud');
    const nj = await A.inmGuardar(NJ, 'new', casa({ dep: 250000 })); ok(nj.ok, 'ni se le pone el tope de otro estado');
    noOk(await A.inmGuardar(NJ, 'new', casa({ dep: 700000 })), 'pero hay un límite de cordura');
    const lo = await A.inmGuardar(PA, 'new', casa({ kind: 'local', dep: 300000, appFee: 10000, visitas: [] })); ok(lo.ok, 'un local no es vivienda: 3 meses de depósito');

    console.log('3 · La herramienta revisa lo mismo');
    noOk(await A.inmHerramienta(PA, { renta: { item: a.id, cents: 97500 } }), 'bajar la renta deja los depósitos sobre el tope');
    igual((await pl(a.id)).rent, 100000, 'y la renta no cambió');
    noOk(await A.inmHerramienta(PA, { deposito: { item: a.id, cents: 102500 } }), 'subir el depósito cuando los otros ya llegan al tope');
    ok((await A.inmHerramienta(PA, { deposito: { item: a.id, cents: 80000 } })).ok && (await A.inmHerramienta(PA, { renta: { item: a.id, cents: 97500 } })).ok, 'bajando primero el depósito, sí');
    igual((await pl(a.id)).mov, 97500 + 80000 + 4000 + 115000, 'y «Para mudarte» se rehace');

    await db.query(`update property_listings set status = 'hidden', deposit_cents = 300000 where item_id = $1::bigint`, [viejo.id]);
    noOk(await A.inmEstado(PA, viejo.id, 'available'), 'volver a publicar una que hoy pasa del tope');
    await db.query(`update property_listings set deposit_cents = 200000 where item_id = $1::bigint`, [viejo.id]); ok((await A.inmEstado(PA, viejo.id, 'available')).ok, 'dentro del tope, sí');
    console.log('3b · Lo escrito se lee igual que en toda la app');
    const t1 = await A.inmGuardar(PA, 'new', casa({ rent: '1,250', dep: '$1,250', appFee: '0', sqft: '1,100', fees: [pago('Limpieza', '100')] }));
    igual(await pl(t1.id).then((x) => [x.rent, x.dep, x.mov]), [125000, 125000, 260000], '«1,250» son $1,250, no $1.25 ni $125,000');
    for (const [r, m] of [['1.250', 'puede ser 1.25 o 1250: se pregunta'], ['1250.50', 'los centavos se dicen, no se redondean'], ['-1000', 'un signo'], ['mil', 'letras'], ['', 'vacío'], ['0', 'cero'], ['200000', 'más del límite']]) noOk(await A.inmGuardar(PA, 'new', casa({ rent: r })), `renta «${r}»: ${m}`);
    noOk(await A.inmGuardar(PA, 'new', casa({ dep: '12,50.0' })), 'un depósito que no se entiende'); noOk(await A.inmGuardar(PA, 'new', casa({ fees: [pago('Limpieza', '1.500')] })), 'un pago aparte que no se entiende'); noOk(await A.inmGuardar(PA, 'new', casa({ sqft: '1.100' })), 'pies cuadrados que no se entienden');
    const diez = casa({ rent: '12500', dep: '0', fees: [] }), q = await A.inmGuardar(PA, t1.id, diez);
    ok(q.ok === false && q.confirma?.length === 1 && q.confirma[0].antes === 125000 && q.confirma[0].ahora === 1250000 && (await pl(t1.id)).rent === 125000, 'diez veces la renta: pide confirmar con el antes y el después, y no guarda');
    noOk(await A.inmGuardar(PA, t1.id, diez, [{ campo: 'renta', antes: 125000, ahora: 999900 }]), 'una confirmación de otro precio no vale');
    ok((await A.inmGuardar(PA, t1.id, diez, q.confirma)).ok && (await pl(t1.id)).rent === 1250000, 'confirmado ese cambio, se guarda');

    console.log('4 · Lo de cada propiedad');
    const con = await A.inmGuardar(PA, 'new', casa({ pets: true, ssnReq: true, utilities: ['gas'] }));
    for (const x of [{ pets: true }, { pets: false }, { sinSsn: false }, { sinSsn: true }, { util: true }, { util: false }, { mueble: true }, { mueble: false }]) ok((await A.inmHerramienta(PA, x)).ok, `tocar «las nuevas»: ${JSON.stringify(x)}`);
    igual(await pl(con.id).then((x) => [x.pets, x.ssn, x.utilities, x.furnished]), [true, true, ['gas'], false], 'no cambia nada en la que ya estaba');
    igual((await pl(a.id)).pets, false, 'ni en la otra');
    ok((await A.inmHerramienta(PA, { req: { item: con.id, pets: false, util: true } })).ok, 'lo de una se cambia en ella');
    igual(await pl(con.id).then((x) => [x.pets, x.ssn, [...x.utilities].sort()]), [false, true, ['agua', 'gas', 'internet', 'luz']], 'solo lo que se tocó');
    noOk(await A.inmHerramienta(PA, { req: { item: con.id, libre: '2031-01-01' } }), 'una fecha que no se ofrece');
    await P.sinSesion(); await P.sesion(otro); await A.inmGuardar(AJ, 'new', casa());
    noOk(await A.inmHerramienta(AJ, { req: { item: con.id, pets: true } }), 'la propiedad de otro negocio');
    noOk(await A.inmHerramienta(PA, { req: { item: con.id, pets: true } }), 'ni entrando con el id de ese negocio');
    igual((await pl(con.id)).pets, false, 'sigue como la dejó su dueña');
    await P.sinSesion(); await P.sesion(d);

    console.log('5 · La cuota estimada');
    const ref = (loan, bp) => db.query(`insert into mortgage_references (loan, rate_bp, months, mi_bp, as_of, expires_on, source) values ($1, $2, 360, 60, current_date - 1, current_date + 20, $3)`, [loan, bp, FUENTE]);
    await db.query(`insert into home_cost_references (scope, tax_bp, insurance_bp, as_of, expires_on, source) values ('PA', 120, 36, current_date - 1, current_date + 200, $1)`, [FUENTE]);
    await ref('casa', 600);
    const v1 = await A.inmGuardar(PA, 'new', venta()), v2 = await A.inmGuardar(PA, 'new', venta({ hoa: 25000 })), v3 = await A.inmGuardar(PA, 'new', venta({ kind: 'multi' })), v4 = await A.inmGuardar(NJ, 'new', venta());
    // $200,000 con 10 %: $180,000 al 6 % a 30 años = $1,079; impuesto $200; seguro $60; seguro hipotecario $90.
    igual((await pl(v1.id)).cuota, 142900, 'casa de $200,000 con 10 %: $1,079 + $200 + $60 + $90 = $1,429');
    igual((await pl(v2.id)).cuota, 167900, 'con asociación de $250, $1,679');
    igual((await pl(v3.id)).cuota, null, 'un edificio no usa la tasa de una casa: sin la suya, sin cuota');
    igual((await pl(v4.id)).cuota, null, 'un estado sin costos cargados: sin cuota');
    noOk(await A.inmGuardar(PA, 'new', venta({ hoa: 600000 })), 'una asociación de $6,000 al mes');
    await db.query(`update mortgage_references set rate_bp = 700 where source = $1 and loan = 'casa'`, [FUENTE]);
    const { rehacerCuotas } = cargarApp('apps/web/lib/inmuebles.ts', { 'apps/web/lib/db.ts': { db: () => db } });
    const antes = (await q1(`select updated_at::text as u from property_listings where item_id = $1::bigint`, [v1.id])).u;
    igual(await rehacerCuotas(db, PA), 2, 'al cambiar la tasa se rehacen las dos casas');
    igual((await pl(v1.id)).cuota, 119800 + 35000, 'al 7 %: $1,198 + $350');
    igual((await q1(`select updated_at::text as u from property_listings where item_id = $1::bigint`, [v1.id])).u, antes, 'sin tocar la versión que vio el equipo');
    igual(await rehacerCuotas(db, PA), 0, 'la segunda vez no hay nada que rehacer');
    // El repaso de cada día: tocar algo en el panel no lo da por hecho.
    await db.query(`update inm_settings set derived_on = null where business_id = $1`, [PA]); await A.inmHerramienta(PA, { pets: true });
    igual((await q1(`select derived_on::text as d from inm_settings where business_id = $1`, [PA])).d, null, 'con el repaso pendiente, tocar el panel no lo quita de la cola');
    await db.query(`update mortgage_references set as_of = current_date - 40, expires_on = current_date - 10 where source = $1`, [FUENTE]);
    const hay = await n1(`select count(*)::int as n from mortgage_references where loan = 'casa' and source <> $1 and expires_on >= current_date`, [FUENTE]);
    await rehacerCuotas(db, PA); ok(hay > 0 || (await pl(v1.id)).cuota === null, 'vencida y sin otra: la casa queda sin cuota, no con la vieja');
  } finally { await limpiar(); await sinCiudad(); }
  await H.fin();
})().catch((e) => { console.error(e); process.exit(1); });
