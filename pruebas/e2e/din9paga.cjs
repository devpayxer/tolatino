// 9 dic (encargo «paga», decisión BI) · Quién paga el viaje del repartidor independiente en un pedido de un negocio, de punta a punta contra la base de
// pruebas, con los archivos REALES (apps/web/lib/reparto-paga.ts, reparto-tarifas.ts y cobros.ts) en UNA transacción que se deshace al final
// (pruebas/lib/envios-prueba.cjs: la ruta la mide un OSRM de mentira, 2 mi). Sin Stripe: aquí no se cobra nada con tarjeta; se prueba lo que la base
// decide, congela y asienta, y lo que Cobros resta del martes.
//   1. Sin permiso no se cambia: sin «Planes › aprobar», otra ciudad, sin motivo, fuera del tope (centavos enteros de 0 a 5000) o un modo que no existe →
//      no, y no queda ninguna regla nueva. Con permiso: una regla nueva con su auditoría (motivo); la pantalla vieja no pisa; lo mismo otra vez no cambia nada.
//   2. Los tres modos al cotizar (la base, delivery_quotes_paga): el negocio entero; hasta $1 (menos que el viaje); hasta $50 (más que el viaje: el negocio
//      paga solo el viaje); hasta $0; y el cliente. Un Envío sigue con su propio «quién paga» (siempre el cliente aquí).
//   3. El cambio de ajuste no toca lo hecho: el pedido congelado con «lo paga el negocio» sigue igual tras cambiar a «lo paga el cliente»; su cotización
//      también; la nueva cotiza con la regla nueva. Nada se edita ni se borra (regla, cotización, reparto). La base copia los montos (pisa lo que llega); no
//      congela una cotización que no sale del negocio, vencida, de un pedido ya aceptado ni otra cotización para el mismo pedido. Lo ve el negocio del pedido
//      y quien lo pidió; nadie más.
//   4. La liquidación del negocio: «cover» con el monto congelado, una vez; nada si no cubre; Cobros › la semana lo resta de lo que llega el martes.
//   5. Cancelar / «Nadie lo tomó»: al negocio vuelve lo cubierto (una vez) y al cliente su parte (la que pagó); con el negocio hasta $1, a cada uno lo
//      suyo; sin cubrir, nada al negocio; un pedido cancelado ya no se cubre.
//   6. (0313) Una semana negativa no se pierde: lo cubierto de viajes que pasa lo cobrado se arrastra al martes siguiente (y al otro, si no alcanza).
//   7. (0313) A la vez, con dos conexiones (prepararGuardado: lo confirmado se deshace al cerrar): cancelar y cubrir no se cruzan (el «cover» espera la
//      fila del pedido y ve el pedido cancelado); devolver espera al que cubre y le devuelve lo cubierto.
//   Además (0313): la cotización es de quien pide y lleva a la entrega del pedido; sin entrega no hay viaje.
// Uso: DATABASE_URL=… node pruebas/e2e/din9paga.cjs
const ENT = require('../lib/entorno.cjs');
const { modosDelSandbox } = require('../lib/pasarela-mentira.cjs');
const { preparar, prepararGuardado } = require('../lib/envios-prueba.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const t0 = Date.now();

(async () => {
  let X = null;
  try {
    X = await preparar();
    const { B, v1, suelta, falla, atrasar, T, NEG, OTRO_NEG, P, pide, otroUsuario, admin } = X;
    const AUD = [];
    const PG = cargar('apps/web/lib/reparto-paga.ts', { './db': B, './admin': { auditar: async (_c, a) => { AUD.push(a); } } });
    const COB = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': B, './pagos/pasarela': { pasarela: { modo: () => 'simulador', ...modosDelSandbox() } }, './vista-equipo': { soloLectura: () => false },
      './reparto-paga': PG, './avisos': {}, './dinero-alertas': {}, './soporte-equipo': {}, './soporte': {}, './consulta-pasarela': {}, './devolucion-consulta': {},
      // Cobros repara los cobros a medias del negocio antes de contar (repararPagos): aquí no hay ninguno del mercado, de apartados ni de estimados.
      './mercado': { repararMercado: async () => {} }, './apartados': { repararApartados: async () => {} }, './estimados': { repararEstimados: async () => {} } });
    const S = (o = {}) => ({ id: admin, cities: o.cities ?? [], puede: (a, b) => (o.sin ? !(a === o.sin[0] && b === o.sin[1]) : true) });
    const reglas = async () => Number((await v1(`select count(*)::int as n from delivery_payer_rules where city_id = 'hzl'`)).n);
    const vigente = async () => (await PG.reglaPaga('hzl')).id;
    const g = await v1(`select st_y(geo::geometry) as lat, st_x(geo::geometry) as lng from businesses where id = $1`, [NEG]);
    const NEGP = { lat: g.lat, lng: g.lng };
    // 0313 · La entrega del pedido es la dirección guardada de quien pide (details.to.addressId), y la cotización la hace esa persona hasta ahí.
    const DIR = {};
    for (const u of [pide, otroUsuario]) DIR[u] = (await v1(`insert into user_addresses (user_id, street, zip, state, city_id, geo, geo_quality) values ($1::uuid, '120 N Wyoming St', '18201', 'PA', 'hzl',
      st_setsrid(st_makepoint($2, $3), 4326)::geography, 'puerta') returning id::text`, [u, P.norte.lng, P.norte.lat])).id;
    const cot = async (tipo = 'pedido', desde = NEGP, o = {}) => { const r = await T.cotizar({ ciudad: 'hzl', tipo, recogida: desde, entrega: o.a ?? P.norte, subtotalCents: 3000, por: o.por ?? pide }); if (!r.ok) throw new Error(`cotizar: ${r.msg.es}`); return r.cot; };
    let nOp = 0;
    const pedido = async (quien = pide, o = {}) => (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
      values ($1, 'order', 'hzl', $2, $3::uuid, 'pending', $4::jsonb, 3000, 3000, 'app', gen_random_uuid(), true) returning id::text`,
      [`PAGA-${Date.now() % 1e7}-${++nOp}`, NEG, quien, JSON.stringify(o.sinEntrega ? {} : { to: { addressId: DIR[quien] } })])).id;
    const congelar = (op, q) => B.tx((c) => PG.congelarViaje(c, op, q)).then((r) => ({ ok: true, r }), (e) => ({ ok: false, msg: PG.viajeEnPalabras(e), crudo: String(e.message) }));

    console.log('\n1. Sin permiso no se cambia; con permiso, con motivo y auditoría');
    const n0 = await reglas(), v0 = await vigente();
    if (n0 === 0) { const q0 = await cot(); ok(q0.paga.modo === 'customer' && q0.paga.negocioCents === 0 && q0.paga.clienteCents === q0.cargoClienteCents, `sin regla, lo de fábrica: lo paga el cliente (${q0.paga.clienteCents} de ${q0.cargoClienteCents})`); }
    const sinPermiso = await PG.nuevaReglaPaga(S({ sin: ['plan', 'aprobar'] }), 'hzl', 'business', 0, 'Prueba sin permiso', v0);
    ok(!sinPermiso.ok && /permiso/.test(sinPermiso.msg.es), `sin «Planes › aprobar»: «${sinPermiso.ok ? 'guardó' : sinPermiso.msg.es}»`);
    const otraCiudad = await PG.nuevaReglaPaga(S({ cities: ['rdg'] }), 'hzl', 'business', 0, 'Prueba de otra ciudad', v0);
    ok(!otraCiudad.ok && /no es tuya/.test(otraCiudad.msg.es), `un rol de otra ciudad: «${otraCiudad.ok ? 'guardó' : otraCiudad.msg.es}»`);
    const sinMotivo = await PG.nuevaReglaPaga(S(), 'hzl', 'business', 0, '  a ', v0);
    ok(!sinMotivo.ok && /de 3 a 200 letras/.test(sinMotivo.msg.es), 'sin motivo (menos de 3 letras): no');
    for (const t of [5001, -1, 1.5, Number.NaN]) {
      const r = await PG.nuevaReglaPaga(S(), 'hzl', 'split', t, 'Prueba del tope', v0);
      ok(!r.ok && /centavos enteros/.test(r.msg.es), `el tope ${t} (fuera de 0 a 5000 centavos enteros): no`);
    }
    const malModo = await PG.nuevaReglaPaga(S(), 'hzl', 'todos', 0, 'Prueba de modo', v0);
    ok(!malModo.ok, 'un modo que no existe: no');
    const cerrada = await PG.nuevaReglaPaga(S(), 'alw', 'business', 0, 'Prueba de ciudad cerrada', null);
    ok(!cerrada.ok && /no está abierta/.test(cerrada.msg.es), 'una ciudad sin abrir: no');
    ok((await reglas()) === n0 && AUD.length === 0, 'nada de eso dejó regla ni auditoría');
    ok(!!(await falla(`insert into delivery_payer_rules (city_id, mode, cap_cents, created_by, reason) values ('hzl', 'split', 5001, $1::uuid, 'Prueba base')`, [admin])), 'la base tampoco deja un tope de más de 5000');
    const bien = await PG.nuevaReglaPaga(S(), 'hzl', 'business', 0, 'Prueba: el negocio paga el viaje', v0);
    ok(bien.ok, `con permiso: guardada${bien.ok ? '' : ` (${bien.msg.es})`}`);
    const au = AUD.at(-1);
    ok(au?.action === 'reparto.paga.nueva' && au?.reason === 'Prueba: el negocio paga el viaje' && au?.after?.modo === 'business' && au?.city === 'hzl', 'queda en la auditoría con su motivo, la ciudad y lo nuevo');
    const vieja = await PG.nuevaReglaPaga(S(), 'hzl', 'split', 300, 'Prueba con la pantalla vieja', v0);
    ok(!vieja.ok && /Alguien cambió/.test(vieja.msg.es), 'la pantalla vieja (otra regla a la vista) no pisa');
    const igual = await PG.nuevaReglaPaga(S(), 'hzl', 'business', 0, 'Prueba lo mismo', bien.id);
    ok(!igual.ok && /no cambia nada/.test(igual.msg.es), 'lo mismo otra vez: no cambia nada');
    const vista = await PG.pagaParaEditar(S(), 'hzl');
    ok(vista?.vigente.modo === 'business' && vista.puedeCambiar && vista.historial[0]?.motivo === 'Prueba: el negocio paga el viaje', 'Tarifas la ve: vigente, quién y por qué');
    ok((await PG.pagaParaEditar(S({ sin: ['plan', 'ver'] }), 'hzl')) === null && (await PG.pagaParaEditar(S({ sin: ['plan', 'aprobar'] }), 'hzl'))?.puedeCambiar === false, 'sin «Planes › ver» no la ve; sin «aprobar» la ve y no la cambia');

    console.log('\n2. Los tres modos al cotizar (la base reparte)');
    const qN = await cot();
    ok(qN.paga.modo === 'business' && qN.paga.negocioCents === qN.cargoClienteCents && qN.paga.clienteCents === 0 && qN.cargoClienteCents > 0, `lo paga el negocio: ${qN.paga.negocioCents} de ${qN.cargoClienteCents}, el cliente 0`);
    const pagoN = qN.pagoRepartidorCents, platN = qN.plataformaCents;
    const qE = await cot('envio');
    ok(qE.paga.modo === 'customer' && qE.paga.negocioCents === 0, 'un Envío no toma la regla del pedido (tiene su propio «quién paga»)');
    const r1 = await PG.nuevaReglaPaga(S(), 'hzl', 'split', 100, 'Prueba: hasta un dólar', await vigente());
    ok(r1.ok, 'el negocio cubre hasta $1');
    const qS = await cot();
    ok(qS.paga.modo === 'split' && qS.paga.negocioCents === 100 && qS.paga.clienteCents === qS.cargoClienteCents - 100, `hasta $1: el negocio 100 y el cliente ${qS.paga.clienteCents} (de ${qS.cargoClienteCents})`);
    ok(qS.pagoRepartidorCents === pagoN && qS.plataformaCents === platN, `al repartidor lo mismo (${qS.pagoRepartidorCents}) y To'Latino igual (${qS.plataformaCents}) en los dos modos`);
    await PG.nuevaReglaPaga(S(), 'hzl', 'split', 5000, 'Prueba: hasta cincuenta', await vigente());
    const qG = await cot();
    ok(qG.paga.negocioCents === qG.cargoClienteCents && qG.paga.clienteCents === 0, 'hasta $50 con un viaje de menos: el negocio paga solo el viaje');
    await PG.nuevaReglaPaga(S(), 'hzl', 'split', 0, 'Prueba: hasta cero', await vigente());
    const qZ = await cot();
    ok(qZ.paga.modo === 'split' && qZ.paga.negocioCents === 0 && qZ.paga.clienteCents === qZ.cargoClienteCents, 'hasta $0: todo el cliente');
    const rep = await PG.repartoDeCotizacion(qS.id);
    ok(rep?.negocioCents === 100 && rep.viajeCents === qS.cargoClienteCents, 'el cliente ve su cargo (repartoDeCotizacion) igual que lo congelado');

    console.log('\n3. Un cambio de ajuste no toca lo hecho');
    const op1 = await pedido();
    const c1 = await congelar(op1, qN.id);
    ok(c1.ok && c1.r.modo === 'business' && c1.r.negocioCents === qN.cargoClienteCents && c1.r.clienteCents === 0, `el pedido congela «lo paga el negocio» (${c1.ok ? c1.r.negocioCents : c1.msg.es})`);
    const ver = await PG.viajeDelPedido({ negocio: NEG }, op1);
    ok(ver?.negocioCents === qN.cargoClienteCents, 'el negocio lo ve antes de aceptar (pedido pendiente)');
    ok((await PG.viajeDelPedido({ negocio: OTRO_NEG }, op1)) === null && (await PG.viajeDelPedido({ userId: otroUsuario }, op1)) === null, 'otro negocio u otra persona: no lo ven');
    ok((await PG.viajeDelPedido({ userId: pide }, op1))?.clienteCents === 0, 'quien lo pidió ve su cargo (0)');
    await PG.nuevaReglaPaga(S(), 'hzl', 'customer', 0, 'Prueba: vuelve el cliente', await vigente());
    ok((await PG.repartoDeCotizacion(qN.id))?.negocioCents === qN.cargoClienteCents, 'la cotización hecha no cambia con la regla nueva');
    ok((await PG.viajeDelPedido({ negocio: NEG }, op1))?.modo === 'business', 'el pedido hecho tampoco');
    const qC = await cot();
    ok(qC.paga.modo === 'customer' && qC.paga.negocioCents === 0, 'la cotización nueva ya es «lo paga el cliente»');
    const c1b = await congelar(op1, qN.id);
    ok(c1b.ok && c1b.r.negocioCents === qN.cargoClienteCents, 'congelar otra vez con la misma cotización: el mismo reparto (no hay dos)');
    const c1c = await congelar(op1, qC.id);
    ok(!c1c.ok && /ya tiene su precio/.test(c1c.msg.es), 'otra cotización para el mismo pedido: no');
    ok(!!(await falla(`update operation_trip_splits set business_cents = 0, customer_cents = trip_cents where operation_id = $1::bigint`, [op1])), 'el reparto del pedido no se edita');
    ok(!!(await falla(`delete from operation_trip_splits where operation_id = $1::bigint`, [op1])), 'ni se borra');
    ok(!!(await falla(`update delivery_quotes set business_cents = 0 where id = $1::bigint`, [qN.id])), 'la cotización no se edita');
    ok(!!(await falla(`update delivery_payer_rules set mode = 'business' where city_id = 'hzl'`)) && !!(await falla(`delete from delivery_payer_rules where city_id = 'hzl'`)), 'la regla no se edita ni se borra');
    const opB = await pedido();
    await suelta(`insert into operation_trip_splits (operation_id, quote_id, business_id, city_id, payer_mode, trip_cents, business_cents, customer_cents) values ($1::bigint, $2::bigint, $3, 'hzl', 'business', 1, 1, 0)`, [opB, qS.id, OTRO_NEG]);
    const fB = await v1(`select business_id, payer_mode, trip_cents, business_cents, customer_cents from operation_trip_splits where operation_id = $1::bigint`, [opB]);
    ok(fB.business_id === NEG && fB.payer_mode === 'split' && fB.business_cents === 100 && fB.trip_cents === qS.cargoClienteCents && fB.customer_cents === qS.cargoClienteCents - 100, 'lo que mande quien inserta se pisa: la base copia de la cotización');
    const lejos = await cot('pedido', P.oeste);
    const cL = await congelar(await pedido(), lejos.id);
    ok(!cL.ok && /no sale de este negocio/.test(cL.crudo), 'una cotización que no sale del negocio: no');
    const qV = await cot();
    await atrasar(`update delivery_quotes set expires_at = now() - interval '1 minute' where id = $1::bigint`, [qV.id]);
    const cV = await congelar(await pedido(), qV.id);
    ok(!cV.ok && /cambió/.test(cV.msg.es), 'una cotización vencida: no («el precio del viaje cambió»)');
    const opA = await pedido();
    await atrasar(`update operations set status = 'confirmed' where id = $1::bigint`, [opA]);
    const cA = await congelar(opA, (await cot()).id);
    ok(!cA.ok && /ya no está por aceptar/.test(cA.msg.es), 'un pedido ya aceptado: no');
    const cE = await congelar(await pedido(), qE.id);
    ok(!cE.ok, 'una cotización de Envío: no');
    const cO = await congelar(await pedido(), (await cot('pedido', NEGP, { por: otroUsuario })).id);
    ok(!cO.ok && /no es de quien pide/.test(cO.crudo), 'una cotización que hizo otra persona: no (0313)');
    const cD = await congelar(await pedido(), (await cot('pedido', NEGP, { a: P.sur })).id);
    ok(!cD.ok && /no lleva a la entrega del pedido/.test(cD.crudo), 'una cotización a otra dirección (otro viaje): no (0313)');
    const cP = await congelar(await pedido(pide, { sinEntrega: true }), (await cot()).id);
    ok(!cP.ok && /no es con entrega/.test(cP.crudo), 'un pedido sin entrega (pickup): no hay viaje que congelar (0313)');
    const cU = await congelar(await pedido(otroUsuario), (await cot()).id);
    ok(!cU.ok && /no es de quien pide/.test(cU.crudo), 'el pedido de otra persona con mi cotización: no (0313)');

    console.log('\n4. La liquidación del negocio');
    const s0 = await PG.viajesDeLaSemana(NEG);
    const cub1 = await PG.asentarViajeNegocio(op1);
    ok(cub1 === qN.cargoClienteCents, `«cover» con el monto congelado (${cub1})`);
    ok((await PG.asentarViajeNegocio(op1)) === cub1 && Number((await v1(`select count(*)::int as n from business_trip_ledger where operation_id = $1::bigint`, [op1])).n) === 1, 'otra vez: el mismo asiento, uno solo');
    ok(!!(await falla(`insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key) values ($1::bigint, '', '', 'cover', 1, 'prueba-otra-llave')`, [op1])), 'otro «cover» del mismo pedido con otra llave: no');
    const opC = await pedido();
    await congelar(opC, qC.id);
    ok((await PG.asentarViajeNegocio(opC)) === 0 && !(await v1(`select 1 as x from business_trip_ledger where operation_id = $1::bigint`, [opC])), 'lo paga el cliente: nada al libro del negocio');
    ok(!!(await falla(`insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key) values ($1::bigint, '', '', 'cover', 500, 'prueba-sin-cubrir')`, [opC])), 'la base no deja cubrir un pedido que el negocio no cubre');
    const s1 = await PG.viajesDeLaSemana(NEG);
    ok(s1.cubierto - s0.cubierto === cub1 && s1.n - s0.n === 1 && s1.neto - s0.neto === cub1, `Cobros › la semana: «Viajes que cubres» +${s1.cubierto - s0.cubierto}`);
    // Lo de DoorDash de esta semana de este negocio, contado aparte: otras pruebas (din9dd2, dlv9dd4…) dejan movimientos que no se borran nunca (solo inserción) y Cobros los resta, como debe.
    const deDoordash = Number((await v1(`with w as (select date_trunc('week', now() at time zone timezone) as ini, timezone as tz from cities where id = 'hzl')
      select coalesce(sum(case r.kind when 'return' then -r.amount_cents else r.amount_cents end), 0)::int as n from drive_recoveries r, w where r.business_id = $1 and r.kind in ('reverse', 'return') and r.created_at at time zone w.tz >= w.ini`, [NEG])).n);
    const cp = await COB.cobrosPanel(NEG);
    ok(cp.semana.drive - cp.semana.driveDev === deDoordash, `lo de DoorDash de la semana es el del libro (${deDoordash})`);
    ok(cp.viajes.neto === s1.neto && cp.semana.arrastre === 0 && cp.semana.neto === Math.max(0, cp.semana.cobrado - cp.semana.devuelto - cp.semana.comision - cp.semana.servicio - s1.neto - cp.semana.drive), `lo que llega el martes ya lo resta (${cp.semana.neto}; sin semanas negativas antes, nada que arrastrar)`);
    ok(!!(await falla(`update business_trip_ledger set amount_cents = 1 where operation_id = $1::bigint`, [op1])) && !!(await falla(`delete from business_trip_ledger where operation_id = $1::bigint`, [op1])), 'el libro del negocio no se edita ni se borra');

    console.log('\n5. Cancelar o «Nadie lo tomó»: a cada uno lo suyo');
    await atrasar(`update operations set status = 'cancelled' where id = $1::bigint`, [op1]);
    const d1 = await PG.devolverViaje(op1, 'Nadie lo tomó');
    ok(d1?.negocioCents === cub1 && d1.clienteCents === 0, `lo paga el negocio: vuelve ${d1?.negocioCents} al negocio y 0 al cliente`);
    const d1b = await PG.devolverViaje(op1, 'Nadie lo tomó');
    ok(d1b?.negocioCents === cub1 && Number((await v1(`select count(*)::int as n from business_trip_ledger where operation_id = $1::bigint and kind = 'return'`, [op1])).n) === 1, 'repetir no devuelve dos veces');
    const opS = await pedido();
    await congelar(opS, (await (async () => { await PG.nuevaReglaPaga(S(), 'hzl', 'split', 100, 'Prueba: hasta un dólar otra vez', await vigente()); return cot(); })()).id);
    const cubS = await PG.asentarViajeNegocio(opS);
    const fS = await v1(`select trip_cents, customer_cents from operation_trip_splits where operation_id = $1::bigint`, [opS]);
    await atrasar(`update operations set status = 'cancelled' where id = $1::bigint`, [opS]);
    const dS = await PG.devolverViaje(opS, 'El cliente canceló');
    ok(cubS === 100 && dS?.negocioCents === 100 && dS.clienteCents === fS.customer_cents && fS.customer_cents === fS.trip_cents - 100, `hasta $1: al negocio 100 y al cliente su parte (${dS?.clienteCents})`);
    const opX = await pedido();
    await congelar(opX, (await cot()).id);
    await atrasar(`update operations set status = 'cancelled' where id = $1::bigint`, [opX]);
    const sinCubrir = await PG.asentarViajeNegocio(opX).then(() => null, (e) => String(e.message));
    const dX = await PG.devolverViaje(opX, 'El negocio declinó');
    ok(/ya no sigue/.test(sinCubrir ?? '') && dX?.negocioCents === 0 && dX.clienteCents > 0 && !(await v1(`select 1 as x from business_trip_ledger where operation_id = $1::bigint`, [opX])),
      'cancelado antes de cubrir: ya no se cubre, nada al negocio y al cliente su parte');
    await atrasar(`update operations set status = 'cancelled' where id = $1::bigint`, [opC]);
    const dC = await PG.devolverViaje(opC, 'El cliente canceló');
    ok(dC?.negocioCents === 0 && dC.clienteCents === qC.cargoClienteCents && !(await v1(`select 1 as x from business_trip_ledger where operation_id = $1::bigint`, [opC])), 'lo paga el cliente: nada al negocio y todo su cargo al cliente');
    ok((await PG.devolverViaje(String(Number(op1) + 999999), 'x')) === null, 'un pedido sin reparto: nada que devolver');
    ok(!!(await falla(`insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key) values ($1::bigint, '', '', 'return', 1, 'prueba-sin-cover')`, [opC])), 'la base no devuelve lo que no se cubrió');
    const s2 = await PG.viajesDeLaSemana(NEG);
    ok(s2.devuelto - s1.devuelto === cub1 + 100 && s2.neto === s1.neto - cub1 + 0, `la semana: devuelto +${s2.devuelto - s1.devuelto}, neto ${s2.neto}`);

    console.log('\n6. Una semana negativa no se pierde: pasa al martes siguiente (0313)');
    // Lo que le llegaba al negocio una semana (k semanas atrás), contado aparte (cada cobro, como Cobros), sin los viajes.
    const semana = async (k) => Number((await v1(`with c as (select timezone as tz from cities where id = 'hzl'), w as (select date_trunc('week', now() at time zone c.tz) - ($2::int * interval '1 week') as ini from c)
      select coalesce(sum(p.amount_cents - p.refunded_cents - p.fee_cents::bigint * (p.amount_cents - p.refunded_cents) / p.amount_cents), 0)::int as n from payments p, c, w
       where p.business_id = $1 and p.status in ('captured', 'partially_refunded', 'refunded') and p.transfer_group is null
         and p.captured_at at time zone c.tz >= w.ini and p.captured_at at time zone c.tz < w.ini + interval '1 week'`, [NEG, k])).n);
    // Un viaje cubierto que se fue a otra semana con un monto que pasa lo cobrado (lo mueve la prueba, con los triggers apagados en su savepoint).
    const cubrirAtras = async (dias) => {
      const op = await pedido(); await congelar(op, (await cot()).id); await PG.asentarViajeNegocio(op);
      await atrasar(`update business_trip_ledger set amount_cents = 100000, created_at = now() - ($2::int * interval '1 day') where operation_id = $1::bigint`, [op, dias]);
    };
    const w1 = await semana(1);
    ok(w1 < 100000, `la semana pasada el negocio cobró menos de lo que se le pone a cubrir (${w1} < 100000): la semana queda negativa`);
    await cubrirAtras(7);
    const a1 = await COB.arrastreDeViajes(NEG), e1 = Math.max(0, 100000 - w1);
    ok(a1 === e1, `lo que faltó la semana pasada pasa a esta (${a1} = ${e1})`);
    const cpA = await COB.cobrosPanel(NEG), crudo = cpA.semana.cobrado - cpA.semana.devuelto - cpA.semana.comision - cpA.semana.servicio - cpA.viajes.neto - cpA.semana.drive; // BO · el cargo de servicio del cliente tampoco llega el martes (de To'Latino)
    ok(cpA.semana.arrastre === e1 && cpA.semana.neto === Math.max(0, crudo - e1) && cpA.semana.pasa === Math.max(0, e1 - crudo) && cpA.semana.neto - cpA.semana.pasa === crudo - e1,
      `Cobros lo descuenta de este martes y lo que no alcanza pasa al siguiente: neto ${cpA.semana.neto}, pasa ${cpA.semana.pasa} (nada se pierde)`);
    const w2 = await semana(2);
    await cubrirAtras(14);
    const e2 = Math.max(0, Math.max(0, 100000 - w2) - (w1 - 100000));
    ok((await COB.arrastreDeViajes(NEG)) === e2, `dos semanas negativas seguidas: se suman (${e2})`);
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cortó: ${e.stack ?? e}`);
  } finally {
    if (X) await X.cerrar().catch((e) => { fallas++; console.log(`  ✗ ${e.message}`); });
  }
  await aLaVez();
  console.log(`\n${fallas ? '✗' : '✓'} din9paga: ${checks - fallas}/${checks} comprobaciones · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fallas ? 1 : 0);
})();

