// F-1 (KZ; plan docs/diseno/plan/fogon-f1.md) · Pedir para la próxima apertura, del lado del servidor, con los archivos REALES (pedir, apertura, pedidos, encargos, pedido-cancelar) contra la base
// y el simulador de pagos, sin servidor. Los números son los de su lista de comprobaciones.
// Datos propios (corre dos veces seguidas). Uso: node pruebas/e2e/fogon-f1.cjs
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `fogon-${RUN}`, TZ = 'America/New_York';
const D = cargarApp('apps/web/lib/db.ts'), db = D.db();
const q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
// Las funciones de la app entran a la base como el servidor (tolatino_app, con su RLS); la prueba prepara y mira como dueña.
if (!process.env.DATABASE_URL_APP) { console.error('✗ falta DATABASE_URL_APP (la pone pruebas/servir/base.sh)'); process.exit(1); }
const DA = cargarApp('apps/web/lib/db.ts'), suya = process.env.DATABASE_URL; process.env.DATABASE_URL = process.env.DATABASE_URL_APP; DA.db(); process.env.DATABASE_URL = suya;
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': DA });
const cobrarReal = PAS.pasarela.cobrar.bind(PAS.pasarela);
let decir = null, panel = null;
PAS.pasarela.cobrar = async (...a) => decir ?? cobrarReal(...a);
const S = { 'apps/web/lib/db.ts': DA, 'apps/web/lib/pagos/pasarela.ts': PAS, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => null }, 'apps/web/lib/panel.ts': { accesoPanel: async (id, parte) => (panel && panel.negocio.id === id && panel.partes.includes(parte) ? panel : null) } };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const AP = L('apertura'), PEDIR = L('pedir'), PED = L('pedidos'), CXN = L('pedido-cancelar'), CICLO = L('encargos-ciclo'), MARG = L('margenes'), MC = L('margenes-calculo'), HOYV = L('cerrar-hoy'), AV = L('avisos');
const ACC = cargarApp('apps/web/app/panel/acciones-apertura.ts', S);
// El reloj de las consultas del motor, fijo.
const enEl = (ts, c = db) => ({ query: (s, v) => c.query(s.replace(/\b(?:now|clock_timestamp)\(\)/g, `timestamptz '${ts}'`), v) });
const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Fogon') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
  await db.query(`update users set email = $2, email_verified = true, home_city_id = 'hzl' where id = $1::uuid`, [id, `${n.toLowerCase()}-${RUN}@ejemplo.test`]); return id; };
const estado = (n) => q1(`select o.id::text, o.status, o.stage, o.scheduled_at, o.respond_by, o.answer_from, o.sent_at, o.total_cents as total, (select p.status from payments p where p.operation_id = o.id order by p.id desc limit 1) as pago,
  (select p.refunded_cents from payments p where p.operation_id = o.id order by p.id desc limit 1) as ref, e.clase, e.fecha::text as fecha, e.prep_from, e.cancel_until
  from operations o left join operation_encargos e on e.operation_id = o.id where o.number = $1`, [n]);
