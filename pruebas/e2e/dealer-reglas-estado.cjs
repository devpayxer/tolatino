// 24 dic (Va-1f; D9, DG, GU) · Lo que cada estado permite a un dealer (dealer_rules, 1051), por las acciones REALES contra la base:
//   1. El tope del cargo depende del estado y de cómo hace los papeles; sin decirlo vale el más bajo. La base también lo rechaza.
//   2. Sin regla, el dealer no pone ni sube su cargo (sí lo baja), y no sale ningún pago. Nunca se usa la de otro estado.
//   3. La tasa máxima cambia con el año del carro: un pago que la pasa no sale ni se guarda, y se dice por qué.
//   4. El Admin pone una regla con su fuente: los cargos que pasan bajan en la misma transacción, con auditoría; quien no es Admin, no.
//   0. Sin el impuesto de su ciudad, el carro queda en borrador y sale solo cuando llega.
//   5. El aviso al equipo: una vez por motivo, solo de estados con dealers.
// Trabaja en un estado de prueba propio (una ciudad suya, sin negocios de la semilla) y lo deja sin reglas. Imprime ✓ / ✗. Uso: node pruebas/e2e/dealer-reglas-estado.cjs
const { arnes } = require('../lib/sq2-comun.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk } = H;
  const A = P.accion('app/panel/acciones-autos'), L = P.accion('lib/autos'), R = P.accion('lib/admin-dealer-estado'), C = cargar('apps/web/lib/autos-comun.ts');
  // La acción del Super Admin por su camino real (sesión, rol, segundo paso y auditoría): solo la petición, la base y el refresco de la página son de la prueba.
  const hdr = { cookies: async () => ({ get: (n) => (P.jar[n] ? { value: P.jar[n] } : undefined), set: (n, v) => { P.jar[n] = v; }, delete: (n) => { delete P.jar[n]; } }), headers: async () => P.cabeceras };
  const AD = cargarApp('apps/web/app/admin/acciones-dealer-estado.ts', { 'next/cache': { revalidatePath() {} }, 'next/headers': hdr, 'apps/web/lib/db.ts': P.D, 'apps/web/lib/app-nativa-comun.ts': { leerRotulo: () => null } });
  const ST = 'ND', CIU = 'dlrx', anio = new Date().getUTCFullYear();
  const vin = (a) => { const LET = 'ABCDEFGHJKLMNPRSTVWXY123456789', serie = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), base = `1HGCM8260${LET[(a - 1980) % 30]}A${serie}`;
    for (const d of '0123456789X') { const v = base.slice(0, 8) + d + base.slice(9); if (C.vinValido(v) && C.anioCoincide(v, a)) return v; } throw new Error('no armé un VIN válido'); };
  const carro = (a, o = {}) => ({ vin: vin(a), year: a, make: 'Honda', model: 'Civic', trim: 'LX', body: 'carro', miles: 82000, hours: null, trans: 'automatica', fuel: 'gasolina', drive: 'fwd', title: 'limpio', history: false, historySrc: '',
    inspeccion: false, warranty: 'como_esta', wMonths: null, wMiles: null, street: true, cdl: false, price: 1500000, desc: { es: '', en: '' }, fotos: [], ...o });
  const regla = (o) => ({ st: ST, topic: 'doc_fee', mode: 'cap', num: '200', alt: '300', years: '', desde: hoy, fuente: 'Prueba sq2', url: '', ...o });
  const limpia = async () => { await db.query(`delete from dealer_rules where scope = $1`, [ST]); };
  let hoy = '', equipo = [];
  try {
    await db.query(`insert into cities (id, name, state, status, timezone, center, tax_rate) select $1, 'Dealer Sin Regla', $2, 'off', timezone, center, tax_rate from cities where id = 'hzl' on conflict (id) do nothing`, [CIU, ST]);
    if ((await q1(`select to_regclass('formas_por_lugar') is not null as hay`)).hay) await db.query(`insert into formas_por_lugar (forma, state, abierta, reason) select 'auto_financiamiento', $1, true, 'Prueba: aquí se mira la regla del dealer, no la forma' where not exists (select 1 from formas_por_lugar where forma = 'auto_financiamiento' and state = $1 and city_id is null)`, [ST]);
    await limpia();
    hoy = (await R.reglasDealerAdmin()).hoy;
    const dueno = await H.persona('Dueno'), jefe = await H.persona('Admin'), mod = await H.persona('Mod'); equipo = [jefe, mod];
    await db.query(`update users set phone_verified_at = now() where id = any($1::uuid[])`, [[dueno, jefe, mod]]);
    await db.query(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}'), ($2::uuid, 'moderador', '{}')`, [jefe, mod]);
    await db.query(`insert into staff_mfa_pruebas (phone, note) select phone, 'dealer-reglas-estado' from users where id = any($1::uuid[]) on conflict do nothing`, [[jefe, mod]]); // el segundo paso, como el equipo de pruebas
    const B = (await H.negocio('NEG-DEALER', dueno, null, 'pro')).id; await db.query(`update businesses set city_id = $2 where id = $1`, [B, CIU]);
    const ds = () => q1(`select doc_fee_cents as fee, doc_electronic as elec from dealer_settings where business_id = $1`, [B]);
    const car = (id) => q1(`select doc_fee_cents as fee, est_apr_bp as apr, est_payment_cents as pago, otd_cents as otd, price_cents + tax_cents + coalesce(tags_cents, 0) + doc_fee_cents as suma from vehicle_listings where item_id = $1::bigint`, [id]);

    console.log('0 · Sin el impuesto de su ciudad, el carro queda en borrador (S12)');
    await P.sesion(dueno);
    const est = async (id) => { const z = await q1(`select status as s, waits_tax as e, tax_bp as t from vehicle_listings where item_id = $1::bigint`, [id]); return [z.s, z.e, z.t]; };
    const d1 = await A.autosGuardar(B, 'new', carro(2014)), d2 = await A.autosGuardar(B, 'new', carro(2013));
    igual([d1.ok, d1.puerta ?? null, d2.ok], [true, null, true], 'se guardan, y sin total'); igual(await est(d1.id), ['hidden', true, 0], 'en borrador');
    noOk(await A.autosEstado(B, d1.id, 'lot'), 'no se puede poner en el lote'); let cb = ''; try { await db.query(`update vehicle_listings set status = 'lot' where item_id = $1::bigint`, [d1.id]); } catch (e) { cb = e.code; } igual(cb, '23514', 'la base tampoco deja');
    ok((await A.autosGuardar(B, d1.id, carro(2014, { price: 1000000 }))).ok, 'se corrige y sigue en borrador'); igual(await est(d1.id), ['hidden', true, 0], 'igual que antes');
    ok((await A.autosEstado(B, d1.id, 'hidden')).ok, 'el dealer lo oculta a mano'); igual(await est(d1.id), ['hidden', false, 0], 'y deja de esperar');
    noOk(await A.autosEstado(B, d1.id, 'lot'), 'pide que salga: todavía no'); igual(await est(d1.id), ['hidden', true, 0], 'pero vuelve a esperar');
    ok((await A.autosEstado(B, d2.id, 'sold')).ok, 'uno se vende antes');
    await R.avisarReglasDealer(); const av0 = await q1(`select body as b, href as h from notifications where user_id = $1::uuid and ref_kind = 'dealer_regla_revisar' and ref_id = $2`, [jefe, `${ST}:tax:${CIU}`]); ok(/Dealer Sin Regla/.test(av0?.b ?? ''), 'el equipo se entera de que falta');
    await db.query(`insert into tax_rules (city_id, category_id, parts_bp, labor_bp) select $1, 'NEG-DEALER', 400, 0 where not exists (select 1 from tax_rules where city_id = $1 and category_id = 'NEG-DEALER')`, [CIU]);
    await L.recalcularTodosPorLotes(); igual([await est(d1.id), (await est(d2.id))[0]], [['lot', false, 400], 'sold'], 'al ponerlo, el borrador sale solo con su total; el vendido se queda vendido');
    igual((await car(d1.id)).otd, 1040000, 'precio más 4 %'); await db.query(`update vehicle_listings set status = 'sold' where item_id = $1::bigint`, [d1.id]);
    await db.query(`delete from notifications where ref_kind = 'dealer_regla_revisar' and ref_id like $1`, [`${ST}:%`]).catch(() => undefined);

    console.log('1 · Sin regla del estado, no se inventa ninguna (DG)');
    await P.sesion(dueno);
    const c1 = await A.autosGuardar(B, 'new', carro(2015)); ok(c1.ok, 'el carro se guarda');
    const hay = Number((await q1(`select count(*)::int as n from dealer_rules where scope <> $1 and as_of <= current_date and expires_on > current_date`, [ST])).n);
    ok(hay >= 0 && (await q1(`select dealer_tope($1, true) as t, dealer_regla($1, 'max_rate') as r`, [CIU])).t === null, `la base no da el tope de otro estado (hay ${hay} reglas de otros)`);
    noOk(await A.autosHerramienta(B, { cargo: 5000 }), 'el dealer no pone un cargo');
    ok((await A.autosHerramienta(B, { fin: true })).ok && (await A.autosHerramienta(B, { pago: { aprBp: 900, meses: 36, enganche: 150000 } })).ok, 'pone su ejemplo de pago');
    igual((await car(c1.id)).pago, null, 'pero ningún carro lo enseña: no se sabe la tasa máxima');
    const t0 = await A.autosTotal(B, 1500000, { placas: null, body: 'carro', calle: true, plan: null, anio: 2015 }); igual([t0.est, t0.no], [null, { apr: 900, max: null }], 'y el editor dice por qué');

    let sr = ''; try { await db.query(`update dealer_settings set doc_fee_cents = doc_fee_cents + 100 where business_id = $1`, [B]); } catch (e) { sr = e.code; } igual(sr, '23514', 'la base tampoco deja subir un cargo sin la regla');
    console.log('2 · El Admin pone las reglas');
    await P.sinSesion(); await P.sesion(mod); const n1 = await AD.reglaDealerPoner(regla(), 'Prueba'); ok(!n1.ok && /Solo un Admin/.test(n1.mensaje), 'quien no es Admin no puede');
    await P.sinSesion(); await P.sesion(jefe);
    for (const [o, t] of [[{ st: 'ZZ' }, 'un estado que no existe'], [{ topic: 'otro' }, 'una regla que no existe'], [{ num: '99999' }, 'un tope disparatado'], [{ alt: '' }, 'sin el electrónico'], [{ fuente: '' }, 'sin fuente'], [{ desde: '2199-01-01' }, 'una fecha que no llega'], [{ url: 'http://x.com' }, 'un enlace sin https'], [{ topic: 'max_rate', num: '18', alt: '21', years: '' }, 'una tasa sin los años']])
      ok(!(await AD.reglaDealerPoner(regla(o), 'Prueba')).ok, `no entra ${t}`);
    ok(!(await AD.reglaDealerPoner(regla(), '')).ok, 'ni sin motivo');
    igual(Number((await q1(`select count(*)::int as n from dealer_rules where scope = $1`, [ST])).n), 0, 'y nada quedó');
    ok((await AD.reglaDealerPoner(regla(), 'Regla de prueba')).ok, 'el tope: $200 en papel, $300 por vía electrónica');
    ok((await AD.reglaDealerPoner(regla({ topic: 'max_rate', num: '18', alt: '21.5', years: '2' }), 'Regla de prueba')).ok, 'la tasa: 18 % hasta 2 años, 21.5 % después');
    ok(!(await AD.reglaDealerPoner(regla({ topic: 'car_tax', num: '6.625', alt: '' }), 'Prueba')).ok, 'el impuesto de carros pide decir si el cambio lo baja');
    ok((await AD.reglaDealerPoner(regla({ topic: 'car_tax', num: '6.625', alt: '1' }), 'Regla de prueba')).ok, 'el impuesto de carros del estado'); igual(Number((await q1(`select num as n from dealer_rules where scope = $1 and topic = 'car_tax'`, [ST])).n), 6625, 'sin redondear');
    igual(Number((await q1(`select count(*)::int as n from audit_entries where action = 'catalogo.dealer_regla.poner' and actor_id = $1`, [jefe])).n), 3, 'cada una con su auditoría');

    const vieja = await AD.reglaDealerPoner(regla({ num: '100', alt: '100', desde: (await q1(`select (as_of - 3)::text as d from dealer_rules where scope = $1 and topic = 'doc_fee'`, [ST])).d }), 'Prueba');
    ok(!vieja.ok && /seguiría mandando/.test(vieja.mensaje), 'una regla con fecha anterior a la que manda no entra');

    console.log('3 · El tope según cómo hace los papeles');
    await P.sinSesion(); await P.sesion(dueno);
    igual((await car(c1.id)).pago > 0, true, 'con la tasa puesta, el ejemplo ya sale');
    ok((await A.autosHerramienta(B, { cargo: 20000 })).ok, 'en papel, hasta $200'); noOk(await A.autosHerramienta(B, { cargo: 25000 }), '$250 no');
    ok((await A.autosHerramienta(B, { elec: true })).ok && (await A.autosHerramienta(B, { cargo: 30000 })).ok, 'por vía electrónica, $300'); noOk(await A.autosHerramienta(B, { cargo: 35000 }), '$350 no');
    igual([(await car(c1.id)).fee, (await car(c1.id)).otd], [30000, (await car(c1.id)).suma], 'el carro lo lleva en su total');
    let cae = ''; try { await db.query(`update vehicle_listings set doc_fee_cents = 30100, otd_cents = otd_cents + 100 where item_id = $1::bigint`, [c1.id]); } catch (e) { cae = e.code; } igual(cae, '23514', 'la base tampoco lo deja pasar');
    cae = ''; try { await db.query(`update dealer_settings set doc_electronic = false where business_id = $1`, [B]); } catch (e) { cae = e.code; } igual(cae, '23514', 'ni cambiar a papel dejando el cargo de antes');
    ok((await A.autosHerramienta(B, { elec: false })).ok, 'vuelve a papel'); igual([(await ds()).fee, (await car(c1.id)).fee], [20000, 20000], 'y su cargo y el del carro bajan a $200 en el mismo toque');

    console.log('4 · La tasa máxima según el año del carro (D9)');
    const nuevo = await A.autosGuardar(B, 'new', carro(anio - 1)); ok(nuevo.ok, 'un carro del año pasado');
    noOk(await A.autosHerramienta(B, { pago: { aprBp: 2200, meses: 36, enganche: 150000 } }), 'el ejemplo general no pasa de la más alta del estado');
    ok((await A.autosHerramienta(B, { pago: { aprBp: 2000, meses: 36, enganche: 150000 } })).ok, 'un ejemplo general al 20 %');
    igual([(await car(c1.id)).apr, (await car(nuevo.id)).apr], [2000, null], 'sale en el de 2015 y no en el reciente');
    const t1 = await A.autosTotal(B, 1500000, { placas: null, body: 'carro', calle: true, plan: null, anio: anio - 1 }); igual(t1.no, { apr: 2000, max: 1800 }, 'el editor dice cuánto permite');
    const p1 = await A.autosGuardar(B, 'new', carro(anio - 1, { plan: { down: 150000, months: 36, aprBp: 1900 } })); noOk(p1, 'un plan propio al 19 % en un carro reciente no se guarda'); ok(/18 %/.test(p1.mensaje?.es ?? ''), 'y lo dice con el número');
    ok((await A.autosGuardar(B, 'new', carro(anio - 2, { plan: { down: 150000, months: 36, aprBp: 1800 } }))).ok, 'justo en el tope, sí');

    console.log('5 · Bajar el tope baja a los que pasan');
    await P.sinSesion(); await P.sesion(jefe);
    const b1 = await AD.reglaDealerPoner(regla({ num: '150', alt: '180' }), 'Ajuste de prueba'); ok(b1.ok && /1 dealer/.test(b1.mensaje), 'el Admin ve cuántos bajaron');
    igual([(await ds()).fee, (await car(c1.id)).fee, (await car(c1.id)).otd === (await car(c1.id)).suma], [15000, 15000, true], 'su cargo y cada carro, ya con el total nuevo');
    igual(Number((await q1(`select count(*)::int as n from audit_entries where action = 'autos.cargo.bajado_al_tope' and target_id = $1`, [B])).n), 1, 'con su auditoría');
    let toca = ''; const cx = await db.connect(); try { await cx.query('begin'); await cx.query('set local role tolatino_app'); await cx.query(`update dealer_rules set num = 1 where scope = $1`, [ST]); } catch (e) { toca = e.code; } finally { await cx.query('rollback'); cx.release(); } igual(toca, '42501', 'la app no cambia una regla puesta');

    console.log('6 · El aviso al equipo');
    const avisos = () => q1(`select count(*)::int as n, max(body) as b from notifications where user_id = $1::uuid and ref_kind = 'dealer_regla_revisar' and ref_id like $2`, [jefe, `${ST}:%`]);
    await R.avisarReglasDealer(); igual((await avisos()).n, 0, 'con las reglas al día no avisa');
    await limpia(); await db.query(`insert into dealer_rules (scope, topic, mode, num, alt, as_of, expires_on, source) values ($1, 'doc_fee', 'cap', 15000, 18000, make_date($2::int, 12, 31), make_date($2::int, 12, 31) + 400, 'Prueba sq2')`, [ST, Number(hoy.slice(0, 4)) - 1]);
    await db.query(`insert into dealer_rules (scope, topic, mode, as_of, expires_on, source) values ($1, 'max_rate', 'none', $2::date - 1, $2::date + 300, 'Prueba sq2'), ($1, 'car_tax', 'none', $2::date - 1, $2::date + 300, 'Prueba sq2')`, [ST, hoy]);
    await db.query(`delete from notifications where ref_kind = 'dealer_regla_revisar' and ref_id like $1`, [`${ST}:%`]).catch(() => undefined);
    await R.avisarReglasDealer(); const v1 = await avisos(); igual(v1.n, 1, 'el tope es del año pasado: un aviso al Admin'); ok(/año pasado/.test(v1.b ?? ''), 'que dice por qué');
    await R.avisarReglasDealer(); igual((await avisos()).n, 1, 'y no se repite');
  } catch (e) { H.cae(e); } finally {
    await limpia().catch(() => undefined);
    await db.query(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [equipo]).catch(() => undefined);
    // Se va la ciudad de prueba; sus negocios, cerrados y de vuelta a una que se queda.
    for (const t of ['vehicle_listings', 'dealer_settings', 'class_groups']) await db.query(`update ${t} set city_id = 'hzl' where city_id = $1`, [CIU]).catch(() => undefined);
    await db.query(`update businesses set status = 'closed', city_id = 'hzl' where city_id = $1`, [CIU]).catch((e) => console.log('  (cerrar:', e.message, ')'));
    // Solo las filas de la ciudad de prueba (su impuesto y el historial de precios, 1168): son tablas solo de inserción.
    await P.D.tx(async (c) => { await c.query('set local session_replication_role = replica'); await c.query(`delete from tax_rules where city_id = $1`, [CIU]); await c.query(`update item_price_log set city_id = 'hzl' where city_id = $1`, [CIU]); }).catch((e) => console.log('  (impuesto:', e.message, ')'));
    ok(await db.query(`delete from cities where id = $1`, [CIU]).then(() => true, (e) => (console.log('  (ciudad:', e.message, ')'), false)), 'la ciudad de prueba se va');
  }
  await H.fin();
})();