// 7. A la vez, con dos conexiones propias (lo preparado se publica; lo que confirman c1 y c2 lo deshace el cerrar() de prepararGuardado).
async function aLaVez() {
  console.log('\n7. A la vez (dos conexiones): cancelar, cubrir y devolver no se cruzan (0313)');
  let Y = null;
  try {
    Y = await prepararGuardado();
    const { B, v1, T, NEG, P, pide, admin } = Y;
    const PG = cargar('apps/web/lib/reparto-paga.ts', { './db': B, './admin': { auditar: async () => {} } });
    const S = { id: admin, cities: [], puede: () => true };
    const r = await PG.nuevaReglaPaga(S, 'hzl', 'business', 0, 'Prueba a la vez: lo paga el negocio', (await PG.reglaPaga('hzl')).id);
    if (!r.ok && !/no cambia nada/.test(r.msg.es)) throw new Error(`regla: ${r.msg.es}`);
    const g = await v1(`select st_y(geo::geometry) as lat, st_x(geo::geometry) as lng from businesses where id = $1`, [NEG]);
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, state, city_id, geo, geo_quality) values ($1::uuid, '120 N Wyoming St', '18201', 'PA', 'hzl',
      st_setsrid(st_makepoint($2, $3), 4326)::geography, 'puerta') returning id::text`, [pide, P.norte.lng, P.norte.lat])).id;
    let n = 0;
    const pedido = async () => {
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key, is_test)
        values ($1, 'order', 'hzl', $2, $3::uuid, 'pending', $4::jsonb, 3000, 3000, 'app', gen_random_uuid(), true) returning id::text`, [`PAGAV-${Date.now() % 1e7}-${++n}`, NEG, pide, JSON.stringify({ to: { addressId: dir } })])).id;
      const q = await T.cotizar({ ciudad: 'hzl', tipo: 'pedido', recogida: { lat: g.lat, lng: g.lng }, entrega: P.norte, subtotalCents: 3000, por: pide });
      if (!q.ok) throw new Error(`cotizar: ${q.msg.es}`);
      await B.tx((c) => PG.congelarViaje(c, op, q.cot.id));
      return { op, cargo: q.cot.paga.negocioCents };
    };
    const A = await pedido(), Bq = await pedido();
    await Y.publicar();
    await cruzar(PG, A, Bq);
  } catch (e) {
    fallas++; console.log(`  ✗ la parte a la vez se cortó: ${e.stack ?? e}`);
  } finally {
    if (Y) await Y.cerrar().catch((e) => { fallas++; console.log(`  ✗ ${e.message}`); });
  }
}

