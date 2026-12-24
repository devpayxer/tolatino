// Productos P-1 (22 dic; plan docs/diseno/plan/productos-p1.md) · Pagar en línea lo que se recoge en la tienda, con las acciones REALES (las que llama la
// pantalla) y su sesión y permisos de verdad (pruebas/lib/panel-acciones.cjs), contra la base y el simulador de pagos. Las reglas 1-10 de la tabla del plan:
//   1 quién lo ofrece · 2 el total es del servidor, se retiene y no se cobra antes de entregar · 3 código o identificación, y el código no sale al negocio ·
//   4 cinco fallos · 5 carreras: una sola captura y un solo final · 6 lo que suelta la retención, quitar y cambiar talla · 7 tarjeta que no pasa y pasarela sin
//   respuesta · 8 3-D Secure · 9 la retención cabe en 6 días · 10 quién entrega. Y el impuesto: exento, gravado, mixto, otra ciudad, destino del envío, lo ya
//   hecho no cambia.
// Precondiciones propias (corre dos veces seguidas): su tienda, su catálogo, sus personas y tarjetas; la tasa de una ciudad que cambia, la devuelve.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
// El material lo pone la dueña de la base; las acciones corren con el rol de la app (RLS y permisos de verdad, como el servidor; patrón de alc9al6).
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const db = cargar('apps/web/lib/db.ts').db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
process.env.DATABASE_URL = ENT.sec('DATABASE_URL_APP');
const { panelAcciones } = require('../lib/panel-acciones.cjs');

let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); } };
const hex = (n) => crypto.randomBytes(n).toString('hex');