const queda = async (id) => (await q1(`select stock_left as n from items where id = $1::bigint`, [id])).n;
const mover = async (op, set) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local session_replication_role = replica'); await c.query(`update operation_encargos set ${set} where operation_id = $1::bigint`, [op]); await c.query('commit'); } finally { c.release(); } };
const horario = async (f) => { await db.query(`delete from business_hours where business_id = $1`, [B]); for (let d = 0; d < 7; d++) { const r = f(d); await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, $3, $4::jsonb)`, [B, d, !!r, JSON.stringify(r ?? [])]); } };
const ajuste = (o) => db.query(`insert into apertura_settings (business_id, city_id, dias, cierre_min, cap_dia, cap_media) values ($1, 'hzl', $2, $3, $4, $5) on conflict (business_id) do update set dias = excluded.dias, cierre_min = excluded.cierre_min, cap_dia = excluded.cap_dia, cap_media = excluded.cap_media`,
  [B, o.dias ?? 1, o.cierre ?? 0, o.dia ?? null, o.media ?? null]);

(async () => {
  // En una base recién sembrada (la del CI) el interruptor de la ciudad nace apagado: se enciende y al final queda como estaba.
  const FL = 'comida.proxima_apertura', antes = await q1(`select enabled, scope, cities from feature_flags where key = $1`, [FL]);
  const flag = (x) => db.query(`update feature_flags set enabled = $2, scope = $3, cities = $4 where key = $1`, [FL, x.enabled, x.scope, x.cities]);
  try {
    await flag({ enabled: true, scope: 'all', cities: [] });
    await db.query(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-FOOD', $2, 'active', '{menu,pedidos}')`, [B, `Fin de semana ${RUN}`]);
    await db.query(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await db.query(`insert into delivery_settings (business_id, pickup, pay_card, auto_accept) values ($1, true, true, true) on conflict (business_id) do update set pay_card = true, auto_accept = true`, [B]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    let U = await persona('Uno'), U2 = await persona('Dos'); const DU = await persona('Duena');
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dueña')`, [B, DU]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Todo","en":"All"}') returning id::text`, [B])).id;
    const item = async (es, o = {}) => (await q1(`insert into items (business_id, module, section_id, name, price_cents, tax_pct, channels, stock_mode, stock_left, stock_par, avail, av, sold_out, sold_out_until, sold_out_at) values ($1, 'menu', $2::bigint, $3::jsonb, 1000, 0, '{pick}', $4, $5, $6, $7, $8::jsonb, $9, 'hoy', now()) returning id::text`,
      [B, sec, JSON.stringify({ es, en: es }), o.modo ?? 'none', o.queda ?? 0, o.par ?? 10, o.av ? 'own' : 'siempre', o.av ? JSON.stringify(o.av) : null, !!o.agotado])).id;
    const TACO = await item('Taco'), FLAN = await item('Flan', { modo: 'qty', queda: 3 }), CALDO = await item('Caldo', { modo: 'day', queda: 4, par: 4 }), HOYNO = await item('Agotado hoy', { agotado: true }), CENA = await item('Cena', { av: { d: [6], f: 900, t: 1200 } });
    const ls = (...x) => x.map(([item, q = 1]) => ({ item, q })), base = { negocio: B, prep: 20, entrega: null, hoyPuede: false, lineas: [] };
    const F = async (t, x = {}) => { const r = await AP.fechasApertura(enEl(t), { ...base, ...x }); return r.ok ? r.dias : r; };

    console.log('2-4 · Las fechas las dice el servidor');
    await horario((d) => (d === 6 || d === 0 ? [['11:00', '18:00']] : null));
    const VIE = '2027-01-08 15:00:00-05'; // viernes, cerrado
    ok(!(await F(VIE)).length && (await F(VIE)).ok === false, '1 · apagado de fábrica: no se ofrece');
    await ajuste({ dias: 1 });
    await flag({ enabled: false, scope: 'all', cities: [] }); ok((await F(VIE)).ok === false, '1 · con el interruptor de la ciudad apagado tampoco'); await flag({ enabled: true, scope: 'all', cities: [] });
    let f = await F(VIE);
    ok(f.length === 1 && f[0].fecha === '2027-01-09' && f[0].horas[0].h === '11:30' && f[0].horas.at(-1).h === '17:30', `el viernes ofrece solo el sábado, desde que da tiempo a contestar y preparar (${f[0]?.fecha} ${f[0]?.horas[0]?.h})`);
    await ajuste({ dias: 1, cierre: 1440 });
    ok((await F('2027-01-08 10:59:59-05'))[0].fecha === '2027-01-09' && (await F('2027-01-08 11:00:00-05'))[0].fecha === '2027-01-10', 'con cierre de un día: a las 10:59:59 el sábado; a las 11:00 ya es el domingo');
    ok((await F(VIE, { hoyPuede: true })).ok === false, '«próxima apertura» no se ofrece si hoy se puede pedir');
    await ajuste({ dias: 7 });
    f = await F(VIE, { hoyPuede: true }); ok(f.map((d) => d.fecha).join() === '2027-01-09,2027-01-10', 'con 7 días se elige otro día también estando abierto');
    ok((await F(VIE, { lineas: ls([CENA]) })).map((d) => `${d.fecha} ${d.horas[0].h}`).join() === '2027-01-09 15:00', '19 · un plato con horario propio sale solo en sus horas de ese día');
    ok((await F(VIE, { lineas: ls([HOYNO]) })).length === 2, 'lo agotado por hoy no cuenta para otro día');
    await db.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, label) values ($1, 'holiday', '2027-01-09', '2027-01-09', true, '{"es":"Feriado","en":"Holiday"}')`, [B]);
    ok((await F(VIE)).map((d) => d.fecha).join() === '2027-01-10', '4 · un feriado no se ofrece');
    await db.query(`delete from special_hours where business_id = $1`, [B]);
    await horario((d) => (d === 6 ? [['20:00', '03:30']] : null)); await ajuste({ dias: 7, cierre: 120 });
    f = await F('2027-03-12 12:00:00-05'); // el domingo 14 de marzo no existen las 2 AM
    ok(f.length === 2 && f[1].fecha === '2027-03-14' && !f[1].horas.some((h) => h.h.startsWith('02:')) && f[1].horas.some((h) => h.h === '01:00') && f[1].cierra === '2027-03-13 18:00', `4 · la madrugada es del turno del sábado y su cierre se cuenta desde esa apertura; la hora que no existe no sale (${f[1]?.cierra})`);

    await horario(() => [['09:00', '18:00']]); await db.query(`insert into special_hours (business_id, kind, date_from, date_to, closed, label) values ($1, 'holiday', '2027-01-08', '2027-01-15', true, '{"es":"Vacaciones","en":"Vacation"}')`, [B]); await ajuste({ dias: 14 });
    ok(!(await F(VIE)).length, '10 · si abre después de lo que aguanta la retención, no se ofrece ninguna hora'); await db.query(`delete from special_hours where business_id = $1`, [B]);

    // De aquí en adelante, con el reloj de verdad: abre todos los días de 9 a 6 y cerrado hoy.
    await horario(() => [['09:00', '18:00']]); await db.query(`update businesses set closed_on = (now() at time zone '${TZ}')::date where id = $1`, [B]); await ajuste({ dias: 14 });
    const RC = await MARG.reglaCargos(db, 'hzl');
    const pedir = (u, lineas, cuando, o = {}) => { const sub = lineas.reduce((a, l) => a + l.q * 1000, 0), k = MC.cargosDe(RC, sub, !o.efectivo);
      return PEDIR.crearPedido(u, { negocio: B, lineas: lineas.map((l) => ({ ...l, ch: {} })), cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: o.efectivo ? { tipo: 'efectivo' } : { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' }, regla: RC.regla,
        visto: { envio: 0, propina: 0, total: sub + k.servicio + k.pequeno }, ...(cuando ? { apertura: cuando } : {}), ...(o.p ?? {}) }, 'pruebas'); };
    const FE = await PEDIR.fechasOtroDia(B, ls([TACO])), dia = (i, h = 4) => ({ fecha: FE.dias[i].fecha, hora: FE.dias[i].horas[h].h });
    ok(FE.ok && FE.dias.length >= 13 && FE.modos.join() === 'pickup', `los días de verdad (${FE.ok ? FE.dias.length : FE.msg.es})`);

    console.log('1, 3, 11, 12 · Enviarlo');
    const cuantos = async () => (await q1(`select count(*)::int as n from operations where business_id = $1`, [B])).n;
    ok(!(await pedir(U, ls([TACO]))).ok && !(await pedir(U, ls([TACO]), { fecha: '2031-01-06', hora: '10:00' })).ok && !(await pedir(U, ls([TACO]), { ...dia(1), hora: '03:00' })).ok && !(await pedir(U, ls([TACO]), dia(1), { p: { modo: 'delivery' } })).ok, 'cerrado hoy, una fecha imposible, una hora cerrada o a domicilio sin equipo: no');
    ok(!(await pedir(U, ls([TACO]), dia(1), { p: { visto: { envio: 0, propina: 0, total: 1 } } })).ok && (await cuantos()) === 0, 'con otro total en pantalla no se envía ni se guarda nada');
    const clave = crypto.randomUUID(), a = await pedir(U, ls([TACO], [FLAN, 2]), dia(1), { p: { clave } }), a2 = await pedir(U, ls([TACO], [FLAN, 2]), dia(1), { p: { clave } });
    ok(a.ok && a2.numero === a.numero && (await cuantos()) === 1, `el mismo envío dos veces es un pedido (${a.msg?.es ?? a.numero})`);
    let x = await estado(a.numero); await CICLO.avisarEncargoNuevo(a.numero);
    ok(x.clase === 'apertura' && x.status === 'pending' && x.pago === 'held' && x.fecha === dia(1).fecha, '4 · queda por contestar y retenido, aunque el negocio acepte solo');
    ok(x.respond_by <= x.prep_from && x.respond_by - x.sent_at <= 144 * 3600e3 && x.answer_from > x.sent_at, '10 · contesta antes de preparar y antes de que se acabe la retención; su tiempo cuenta desde que abre');
    ok((await queda(FLAN)) === 1 && !(await pedir(U2, ls([FLAN, 2]), dia(2))).ok, '7 · el inventario fijo se aparta al enviar');
    ok((await PED.pedidosHoy(B, {})).nPend === 0, '8 · no está entre los pedidos de hoy');

    console.log('9, 13 · Aceptar y cancelar');
    const ac = await PED.cambiarPaso(B, a.numero, 'aceptar', DU); x = await estado(a.numero);
    ok(ac.ok && ac.cobro === 'cobrado' && x.pago === 'captured' && x.stage === 'accepted', 'aceptar cobra, y no pasa a Cocina');
    const cs = await Promise.all([1, 2].map(() => PED.cancelarDelCliente(U, a.numero, 'otra'))); x = await estado(a.numero);
    ok(cs.some((c) => c.ok) && x.status === 'cancelled' && x.ref === x.total && (await queda(FLAN)) === 3, `cancelar dos veces a la vez: vuelve todo una vez, y lo apartado también (${await queda(FLAN)})`);
    const t = await pedir(U, ls([FLAN]), dia(1)), xt = await estado(t.numero); await PED.cambiarPaso(B, t.numero, 'aceptar', DU); await mover(xt.id, `cancel_until = now() - interval '1 second'`);
    ok(!(await PED.cancelarDelCliente(U, t.numero, 'otra')).ok && (await queda(FLAN)) === 2, 'pasado el cierre, el cliente ya no lo cancela');
    ok((await CXN.cancelarAceptadoNegocio({ negocio: B, numero: t.numero, userId: DU, motivo: 'agotado', texto: '', puedeDrive: true })).ok && (await estado(t.numero)).ref === xt.total && (await queda(FLAN)) === 3, 'lo cancela el negocio: vuelve todo');
    const r1 = await pedir(U, ls([FLAN]), dia(1)); await PED.cambiarPaso(B, r1.numero, 'rechazar', DU); await AV.avisarPedido(r1.numero, 'ord_no');
    ok((await estado(r1.numero)).pago === 'released' && (await queda(FLAN)) === 3, 'rechazar suelta la tarjeta y devuelve lo apartado');
    const v = await pedir(U, ls([FLAN]), dia(1)); await db.query(`update operations set respond_by = now() - interval '1 second' where number = $1`, [v.numero]); await Promise.all([PED.vencer({ numero: v.numero }), PED.vencer({ numero: v.numero })]);
    ok((await estado(v.numero)).status === 'expired' && (await estado(v.numero)).pago === 'released' && (await queda(FLAN)) === 3, 'vencer, lo mismo, una vez');
    const n = await pedir(U, ls([FLAN]), dia(1)); decir = { ok: false, codigo: 'card_declined', mensaje: { es: 'x', en: 'x' } }; const na = await PED.cambiarPaso(B, n.numero, 'aceptar', DU); decir = null;
    ok(!na.ok && (await estado(n.numero)).status === 'cancelled' && (await queda(FLAN)) === 3, '9 · la tarjeta falla al aceptar: no queda aceptado y lo apartado vuelve');
    const ef = await pedir(U, ls([TACO]), dia(1), { efectivo: true }); ok(ef.ok && (await estado(ef.numero)).pago === null, `efectivo al recoger, como en el pedido de siempre (${ef.msg?.es ?? 'ok'})`);

    console.log('5, 6 · Dos a la vez'); U = await persona('Tres'); U2 = await persona('Cuatro');
    await ajuste({ dias: 14, dia: 1 });
    let dos = await Promise.all([pedir(U, ls([TACO]), dia(4)), pedir(U2, ls([TACO]), dia(4))]);
    ok(dos.filter((z) => z.ok).length === 1 && dos.find((z) => !z.ok).apertura?.fecha === true, `el último lugar del día: entra uno (${dos.find((z) => !z.ok)?.msg.es})`);
    await ajuste({ dias: 14, media: 1 });
    dos = await Promise.all([pedir(U, ls([TACO]), dia(5)), pedir(U2, ls([TACO]), dia(5))]);
    ok(dos.filter((z) => z.ok).length === 1 && (await pedir(U2, ls([TACO]), dia(5, 5))).ok, `el último de la media hora: entra uno, y la siguiente hora sigue libre (${dos.find((z) => !z.ok)?.msg.es})`);
    await ajuste({ dias: 14 }); await db.query(`update operations set status = 'declined' where business_id = $1 and status = 'pending'`, [B]);
    await db.query(`update items set stock_left = 1 where id = $1::bigint`, [FLAN]);
    dos = await Promise.all([pedir(U, ls([FLAN]), dia(6)), pedir(U2, ls([FLAN]), dia(7))]);
    ok(dos.filter((z) => z.ok).length === 1 && (await queda(FLAN)) === 0, `la última unidad fija: entra uno (${dos.find((z) => !z.ok)?.msg.es})`);
    dos = await Promise.all([pedir(U, ls([CALDO, 3]), dia(6)), pedir(U2, ls([CALDO, 3]), dia(6))]);
    ok(dos.filter((z) => z.ok).length === 1 && (await queda(CALDO)) === 4 && (await pedir(U2, ls([CALDO, 3]), dia(7))).ok, `8 · el del día: cuenta contra el de su fecha y no baja el de hoy (${dos.find((z) => !z.ok)?.msg.es})`);
    const Q = L('menu').QUEDAN_SQL('i', `'${TZ}'`), dc = (await estado(dos.find((z) => z.ok).numero)).fecha;
    const eseDia = (await q1(`select ${Q.replace(/\bnow\(\)/g, `(('${dc} 09:00')::timestamp at time zone '${TZ}')`)} as n from items i where id = $1::bigint`, [CALDO])).n;
    ok(eseDia === 1, `ese día empieza con lo apartado ya restado (${eseDia} de 4)`);
    const MENU = cargarApp('apps/web/app/panel/acciones-menu.ts', S), cal = () => q1(`select stock_left as n, sold_out from items where id = $1::bigint`, [CALDO]);
    await db.query(`update operation_apartados set fecha = (now() at time zone '${TZ}' - interval '6 hours')::date where item_id = $1::bigint and vuelto_at is null and fecha = $2::date`, [CALDO, dc]);
    panel = { yo: { id: DU }, negocio: { id: B, city_id: 'hzl' }, partes: ['menu', 'cat', 'ord'], miembro: { kind: 'owner' } };
    await db.query(`update items set stock_left = 0, sold_out = true, stock_day = current_date - 3 where id = $1::bigint`, [CALDO]); const di = await MENU.platoAgotar(B, CALDO, false, 'hoy');
    ok(di.ok && (await cal()).n === 1, `«Disponible» empieza el día con lo apartado ya restado (${(await cal()).n} de 4; ${di.msg?.es ?? 'ok'})`);
    await db.query(`update items set stock_left = 5 where id = $1::bigint`, [FLAN]); const nr = await pedir(await persona('Siete'), ls([FLAN, 2]), dia(8)), nr0 = await queda(FLAN);
    await db.query(`update operations set status = 'cancelled', cancel_reason = 'no_recogido', cancelled_at = now(), cancelled_by = 'system' where number = $1`, [nr.numero]);
    ok(nr.ok && nr0 === 3 && (await queda(FLAN)) === 3, 'lo que ya se cocinó y nadie recogió no vuelve a la venta'); await db.query(`update payments set status = 'released' where operation_id = (select id from operations where number = $1)`, [nr.numero]);
    { const k = await db.connect(); try { await k.query('begin'); const o7 = (await estado(dos.find((z) => z.ok).numero)).id; await k.query('set local session_replication_role = replica');
      await k.query(`update operations set scheduled_at = ('${dc} 01:00')::timestamp at time zone '${TZ}' where id = $1::bigint`, [o7]); await k.query('set local session_replication_role = origin'); await k.query(`select apartar_para_otro_dia($1::bigint, $2::bigint, 1)`, [o7, FLAN]);
      ok((await k.query(`select fecha = $2::date - 1 as si from operation_apartados where operation_id = $1::bigint and item_id = $3::bigint`, [o7, dc, FLAN])).rows[0].si, 'la 1 AM aparta del turno de la noche anterior'); } finally { await k.query('rollback'); k.release(); } }
    const perdidos = (await q1(`select count(*)::int as n from operations o join payments p on p.operation_id = o.id where o.business_id = $1 and p.status = 'held' and o.status not in ('pending', 'declined')`, [B])).n;
    ok(perdidos === 0, 'nadie se quedó con dinero retenido');

    console.log('8, 14, 18 · Su día y los ajustes'); U = await persona('Cinco'); U2 = await persona('Seis');
    await db.query(`update operations set status = 'declined' where business_id = $1 and status = 'pending'`, [B]);
    await db.query(`update businesses set works_from_home = true, address = '10 Calle de Ejemplo' where id = $1`, [B]);
    const s = await pedir(U, ls([TACO]), dia(2)), casa = async (n) => (await PEDIR.pedidoDe(U, n, 'es')).negocio, c0 = await casa(s.numero); ok(s.ok, `entra uno para dentro de dos días (${s.msg?.es ?? s.numero})`); await PED.cambiarPaso(B, s.numero, 'aceptar', DU); const xs = await estado(s.numero), c1 = await casa(s.numero);
    ok(c0.direccion === null && c0.alConfirmar === true && c1.direccion === '10 Calle de Ejemplo', '20 · quien cocina en casa: su dirección no sale hasta que acepta');
    ok(!(await PED.cambiarPaso(B, s.numero, 'listo', DU)).ok && !(await HOYV.vivosDeHoy(B)).some((z) => z.numero === s.numero), 'antes de su día: ni «Listo» ni entre los de hoy');
    panel = { yo: { id: DU }, negocio: { id: B, city_id: 'hzl' }, partes: ['cat'] };
    ok(!(await ACC.aperturaGuardar(B, { dias: 0, cierreMin: 0, capDia: null, capMedia: null })).ok, '18 · sin la parte de pedidos no se guarda');
    panel.partes = ['ord'];
    const malos = [{ dias: 3 }, { cierreMin: 60 }, { capDia: 0 }, { capMedia: 101 }], rm = []; for (const m of malos) rm.push(await ACC.aperturaGuardar(B, { dias: 7, cierreMin: 0, capDia: null, capMedia: null, ...m }));
    ok(rm.every((z) => !z.ok), 'lo que se sale de lo ofrecido se rechaza');
    const g = await ACC.aperturaGuardar(B, { dias: 0, cierreMin: 0, capDia: null, capMedia: null });
    ok(g.ok && g.vivos === 1 && (await estado(s.numero)).status === 'confirmed' && !(await pedir(U2, ls([TACO]), dia(3))).ok, `14 · apagarlo con uno dentro: sigue vivo, se dice cuántos (${g.vivos}) y ya no entran más`);
    await mover(xs.id, `fecha = (now() at time zone '${TZ}')::date, prep_from = now() - interval '1 second', cancel_until = now() - interval '1 second'`); await db.query(`update operations set scheduled_at = now() + interval '20 minutes' where id = $1::bigint`, [xs.id]);
    await CICLO.barrerEncargos();
    ok((await estado(s.numero)).stage === 'preparing' && (await HOYV.vivosDeHoy(B)).some((z) => z.numero === s.numero), 'en su día pasa a Cocina y sale entre los de hoy');
    ok((await PED.cambiarPaso(B, s.numero, 'listo', DU)).ok && (await AV.avisarPedido(s.numero, 'ord_ready'), true) && (await PED.cambiarPaso(B, s.numero, 'entregado', DU)).ok, 'y se entrega como cualquiera');
    const no = async (p) => { try { await p; return false; } catch { return true; } };
    ok(await no(db.query(`update operation_encargos set clase = 'encargo' where operation_id = $1::bigint`, [xs.id])), 'la clase no cambia');
    const D3 = (await db.query(`select tpl, title, body from notifications where ref_kind = 'order' and ref_id = any($1::text[])`, [(await db.query(`select number from operations where business_id = $1`, [B])).rows.map((z) => z.number)])).rows, T3 = new Set(D3.map((z) => z.tpl));
    ok(['biz_ape_req', 'ape_ok', 'ape_no', 'ape_exp', 'ape_cx', 'ape_cx_neg', 'ape_tarjeta', 'ape_listo'].every((t) => T3.has(t)) && !D3.some((z) => /encargo|special order/i.test(z.title + z.body)), `los avisos dicen «pedido» y su día, nunca «encargo» (${[...T3].join(' ')}: «${D3.find((z) => z.tpl === 'ape_ok')?.body}»)`);
    await ajuste({ dias: 14 }); await db.query(`insert into encargo_settings (business_id, city_id) values ($1, 'hzl') on conflict do nothing`, [B]);
    await db.query(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days) values ($1::bigint, $2, 'hzl', true, 2)`, [CALDO, B]);
    const mez = await pedir(U2, ls([TACO], [CALDO]), dia(3)), n0 = await cuantos();
    ok(!mez.ok && !mez.apertura && n0 === (await cuantos()), `17 · un carrito con algo por encargo sigue siendo un encargo (${mez.msg?.es})`);
    await db.query(`update businesses set status = 'suspended' where id = $1`, [B]);
    ok(!(await pedir(U2, ls([TACO]), dia(3))).ok && !(await PEDIR.fechasOtroDia(B, ls([TACO]))).ok, '15 · con el negocio suspendido no entra ninguno');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await flag(antes).catch(() => { fallas++; console.log('  ✗ el interruptor no quedó como estaba'); }); await db.query(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} fogon-f1: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