// Las dos conexiones propias de la prueba (lo preparado ya está publicado; lo que confirman lo deshace el cerrar() de prepararGuardado).
async function cruzar(PG, A, Bq) {
  const { Client } = require(require.resolve('pg', { paths: [ENT.RAIZ + '/apps/web'] }));
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const c1 = new Client({ connectionString: ENT.DBURL }), c2 = new Client({ connectionString: ENT.DBURL });
  try {
    await c1.connect(); await c2.connect();
    const libro = async (op) => (await c1.query(`select kind from business_trip_ledger where operation_id = $1::bigint order by id`, [op])).rows.map((x) => x.kind).join(',');

    // (a) Se cancela (c1, sin confirmar) mientras otro cubre (c2): el «cover» espera la fila del pedido y, al soltarse, ve el pedido cancelado.
    await c1.query('begin');
    await c1.query(`update operations set status = 'cancelled', cancelled_at = now() where id = $1::bigint`, [A.op]);
    let finA = null;
    const pA = PG.asentarViajeNegocio(A.op, c2).then((x) => `cubrió ${x}`, (e) => String(e.message)).then((x) => { finA = x; return x; });
    await dormir(600);
    ok(finA === null, 'cubrir espera mientras el pedido se está cancelando (el candado de la fila del pedido)');
    const dA = await PG.devolverViaje(A.op, 'Prueba a la vez: cancelado', c1);
    await c1.query('commit');
    const rA = await pA;
    ok(/ya no sigue/.test(rA) && dA?.negocioCents === 0 && (await libro(A.op)) === '', `al soltarse, el pedido ya está cancelado: no se cubre y nada al negocio («${rA}»)`);

    // (b) Se cubre (c1, sin confirmar) mientras otro devuelve (c2): devolver espera el candado del reparto y, al soltarse, devuelve lo cubierto.
    await c1.query('begin');
    const cub = await PG.asentarViajeNegocio(Bq.op, c1);
    await c2.query('begin');
    let finB = null;
    const pB = PG.devolverViaje(Bq.op, 'Prueba a la vez: nadie lo tomó', c2).then((x) => x, (e) => ({ e: String(e.message) })).then((x) => { finB = x; return x; });
    await dormir(600);
    ok(finB === null, 'devolver espera mientras otro está cubriendo (el candado del reparto antes de mirar)');
    await c1.query('commit');
    const rB = await pB;
    await c2.query('commit');
    ok(cub > 0 && rB?.negocioCents === cub && (await libro(Bq.op)) === 'cover,return', `al soltarse, ve lo cubierto y lo devuelve (${rB?.negocioCents ?? rB?.e} de ${cub}): cover y return`);
  } catch (e) {
    fallas++; console.log(`  ✗ las dos conexiones: ${e.stack ?? e}`);
    await c1.query('rollback').catch(() => {}); await c2.query('rollback').catch(() => {});
  } finally { await c1.end().catch(() => {}); await c2.end().catch(() => {}); }
}
