// 9dd-8 (11 dic; BN, BO, BP, BS; plan docs/diseno/plan/doordash-drive.md §1.5 y §9) · Super Admin › DoorDash: límites versionados por ciudad, «Probar», operación en vivo
// («Cancelar en DoorDash» y «Volver a pedir Dasher»), Negocio 360 › Dinero, Dinero › DoorDash (libro, recobros, créditos, soporte con sin_respuesta, otra_cuenta y
// huérfanas), pausar Drive a un negocio y el interruptor «DoorDash para cocinas de casa». Dos partes:
//   A. LOS ARCHIVOS REALES (lib/drive-admin.ts, app/admin/acciones-drive.ts y las puertas de lib/drive-staff.ts y lib/drive-dinero.ts) contra la base de la corrida y el
//      simulador de la API de Drive: permisos, ciudad del rol, motivo obligatorio, versión vieja, lo que muestran las lecturas, la auditoría, y que nada de lo de otra
//      ciudad se ve ni se cambia.
//   B. LAS PANTALLAS SERVIDAS a 390 y a 1440, con datos de verdad: con «reparto.drive» apagado la pantalla de antes queda igual (Negocio 360 › Dinero sin DoorDash).
// Uso: PRUEBAS_URL=… DATABASE_URL=… node pruebas/e2e/adm9dd8.cjs  (con correr.mjs --servir). Capturas en $ADM9DD8_CAPTURAS (por defecto, la salida de las pruebas).
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const SIMPROV = require('../../scripts/proveedores-sim/sim.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }

let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const hex = () => crypto.randomBytes(6).toString('hex');
const RUN = hex().slice(0, 8), CIU = 'hzl', OTRA = 'alw';
const PUERTO = ENT.P.provDoordash;
process.env.TOLATINO_ENTORNO = 'pruebas';
process.env.DOORDASH_API_BASE = `http://127.0.0.1:${PUERTO}`;
delete process.env.TOLATINO_DRIVE_SIMULADOR;
const DEV = crypto.randomUUID(), KID = crypto.randomUUID(), SEC = crypto.randomBytes(32).toString('base64url'), WH = crypto.randomBytes(36).toString('base64url');
process.env.DOORDASH_DEVELOPER_ID = DEV; process.env.DOORDASH_KEY_ID = KID; process.env.DOORDASH_SIGNING_SECRET = SEC; process.env.DOORDASH_WEBHOOK_AUTH = WH;
process.env.DOORDASH_LLAVES_MODO = 'sandbox';

const D = cargar('apps/web/lib/db.ts');
const db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows;
const q1 = async (s, v = []) => (await q(s, v))[0];
const pista = async (f) => { try { await f(); return null; } catch (e) { return e.hint || e.code || String(e.message).slice(0, 80); } };
const enTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } };
// La auditoría de verdad (la tabla real), no un doble: lo que las puertas anotan se lee de ahí.
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind ?? null, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);

class ErrorStripe extends Error {}
const P = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisados = [];
const avisos = { avisar: async (u, t) => { avisados.push(t); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (_b, t) => { avisados.push(t); return true; },
  avisarPedido: async (_n, t) => { avisados.push(t); }, avisarEntregado: async () => { avisados.push('entregado'); } };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: P }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const DR = cargar('apps/web/lib/drive-dinero.ts', { './db': D, './cobros': cobros, './pagos/pasarela': { pasarela: P }, './admin': { auditar } });
const K = cargar('apps/web/lib/drive-dinero-calculo.ts');
const TOP = cargar('apps/web/lib/topes.ts', { './db': D, './cifrado': { huella: (s) => crypto.createHash('sha256').update(String(s)).digest('hex') } });
const DP = cargar('apps/web/lib/drive-proveedor.ts', { './db': D, './topes': TOP, './entorno': { ENTORNO: 'pruebas' } });
const RC = cargar('apps/web/lib/reparto-comun.ts');
const depsDD = { './zona': cargar('apps/web/lib/zona.ts', { './periodo-pro': cargar('apps/web/lib/periodo-pro.ts') }), './pedido-sin-cobro': require('../lib/sin-cobro-real.cjs')(D, P), './db': D, './drive-dinero': DR, './drive-dinero-calculo': K, './drive-proveedor': DP, './reparto-comun': RC, './avisos': avisos,
  './cobros': cobros, './mercado': { entregadoPorDoorDash: async () => false }, './correo/recibos': { reciboPedido: async () => undefined } };
const DD = cargar('apps/web/lib/drive-despacho.ts', depsDD);
const ST = cargar('apps/web/lib/drive-staff.ts', { './admin': { auditar }, './db': D, './drive-despacho': DD, './drive-dinero': DR });
const ETAPA = cargar('apps/web/lib/reparto-etapa.ts', { './db': D });
const FL = cargar('apps/web/lib/sistema/flags.ts', { '../admin': { auditar }, '../db': D, '../reparto-etapa': ETAPA });
const ADM = cargar('apps/web/lib/drive-admin.ts', { './admin': { auditar }, './db': D, './drive-dinero': DR, './drive-proveedor': DP, './sistema/flags': FL });
const FIR = cargar('apps/web/lib/drive-firmas.ts', { './db': D, './avisos': avisos });
const LIB = cargar('apps/web/lib/drive-liberar.ts', { './db': D, './admin': { auditar }, './drive-firmas': FIR, './drive-despacho': DD, './drive-dinero': DR, './drive-proveedor': DP });
const SES = { staff: null, lang: 'es' };
const ACC = cargarApp('apps/web/app/admin/acciones-drive.ts', { 'next/cache': { revalidatePath() {} }, 'apps/web/lib/admin.ts': { staff: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => SES.lang },
  'apps/web/lib/drive-admin.ts': ADM, 'apps/web/lib/drive-dinero.ts': DR, 'apps/web/lib/drive-staff.ts': ST, 'apps/web/lib/drive-liberar.ts': LIB });