(async () => {
  const P = panelAcciones();
  const APT = cargarApp('apps/web/lib/apartados.ts', { 'apps/web/lib/db.ts': P.D });
  const { mandarApartado, verCuenta } = P.accion('app/(app)/n/[id]/apartar/acciones'), { apartadoAccion } = P.accion('app/(app)/apartado/[num]/acciones');
  const { apartadoAccionPanel } = P.accion('app/panel/acciones-apartados'), { tiendaGuardar } = P.accion('app/panel/acciones-retail'), { bancoSimulado } = P.accion('app/(app)/pago/acciones');
  const tasas = (await db.query(`select id, tax_rate::text as t from cities`)).rows;
  const flag = await q1(`select enabled, scope, cities from feature_flags where key = 'tiendas.pago_recoger'`);
  try {
    // ── Material propio ──
    ok((await P.q1(`select current_user as u`)).u === 'tolatino_app', 'las acciones corren con el rol de la app');
    await db.query(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
    const duena = await P.persona('Dueña'), T = (await P.negocio('NEG-TIENDA', duena)).id;
    await db.query(`update businesses set modules_on = '{shop,pedidos}' where id = $1`, [T]);
    await db.query(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d on conflict do nothing`, [T]);
    const art = async (es, cents, tax) => (await q1(`insert into items (business_id, module, name, descr, price_cents, tax_pct, sell, status, stock_mode, stock_left) values ($1, 'shop', $2::jsonb, '{"es":"","en":""}', $3, $4, true, 'live', 'none', 0) returning id::text`, [T, JSON.stringify({ es, en: es }), cents, tax])).id;
    const CAMISA = await art('Camisa', 2000, 0), CARTERA = await art('Cartera', 3333, 6);
    const talla = async (label) => (await q1(`insert into item_variants (business_id, item_id, label, stock_left) values ($1, $2::bigint, $3, 50) returning id::text`, [T, CAMISA, label])).id;
    const S = await talla('S'), M = await talla('M');
    const cliente = async (n, l4 = '4242') => {
      const id = await P.persona(n), pm = `pm_sim_visa_${l4}_${hex(4)}`;
      await db.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1, $2, 'visa', $3, '12/30', true, true, 'active')`, [id, pm, l4]);
      return { id, pm };
    };
    const C = await cliente('Clara'), OTRA = await cliente('Olga');
    const L1 = [{ item: CAMISA, qty: 1, v: S }], L2 = [{ item: CARTERA, qty: 1, v: null }], MIX = [...L1, ...L2];
    // El día y la hora: los que ofrece la tienda (el servidor los vuelve a mirar).
    const cuando = async () => { const o = await APT.opcionesApartar(T, C.id), d = [...o.dias].reverse().find((x) => x.horas.length); return { dia: d.f, hora: d.horas[0] }; };
    const pedir = async (lineas, x = {}, quien = C) => { await P.sesion(quien.id); return mandarApartado({ negocio: T, lineas, ...(await cuando()), clave: crypto.randomUUID(), ...x }); };
    const ver = async (lineas, como, dir, quien = C) => { await P.sesion(quien.id); return verCuenta({ negocio: T, lineas, como, dir }); };
    const pagado = async (lineas = L1, quien = C, x = {}) => { const v = await ver(lineas, 'pagado', undefined, quien); const r = await pedir(lineas, { pago: { pm: quien.pm }, visto: v.total, ...x }, quien); if (!r.ok) throw new Error('no se pudo apartar: ' + JSON.stringify(r)); return r.numero; };
    const panel = async (num, a, quien = duena) => { await P.sesion(quien); return apartadoAccionPanel(T, num, a); };
    const mio = async (num, que, quien = C) => { await P.sesion(quien.id); return apartadoAccion(num, que); };
    const op = (num) => q1(`select o.id::text, o.status as st, o.status_detail as det, o.stage, o.pay_mode as pay, o.subtotal_cents as sub, o.tax_cents as imp, o.total_cents as tot, o.details from operations o where o.number = $1`, [num]);
    const pago = (num) => q1(`select p.id::text, p.status as st, p.held_cents as ret, p.amount_cents as amt, p.fee_cents as fee, p.stripe_payment_intent as pi, p.failure_code as cod from payments p join operations o on o.id = p.operation_id where o.number = $1 order by p.id desc limit 1`, [num]);
    const codigo = async (num) => (await q1(`select dc.cliente as k from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = $1`, [num]))?.k;
    const otro = (k) => String((Number(k) + 1) % 10000).padStart(4, '0');
    const capturas = async (num) => Number((await q1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = 'payment_captured'`, [num])).n);
    const avisos = async (num, tpl) => Number((await q1(`select count(*)::int as n from notifications where ref_id = $1 and tpl = $2`, [num, tpl])).n);
    const cerrar = () => db.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where business_id = $1 and status in ('pending', 'change_proposed', 'confirmed')`, [T]);
    const listo = async (lineas, quien, x) => { const n = await pagado(lineas, quien, x); const r = await panel(n, { que: 'tengo' }); if (!r.ok) throw new Error('no confirmó: ' + JSON.stringify(r)); return n; };
    const yaEsHora = (num) => db.query(`update operations set scheduled_at = now() - interval '1 minute' where number = $1`, [num]);

    // ── 1 · Quién lo ofrece ──
    console.log('1 · Lo ofrece el servidor');
    const ofrece = async () => (await APT.opcionesApartar(T, C.id)).pagoLinea;
    await P.sesion(duena);
    let r = await tiendaGuardar(T, { payPickup: true });
    ok(!r.ok && /pagos con tarjeta/.test(r.mensaje.es), 'sin la tarjeta encendida no se puede encender', r);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [T, `acct_sim_${T}`]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [T]);
    ok(!(await ofrece()), 'con la tarjeta y sin su interruptor: no se ofrece');
    r = await pedir(L1, { pago: { pm: C.pm }, visto: 2000 });
    ok(!r.ok && /no está cobrando en línea/.test(r.msg.es) && !!r.msg.en, 'mandar «pago» sin que se ofrezca: rechazado', r);
    await P.sesion(duena); r = await tiendaGuardar(T, { payPickup: true });
    ok(r.ok && await ofrece(), 'encendido: se ofrece', r);
    await db.query(`update feature_flags set scope = 'city', cities = '{rdg}' where key = 'tiendas.pago_recoger'`);
    ok(!(await ofrece()) && !(await pedir(L1, { pago: { pm: C.pm }, visto: 2000 })).ok, 'su ciudad apagada: ni se ofrece ni se acepta');
    await db.query(`update feature_flags set scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
    await db.query(`update delivery_settings set pay_card = false where business_id = $1`, [T]);
    ok(!(await ofrece()) && !(await pedir(L1, { pago: { pm: C.pm }, visto: 2000 })).ok, 'la tarjeta apagada: ni se ofrece ni se acepta');
    await db.query(`update delivery_settings set pay_card = true where business_id = $1`, [T]);
    ok(!(await pedir(L1, { pago: { pm: C.pm }, envio: { pm: C.pm, dir: null }, visto: 2000 })).ok, 'no se combina con el envío');
    ok(!(await pedir(L1, { pago: { pm: 'nada' }, visto: 2000 })).ok, 'sin una tarjeta: rechazado');

    // ── 2 · El total y la retención; el impuesto ──
    console.log('2 · El total es del servidor; exento, gravado y mixto');
    const imp = Math.round(3333 * 0.06);
    let v = await ver(L1, 'pagado'); ok(v.ok && v.sub === 2000 && v.imp === 0 && v.total === 2000, 'artículo exento: sin impuesto', v);
    v = await ver(L2, 'pagado'); ok(v.ok && v.imp === imp && v.total === 3333 + imp, 'artículo gravado: su impuesto', v);
    v = await ver(MIX, 'tienda'); ok(v.ok && v.imp === 0 && v.total === 5333, 'en la caja, como siempre: sin línea de impuesto', v);
    v = await ver(MIX, 'pagado'); ok(v.ok && v.sub === 5333 && v.imp === imp && v.envio === 0 && v.total === 5333 + imp, 'mixto: solo el gravado lleva impuesto', v);
    r = await pedir(MIX, { pago: { pm: C.pm }, visto: v.total - 1 });
    ok(!r.ok && /El precio cambió/.test(r.msg.es), 'un total visto menor que el de ahora: no se retiene', r);
    r = await pedir(MIX, { pago: { pm: C.pm } }); ok(!r.ok && /Revisa el precio antes de confirmar/.test(r.msg.es), 'sin total visto: no se retiene', r);
    ok(Number((await q1(`select count(*)::int as n from payments where business_id = $1`, [T])).n) === 0, 'nada retenido hasta aquí');
    // Tres toques a la vez con la misma clave: un solo apartado, y su retención sigue viva (se puede cobrar).
    {
      const clave = crypto.randomUUID(), q = await cuando(); await P.sesion(OTRA.id);
      const R = await Promise.allSettled([1, 2, 3].map(() => mandarApartado({ negocio: T, lineas: L1, ...q, clave, pago: { pm: OTRA.pm }, visto: 2000 })));
      const N = new Set(R.map((x) => x.value?.numero)), n = [...N][0];
      ok(N.size === 1 && !!n && Number((await q1(`select count(*)::int as n from operations where user_id = $1 and client_key = $2::uuid`, [OTRA.id, clave])).n) === 1, 'tres toques a la vez: el mismo apartado', R);
      const t = await panel(n, { que: 'tengo' }); await yaEsHora(n); const e = await panel(n, { que: 'recogio', codigo: await codigo(n) });
      ok(t.ok && e.ok && (await pago(n)).st === 'captured', 'y se cobra al entregarlo: su retención no se soltó', [t, e, await pago(n)]);
      await cerrar();
    }
    const A = await pagado(MIX); let o = await op(A), p = await pago(A);
    ok(o.st === 'pending' && o.pay === 'app' && o.details.como === 'pagado' && o.sub === 5333 && o.imp === imp && o.tot === 5333 + imp, 'guardado como pagado en línea, con su impuesto', o);
    ok(p.st === 'held' && p.ret === o.tot && await capturas(A) === 0, 'retenido el total y nada cobrado', p);
    const fee = await q1(`select rate_bp as bp, fixed_cents as f from fee_rules where kind = 'apt' and effective_from <= now() order by effective_from desc, id desc limit 1`);
    ok(p.fee === Math.round(5333 * fee.bp / 10000) + fee.f, 'la comisión, solo sobre los artículos', p);
    await APT.cobrarApartado(o.id, { negocio: T }); await APT.repararApartados(T);
    ok((await pago(A)).st === 'held', 'ni el cobro ni el barrido cobran antes de entregarlo');
    ok(!(await codigo(A)), 'sin confirmar no hay código');

    // ── 3 y 10 · Entregar ──
    console.log('3 y 10 · Código o identificación; quién entrega');
    r = await panel(A, { que: 'tengo' }); const kA = await codigo(A);
    ok(r.ok && /^\d{4}$/.test(kA ?? ''), 'al confirmar nace el código');
    ok(await avisos(A, 'apt_ok_pagado') === 1 && await avisos(A, 'apt_ok') === 0, 'aviso: te lo guardan, pagado en línea');
    ok((await APT.apartadoVista(C.id, A)).codigo === kA && !(await APT.apartadoVista(OTRA.id, A)), 'el cliente ve su código; otra persona no ve el apartado');
    const pan = await APT.apartadoPanel(T, A), filas = await APT.apartadosNegocio(T);
    ok(pan.pagado && pan.recoger.quedan === 5 && !pan.recoger.idYa && !('codigo' in pan) && !JSON.stringify([pan, filas]).includes(`"${kA}"`), 'el panel sabe que está pagado y cuántos intentos quedan; el código no viaja', pan.recoger);
    ok(filas.find((f) => f.numero === A)?.pagado === true, 'la fila del panel dice pagado en línea');
    r = await panel(A, { que: 'recogio' }); ok(!r.ok && /código de 4 cifras/.test(r.mensaje.es), 'sin código: no se entrega', r);
    r = await panel(A, { que: 'recogio', identificacion: true }); ok(!r.ok && /desde la hora/.test(r.mensaje.es), 'con identificación antes de su hora: no', r);
    const cocina = await P.persona('Cita'); await P.equipoCon(T, cocina, ['cat']);
    r = await panel(A, { que: 'recogio', codigo: kA }, cocina); ok(!r.ok && /acceso/.test(r.mensaje.es), 'alguien sin la parte de órdenes no entrega', r);
    const EQ = await q1(`select user_id::text as id from staff_members where status = 'active' and user_id is not null limit 1`);
    r = await panel(A, { que: 'recogio', codigo: kA }, EQ.id); ok(!r.ok && (await op(A)).st === 'confirmed', 'el equipo de To\'Latino (solo lectura) no entrega', r);
    r = await panel(A, { que: 'recogio', codigo: kA }, OTRA.id); ok(!r.ok, 'ni una persona de fuera');
    r = await panel(A, { que: 'recogio', codigo: kA }); o = await op(A); p = await pago(A);
    ok(r.ok && r.cobro === 'cobrado' && r.monto === 5333 + imp && o.st === 'done' && o.stage === 'picked_up' && o.details.recogido_con === 'codigo', 'con su código: entregado y cobrado', r);
    ok(p.st === 'captured' && p.amt === 5333 + imp && await capturas(A) === 1, 'una captura por el total');
    const av = (await q1(`select body as v from notifications where ref_id = $1 and tpl = 'apt_recogido'`, [A]))?.v ?? '';
    ok(/con tu código/.test(av) && /Se cobraron/.test(av), 'aviso al cliente: con su código y lo cobrado', av.slice(0, 200));
    const rastro = await q1(`select (select coalesce(string_agg(row_to_json(n)::text, ' '), '') from notifications n where n.ref_id = $1) || (select coalesce(string_agg(e.note::text, ' '), '') from operation_events e where e.operation_id = $2::bigint)
        || (select coalesce(string_agg(x.after::text, ' '), '') from audit_entries x where x.target_id = $3) as t`, [A, o.id, T]);
    ok(!new RegExp(`(?<![\\d-])${kA}(?!\\d)`).test(rastro.t.replace(/"[^"]*(_at|id)":"?[^,}]*/g, '')), 'el código no quedó en avisos, eventos ni auditoría');
    ok(!(await panel(A, { que: 'recogio', codigo: kA })).ok && await capturas(A) === 1, 'otra vez «Lo recogió»: ya no');
    ok((await APT.apartadoVista(C.id, A)).codigo === null, 'entregado: el código deja de verse');

    // ── 4 · Cinco fallos ──
    console.log('4 · Cinco fallos cierran el código');
    const F = await listo(), kF = await codigo(F);
    const fallos = await Promise.all([1, 2, 3].map(() => panel(F, { que: 'recogio', codigo: otro(kF) })));
    ok(fallos.every((x) => !x.ok) && Number((await q1(`select intentos as n from delivery_codes dc join operations o on o.id = dc.operation_id where o.number = $1`, [F])).n) === 3, 'tres a la vez: se cuentan los tres');
    await panel(F, { que: 'recogio', codigo: otro(kF) }); r = await panel(F, { que: 'recogio', codigo: otro(kF) });
    ok(!r.ok && r.agotado === true, 'al quinto, el código se cierra', r);
    const vF = await APT.apartadoVista(C.id, F); ok(vF.codigo === null && vF.codigoCerrado === true, 'el cliente deja de ver un código que ya no sirve', vF.codigoCerrado);
    r = await panel(F, { que: 'recogio', codigo: kF }); ok(!r.ok && r.agotado === true && (await op(F)).st === 'confirmed', 'ni el bueno sirve ya', r);
    await yaEsHora(F); r = await panel(F, { que: 'recogio', identificacion: true }); o = await op(F);
    ok(r.ok && r.cobro === 'cobrado' && o.details.recogido_con === 'identificacion', 'con la identificación, desde su hora: entregado y cobrado', r);
    ok(Number((await q1(`select count(*)::int as n from operation_events where operation_id = $1::bigint and kind = 'picked_up' and actor_id::text = $2 and note->>'es' like '%identificación%'`, [o.id, duena])).n) === 1, 'queda quién revisó la identificación');

    // ── 5 · Carreras ──
    console.log('5 · Una sola captura y un solo final');
    const D = await listo(), kD = await codigo(D); await P.sesion(duena);
    const dos = await Promise.all([1, 2, 3].map(() => apartadoAccionPanel(T, D, { que: 'recogio', codigo: kD })));
    ok(dos.filter((x) => x.ok).length === 1 && await capturas(D) === 1 && (await pago(D)).st === 'captured', 'tres toques a la vez: uno entrega, una captura', dos);
    for (let i = 0; i < 4; i++) {
      const X = await listo(), k = await codigo(X), oX = await op(X), vence = i % 2 === 1;
      if (vence) await db.query(`update operations set ready_at = now() - interval '1 second' where number = $1`, [X]);
      await P.sesion(duena);
      const e = apartadoAccionPanel(T, X, { que: 'recogio', codigo: k }), z = vence ? APT.barrerApartados({ negocio: T }) : APT.apartadoCliente(C.id, X, { que: 'cancelar' });
      await Promise.all([e, z]); await APT.repararApartados(T);
      const f = await op(X), g = await pago(X), n = await capturas(X);
      ok((f.st === 'done' && g.st === 'captured' && n === 1) || (['cancelled', 'expired'].includes(f.st) && g.st === 'released' && n === 0), `recoger contra ${vence ? 'vencer' : 'cancelar'}: un final (${f.st}, ${g.st})`, { f: f.st, g: g.st, n, op: oX.id });
    }

    // ── 6 · Lo que suelta; quitar y cambiar talla ──
    console.log('6 · Soltar, quitar y cambiar talla');
    let N = await pagado(); await panel(N, { que: 'no' }); ok((await op(N)).st === 'declined' && (await pago(N)).st === 'released', '«No lo tengo»: se suelta');
    await db.query(`update item_variants set stock_left = 50 where item_id = $1::bigint`, [CAMISA]);
    N = await listo(); await mio(N, 'cancelar'); ok((await op(N)).st === 'cancelled' && (await pago(N)).st === 'released', 'el cliente cancela: se suelta');
    N = await listo(); await db.query(`update operations set ready_at = now() - interval '1 minute' where number = $1`, [N]); await APT.barrerApartados({ numero: N });
    ok((await op(N)).st === 'expired' && (await pago(N)).st === 'released', 'no pasó: vence y se suelta');
    N = await pagado(MIX); let lin = (await APT.apartadoPanel(T, N)).lineas;
    await panel(N, { que: 'falta', linea: lin.find((l) => l.item === CARTERA).id }); await mio(N, 'quitar'); o = await op(N);
    ok(o.st === 'confirmed' && o.imp === 0 && o.tot === 2000, 'quitó el gravado: el total baja y el impuesto también', o);
    r = await panel(N, { que: 'recogio', codigo: await codigo(N) }); p = await pago(N);
    ok(r.ok && p.amt === 2000 && p.ret === 5333 + imp, 'se cobra solo lo que se llevó', p);
    N = await pagado(MIX); lin = (await APT.apartadoPanel(T, N)).lineas;
    await panel(N, { que: 'talla', linea: lin.find((l) => l.item === CAMISA).id, variante: M });
    await db.query(`update items set tax_pct = 6 where id = $1::bigint`, [CAMISA]); await db.query(`update cities set tax_rate = 0.09 where id = 'hzl'`);
    await mio(N, 'otraTalla'); o = await op(N);
    ok(o.st === 'confirmed' && o.imp === imp && o.tot === 5333 + imp, 'cambió la talla (y hoy la tasa es otra): sigue la tasa de su línea', o);
    v = await ver(L2, 'pagado'); ok(v.imp === Math.round(3333 * 0.09), 'lo nuevo, con la tasa de ahora', v);
    await db.query(`update items set tax_pct = 0 where id = $1::bigint`, [CAMISA]); for (const t of tasas) await db.query(`update cities set tax_rate = $2 where id = $1`, [t.id, t.t]);
    await db.query(`update item_variants set stock_left = 50 where item_id = $1::bigint`, [CAMISA]);
    // Lo que nació sin impuesto (antes de P-1) sigue sin él.
    await cerrar(); N = await pagado(MIX); await db.query(`update operations set details = details - 'imp', tax_cents = 0, total_cents = subtotal_cents where number = $1`, [N]);
    lin = (await APT.apartadoPanel(T, N)).lineas; await panel(N, { que: 'talla', linea: lin.find((l) => l.item === CAMISA).id, variante: M }); await mio(N, 'otraTalla'); o = await op(N);
    ok(o.imp === 0 && o.tot === 5333, 'uno que nació sin impuesto: al cambiarlo sigue sin impuesto', o);
    await db.query(`update item_variants set stock_left = 50 where item_id = $1::bigint`, [CAMISA]); await cerrar();

    // ── 7 · La tarjeta que no pasa y la pasarela que no contesta ──
    console.log('7 · A la caja, y sin respuesta');
    N = await listo(MIX); p = await pago(N); await db.query(`update sim_intents set status = 'canceled' where id = $1`, [p.pi]);
    r = await panel(N, { que: 'recogio', codigo: await codigo(N) }); o = await op(N);
    ok(!r.ok && r.caja?.monto === 5333 + imp && /Cóbrale/.test(r.mensaje.es), 'la tarjeta no pasa: el panel lo dice en el mismo toque', r);
    ok(o.st === 'confirmed' && o.pay === 'local' && !o.details.recogido_con && (await pago(N)).st === 'released' && await capturas(N) === 0, 'vuelve a guardado, se paga en la caja y nada quedó cobrado', o);
    ok(await avisos(N, 'apt_caja') === 1 && await avisos(N, 'apt_recogido') === 0, 'aviso al cliente: se paga en la caja');
    await APT.repararApartados(T); ok((await op(N)).st === 'confirmed' && (await pago(N)).st === 'released', 'el barrido no lo vuelve a cobrar');
    r = await panel(N, { que: 'recogio' }); ok(r.ok && (await op(N)).st === 'done', 'pagado en la caja: «Lo recogió» sin código', r);
    const hace = (n, t = '3 minutes') => db.query(`update operations set done_at = now() - $2::interval where number = $1`, [n, t]); // el barrido no toca lo recién entregado (2 min)
    const MUDA = await cliente('Muda', '0404'), PIERDE = await cliente('Pierde', '0408');
    N = await listo(L1, MUDA); r = await panel(N, { que: 'recogio', codigo: await codigo(N) }); o = await op(N);
    ok(r.ok && r.cobro === 'pendiente' && o.st === 'done' && o.pay === 'app' && (await pago(N)).st === 'held', 'sin respuesta: queda entregado y el cobro pendiente', r);
    p = await pago(N); await db.query(`update sim_intents set card = 'pm_sim_visa_4242' where id = $1`, [p.pi]);
    await APT.repararApartados(T); ok((await pago(N)).st === 'held', 'recién entregado: el barrido no se cruza con el mostrador'); await hace(N);
    await Promise.all([APT.repararApartados(T), APT.repararApartados(T)]); ok((await pago(N)).st === 'captured' && await capturas(N) === 1, 'el barrido (dos a la vez) lo cobra una sola vez');
    N = await listo(L1, PIERDE); r = await panel(N, { que: 'recogio', codigo: await codigo(N) }); await hace(N); await APT.repararApartados(T);
    ok(r.ok && (await pago(N)).st === 'captured' && await capturas(N) === 1, 'cobrado y respuesta perdida: el barrido lo encuentra cobrado', r);
    N = await listo(L1, MUDA); await panel(N, { que: 'recogio', codigo: await codigo(N) }); p = await pago(N); await db.query(`update sim_intents set status = 'canceled' where id = $1`, [p.pi]);
    await hace(N); await APT.repararApartados(T); await APT.repararApartados(T); o = await op(N);
    ok(o.st === 'done' && o.pay === 'app' && Number((await q1(`select count(*)::int as n from money_alerts where kind = 'hold_stuck' and subject_id = $1`, [`cobrar:${p.id}`])).n) === 1, 'ya se lo llevó y el banco acaba diciendo que no: una alerta al equipo', o);
    // Cortado entre soltar la tarjeta y pasar a la caja.
    N = await listo(); o = await op(N); p = await pago(N);
    await db.query(`update operations set status = 'done', stage = 'picked_up', done_at = now() - interval '3 minutes' where id = $1::bigint`, [o.id]); await db.query(`update payments set status = 'released', released_at = now() where id = $1::bigint`, [p.id]);
    await APT.repararApartados(T); o = await op(N); ok(o.st === 'confirmed' && o.pay === 'local' && await avisos(N, 'apt_caja') === 1, 'un corte a mitad: el barrido lo termina de pasar a la caja', o);
    // Lo retenido ya se había soltado (venció o lo canceló el banco) antes de que pasara: nunca se entrega como pagado.
    await cerrar(); N = await listo(); p = await pago(N); await db.query(`update payments set status = 'released', released_at = now() where id = $1::bigint`, [p.id]);
    const k0 = await codigo(N), rr = await Promise.all([panel(N, { que: 'recogio', codigo: k0 }), panel(N, { que: 'recogio', codigo: k0 })]); o = await op(N);
    ok(rr.filter((x) => x.caja?.monto === o.tot).length === 1 && o.pay === 'local' && await avisos(N, 'apt_recogido') === 0 && await avisos(N, 'apt_caja') === 1, 'ya no estaba retenido: a la caja, sin entregarlo como pagado (dos toques, un aviso)', { rr, o });
    // El mismo choque varias veces: ninguno de los dos toques se cae por esperar al otro.
    let limpios = 0;
    for (let i = 0; i < 12; i++) {
      await cerrar(); N = await listo(); p = await pago(N); await db.query(`update payments set status = 'released', released_at = now() where id = $1::bigint`, [p.id]);
      const kk = await codigo(N), z = await Promise.allSettled([panel(N, { que: 'recogio', codigo: kk }), panel(N, { que: 'recogio', codigo: kk })]);
      if (z.every((y) => y.status === 'fulfilled') && (await op(N)).pay === 'local') limpios++;
    }
    ok(limpios === 12, 'dos toques a la vez, 12 veces: ninguno se bloquea con el otro', limpios);
    // Entregado hace más de una hora y sin cobro: ya se fue; no se reabre, lo mira el equipo.
    await cerrar(); N = await listo(); o = await op(N); p = await pago(N);
    await db.query(`update operations set status = 'done', stage = 'picked_up', done_at = now() - interval '2 hours' where id = $1::bigint`, [o.id]); await db.query(`update payments set status = 'released', released_at = now() where id = $1::bigint`, [p.id]);
    await APT.repararApartados(T); await APT.repararApartados(T); o = await op(N);
    ok(o.st === 'done' && o.pay === 'app' && await avisos(N, 'apt_caja') === 0 && Number((await q1(`select count(*)::int as n from money_alerts where subject_id = $1`, [`cobrar:${p.id}`])).n) === 1, 'entregado hace dos horas y sin cobro: una alerta al equipo, no se reabre', o);
    // Pasado a la caja con la tarjeta todavía retenida: solo se suelta.
    await cerrar(); N = await listo(); await db.query(`update operations set pay_mode = 'local' where number = $1`, [N]); await APT.repararApartados(T);
    ok((await pago(N)).st === 'released' && await capturas(N) === 0, 'en la caja con la tarjeta aún retenida: el barrido la suelta, nunca la cobra');

    // ── 8 · 3-D Secure ──
    console.log('8 · El banco pide confirmar');
    const TRES = await cliente('Tres', '3184'), clave = crypto.randomUUID(), cu = await cuando();
    r = await pedir(L1, { pago: { pm: TRES.pm }, visto: 2000, clave, ...cu }, TRES);
    ok(!r.ok && r.verificar?.monto === 2000 && !(await q1(`select 1 as x from operations where client_key = $1::uuid`, [clave])), 'no llega a la tienda hasta que confirma', r);
    await P.sesion(TRES.id); const bv = await bancoSimulado(r.verificar.pi, true); r = await pedir(L1, { pago: { pm: TRES.pm }, visto: 2000, clave, ...cu }, TRES);
    ok(bv.ok && r.ok && (await pago(r.numero)).st === 'held', 'confirmado: sale con la misma retención', r);
    const otra = await pedir(L1, { pago: { pm: TRES.pm }, visto: 2000, clave, ...cu }, TRES); ok(otra.ok && otra.numero === r.numero, 'el mismo envío dos veces: el mismo apartado');

    // ── 9 · La retención cabe ──
    console.log('9 · Nunca más de 6 días');
    ok(APT.retencionCabe(6 * 86400) && !APT.retencionCabe(6 * 86400 + 1) && !APT.retencionCabe(0) && !APT.retencionCabe(NaN), 'hasta 6 días sí; un segundo más, no');
    for (const h of [24, 48, 72]) {
      await db.query(`update retail_settings set hold_hours = $2 where business_id = $1`, [T, h]); await cerrar(); const n = await pagado();
      ok((await q1(`select ready_at <= sent_at + interval '6 days' as si from operations where number = $1`, [n])).si, `la última hora ofrecida con ${h} h de apartado cabe`);
    }

    // ── El envío: el impuesto del destino ──
    console.log('Envío · la tasa del destino');
    await cerrar(); await db.query(`update delivery_settings set ship = true, ship_fee_cents = 699, ship_free_over_cents = 0 where business_id = $1`, [T]); await db.query(`update cities set tax_rate = 0.08 where id = 'rdg'`);
    const dir = async (zip, city, st = 'PA') => (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state) values ($1, 'casa', '10 Main St', $2, $3, $4) returning id::text`, [C.id, zip, city, st])).id;
    const HZL = await dir('18201', 'hzl'), RDG = await dir('19601', 'rdg'), FUERA = await dir('17101', null), OTRO = await dir('10001', null, 'NY');
    const ve = async (d) => ver(MIX, 'envio', d), v1 = await ve(HZL), v2 = await ve(RDG), v3 = await ve(FUERA);
    ok(v1.imp === imp && v1.envio === 699 && v1.total === 5333 + imp + 699, 'a la ciudad del negocio: su tasa; el envío sin impuesto', v1);
    ok(v2.imp === Math.round(3333 * 0.08) && v2.total === 5333 + v2.imp + 699, 'a otra de nuestras ciudades: la tasa del destino', v2);
    ok(v3.imp === imp, 'fuera de nuestras ciudades, en su estado: la del negocio', v3);
    const v4 = await ve(OTRO); ok(v4.imp === 0 && v4.total === 5333 + 699, 'a otro estado: sin impuesto (no hay regla cargada)', v4);
    r = await pedir(MIX, { envio: { pm: C.pm, dir: RDG }, visto: v1.total }); ok(!r.ok && /El precio cambió/.test(r.msg.es), 'cambió la dirección sin ver el total nuevo: no se retiene', r);
    r = await pedir(MIX, { envio: { pm: C.pm, dir: RDG } }); ok(!r.ok, 'una pantalla de antes (sin total visto) no retiene un impuesto que no enseñó', r);
    r = await pedir(MIX, { envio: { pm: C.pm, dir: RDG }, visto: v2.total }); o = r.ok ? await op(r.numero) : null;
    ok(r.ok && o.imp === v2.imp && o.tot === v2.total && (await pago(r.numero)).ret === v2.total, 'con el total visto: retenido lo mismo', r);
    const tl = await q1(`select l.tax_pct::float as t from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 and l.item_id = $2::bigint`, [r.numero, CARTERA]); ok(tl.t === 8, 'la línea guarda la tasa aplicada', tl);
    ok((await q1(`select tasa_articulo($1::bigint, 'no-existe')`, [CARTERA]).then(() => 'sin error', (e) => e.code)) === 'P0001', 'sin ciudad o sin tasa: la base da error, no un valor supuesto');
    // Un apartado que se paga en la caja, como siempre.
    r = await pedir(MIX, { visto: 5333 }); o = r.ok ? await op(r.numero) : null; ok(r.ok && o.pay === 'local' && o.tot === 5333 && o.imp === 0 && !(await pago(r.numero)), 'pagar en la caja: igual que antes', r);
    await panel(r.numero, { que: 'tengo' }); ok(!(await codigo(r.numero)) && (await panel(r.numero, { que: 'recogio' })).ok, '… sin código');
    await cerrar();
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  finally {
    for (const t of tasas) await db.query(`update cities set tax_rate = $2 where id = $1`, [t.id, t.t]).catch(() => undefined);
    await db.query(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'tiendas.pago_recoger'`, [flag.enabled, flag.scope, flag.cities]).catch(() => undefined);
    await P.cerrarSesiones().catch(() => undefined); await db.end().catch(() => undefined); await P.db.end().catch(() => undefined);
  }
  console.log(`\n${fallas ? '✗' : '✓'} prd1-pagar: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
