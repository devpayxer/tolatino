// 21 dic (mandato D de Auto, D-3 Progreso del taller) · El SERVIDOR real (apps/web/lib/citas-flujo.ts, citas.ts, estimados.ts y vehiculos.ts), cargado con
// pruebas/lib/ts-servidor.cjs, todo en UNA transacción que se deshace al final. Reglas 7 y 8 de docs/diseno/plan/auto-d.md y los cambios 4, 5, 16, 21, 22 y 24:
//   1. Cambio 4: el cliente lee de operation_events SOLO el paso y la hora de una lista blanca; nunca note, actor ni actor_id; solo de su cita.
//   2. Regla 7 / cambio 5: «Recibí el carro» con millaje (opcional): entra por registrarMillaje; el del vehículo solo sube (una lectura menor queda en el odómetro
//      y no lo pisa); un millaje inválido no recibe el carro; una cita sin vehículo lo guarda solo en la cita.
//   3. Regla 8 / cambio 21: cita_trabajando y cita_entregada salen una vez por cita (unaVez, con su llave); entregada solo en Auto.
//   4. Cambio 24c: «Listo aprox.» solo con el carro en el taller y a futuro; avisa cuando cambia (llave por valor) y a lo más ETA_AVISOS veces.
//   5. Cambios 16 y 24b: «Te espera tu OK» a las 4 h, una vez por cita, solo entre las 7 y las 21 h locales (de noche espera).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/taller-progreso.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const REALES = require('../lib/ayuda-reales.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  let sp = 0;
  const conSp = async (f) => { const n = `tp_${++sp}`; await C.query(`savepoint ${n}`); try { const r = await f(); await C.query(`release savepoint ${n}`); return r; } catch (e) { await C.query(`rollback to savepoint ${n}`); await C.query(`release savepoint ${n}`); throw e; } };
  const q = (t, p) => conSp(() => C.query(t, p));
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const B = { db: () => ({ query: q }), tx: (f) => conSp(() => f(C)), txAuditada: (al, f) => conSp(async () => { const r = await f(C); if (r.ok && al) await al(C, r); return r; }) };
  const CFG = { cfgSql: (k) => `cfg_int('${k}')`, valor: async (k) => Number((await v1(`select cfg_int($1) as v`, [k])).v),
    valores: async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await v1(`select cfg_int($1) as v`, [k])).v); return o; } };
  const ACC = { ponerAcceso: async () => undefined, hayAcceso: async () => true, qAcceso: (_a, t, p) => q(t, p), txAcceso: (_a, f) => f(C) };
  // Un doble de avisar con la misma regla de unaVez que el real (notif_once, la marca <unaVez>:<persona>): lo que se pide y lo que de verdad sale.
  const pedidos = [], salidos = [];
  const AV = { avisarNegocio: async () => true, avisar: async (uid, tpl, v, o = {}) => {
    pedidos.push({ uid, tpl, v, o });
    if (o.unaVez) { const r = await q(`insert into notif_once (key) values ($1) on conflict do nothing returning key`, [`${o.unaVez}:${uid}`.slice(0, 200)]); if (!r.rowCount) return true; }
    salidos.push({ uid, tpl, v, o }); return true; } };
  const sale = (tpl, num) => salidos.filter((x) => x.tpl === tpl && (!num || x.o.ref?.[1] === num || x.v.num === num)).length;
  const COB = { CAPTURA_TERMINAL: new Set(['canceled']), alertarNoSeCobra: async () => undefined, comision: async () => 0, cobrarOperacion: async () => undefined, registrarRetencion: async () => undefined, soltarSuelta: async () => undefined, soltarRetencion: async () => ({}), devolverAlCancelar: async () => ({}), devolucionesDe: async () => ({ camino: 0, fallida: 0 }) };
  const DEV = { dineroAlNegocio: () => '', soltadaO: (_s, x) => x, vistaSoltada: () => null };
  // La captura del cobro con tarjeta (revisión de D, dinero): PAGO.ok decide si la pasarela captura o la rechaza.
  const PAGO = { ok: true, n: 0 };
  const PAS = { pasarela: { cuentaUsable: () => null, cliente: async () => null, cobrar: async (_pi, t) => { PAGO.n++; return PAGO.ok ? { ok: true, cobrado: t } : { ok: false, codigo: 'card_declined' }; } } };
  const VER = { bancoPide: () => ({ ok: false, msg: { es: '-', en: '-' } }) };
  const LUGAR = { lugarDe: async () => ({ ok: false, msg: { es: '-', en: '-' } }), lugarMio: async () => null, lugarCita: async () => null, entradaLugar: () => null };
  const OT = cargar('apps/web/lib/oficios-texto.ts');
  const comunSub = cargar('apps/web/lib/catalogo-auto-comun.ts');
  const VH = cargar('apps/web/lib/vehiculos.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './catalogo-auto-comun': comunSub, './autos-comun': cargar('apps/web/lib/autos-comun.ts') });
  const EST = cargar('apps/web/lib/estimados.ts', { './deposito-tope': { tomarRetenidas: async () => [], topeDeCita: async () => null, topeAlAprobar: async () => ({}), anotarTope: async () => undefined, marcarSoltadas: async () => undefined, cumplirTope: async () => undefined }, './deposito-tope-comun': cargar('apps/web/lib/deposito-tope-comun.ts', { './estados': cargar('apps/web/lib/estados.ts') }), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './ayuda-etapa': REALES.etapa(), './cuenta-cita': cargar('apps/web/lib/cuenta-cita.ts'), './deposito-sobra': { devolverSobra: async () => ({ ok: true }), PERDIDO: '0' }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './ayuda-acuerdo': REALES.acuerdo(B, COB), './tarifa': cargar('apps/web/lib/tarifa.ts', { './oficios-texto': cargar('apps/web/lib/oficios-texto.ts') }), './oficios-texto': cargar('apps/web/lib/oficios-texto.ts'), './db': B, './acceso-db': ACC, './cobros': COB, './pagos/pasarela': PAS, './pagos/verificacion': VER, './vista-equipo': { soloLectura: () => false }, './avisos': AV,
    './dinero-alertas': { alertarOtroMontoPago: async () => undefined } });
  const CIT = cargar('apps/web/lib/citas.ts', { './ayuda-etapa': { frenoPorReclamo: async () => null }, './modelo-precios': cargar('apps/web/lib/modelo-precios.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }), './citas-salidas': require('../lib/dobles-salidas.cjs')(), './cambio-cita': cargar('apps/web/lib/cambio-cita.ts'), './total-servicio': cargar('apps/web/lib/total-servicio.ts'), './catalogo-sub': cargar('apps/web/lib/catalogo-sub.ts', { './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './attrs-plantilla': cargar('apps/web/lib/attrs-plantilla.ts'), './db': B, './catalogo-auto-comun': cargar('apps/web/lib/catalogo-auto-comun.ts') }),
    './dias-especiales': cargar('apps/web/lib/dias-especiales.ts'), './visible-publico': cargar('apps/web/lib/visible-publico.ts'),
    './estimados': { estadoEstimado: async () => null }, './db': B, './acceso-db': ACC, './config': CFG, './lugar-auto': LUGAR, './pagos/pasarela': PAS, './pagos/verificacion': VER, './cobros': COB, './oficios-texto': OT });
  const PL = cargar('apps/web/lib/pago-local.ts');
  const CIE = cargar('apps/web/lib/cita-cierre.ts', { './config': CFG, './cobros': { ...COB, CAPTURA_TERMINAL: new Set() }, './db': B, './acceso-db': ACC, './pago-local': PL }); // 22 dic · el cierre real, con su total final
  const FL = cargar('apps/web/lib/citas-flujo.ts', { './cita-no-llego': {}, './silencio-texto': {}, './urgencia-otra': { urgenciaCliente: async () => null, cayoEm: async () => null, avisarCaida: async () => false, avisarLlego: async () => undefined } /* aquí no hay urgencias */, './monto-visto': cargar('apps/web/lib/monto-visto.ts', {}), './ayuda-etapa': cargar('apps/web/lib/ayuda-etapa.ts', { './config': CFG }), './ya-es-hora': cargar('apps/web/lib/ya-es-hora.ts', { './db': B, './evento-privado-comun': {} }), './citas-quien-regla': cargar('apps/web/lib/citas-quien-regla.ts'), './cita-por-asignar': cargar('apps/web/lib/cita-por-asignar.ts'), './viaje-purga': { VIAJE_CUMPLIO: 'false' }, './pro-camino': cargar('apps/web/lib/pro-camino.ts'), './oficios-texto': OT, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': B }),
    './pago-local': PL, './cita-cierre': CIE, './citas-salidas': require('../lib/dobles-salidas.cjs')({ './db': B, './acceso-db': ACC, './cobros': COB, './cita-cierre': CIE }),
    './devolucion-sola': cargar('apps/web/lib/devolucion-sola.ts', { './acceso-db': ACC, './cobros': COB, './db': B, './devolucion-cancelar': DEV, './dinero-comun': cargar('apps/web/lib/dinero-comun.ts') }),
    './config': CFG, './db': B, './acceso-db': ACC, './cobros': COB, './devolucion-cancelar': DEV, './estimados': { cobrarLiquidacion: (op) => EST.cobrarLiquidacion(op), conEstimado: () => false, planLiquidar: async () => undefined },
    './citas': CIT, './avisos': AV, './vehiculos': VH, './plazo-txt': cargar('apps/web/lib/plazo-txt.ts'),
    // D-4 · los recordatorios del carro nacen al entregar, dentro de la transacción: el real (su prueba es veh-recordatorios).
    './recordatorios-veh': cargar('apps/web/lib/recordatorios-veh.ts', { './db': B, './config': CFG, './avisos': AV, './catalogo-auto-comun': comunSub, './retiros': cargar('apps/web/lib/retiros.ts', { './db': B }), './vehiculos': VH }) });
  const NEG = 'taller-hermanos-pena';
  try {
    await C.query('begin');
    const t0 = await tel.telNuevo((x, p) => v1(x, p));
    const ana = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Ana', 'Prueba', 'hzl', true) returning id::text as id`, [t0])).id;
    const t1 = await tel.telNuevo((x, p) => v1(x, p));
    const beto = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Beto', 'Prueba', 'hzl', true) returning id::text as id`, [t1])).id;
    const actor = async (n) => (await v1(`select user_id::text as id from business_members where business_id = $1 and kind = 'owner' and status = 'active' and user_id is not null limit 1`, [n])).id, dueno = await actor(NEG); // quien toca es una persona (users.id)
    const miembro = (await v1(`select id::text as id from business_members where business_id = $1 and status = 'active' order by business_members.id limit 1`, [NEG])).id;
    const item = (await v1(`select id from items where business_id = $1 and module = 'svc' and removed_at is null order by id limit 1`, [NEG])).id;
    const carro = await VH.agregar(ana, { year: 2019, make: 'honda', model: 'Accord', size: 's', mileage: 50000 });
    const otro = await VH.agregar(beto, { year: 2015, make: 'toyota', model: 'Camry', size: 's', mileage: 90000 });
    ok(carro.ok && otro.ok, 'dos personas con su carro');
    let n0 = 9000000 + Math.floor(Math.random() * 90000);
    const cita = async (uid, { rubro = 'auto', vehiculo = null, detalle = '', status = 'confirmed' } = {}) => {
      const num = `C-${++n0}`;
      await q(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, status_detail, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, vehicle_id)
               select $1, 'appointment', b.city_id, b.id, $2::uuid, $3::uuid, $6, nullif($7, ''), now(), 60, 0, jsonb_build_object('rubro', $4::text, 'svcId', $5::text, 'svc', '{"es":"Cambio de aceite","en":"Oil change"}'::jsonb, 'veh', jsonb_build_object('t', '2019 Honda Accord', 'mi', null)),
                      8900, 8900, 0, 'local', gen_random_uuid(), $8::uuid from businesses b where b.id = $9`, [num, uid, miembro, rubro, String(item), status, detalle, vehiculo, NEG]);
      return { num, id: (await v1(`select id::text as id from operations where number = $1`, [num])).id };
    };
    const ev = (op, kind, note, actor = 'member', at = null) => q(`insert into operation_events (operation_id, kind, actor, actor_id, note, at) values ($1::bigint, $2, $3, $4, $5::jsonb, coalesce($6::timestamptz, now()))`, [op, kind, actor, actor === 'member' ? miembro : null, note ? JSON.stringify(note) : null, at]);
    const paso = (num, p, mi) => FL.citaPaso(NEG, num, p, dueno, undefined, mi);
    const d = async (num) => v1(`select status_detail as d, status as s, details->>'mi_in' as mi_in, (extract(epoch from ready_at))::bigint::text as eta from operations where number = $1`, [num]);
    const mil = async (id) => (await v1(`select mileage as mi from user_vehicles where id = $1::uuid`, [id])).mi;

    parte('1. Cambio 4 · el cliente lee solo el paso y la hora (lista blanca), de su cita');
    const A = await cita(ana, { vehiculo: carro.id, detalle: 'work' });
    const sec = 'La retención de $120 no se pudo renovar: el banco no dejó';
    await ev(A.id, 'received', { es: 'Recibió el carro · nota interna SECRETA-1', en: 'x' });
    await ev(A.id, 'estimate_sent', { es: 'Mandó el estimado', en: 'x' });
    await ev(A.id, 'lines_approved', { es: 'Aprobó 2 de 3', en: 'x' }, 'user');
    await ev(A.id, 'started', null);
    await ev(A.id, 'hold_failed', { es: sec, en: sec }, 'system');
    await ev(A.id, 'payment_held', { es: 'Se retuvo $90', en: 'x' }, 'system');
    await ev(A.id, 'extra_asked', { es: 'Preguntaste: balatas', en: 'x' });
    const P = await CIT.progresoCita(ana, A.num);
    ok(P.length === 3 && P.map((x) => x.p).join() === 'in,est,work', `solo los pasos de la lista blanca, uno por paso (${P.map((x) => x.p).join()})`);
    ok(P.every((x) => Object.keys(x).sort().join() === 'dia,hora,p' && /\d:\d\d (AM|PM)/.test(x.hora)), 'cada uno trae solo p, hora y dia');
    const js = JSON.stringify(P);
    ok(!/SECRETA|banco|retenci|actor|note|Preguntaste|Se retuvo|\d{8}-/.test(js) && !js.includes(miembro), 'nada de note, actor ni actor_id en lo que recibe el cliente');
    ok((await CIT.progresoCita(beto, A.num)).length === 0 && (await CIT.progresoCita(ana, 'C-1; drop')).length === 0, 'la cita de otra persona (o un número raro) no da nada');
    const vista = await CIT.citaVista(ana, A.num);
    ok(vista && JSON.stringify(vista.prog) === js && !JSON.stringify(vista).includes('SECRETA'), 'citaVista (y su refresco automático) pasa por la misma función');

    parte('2. Regla 7 · «Recibí el carro» con millaje');
    const R1 = await cita(ana, { vehiculo: carro.id });
    const mal = await paso(R1.num, 'recibido', 'abc'), neg = await paso(R1.num, 'recibido', -5), alto = await paso(R1.num, 'recibido', 3000000);
    ok(!mal.ok && !neg.ok && !alto.ok && (await d(R1.num)).d === null, 'un millaje inválido no recibe el carro');
    const r1 = await paso(R1.num, 'recibido', '52000');
    const fila = await v1(`select miles, source from vehicle_odometer where operation_id = $1::bigint`, [R1.id]);
    ok(r1.ok && (await d(R1.num)).d === 'in' && fila?.miles === 52000 && fila.source === 'taller' && (await mil(carro.id)) === 52000, 'con 52000: recibido, lectura «taller» y el millaje del carro sube');
    ok((await d(R1.num)).mi_in === '52000', 'y queda en la cita (details.mi_in)');
    ok(JSON.stringify(r1) === '{"ok":true}', 'la respuesta no dice nada del vehículo ni de si la lectura fue menor');
    const R2 = await cita(ana, { vehiculo: carro.id });
    const r2 = await paso(R2.num, 'recibido', 40000);
    ok(r2.ok && JSON.stringify(r2) === '{"ok":true}' && (await mil(carro.id)) === 52000 && (await v1(`select miles from vehicle_odometer where operation_id = $1::bigint`, [R2.id]))?.miles === 40000, 'un millaje menor: queda en el odómetro y NO pisa el del carro (y no se avisa al taller)');
    const R3 = await cita(ana);
    const r3 = await paso(R3.num, 'recibido', 61000);
    ok(r3.ok && (await d(R3.num)).mi_in === '61000' && (await v1(`select count(*)::int as n from vehicle_odometer where operation_id = $1::bigint`, [R3.id])).n === 0, 'una cita sin vehículo: el millaje queda solo en la cita');
    const R4 = await cita(ana, { vehiculo: carro.id });
    const r4 = await paso(R4.num, 'recibido');
    ok(r4.ok && (await d(R4.num)).mi_in === null && (await v1(`select count(*)::int as n from vehicle_odometer where operation_id = $1::bigint`, [R4.id])).n === 0, 'sin millaje (es opcional): recibe y no anota nada');
    const R5 = await cita(beto, { vehiculo: otro.id });
    const antesAjeno = await mil(otro.id);
    await FL.citaPaso('llantera-el-cibao', R5.num, 'recibido', dueno, undefined, 99999);
    ok((await mil(otro.id)) === antesAjeno && (await d(R5.num)).d === null, 'otro negocio con ese número: ni recibe ni anota millaje');

    parte('3. Regla 8 · cita_trabajando y cita_entregada, una vez por cita');
    const T = await cita(ana, { vehiculo: carro.id, detalle: 'in' });
    ok((await paso(T.num, 'empezar')).ok && sale('cita_trabajando', T.num) === 1, 'empezar: «Empezaron con tu carro»');
    const k = pedidos.find((x) => x.tpl === 'cita_trabajando');
    ok(k.o.unaVez === `cita_trabajando:${T.id}` && k.uid === ana, `con su llave por cita (${k.o.unaVez})`);
    await q(`update operations set status_detail = 'in' where id = $1::bigint`, [T.id]);
    ok((await paso(T.num, 'empezar')).ok && pedidos.filter((x) => x.tpl === 'cita_trabajando').length === 2 && sale('cita_trabajando', T.num) === 1, 'volver a empezar pide el aviso pero NO sale otra vez (unaVez)');
    ok((await paso(T.num, 'listo')).ok && (await paso(T.num, 'entregado')).ok && sale('cita_entregada', T.num) === 1, 'entregado (taller): «Tu carro está entregado» una vez');
    const e1 = pedidos.find((x) => x.tpl === 'cita_entregada');
    ok(e1.o.unaVez === `cita_entregada:${T.id}` && e1.v.num === T.num && e1.v.monto, 'con su llave y el número y el monto dentro');
    const H = await cita(ana, { rubro: 'hogar', detalle: 'ready' });
    ok((await paso(H.num, 'entregado')).ok && sale('cita_entregada', H.num) === 0, 'una visita de Hogar no recibe «tu carro está entregado»');
    const Y = await cita(ana, { vehiculo: carro.id, detalle: 'ready' });
    const rec = await FL.citaCliente(ana, Y.num, 'recibi');
    ok(rec.ok && sale('cita_entregada', Y.num) === 1, '«Ya lo recogí» (el cliente): el mismo aviso, una vez');
    const trabaja = (await q(`select 1 from notif_once where key like 'cita_trabajando:%'`)).rowCount;
    ok(trabaja >= 1, 'la marca queda en notif_once (solo inserción)');

    parte('3b. Revisión de D (dinero) · con la captura de la tarjeta fallida no se avisa «lo pagas en el negocio»; el reintento avisa con el monto cobrado');
    const PG = await cita(ana, { vehiculo: carro.id, detalle: 'ready' });
    await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, capture_target_cents)
             values ($1::bigint, $2, $3, 'hzl', 'estimate', 'card', $4, 8900, 8900, 0, 'held', 'visa', '4242', now(), true, 8900)`, [PG.id, ana, NEG, `pi_sim_dr_${PG.id}`]);
    PAGO.ok = false; PAGO.n = 0;
    ok((await paso(PG.num, 'entregado')).ok && PAGO.n === 1 && sale('cita_entregada', PG.num) === 0 && !pedidos.some((x) => x.tpl === 'cita_entregada' && x.v.num === PG.num),
      'entregado con la captura rechazada: no sale «lo pagas en el negocio» (ni se pide: la llave queda libre)');
    ok((await v1(`select status, failure_code as f from payments where operation_id = $1::bigint`, [PG.id])).f === 'card_declined', 'la retención sigue por cobrar, con el motivo anotado');
    PAGO.ok = true;
    await EST.cobrarLiquidacion(PG.id); // el reintento de repararEstimados
    const eP = salidos.filter((x) => x.tpl === 'cita_entregada' && x.v.num === PG.num);
    ok(eP.length === 1 && /se cobró \$89/.test(eP[0].v.monto.es) && eP[0].o.unaVez === `cita_entregada:${PG.id}` && (await v1(`select status from payments where operation_id = $1::bigint`, [PG.id])).status === 'captured',
      `el reintento cobra y avisa la entrega con el monto real, una vez (${eP[0]?.v.monto.es})`);
    await EST.cobrarLiquidacion(PG.id);
    ok(salidos.filter((x) => x.tpl === 'cita_entregada' && x.v.num === PG.num).length === 1, 'otro reintento no repite el aviso');

    parte('4. Cambio 24c · «Listo aprox.»');
    const E = await cita(ana, { vehiculo: carro.id, detalle: 'work' });
    const ymd = (await v1(`select ((now() at time zone c.timezone)::date + 1)::text as d from cities c where c.id = 'hzl'`)).d;
    ok((await FL.citaEta(NEG, E.num, { ymd, m: 15 * 60 + 30 }, miembro)).ok && sale('cita_eta', E.num) === 1, 'mañana 3:30 PM: queda y avisa «Listo aprox.»');
    const a1 = pedidos.find((x) => x.tpl === 'cita_eta');
    ok(/^cita_eta:\d+:\d+:1$/.test(a1.o.unaVez) && /3:30 PM/.test(a1.v.hora.es) && /3:30 PM/.test(a1.v.hora.en), `con su llave por valor y la hora en dos idiomas (${a1.o.unaVez})`);
    ok((await FL.citaEta(NEG, E.num, { ymd, m: 15 * 60 + 30 }, miembro)).ok && pedidos.filter((x) => x.tpl === 'cita_eta').length === 1, 'la misma hora otra vez: nada cambia, nada se pide');
    const vE = await CIT.citaVista(ana, E.num);
    ok(vE.eta && /3:30 PM/.test(vE.eta.hora) && vE.eta.dia, 'el cliente la ve en su cita');
    for (const m of [16 * 60, 17 * 60, 18 * 60]) await FL.citaEta(NEG, E.num, { ymd, m }, miembro);
    ok(sale('cita_eta', E.num) === FL.ETA_AVISOS && (await v1(`select (details->>'eta_n')::int as n from operations where id = $1::bigint`, [E.id])).n === FL.ETA_AVISOS, `cuatro cambios más: a lo más ${FL.ETA_AVISOS} avisos por cita`);
    ok((await d(E.num)).eta != null, 'aunque no avise, la hora nueva se guarda');
    // Revisión de D (hallazgo 4) · A → B → A: volver a una hora ya avisada sí avisa (la llave lleva el número de aviso).
    const E2c = await cita(ana, { vehiculo: carro.id, detalle: 'work' });
    for (const m of [15 * 60, 17 * 60, 15 * 60]) await FL.citaEta(NEG, E2c.num, { ymd, m }, miembro);
    const eA = salidos.filter((x) => x.tpl === 'cita_eta' && x.o.ref?.[1] === E2c.num);
    ok(eA.length === 3 && /^3:00 PM/.test(eA[2].v.hora.es), `3:00 → 5:00 → 3:00: tres avisos y el último dice 3:00 PM (${eA.map((x) => x.v.hora.es).join(' · ')})`);
    const ayer = (await v1(`select ((now() at time zone c.timezone)::date - 1)::text as d from cities c where c.id = 'hzl'`)).d;
    const pasado = await FL.citaEta(NEG, E.num, { ymd: ayer, m: 600 }, miembro), lejos = await FL.citaEta(NEG, E.num, { ymd: '2099-01-01', m: 600 }, miembro), raro = await FL.citaEta(NEG, E.num, { ymd: 'x', m: 5000 }, miembro);
    ok(!pasado.ok && !lejos.ok && !raro.ok, 'una hora que ya pasó, a más de 14 días o rara se rechaza');
    const antesAv = salidos.length;
    ok((await FL.citaEta(NEG, E.num, null, miembro)).ok && (await d(E.num)).eta === null && salidos.length === antesAv && (await q(`select 1 from operation_events where operation_id = $1::bigint and kind = 'eta_cleared'`, [E.id])).rowCount === 1, 'quitarla: sin aviso, con su evento');
    ok(!(await FL.citaEta('llantera-el-cibao', E.num, { ymd, m: 600 }, miembro)).ok, 'otro negocio: la cita no existe');
    const L = await cita(ana, { vehiculo: carro.id, detalle: 'ready' });
    ok(!(await FL.citaEta(NEG, L.num, { ymd, m: 600 }, miembro)).ok, 'con el carro listo ya no se pone «Listo aprox.»');
    const Hh = await cita(ana, { rubro: 'hogar', detalle: 'work' });
    ok(!(await FL.citaEta(NEG, Hh.num, { ymd, m: 600 }, miembro)).ok, 'tampoco en una visita de Hogar');
    await q(`update operations set ready_at = now() + interval '2 hours' where id = $1::bigint`, [L.id]);
    ok((await CIT.citaVista(ana, L.num)).eta === null, 'el cliente no ve «Listo aprox.» con el carro ya listo');

    parte('5. Cambios 16 y 24b · «Te espera tu OK» (4 h, una vez, solo de día)');
    const tz = async (z) => q(`update cities set timezone = $1 where id = 'hzl'`, [z]);
    const zona = async (hora) => (await v1(`select name from pg_timezone_names where extract(hour from now() at time zone name) = $1 and name !~ '^(posix|Etc|SystemV)' order by name limit 1`, [hora])).name;
    // 24 dic · El recordatorio vive en lib/estimado-silencio.ts: su llave es de la VERSIÓN que espera, y cuenta como dado cuando su marca está escrita. El plazo entero: pruebas/e2e/estimado-sin-respuesta.cjs.
    const ES = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/estimado-silencio.ts', { 'apps/web/lib/db.ts': B, 'apps/web/lib/acceso-db.ts': ACC, 'apps/web/lib/estimados.ts': EST });
    const AVE = { negocio: async () => {}, cliente: async (num, tpl, v, o) => { const uid = (await v1(`select user_id::text as u from operations where number = $1`, [num])).u; pedidos.push({ uid, tpl, v: { ...v, num }, o }); if ((await q(`insert into notif_once (key) values ($1) on conflict do nothing returning key`, [`${o.unaVez}:${uid}`])).rowCount) salidos.push({ uid, tpl, v: { ...v, num }, o }); } };
    const avisarEspera = async () => (await ES.barrerEstimadosSinRespuesta(AVE)).avisos;
    const S = await cita(ana, { vehiculo: carro.id, detalle: 'est' });
    await q(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, created_at) values ($1::bigint, 'hzl', 1, 'sent', 0, 0, 0, 0, 0, now() - interval '5 hours')`, [S.id]);
    const S2 = await cita(ana, { vehiculo: carro.id, detalle: 'est' });
    await q(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, created_at) values ($1::bigint, 'hzl', 1, 'sent', 0, 0, 0, 0, 0, now() - interval '3 hours')`, [S2.id]);
    await tz(await zona(3));
    const noche = await avisarEspera();
    ok(noche === 0 && sale('est_espera') === 0, 'a las 3 AM locales no avisa (espera a las 7)');
    await tz(await zona(12));
    const dia = await avisarEspera();
    ok(dia === 1 && sale('est_espera', S.num) === 1 && sale('est_espera', S2.num) === 0, 'a mediodía avisa el de 5 h y no el de 3 h');
    ok(pedidos.find((x) => x.tpl === 'est_espera').o.unaVez === `est_espera:${S.id}:e${(await v1(`select id from estimates where operation_id = $1::bigint`, [S.id])).id}`, 'con su llave por versión');
    ok((await avisarEspera()) === 0 && sale('est_espera') === 1, 'la siguiente vuelta del barrido no lo repite');
    await tz(await zona(21));
    await q(`update estimates set created_at = now() - interval '6 hours' where operation_id = $1::bigint`, [S2.id]);
    ok((await avisarEspera()) === 0, 'a las 9 PM locales tampoco');
    await tz(await zona(12));
    await q(`update operations set status_detail = 'work' where id = $1::bigint`, [S2.id]);
    ok((await avisarEspera()) === 0, 'si ya respondió (el carro pasó a trabajar) no avisa');
    const X = await cita(ana, { vehiculo: carro.id, detalle: 'xtra' });
    await q(`insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents, credit_cents, answered_at) values ($1::bigint, 'hzl', 1, 'answered', 0, 0, 0, 0, 0, now())`, [X.id]);
    const est = (await v1(`select id from estimates where operation_id = $1::bigint`, [X.id])).id;
    await q(`insert into estimate_lines (estimate_id, operation_id, sort, urgency, title, why, parts, parts_cents, labor_hours, is_extra, created_at)
             select $1::bigint, $2::bigint, 1, 'now', '{"es":"Balatas","en":"Pads"}'::jsonb, '{"es":"Gastadas","en":"Worn"}'::jsonb, '[]'::jsonb, 0, 1, true, now() - interval '5 hours'`, [est, X.id]).catch((e) => { ok(false, 'la línea extra de la prueba: ' + e.message); });
    ok((await avisarEspera()) === 1 && sale('xtra_espera', X.num) === 1 && sale('est_espera', X.num) === 0, '«algo más» (xtra) sin respuesta también avisa, con su propio texto');
  } catch (e) { fallas++; console.log('  ✗ EXCEPCIÓN', e.stack || e); }
  finally { await C.query('rollback').catch(() => {}); await C.end(); }
  console.log(`\n${fallas ? 'FALLO' : 'OK'} taller-progreso · ${checks} comprobaciones, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