const telNuevo = () => require('../lib/telefono-libre.cjs').telNuevo(q1);
async function negocio(sufijo, o = {}) {
  const id = `d9dd8-${RUN}-${sufijo}`;
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, works_from_home) values ($1, $2, $3, $4, 'active', '{pedidos}', '+15705550142', '12 N Wyoming St, Hazleton PA 18201', $5)`,
    [id, o.city ?? CIU, o.cat ?? 'NEG-FOOD', o.nombre ?? `Prueba dd8 ${sufijo} ${RUN}`, !!o.casa]);
  const acct = `acct_sim_dd8${RUN}${sufijo}`.replace(/[^A-Za-z0-9_]/g, '');
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [id, acct]);
  await q(`insert into delivery_settings (business_id, auto_offer) values ($1, false) on conflict (business_id) do nothing`, [id]);
  return { id, acct, city: o.city ?? CIU };
}
async function regla(biz, u, o = {}) {
  const x = await DR.guardarReglaDrive(biz, u, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800, ...o }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [biz])).id);
  if (!x.ok) throw new Error('regla: ' + x.msg.es);
}
const SUB = 2119, TAX = 127, TIP = 300, PM = 'pm_sim_visa_4242';
async function pedido(B, u, o = {}) {
  const v = await q1(`select v.regla_id::text as regla, (margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo, $1, true)).* from margen_vigente($2) v`, [SUB, B.city]);
  const R = await DR.reglaDriveDe(db, B.id, B.city);
  const envio = R ? K.cargoDrive(R, SUB) : 300;
  const total = SUB + TAX + envio + TIP + v.servicio + v.pequeno;
  const num = String(1e11 + crypto.randomInt(0, 8e11));
  const addr = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id) values ($1, 'casa', '450 Alter St', $2, $3) returning id::text`, [u, '18201', B.city])).id;
  const op = await enTx(async (c) => {
    const id = (await c.query(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, subtotal_cents, tax_cents, total_cents, pay_mode, client_key, is_test,
                                 delivery_cents, tip_cents, discount_cents, service_fee_cents, small_order_fee_cents, margin_rule_id, details, confirmed_at)
                               values ($1, 'order', $2, $3, $4, 'confirmed', 'accepted', 'delivery', $5, $6, $7, 'app', $8, true, $9, $10, 0, $11, $12, $13::bigint, $14::jsonb, now()) returning id::text`,
      [num, B.city, B.id, u, SUB, TAX, total, crypto.randomUUID(), envio, TIP, v.servicio, v.pequeno, v.regla, JSON.stringify({ to: { label: 'Casa', street: '450 Alter St', apt: null, zip: '18201', mi: 1.2, addressId: addr }, drop: { drop: 'mano', at: [], note: 'Tocar el timbre' } })])).rows[0].id;
    if (R) await DR.congelarDrive(c, id, R);
    return id;
  });
  const ret = await D.tx((c) => cobros.retenerPedido({ negocio: B.id, cuenta: B.acct, clave: crypto.randomUUID(), total, subtotal: SUB, pm: PM, userId: u, numero: num, regla: v.regla, cargos: v.servicio + v.pequeno }, c));
  if (!ret.ok) throw new Error('retener: ' + ret.codigo);
  await D.tx((c) => cobros.registrarRetencion(c, { opId: op, userId: u, negocio: B.id, city: B.city, total, comision: ret.comision, servicio: ret.servicio, r: ret, pm: PM }));
  const cob = await cobros.cobrarOperacion(op);
  if (!cob?.ok) throw new Error('cobrar');
  return { op, num, total };
}
const entrega = async (op) => (await q(`select id::text, status, external_delivery_id as ext, support_at is not null as soporte, support_reason as motivo, attempt from drive_deliveries where operation_id = $1::bigint order by drive_deliveries.id`, [op]));
const auditoria = async (accion, id) => (await q(`select reason, before, after from audit_entries where action = $1 and target_id = $2 order by audit_entries.id desc limit 1`, [accion, String(id)]))[0] ?? null;
const sinSuerte = (r) => !r.ok && r.msg;
let SIM;

async function parteA() {
  console.log('A. Los archivos reales');
  SIM = await SIMPROV.iniciar({ doordash: PUERTO });
  SIM.aceptar('doordash', KID, { secreto: SEC, developer: DEV });
  const flag0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
  const fc0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
  const limN0 = (await q1(`select count(*)::int as n from drive_city_rules where city_id = $1`, [OTRA])).n;
  const mk = async (rol) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Dd8') returning id::text`, [await telNuevo(), rol])).id;
  const u = await mk('María'), adm = await mk('Equipo'), otra = await mk('Otra'), suyo = await mk('Suyo');
  const S = { id: adm, role: 'admin', cities: [], ciudadesRol: [], puede: () => true };
  const SOLO_HZL = { ...S, id: otra, role: 'finanzas', cities: [CIU], ciudadesRol: [CIU] };
  const SOLO_ALW = { ...S, id: otra, role: 'finanzas', cities: [OTRA], ciudadesRol: [OTRA] };
  const VER = { ...S, puede: (a, b) => b === 'ver' };
  const SIN_SYS = { ...S, puede: (a, b) => !(a === 'sys' && b === 'editar') };
  const como = (s, lang = 'es') => { SES.staff = s; SES.lang = lang; };
  try {
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);
    await q(`update feature_flags set enabled = false, scope = 'all', cities = '{}' where key = 'reparto.drive_sin_cocinas_casa'`);

    console.log('\n1 · Las cuentas puras: «DoorDash para cocinas de casa» al revés de la clave');
    const T5 = ['alw', 'hzl', 'rdg', 'scr', 'wbr'];
    const AS = ADM.alcanceSinCocinas;
    ok(AS({ enabled: false, scope: 'all', cities: [] }, 'hzl', false, T5) === null && AS({ enabled: false, scope: 'all', cities: [] }, 'hzl', true, T5).scope === 'city' && JSON.stringify(AS({ enabled: false, scope: 'all', cities: [] }, 'hzl', true, T5).cities) === '["hzl"]',
      'apagada de fábrica: bloquear Hazleton la enciende SOLO para Hazleton (las demás siguen llevándolas); permitir lo que ya se permite no hace nada');
    const c2 = AS({ enabled: true, scope: 'city', cities: ['hzl', 'wbr'] }, 'hzl', false, T5);
    ok(c2.enabled && JSON.stringify(c2.cities) === '["wbr"]' && AS({ enabled: true, scope: 'city', cities: ['hzl'] }, 'hzl', false, T5).enabled === false, 'permitir quita a Hazleton y deja a Wilkes-Barre; si era la única, la clave se apaga');
    const c3 = AS({ enabled: true, scope: 'all', cities: [] }, 'hzl', false, T5);
    ok(c3.scope === 'city' && c3.cities.length === 4 && !c3.cities.includes('hzl'), 'si estaba encendida para todas, permitir una deja bloqueadas las otras cuatro');
    ok(AS({ enabled: true, scope: 'city', cities: ['hzl', 'alw', 'rdg', 'scr'] }, 'wbr', true, T5).scope === 'all' && AS({ enabled: true, scope: 'percent', cities: [] }, 'hzl', false, T5) === null,
      'bloquear la última que faltaba la deja «todas»; por porcentaje la base no la lee, así que permitir no cambia nada');

    console.log('\n2 · La lectura de la ciudad: límites, historial, conexión, cocinas de casa y pausados');
    const CD = await ADM.ciudadesDrive(S);
    ok(T5.every((x) => CD.filter((c) => c.id === x).length === 1) && CD.find((c) => c.id === CIU).drive === true && CD.every((c) => c.id === CIU || c.drive === false), // otra prueba puede dejar su ciudad de prueba (merc-cargo)
      'las cinco ciudades, con «DoorDash encendido» solo en Hazleton');
    ok((await ADM.ciudadesDrive(SOLO_HZL)).map((c) => c.id).join() === CIU, 'quien solo ve Hazleton, solo ve Hazleton');
    // Los pausados de la CIUDAD los comparten todas las pruebas de esta base (la tabla es solo de inserción): se mira solo lo de los negocios de ESTA prueba.
    const MIOS = new Set(), mios = (v) => v.pausados.filter((x) => MIOS.has(x.negocio));
    const v1 = await ADM.vistaDriveCiudad(S, CIU);
    ok(v1 && v1.limites.clienteMin === 0 && v1.limites.topeMax === 1500 && v1.limites.esperaMin === 3 && v1.drive === true && v1.cocinasCasa === true && Array.isArray(v1.pausados) && mios(v1).length === 0, 'Hazleton: los límites de fábrica, DoorDash encendido, cocinas de casa llevadas y la lista de pausados');
    ok(v1.conexion.modo === 'drive' && v1.puede.limites && v1.puede.cocinas && v1.puede.pausar && v1.puede.probar, 'la conexión dice «drive» con las llaves de este entorno y el Admin puede cambiar y probar');
    ok(await ADM.vistaDriveCiudad(SOLO_HZL, OTRA) === null && await ADM.vistaDriveCiudad(VER, 'xx') === null && (await ADM.vistaDriveCiudad({ ...S, puede: () => false }, CIU)) === null, 'otra ciudad, una que no existe o sin permiso de ver: nada');
    ok((await ADM.vistaDriveCiudad(VER, CIU)).puede.limites === false && (await ADM.vistaDriveCiudad(SIN_SYS, CIU)).puede.cocinas === false, 'sin permiso de dinero no hay límites que cambiar; sin «editar Sistema» no hay interruptor');

    console.log('\n3 · Cambiar los límites: motivo obligatorio, otra ciudad no, versión vieja no, versionado con historial');
    // Los límites se cambian en Allentown (alw): Hazleton sigue como estaba para el resto de la prueba (y para la siguiente corrida); al final se restauran.
    const LC = OTRA, vA = await ADM.vistaDriveCiudad(S, LC), n0 = vA.historial.length;
    const nuevo = { clienteMin: 100, topeMax: 1000, pedidoMin: 1000, pedidoMax: 25000, millasMax: vA.limites.millasMax === 8 ? 9 : 8, esperaMin: 5 };
    como(S);
    let r = await ACC.driveLimitesGuardar(LC, nuevo, '', vA.limites.id);
    ok(!r.ok && /motivo|por qué/i.test(r.mensaje), `sin motivo: no (${r.mensaje})`);
    r = await ACC.driveLimitesGuardar(LC, nuevo, '  ab ', vA.limites.id);
    ok(!r.ok, 'un motivo de 2 letras tampoco');
    r = await ACC.driveLimitesGuardar(LC, nuevo, 'x'.repeat(201), vA.limites.id);
    ok(!r.ok, 'ni uno de 201');
    ok((await q1(`select count(*)::int as n from drive_city_rules where city_id = $1`, [LC])).n === limN0, 'y nada se guardó');
    como(SOLO_HZL); r = await ACC.driveLimitesGuardar(LC, nuevo, 'Quiero cambiar los de Allentown', vA.limites.id);
    ok(!r.ok && /ciudad/i.test(r.mensaje) && (await q1(`select count(*)::int as n from drive_city_rules where city_id = $1`, [LC])).n === limN0, `con el rol de OTRA ciudad: no cambia los de esta (${r.mensaje})`);
    como(VER); r = await ACC.driveLimitesGuardar(LC, nuevo, 'Sin permiso de dinero', vA.limites.id);
    ok(!r.ok && /permiso/i.test(r.mensaje), 'sin el permiso de dinero: no');
    como(S);
    for (const mal of [{ ...nuevo, topeMax: 1501 }, { ...nuevo, millasMax: 16 }, { ...nuevo, pedidoMin: 30000 }, { ...nuevo, clienteMin: -1 }, { ...nuevo, esperaMin: 31 }, { ...nuevo, millasMax: 2.5 }]) {
      const x = await ACC.driveLimitesGuardar(LC, mal, 'Probando un valor fuera de lo permitido', vA.limites.id);
      if (x.ok) ok(false, `un valor fuera de rango se guardó: ${JSON.stringify(mal)}`);
    }
    ok((await q1(`select count(*)::int as n from drive_city_rules where city_id = $1`, [LC])).n === limN0, 'los valores fuera de rango (tope $15.01, 16 millas, pedido mínimo mayor al máximo, negativos, 31 minutos, millas con decimales) no se guardan');
    r = await ACC.driveLimitesGuardar(LC, nuevo, 'DoorDash subió su tarifa en la ciudad', vA.limites.id);
    ok(r.ok, `con motivo, en su ciudad y sobre la versión que vio: se guarda (${r.mensaje})`);
    const au = await q1(`select a.reason, a.before, a.after, a.city_id from audit_entries a where a.action = 'drive.limites' order by a.id desc limit 1`);
    ok(au && au.reason === 'DoorDash subió su tarifa en la ciudad' && au.city_id === LC && au.after.clienteMin === 100 && au.before.topeMax === vA.limites.topeMax, 'la auditoría guarda motivo, ciudad, lo de antes y lo de después');
    r = await ACC.driveLimitesGuardar(LC, { ...nuevo, millasMax: 6 }, 'Otra persona lo cambió antes', vA.limites.id);
    ok(!r.ok && /cambió|abrir/i.test(r.mensaje), `con la versión que ya no es la vigente: no se pisa (${r.mensaje})`);
    const v2 = await ADM.vistaDriveCiudad(S, LC);
    ok(v2.limites.clienteMin === 100 && v2.limites.millasMax === nuevo.millasMax && v2.historial.length === Math.min(12, n0 + 1) && v2.historial[0].motivo === 'DoorDash subió su tarifa en la ciudad' && v2.historial[0].v.pedidoMax === 25000, 'el historial muestra la versión nueva con su motivo y quién; la vista trae la vigente');
    ok((await ADM.vistaDriveCiudad(S, CIU)).limites.clienteMin === v1.limites.clienteMin && (await ADM.vistaDriveCiudad(S, CIU)).limites.id === v1.limites.id, 'otra ciudad (Hazleton) no se movió');
    ok(await pista(() => q(`update drive_city_rules set reason = 'x que cambia' where id = $1::bigint`, [v2.limites.id])) !== null && await pista(() => q(`delete from drive_city_rules where id = $1::bigint`, [v2.limites.id])) !== null, 'y la base no deja editar ni borrar una versión (solo inserción)');
    como(S, 'en'); r = await ACC.driveLimitesGuardar(LC, nuevo, '', v2.limites.id);
    ok(!r.ok && /reason|why/i.test(r.mensaje), `en inglés el «no» sale en inglés (${r.mensaje})`);
    como(S); r = await ACC.driveLimitesGuardar(LC, vA.limites, 'Se restauran los de antes al terminar la prueba', v2.limites.id);
    ok(r.ok && (await ADM.vistaDriveCiudad(S, LC)).limites.clienteMin === vA.limites.clienteMin, 'y se restauran los de antes con otra versión (nada se borra: el historial crece)');

    console.log('\n4 · «DoorDash para cocinas de casa»: solo esa ciudad, con motivo, con permiso');
    como(S);
    r = await ACC.driveCocinasCasa(CIU, false, '');
    ok(!r.ok, 'sin motivo: no');
    como(SIN_SYS); r = await ACC.driveCocinasCasa(CIU, false, 'Sin permiso de Sistema');
    ok(!r.ok && /interruptores/i.test(r.mensaje), 'sin «editar Sistema»: no');
    como(SOLO_ALW); r = await ACC.driveCocinasCasa(CIU, false, 'Es de otra ciudad');
    ok(!r.ok && /ciudad/i.test(r.mensaje), 'con el rol de otra ciudad: no');
    como(S);
    const cocinera = await negocio('casa', { casa: true });
    await regla(cocinera.id, adm);                       // la cocina de casa puede usar Drive mientras la clave esté apagada
    r = await ACC.driveCocinasCasa(CIU, false, 'DoorDash no acepta comida hecha en casa');
    ok(r.ok, `apagar «DoorDash para cocinas de casa» en Hazleton (${r.mensaje})`);
    let f = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
    ok(f.enabled && f.scope === 'city' && f.cities.join() === CIU, 'la clave de la base («sin_cocinas_casa») queda encendida SOLO para Hazleton');
    const v3 = await ADM.vistaDriveCiudad(S, CIU), vo = await ADM.vistaDriveCiudad(S, OTRA);
    ok(v3.cocinasCasa === false && vo.cocinasCasa === true, 'en positivo: Hazleton «apagado», las demás «encendido»');
    const g = await DR.guardarReglaDrive(cocinera.id, adm, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [cocinera.id])).id);
    ok(!g.ok && /cocinas de casa/i.test(g.msg.es), 'y la base lo hace valer: la cocina de casa ya no puede guardar una regla con DoorDash en esa ciudad');
    const au2 = await q1(`select reason, before, after from audit_entries where action = 'sistema.flag' and target_id = 'reparto.drive_sin_cocinas_casa' order by audit_entries.id desc limit 1`);
    ok(au2 && /hzl: DoorDash no lleva cocinas de casa\. DoorDash no acepta comida hecha en casa/.test(au2.reason), `la auditoría del interruptor dice la ciudad y el motivo (${au2?.reason})`);
    r = await ACC.driveCocinasCasa(CIU, false, 'Otra vez lo mismo');
    ok(r.ok && /ya estaba/i.test(r.mensaje), 'apagar lo que ya está apagado no cambia nada y lo dice');
    r = await ACC.driveCocinasCasa(CIU, true, 'DoorDash confirmó que las acepta');
    f = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
    ok(r.ok && !f.enabled && (await ADM.vistaDriveCiudad(S, CIU)).cocinasCasa === true, 'encenderlo de nuevo: la clave se apaga (de fábrica) y Hazleton vuelve a llevar cocinas de casa');
    r = await ACC.driveCocinasCasa('xx', true, 'Una ciudad que no existe');
    ok(!r.ok, 'una ciudad que no existe: no');
    // Revisión · dos personas a la vez, cada una en su ciudad: la lista de ciudades de la clave se calcula con lo que se leyó, y cambiarFlag no pisa el cambio de
    // la otra (antes, la segunda escribía su lista vieja y deshacía la ciudad de la primera, aunque no fuera de su rol).
    const visto = await q1(`select enabled, scope, cities, percent from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
    r = await ACC.driveCocinasCasa(OTRA, false, 'Allentown no lleva cocinas de casa');
    ok(r.ok, `una persona bloquea Allentown (${r.mensaje})`);
    const viejo = ADM.alcanceSinCocinas(visto, CIU, true, T5);
    const r2 = await FL.cambiarFlag(S, 'reparto.drive_sin_cocinas_casa', viejo, 'hzl: DoorDash no lleva cocinas de casa. Con lo que leyó antes', visto);
    f = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`);
    ok(!r2.ok && /Alguien cambió/.test(r2.msg.es) && f.enabled && f.cities.join() === OTRA, `la otra, con lo que había leído antes, no pisa a Allentown (${r2.ok ? 'pisó' : r2.msg.es})`);
    r = await ACC.driveCocinasCasa(OTRA, true, 'Se deja como estaba al terminar');
    ok(r.ok && !(await q1(`select enabled from feature_flags where key = 'reparto.drive_sin_cocinas_casa'`)).enabled, 'y Allentown vuelve a como estaba');

    console.log('\n5 · Pausar y reanudar Drive a un negocio: el CANDADO del equipo (0430): motivo, permiso, ciudad, su propio negocio; el negocio no lo levanta');
    const B1 = await negocio('p1'); await regla(B1.id, adm, { cliente: 'free_over', cargo: 400, desde: 3000, tope: 600, modo: 'always' });
    const B0 = await negocio('p0');                       // sin regla de Drive
    MIOS.add(B1.id); MIOS.add(B0.id);
    como(S);
    r = await ACC.drivePausar(B1.id, true, '');
    ok(!r.ok, 'pausar sin motivo: no');
    como(SOLO_ALW); r = await ACC.drivePausar(B1.id, true, 'Es de otra ciudad');
    ok(!r.ok && /ciudad/i.test(r.mensaje), 'con el rol de otra ciudad: no');
    como(VER); r = await ACC.drivePausar(B1.id, true, 'Sin permiso');
    ok(!r.ok && /permiso/i.test(r.mensaje), 'sin permiso de dinero: no');
    const BM = await negocio('pm'); await regla(BM.id, adm, { modo: 'always' });
    await q(`update businesses set owner_user_id = $2 where id = $1`, [BM.id, suyo]);
    como({ ...S, id: suyo }); r = await ACC.drivePausar(BM.id, true, 'Es mi propio negocio');
    ok(!r.ok && /tuyo/i.test(r.mensaje) && (await q1(`select drive_pausado($1) as p`, [BM.id])).p === false, `su propio negocio: lo cambia otra persona (${r.mensaje})`);
    const PM = await pedido(BM, u);
    for (const [n, f] of [['cancelar en DoorDash', () => ACC.driveCancelar(PM.op, false, 'Quiero cancelar lo mío')], ['volver a pedir Dasher', () => ACC.driveVolverAPedir(PM.op, 'Quiero pedirlo otra vez')], ['reintentar el recobro', () => ACC.driveRecobros(PM.op, 'Quiero cobrarlo otra vez')]]) {
      r = await f();
      ok(!r.ok && /tuyo/i.test(r.mensaje), `${n} un pedido de su propio negocio: lo hace otra persona (${r.mensaje})`);
    }
    ok(!(await entrega(PM.op)).length, 'y no se tocó nada del pedido (ninguna entrega con DoorDash nueva)');
    como(S);
    const regAntes = (await q1(`select (drive_regla_negocio($1)).id::text as id`, [B1.id])).id;
    r = await ACC.drivePausar(B1.id, true, 'Tres disputas seguidas por entregas');
    ok(r.ok, `pausar con motivo (${r.mensaje})`);
    const fp = await q1(`select paused, city_id, created_by::text as quien, reason from drive_business_pauses where business_id = $1 order by id desc limit 1`, [B1.id]);
    ok(fp && fp.paused && fp.city_id === CIU && fp.quien === adm && fp.reason === 'Tres disputas seguidas por entregas', 'el candado queda en su tabla (solo inserción) con la ciudad, quién y el motivo');
    ok((await q1(`select (drive_regla_negocio($1)).id::text as id, (drive_regla_negocio($1)).drive_mode as m`, [B1.id])).id === regAntes, 'la regla del negocio NO se toca (sigue la suya: al reanudar vuelve a regir tal cual)');
    const ap = await auditoria('drive.pausar', B1.id);
    ok(ap && ap.reason === 'Tres disputas seguidas por entregas' && ap.before.modo === 'always' && ap.before.pausado === false && ap.after.pausado === true, 'la auditoría de la pausa guarda el motivo y lo de antes');
    ok((await q1(`select city_id from audit_entries where action = 'drive.pausar' and target_id = $1 order by id desc limit 1`, [B1.id])).city_id === CIU, 'y su ciudad');
    const v4 = await ADM.vistaDriveCiudad(S, CIU);
    ok(mios(v4).length === 1 && mios(v4)[0].negocio === B1.id && mios(v4)[0].motivo === 'Tres disputas seguidas por entregas', 'la pantalla de la ciudad lo lista en pausa, con su motivo');
    ok(mios(await ADM.vistaDriveCiudad(S, OTRA)).length === 0, 'y la de otra ciudad no');
    ok((await q1(`select drive_puede_negocio($1) as p`, [B1.id])).p === false && (await DR.reglaDriveDe(db, B1.id, CIU)) === null, 'la base lo hace valer: drive_puede_negocio = no y el servidor ya no le da regla (reglaDriveDe = null)');
    const PP = await pedido(B1, u);
    ok(!(await q1(`select 1 as x from operation_drive_splits where operation_id = $1::bigint`, [PP.op])) && (await DD.driveSePuede(db, PP.op)).ok === false, 'un pedido nuevo del negocio pausado no lleva DoorDash (sin reparto congelado; el despacho dice que no)');
    // El negocio NO lo levanta desde su panel: la base no acepta su regla con DoorDash encendido (apagarlo, sí).
    const gN = await DR.guardarReglaDrive(B1.id, adm, { modo: 'fallback', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, regAntes);
    ok(!gN.ok && /pausó DoorDash/.test(gN.msg.es) && /paused DoorDash/.test(gN.msg.en), `el negocio no puede volver a encender DoorDash (${gN.msg?.es})`);
    ok(await pista(() => q(`insert into business_drive_rules (business_id, city_id, drive_mode, customer_mode, customer_fee_cents, over_cents, reduced_fee_cents, business_cap_cents, created_by) values ($1, $2, 'always', 'fixed', 300, 0, 0, 800, $3::uuid)`, [B1.id, CIU, adm])) === 'drive_pausado', 'ni escribiendo en la base directo (drive_pausado)');
    ok((await q1(`select (drive_regla_negocio($1)).id::text as id`, [B1.id])).id === regAntes && mios(await ADM.vistaDriveCiudad(S, CIU)).length === 1, 'y la pausa sigue en pie');
    r = await ACC.drivePausar(B0.id, true, 'Pausa preventiva sin DoorDash encendido');
    ok(r.ok, `el candado vale aunque hoy tenga DoorDash apagado (${r.mensaje})`);
    ok((await DR.guardarReglaDrive(B0.id, adm, { modo: 'off', cliente: 'fixed', cargo: 300, desde: 0, rebajado: 0, tope: 800 }, null)).ok === true, 'con la pausa, el negocio sí puede guardar DoorDash apagado');
    ok(await pista(() => q(`update drive_business_pauses set reason = 'x que cambia' where business_id = $1`, [B1.id])) !== null && await pista(() => q(`delete from drive_business_pauses where business_id = $1`, [B1.id])) !== null, 'la base no deja editar ni borrar una pausa (solo inserción)');
    ok(await pista(() => q(`insert into drive_business_pauses (business_id, city_id, paused, reason, created_by) values ($1, $2, true, 'Otra pausa encima', $3::uuid)`, [B1.id, CIU, adm])) === 'drive_pausa_igual', 'la base no deja dos pausas seguidas');
    r = await ACC.drivePausar(B1.id, true, 'Otra vez');
    ok(!r.ok && /ya tiene DoorDash en pausa/.test(r.mensaje), 'pausar a quien ya está pausado: no, y lo dice');
    // Dos personas a la vez: una sola pausa (el negocio bloqueado).
    const B2 = await negocio('p2'); await regla(B2.id, adm, { modo: 'always' }); MIOS.add(B2.id);
    const dos = await Promise.all([ACC.drivePausar(B2.id, true, 'Primera persona a la vez'), ACC.drivePausar(B2.id, true, 'Segunda persona a la vez')]);
    ok(dos.filter((x) => x.ok).length === 1 && (await q1(`select count(*)::int as n from drive_business_pauses where business_id = $1`, [B2.id])).n === 1, 'dos personas pausan a la vez: queda UNA pausa y la otra lee «ya estaba»');
    const dn = await ADM.driveDeNegocio(S, B1.id);
    ok(dn && dn.pausa && dn.pausa.motivo === 'Tres disputas seguidas por entregas' && dn.puedePausar === true, 'Negocio 360 › Dinero ve la pausa y ofrece reanudar');
    como(S); r = await ACC.drivePausar(B1.id, false, '');
    ok(!r.ok, 'reanudar sin motivo: no');
    como(SOLO_ALW); r = await ACC.drivePausar(B1.id, false, 'Es de otra ciudad');
    ok(!r.ok && /ciudad/i.test(r.mensaje) && (await q1(`select drive_pausado($1) as p`, [B1.id])).p === true, 'reanudar con el rol de otra ciudad: no');
    como(S); r = await ACC.drivePausar(B1.id, false, 'Se aclararon las disputas');
    ok(r.ok, `reanudar con motivo (${r.mensaje})`);
    const rg2 = await q1(`select (drive_regla_negocio($1)).* `, [B1.id]);
    ok(String(rg2.id) === regAntes && rg2.drive_mode === 'always' && rg2.customer_mode === 'free_over' && rg2.over_cents === 3000 && rg2.business_cap_cents === 600 && (await DR.reglaDriveDe(db, B1.id, CIU)) !== null,
      'vuelve a regir lo que tenía (siempre, gratis desde $30, cubre hasta $6): la misma regla, nadie la reescribió');
    ok((await auditoria('drive.reanudar', B1.id))?.reason === 'Se aclararon las disputas' && mios(await ADM.vistaDriveCiudad(S, CIU)).map((x) => x.negocio).sort().join() === [B0.id, B2.id].sort().join(), 'la auditoría de reanudar, y en la lista solo quedan los otros dos pausados');
    r = await ACC.drivePausar(B1.id, false, 'Otra vez');
    ok(!r.ok && /no está pausado/i.test(r.mensaje), 'reanudar a quien no está pausado: no');
    for (const x of [B0, B2]) await ACC.drivePausar(x.id, false, 'Fin de la prueba de pausas');
    ok(mios(await ADM.vistaDriveCiudad(S, CIU)).length === 0, 'al terminar, ninguno de esta prueba en pausa');

    console.log('\n6 · Operación en vivo: pedidos con Drive por estado; cancelar en DoorDash y volver a pedir Dasher');
    const BV = await negocio('v', { nombre: `Fonda Dd8 ${RUN}` }); await regla(BV.id, adm, { modo: 'always', tope: 800 });
    const mandar = async () => { const p = await pedido(BV, u); const m = await DD.mandarDrive(p.op, 'a_mano'); if (!m.ok) throw new Error('mandar: ' + JSON.stringify(m)); return { ...p, m }; };
    const P1 = await mandar(), P2 = await mandar(), P3 = await mandar();
    const E1 = (await entrega(P1.op))[0], E2 = (await entrega(P2.op))[0], E3 = (await entrega(P3.op))[0];
    ok(E1.status === 'created' && E2.status === 'created' && E3.status === 'created', 'tres pedidos aceptados por DoorDash (simulador)');
    SIM.avanzarDd(E2.ext, 'enroute_to_dropoff'); await DD.sincronizarDrive(E2.id, 'api');
    SIM.avanzarDd(E3.ext, 'delivered'); await DD.sincronizarDrive(E3.id, 'api');
    const V0 = await ADM.operacionVivoDrive(S, { ciudad: CIU, estado: 'activas', despues: null });
    const mias = (x) => x.filas.filter((y) => y.negocioId === BV.id);
    // Otra ciudad (otra prueba de la misma corrida puede dejar ahí lo suyo, p. ej. din9dd2): todas sus filas son de esa ciudad y ninguna de los negocios de esta prueba.
    const soloOtra = (x) => !!x && x.filas.every((y) => y.ciudad === OTRA && !y.negocioId.startsWith(`d9dd8-${RUN}-`));
    ok(mias(V0).length === 2 && V0.filas.every((y) => !['delivered', 'cancelled'].includes(y.estado)) && mias(V0).find((y) => y.estado === 'enroute_to_dropoff') && mias(V0).find((y) => y.estado === 'created'), 'activas: las dos que siguen vivas, cada una con su estado');
    const VT = await ADM.operacionVivoDrive(S, { ciudad: CIU, estado: 'terminadas', despues: null });
    ok(mias(VT).length === 1 && mias(VT)[0].estado === 'delivered' && mias(VT)[0].costo > 0 && !mias(VT)[0].puedeCancelar, 'terminadas: la entregada, con su costo, y sin «Cancelar»');
    ok(V0.cuentas.created >= 1 && V0.cuentas.enroute_to_dropoff >= 1 && soloOtra(await ADM.operacionVivoDrive(S, { ciudad: OTRA, estado: 'todas', despues: null })), 'los conteos por estado; y otra ciudad no ve nada de esta');
    ok(await ADM.operacionVivoDrive(SOLO_ALW, { ciudad: CIU, estado: 'activas', despues: null }) === null && soloOtra(await ADM.operacionVivoDrive(SOLO_ALW, { ciudad: null, estado: 'todas', despues: null })), 'quien solo ve otra ciudad no ve las entregas de esta (ni por la URL ni sin filtro)');
    const f1 = mias(V0).find((y) => y.estado === 'created');
    ok(f1.puedeCancelar && !f1.puedeVolver && f1.numero === P1.num, '«Cancelar en DoorDash» se ofrece a la viva con permiso; «Volver a pedir» no');
    ok((await ADM.operacionVivoDrive(VER, { ciudad: CIU, estado: 'activas', despues: null })).filas.every((y) => !y.puedeCancelar && !y.puedeVolver), 'sin el permiso de dinero la pantalla esconde las dos acciones (el servidor las negaría)');
    // — Cancelar —
    como(S);
    r = await ACC.driveCancelar(P1.op, false, '');
    ok(!r.ok && /motivo/i.test(r.mensaje) && (await entrega(P1.op))[0].status === 'created', 'cancelar sin motivo: no, y la entrega sigue');
    como(SOLO_ALW); r = await ACC.driveCancelar(P1.op, false, 'Es de otra ciudad');
    ok(!r.ok && /ciudad/i.test(r.mensaje) && (await entrega(P1.op))[0].status === 'created', 'con el rol de otra ciudad: no');
    como(VER); r = await ACC.driveCancelar(P1.op, false, 'Sin permiso');
    ok(!r.ok && /permiso/i.test(r.mensaje), 'sin permiso de dinero: no');
    como(S); r = await ACC.driveCancelar('12; drop table', false, 'Un número raro');
    ok(!r.ok && /no existe/i.test(r.mensaje), 'un número de pedido raro: no existe');
    r = await ACC.driveCancelar(P1.op, false, 'El negocio no puede cumplir el pedido');
    ok(r.ok, `cancelar la entrega con motivo (${r.mensaje})`);
    const e1 = (await entrega(P1.op))[0];
    ok(e1.status === 'cancelled' && (await q1(`select cancelled_by from drive_deliveries where id = $1::bigint`, [e1.id])).cancelled_by === 'tolatino' && true, 'la entrega queda cancelada por To’Latino');
    const ac = await auditoria('drive.cancelar', P1.op);
    ok(ac && ac.reason === 'El negocio no puede cumplir el pedido' && ac.after.ok === true && ac.after.cancela === false, 'la auditoría guarda el motivo y que el pedido no se canceló');
    ok((await q1(`select status from operations where id = $1::bigint`, [P1.op])).status === 'confirmed', 'el pedido sigue abierto en el panel (solo se canceló la entrega)');
    // — Volver a pedir Dasher —
    const VP = await ADM.operacionVivoDrive(S, { ciudad: CIU, estado: 'terminadas', despues: null });
    const f1b = VP.filas.find((y) => y.opId === P1.op);
    ok(f1b && f1b.estado === 'cancelled' && f1b.puedeVolver && !f1b.puedeCancelar, 'la cancelada con el pedido abierto ofrece «Volver a pedir Dasher» y ya no «Cancelar»');
    como(SOLO_ALW); r = await ACC.driveVolverAPedir(P1.op, 'Es de otra ciudad');
    ok(!r.ok && /ciudad/i.test(r.mensaje), 'volver a pedir con el rol de otra ciudad: no');
    como(S); r = await ACC.driveVolverAPedir(P1.op, '');
    ok(!r.ok, 'volver a pedir sin motivo: no');
    r = await ACC.driveVolverAPedir(P1.op, 'DoorDash no encontró Dasher');
    ok(r.ok, `volver a pedir con motivo (${r.mensaje})`);
    const es1 = await entrega(P1.op);
    ok(es1.length === 2 && es1[1].attempt === 2 && es1[1].status === 'created', 'nace un intento nuevo (2) aceptado por DoorDash');
    ok((await auditoria('drive.mandar', P1.op))?.reason === 'DoorDash no encontró Dasher', 'y la auditoría guarda su motivo');
    r = await ACC.driveVolverAPedir(P1.op, 'Una vez más');
    ok(!r.ok || /DoorDash/.test(r.mensaje), 'volver a pedir con una viva: el servidor no manda una segunda entrega');
    ok((await entrega(P1.op)).filter((x) => !['cancelled', 'quote_rejected', 'delivered'].includes(x.status)).length === 1, 'nunca dos vivas del mismo pedido');
    // — Cancelar con Dasher asignado: soporte —
    SIM.avanzarDd(E2.ext, 'picked_up'); await DD.sincronizarDrive(E2.id, 'api');
    como(S); r = await ACC.driveCancelar(P2.op, false, 'Quiere cancelarse con el Dasher en camino');
    ok(!r.ok && /soporte/i.test(r.mensaje) && (await entrega(P2.op))[0].soporte, `con Dasher asignado DoorDash no deja: pasa a soporte y la pantalla lo dice (${r.mensaje})`);

    console.log('\n7 · Dinero › DoorDash: libro, recobros, créditos y soporte con su motivo');
    const L = await ADM.libroDrive(S, { ciudad: CIU, tab: 'libro', despues: null });
    const mioL = L.libro.filter((x) => x.negocio === `Fonda Dd8 ${RUN}`);
    ok(mioL.some((x) => x.kind === 'fee' && x.centavos < 0) && mioL.some((x) => x.kind === 'tip' && x.centavos === -TIP) && L.saldo.saldo < 0, 'el libro trae el costo y la propina (negativos) y el saldo con DoorDash es lo que se le debe');
    ok((await ADM.libroDrive(S, { ciudad: OTRA, tab: 'libro', despues: null })).libro.every((y) => y.ciudad === OTRA && y.negocio !== `Fonda Dd8 ${RUN}`) && await ADM.libroDrive(SOLO_ALW, { ciudad: CIU, tab: 'libro', despues: null }) === null, 'otra ciudad: nada; quien no la ve: null');
    const dE = await q1(`select d.id::text, k.closing from drive_deliveries d left join drive_closures k on k.delivery_id = d.id where d.id = $1::bigint`, [E3.id]);
    ok(dE.closing === 'delivered', 'la entregada cerró su dinero (cierre «delivered»)');
    como(S);
    const cr = await ST.creditoDoorDashStaff(S, { entrega: E3.id, centavos: 100, ref: `dd8-${RUN}`, motivo: 'DoorDash acreditó por soporte' });
    ok(cr.ok, 'un crédito de DoorDash por la puerta del equipo (la que ya existe)');
    const CR = await ADM.libroDrive(S, { ciudad: CIU, tab: 'creditos', despues: null });
    ok(CR.libro.length >= 1 && CR.libro.every((x) => x.kind === 'credit' && x.centavos > 0) && CR.libro.some((x) => /dd8-/i.test(x.nota ?? '')), 'créditos: solo los de DoorDash, a favor, con su referencia');
    const RE = await ADM.libroDrive(S, { ciudad: CIU, tab: 'recobros', despues: null });
    const rec = RE.recobros.filter((x) => x.negocio === `Fonda Dd8 ${RUN}`);
    ok(rec.length >= 1 && rec.every((x) => ['hecho', 'fallo', 'espera'].includes(x.estado)) && rec.some((x) => x.kind === 'reverse'), `recobros: el reverso al negocio con su estado (${rec.map((x) => `${x.kind}:${x.estado}`).join(' ')})`);
    const dineroD = await ADM.driveDeNegocio(S, BV.id);
    ok(dineroD && dineroD.total.entregas >= 2 && dineroD.total.costo > 0 && dineroD.total.cubierto >= 0 && dineroD.total.recobrado >= 0 && dineroD.filas.length >= 2 && dineroD.puedePausar,
      `Negocio 360 › Dinero: costo ${dineroD.total.costo}, cliente ${dineroD.total.cliente}, cubierto ${dineroD.total.cubierto}, recobrado ${dineroD.total.recobrado}, pendiente ${dineroD.total.pendiente}`);
    const fila0 = dineroD.filas.find((x) => x.estado === 'delivered');
    ok(fila0 && fila0.cubierto === Math.max(0, fila0.costo - fila0.cliente), 'lo cubierto es el costo menos lo que pagó el cliente (la cuenta del servidor)');
    // soporte con sus tres motivos
    const sop = async (suf, motivo, estado = 'requesting') => {
      const B = await negocio(`s${suf}`); await regla(B.id, adm, { modo: 'always' });
      const p = await pedido(B, u);
      const d = await q1(`insert into drive_deliveries (operation_id, status, dispatch_reason) values ($1::bigint, 'requesting', 'a_mano') returning id::text, external_delivery_id as ext`, [p.op]);
      if (estado !== 'requesting') await q(`update drive_deliveries set status = $2 where id = $1::bigint`, [d.id, estado]).catch(async () => { await q(`update drive_deliveries set status = 'created' where id = $1::bigint`, [d.id]); await q(`update drive_deliveries set status = $2 where id = $1::bigint`, [d.id, estado]); });
      await q(`update drive_deliveries set support_at = now() - interval '2 hours', support_reason = $2 where id = $1::bigint`, [d.id, motivo]);
      return { ...p, d, B };
    };
    const S1 = await sop('1', 'sin_respuesta'), S2 = await sop('2', 'otra_cuenta'), S3 = await sop('3', 'huerfana:cancelar:sin_cancel', 'cancelled');
    const SO = await ADM.libroDrive(S, { ciudad: CIU, tab: 'soporte', despues: null });
    const motivos = Object.fromEntries(SO.soporteFilas.map((x) => [x.numero, x.soporte]));
    ok(motivos[S1.num] === 'sin_respuesta' && motivos[S2.num] === 'otra_cuenta' && /^huerfana:/.test(motivos[S3.num] ?? '') && SO.soporteFilas.some((x) => x.opId === P2.op), 'soporte: sin_respuesta, otra_cuenta, la huérfana y la del Dasher asignado, cada una con su motivo');
    ok(SO.soporte >= 4 && soloOtra({ filas: (await ADM.libroDrive(S, { ciudad: OTRA, tab: 'soporte', despues: null })).soporteFilas }), 'el contador de soporte y otra ciudad sin nada de esta');
    await q(`update drive_deliveries set support_reason = 'huerfana_cancelada' where id = $1::bigint`, [S3.d.id]);
    ok(!(await ADM.libroDrive(S, { ciudad: CIU, tab: 'soporte', despues: null })).soporteFilas.some((x) => x.opId === S3.op), 'la huérfana ya cancelada allá sale de la lista');
    // «DoorDash confirmó que no la tiene»: dos firmas de dos personas distintas; la lista muestra la firma pendiente.
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [adm]);
    await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'finanzas', array[$2]::text[]) on conflict (user_id) do update set status = 'active', role = 'finanzas', cities = excluded.cities`, [otra, CIU]);
    const SB = { ...S, id: otra, role: 'finanzas', cities: [CIU], ciudadesRol: [CIU] }, MOTL = 'DoorDash confirmó por teléfono que no la tiene';
    const fila = async (st) => (await ADM.libroDrive(st, { ciudad: CIU, tab: 'soporte', despues: null })).soporteFilas.find((x) => x.opId === S1.op);
    como(S);
    let fl = await fila(S);
    ok(fl && fl.puedeLiberar && fl.firma === null && fl.firmantes.some((f) => f.id === otra) && !fl.firmantes.some((f) => f.id === adm), 'soporte: la entrega ofrece «DoorDash confirmó que no la tiene» y la lista de quién más puede firmar no incluye a quien mira');
    r = await ACC.driveLiberar(S1.d.id, 'corto', otra); ok(!r.ok, `un motivo de menos de 10 letras: no (${r.mensaje})`);
    r = await ACC.driveLiberar(S1.d.id, MOTL, adm); ok(!r.ok, `firmar nombrándose a sí mismo: no (${r.mensaje})`);
    como(VER); r = await ACC.driveLiberar(S1.d.id, MOTL, otra); ok(!r.ok && /permiso/i.test(r.mensaje), 'sin el permiso de dinero: no'); como(S);
    r = await ACC.driveLiberar(S1.d.id, MOTL, otra); ok(r.ok && /Falta la firma/.test(r.mensaje), `la primera firma queda y espera a la otra (${r.mensaje})`);
    ok((await entrega(S1.op))[0].soporte === true, 'y la entrega sigue en soporte (una firma no mueve nada)');
    fl = await fila(S); ok(fl.firma && fl.firma.suya && !fl.firma.mia && fl.firma.paraId === otra && fl.puedeLiberar === false, 'la lista dice «firma pendiente de» la otra persona y no ofrece firmar otra vez a quien ya firmó');
    como(SB); fl = await fila(SB); ok(fl.firma && fl.firma.mia && fl.firma.quienId === adm && fl.puedeLiberar, 'la otra persona ve que la nombraron y puede completar');
    r = await ACC.driveLiberar(S1.d.id, MOTL, adm); ok(r.ok && /salió de soporte/.test(r.mensaje), `la segunda firma libera (${r.mensaje})`);
    const lib1 = (await entrega(S1.op))[0];
    ok(lib1.status === 'quote_rejected' && lib1.soporte === false, 'la entrega sin aceptar queda rechazada y fuera de soporte');
    ok((await auditoria('drive.soltar_soporte', S1.d.id))?.reason === MOTL, 'y la auditoría deja la liberación con su motivo');
    como(S); ok(!(await ADM.libroDrive(S, { ciudad: CIU, tab: 'soporte', despues: null })).soporteFilas.some((x) => x.opId === S1.op), 'ya no sale en soporte');
    await q(`update staff_members set status = 'removed' where user_id = any($1::uuid[])`, [[adm, otra]]);
    const SX = [await sop('x1', 'sin_respuesta'), await sop('x2', 'otra_cuenta')];   // para las pantallas de las dos firmas (parte B), una por aparato
    // recobros: reintentar con la puerta
    como(S); r = await ACC.driveRecobros(P2.op, '');
    ok(!r.ok, 'reintentar recobros sin motivo: no');
    r = await ACC.driveRecobros(E3.id === undefined ? '1' : P3.op, 'Stripe no contestó');
    ok(r.ok && (await auditoria('drive.recobros', P3.op))?.reason === 'Stripe no contestó', `reintentar el recobro por la puerta, con su auditoría (${r.mensaje})`);
    // cursor
    const p1 = await ADM.libroDrive(S, { ciudad: CIU, tab: 'libro', despues: null });
    ok(p1.libro.length <= 30 && (p1.mas === null || (await ADM.libroDrive(S, { ciudad: CIU, tab: 'libro', despues: p1.mas })).libro.every((x) => Number(x.id) < Number(p1.mas))), 'el libro pagina por cursor (id), sin repetir');

    console.log('\n8 · Con «reparto.drive» apagado: Negocio 360 › Dinero como antes (sin DoorDash), y los permisos dentro de la lectura');
    const NB = await negocio('nada');
    await q(`update feature_flags set enabled = false where key = 'reparto.drive'`);
    ok(await ADM.driveDeNegocio(S, NB.id) === null, 'un negocio sin Drive, con el interruptor apagado en su ciudad: la pestaña Dinero queda como era (null)');
    ok((await ADM.driveDeNegocio(S, BV.id)) !== null, 'pero uno que ya tuvo pedidos con DoorDash conserva su historial aunque se apague');
    await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);

    return { u, adm, BV, B1, S, ACC, como, SX, otra };
  } finally {
    // lo del encendido queda como estaba al terminar la parte B (la B lo necesita)
    PARTE_A_FIN.fn = async () => {
      await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [flag0?.enabled ?? false, flag0?.scope ?? 'all', flag0?.cities ?? []]).catch(() => undefined);
      await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive_sin_cocinas_casa'`, [fc0?.enabled ?? false, fc0?.scope ?? 'all', fc0?.cities ?? []]).catch(() => undefined);
    };
  }
}
const PARTE_A_FIN = { fn: async () => undefined };

async function main() {
  const t0 = Date.now();
  try {
    const A = await parteA();
    if (process.env.ADM9DD8_SIN_B !== '1') await require('../lib/adm9dd8-b.cjs').parteB({ ok, q, q1, ENT, RUN, CIU, OTRA, A });
    console.log(`   · ${checks} comprobaciones en ${Math.round((Date.now() - t0) / 1000)} s`);
  } finally {
    await PARTE_A_FIN.fn();
    await q("delete from rate_counters where scope in ('corte', 'corte_fallas', 'drive_probar')").catch(() => undefined);
    await SIM?.cerrar?.();
    await db.end().catch(() => undefined);
  }
  console.log(fallas ? `✗ adm9dd8: ${fallas} de ${checks} fallaron` : `✓ adm9dd8: ${checks} comprobaciones`);
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => { console.error('✗ adm9dd8:', e); process.exit(1); });
