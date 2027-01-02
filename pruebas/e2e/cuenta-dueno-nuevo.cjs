// 24 dic (VIII · 1144) · Una cuenta de cobro por dueño, contra el simulador de Stripe. Un negocio publicado por la pantalla real cambia de dueño por el camino del Super Admin
//   (lib/negocio-cambios › aplicarTransferencia):
//   1 · la base: la cuenta sale de la viva y queda guardada; nadie cobra; lo retenido, lo devuelto y lo renovado siguen con ella; la cuenta y el banco no los ve el dueño nuevo;
//   2 · el dueño nuevo, en el teléfono: Cobros le dice que conecte la suya, la conecta (es otra) y no hereda nada; el que salió no puede conectar;
//   3 · eventos (1247): cada boleto es de quien era dueño al venderse; una fecha con ventas de dos dueños tiene dos liquidaciones; ni las deudas, ni las disputas, ni los avisos se cruzan;
//   4 · los pagos al banco de cada uno, la pausa del equipo y la vuelta del primer dueño;
//   5 · Super Admin, en computadora: la cuenta anterior se ve y se puede pausar.
// Uso: node pruebas/e2e/cuenta-dueno-nuevo.cjs. Capturas solo con PRUEBAS_CAPTURAS=<carpeta>.
const ENT = require('../lib/entorno.cjs'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const N = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, sql = N.sql, CAP = process.env.PRUEBAS_CAPTURAS || '';
if (CAP) fs.mkdirSync(CAP, { recursive: true });
let n = 0; const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); n++; console.log('  ✓ ' + m); };
const hex = () => crypto.randomBytes(5).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const crudo = async (fn) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); return await fn(k); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
const viva = async (b) => (await q1(`select stripe_account_id as a from stripe_accounts where business_id = $1`, [b]))?.a ?? null;
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 40; i++) { const x = await vis(l); if (x) return x.click(); await new Promise((r) => setTimeout(r, 250)); } throw new Error('no visible: ' + l); };
const errores = [];
const pagina = async (br, tel) => { const x = await br.newContext(tel ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: CAP ? 2 : 1, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1 });
  await N.medios(x); const p = await x.newPage(); p.on('pageerror', (e) => errores.push(e.message.slice(0, 160))); return p; };
const foto = async (p, k) => { if (CAP) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(CAP, `${k}.png`), fullPage: true }); } };
const conectar = async (p, id) => { await p.goto(`${B}/panel/${id}/cobros`); await clic(p.getByRole('button', { name: 'Conectar con Stripe' })); await p.getByText('Tu cuenta de cobros', { exact: true }).first().waitFor({ timeout: 20000 }); };

(async () => {
  const br = await chromium.launch();
  try {
    const A = await N.publicarBarberia(br, { nombre: 'Ana', apellido: 'Primera' }), id = A.id;
    const pa = await pagina(br, true); await N.entrarComo(pa, A.tel); await conectar(pa, id);
    const a1 = await viva(id), uA = (await q1(`select owner_user_id::text as u from businesses where id = $1`, [id])).u;
    const telB = N.telLibre(), pb = await pagina(br, true); await N.entrarComo(pb, telB, { nombre: 'Beto', apellido: 'Segundo' });
    const uB = (await q1(`select id::text as u from users where phone = $1`, [`+1${telB}`])).u;
    const CB = cargarApp('apps/web/lib/negocio-cambios.ts', { 'apps/web/lib/db.ts': D });
    // Un negocio que cobra por la app no cambia de dueño (el freno, cobraPorLaApp): se comprueba, y el cambio se hace con el paso de adentro para probar lo que la base hace con su cuenta.
    let frenados = 0;
    const transferir = async (a) => { const c = await db.connect(); try { await c.query('begin'); let r = await CB.aplicarTransferencia(c, { id, a }); if (!r.ok && /ya cobra por la app/.test(r.msg)) { frenados++; await CB.tomarTraspasos(c, [id]); await CB.ponerDueno(c, id, a, 'transfer', null); r = { ok: true }; } await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };

    console.log('1 · La base');
    let num = Number(String(Date.now()).slice(-7));
    const cobro = async (o = {}) => { const op = o.op ?? (await q1(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'appointment', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', 5000, 5000, '{}'::jsonb) returning id::text`, [`C-9${++num}`, id, uB])).id;
      return q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, status, held_at, simulated, renewed_from) values ($1::bigint, $2, $3, 'hzl', 'estimate', $5, 'card', $4, 5000, 5000, 'held', now(), true, $6::bigint) returning id::text, operation_id::text as op, cuenta_cobro as cta, stripe_payment_intent as pi`,
        [op, uB, id, `pi_sim_cd_${hex()}`, o.seq ?? 1, o.de ?? null]); };
    const p1 = await cobro();
    ok(!!a1 && p1.cta === a1, 'un cobro recuerda la cuenta con la que se hizo');
    // Una fecha que terminó hace diez días, vendida con el primer dueño, y otra que todavía no llega.
    const DIA = `((now() at time zone 'America/New_York')::date + $2::int`;
    const fecha = (dias, monto) => crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba cuenta","en":"Test account"}'::jsonb, current_date + $3::int, 1200, 1320, 'tickets', 'live', now()) returning id::text`, [`cd-${hex()}`, id, dias])).rows[0].id;
      const f = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', ${DIA} + time '20:00') at time zone 'America/New_York', ${DIA} + time '22:00') at time zone 'America/New_York', ${DIA} + time '19:00') at time zone 'America/New_York', (now() at time zone 'America/New_York')::date + $2::int) returning id::text`, [e, dias])).rows[0].id;
      const op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'tickets', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4, jsonb_build_object('event_date_id', $5::bigint, 'event_id', $6::bigint)) returning id::text`, [`B-9${++num}`, id, uB, monto, f, e])).rows[0].id;
      await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, 0, 'captured', now(), $6)`, [op, uB, id, `pi_sim_cd_${hex()}`, monto, `evt-${e}`]);
      return { e, f };
    });
    // Una venta más en una fecha que ya existe: con el dueño de este momento.
    const vende = (x, monto) => crudo(async (k) => {
      const num2 = `B-9${++num}`, op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'tickets', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4, jsonb_build_object('event_date_id', $5::bigint, 'event_id', $6::bigint)) returning id::text`, [num2, id, uB, monto, x.f, x.e])).rows[0].id;
      const p = (await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, 0, 'captured', now(), $6) returning id::text`, [op, uB, id, `pi_sim_cd_${hex()}`, monto, `evt-${x.e}`])).rows[0].id;
      return { op, p, num: num2 };
    });
    const vieja = await fecha(-10, 4000), futura = await fecha(9, 3000), mixta = await fecha(-9, 5000), grande = await fecha(-1, 150000), enDisputa = await fecha(-8, 1000);
    const deA = await vende(futura, 100), dispA = await vende(enDisputa, 2500);
    const r = await transferir(uB);
    ok(r.ok && frenados === 1, 'con su cuenta de cobro puesta, el freno no deja cambiar el dueño; el paso de adentro sí');
    const past = await q1(`select stripe_account_id as a, owner_user_id::text as u, payouts_enabled as pe from stripe_accounts_past where business_id = $1 and restored_at is null`, [id]);
    ok((await viva(id)) === null && past?.a === a1 && past.u === uA && past.pe, 'la cuenta del dueño anterior queda guardada con su nombre y el negocio se queda sin cuenta');
    ok((await q(`select 1 from negocio_cuenta_cobro($1)`, [id])).length === 0 && (await q1(`select status from businesses where id = $1`, [id])).status === 'active', 'sigue a la vista y nadie puede cobrar con tarjeta');
    ok((await cobro({ op: p1.op, seq: 2, de: p1.id })).cta === a1, 'la renovación de lo retenido sigue con la cuenta anterior');
    ok((await cobro({ op: p1.op, seq: 3 })).cta === a1, 'un cobro que ya iba en camino al cambiar queda a la cuenta anterior');
    await db.query(`update payments set cuenta_cobro = 'acct_sim_otra' where id = $1::bigint`, [p1.id]);
    ok((await q1(`select cuenta_cobro as a from payments where id = $1::bigint`, [p1.id])).a === a1, 'y ese recuerdo no se cambia');
    const AC = cargarApp('apps/web/lib/acceso-db.ts', { 'apps/web/lib/db.ts': D });
    const comoApp = async (quien) => { const c = await db.connect(); try { await c.query('begin'); await AC.ponerAcceso(c, quien); await c.query('set local role tolatino_app'); return (await c.query(`select count(*)::int as n from stripe_accounts_past where business_id = $1`, [id])).rows[0].n; } finally { await c.query('rollback'); c.release(); } };
    ok((await comoApp({ negocio: id })) === 0 && (await comoApp({ usuario: uB })) === 0 && (await comoApp({ sistema: 'prueba' })) === 1, 'la cuenta anterior la ven el sistema y el equipo; el panel del dueño nuevo, no');
    ok(/no se borra/.test(await db.query(`delete from stripe_accounts_past where business_id = $1`, [id]).then(() => '', (e) => e.message)), 'y no se borra');

    console.log('2 · El dueño nuevo conecta la suya');
    await pb.goto(`${B}/panel/${id}/cobros`); await pb.getByText('El negocio cambió de dueño', { exact: false }).first().waitFor({ timeout: 15000 });
    ok(!(await pb.locator('body').innerText()).includes('6789'), 'Cobros le pide su cuenta y no enseña el banco del anterior'); await foto(pb, 'cobros-1-conectar');
    await pa.goto(`${B}/panel/${id}/cobros`); await pa.waitForTimeout(800);
    ok(!(await vis(pa.getByRole('button', { name: 'Conectar con Stripe' }))), 'el que salió no puede conectar');
    await conectar(pb, id); await foto(pb, 'cobros-2-conectada');
    const a2 = await viva(id);
    ok(!!a2 && a2 !== a1, 'la cuenta conectada es otra');
    ok((await cobro()).cta === a2 && (await cobro({ op: p1.op, seq: 4 })).cta === a1, 'lo nuevo va a su cuenta; lo de una cita vieja, a la que ya cobró en ella');
    ok((await q1(`select operacion_cuenta_cobro($1::bigint) as a`, [p1.op])).a === a1, 'y los extras de esa cita preguntan por la cuenta de su primer cobro');

    console.log('3 · Eventos');
    const tramo = async () => (await q1(`select evt_tramo($1, now())::text as t`, [id])).t, tB = await tramo();
    const cta = async (f, t) => (await q1(`select stripe_account_id as c from evt_tramo_cuenta($1::bigint, $2::bigint)`, [f, t]))?.c;
    const libro = async (f, t) => (await q1(`select gross::int as g from evt_tramo_calc($1::bigint, $2::bigint)`, [f, t])).g;
    await vende(futura, 2000); await vende(mixta, 2000); await vende(grande, 150000); await vende(enDisputa, 700);
    ok((await cta(futura.f, 0)) === a1 && (await cta(futura.f, tB)) === a2, 'en una misma fecha, lo que vendió el anterior va a su cuenta y lo que vende el nuevo, a la suya');
    ok((await libro(futura.f, 0)) === 3100 && (await libro(futura.f, tB)) === 2000 && (await libro(futura.f, null)) === 5100, 'cada boleto cuenta una vez: las dos partes suman la fecha entera');
    const N$ = (v) => Math.round(Number(String(v.monto?.es ?? v.monto ?? '').replace(/[^0-9.]/g, '')) * 100);
    const mando = [], AV = { avisar: async (u, t, v) => { mando.push([u, t, v]); return true; }, avisarMuchos: async () => undefined, avisarNegocio: async (b, t, v) => { mando.push(['negocio', t, v]); return true; } };
    const LQ = cargarApp('apps/web/lib/evt-liquidacion.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': AV, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const nuevoOrg = async (t) => (await q1(`select evt_tramo_retener_nuevo($1::bigint, $2, $3::bigint) as x`, [grande.e, id, t])).x;
    ok((await nuevoOrg(0)) && (await nuevoOrg(tB)), 'un evento grande espera a que lo miren, lo haya vendido uno, otro o los dos');
    await q(`insert into disputes (payment_id, business_id, city_id, stripe_dispute_id, amount_cents, reason, status) select id, business_id, city_id, $2, amount_cents, 'fraudulent', 'needs_response' from payments where id = $1::bigint returning id`, [dispA.p, `dp_cd_${hex()}`]);
    const liqs = (f) => q(`select id::text, tramo::text as t, status as st, hold_kind as hk, destination as d, net_cents::int as net, transfer_id as tr, idem_key as llave from event_settlements where event_date_id = $1::bigint order by tramo`, [f]);
    // El día de pago de estas fechas ya pasó (terminaron hace más de una semana); la grande terminó ayer y se adelanta su día.
    await LQ.crearLiquidaciones(); await crudo((k) => k.query(`update event_settlements set pay_on = current_date - 1 where business_id = $1`, [id]));
    for (let i = 0; i < 4; i++) await LQ.liquidar();
    const L = (await liqs(vieja.f)), M = await liqs(mixta.f), X = await liqs(enDisputa.f), G = await liqs(grande.f);
    ok(L.length === 1 && L[0].st === 'paid' && L[0].d === a1 && L[0].net === 4000, 'la fecha que solo vendió el anterior le llega entera a su cuenta');
    ok(M.length === 2 && M.every((x) => x.st === 'paid') && M[0].d === a1 && M[0].net === 5000 && M[1].d === a2 && M[1].net === 2000 && M[0].llave !== M[1].llave && M[0].tr !== M[1].tr, 'la que vendieron los dos se paga en dos transferencias, cada una a quien vendió');
    ok((await q(`select destination as d, amount_cents::int as m from sim_transfers where id = any($1::text[]) order by 2`, [M.map((x) => x.tr)])).map((x) => `${x.d}:${x.m}`).join() === `${a2}:2000,${a1}:5000`, 'y así las recibe Stripe');
    ok(X[0].st === 'held' && X[0].hk === 'disputa' && X[1].st === 'paid' && X[1].net === 700, 'la disputa de una venta del anterior no frena lo del nuevo');
    await LQ.crearLiquidaciones(); await LQ.liquidar(); ok((await liqs(mixta.f)).length === 2 && (await liqs(vieja.f)).length === 1, 'otra pasada no crea ni paga nada de más');
    ok(mando.some(([u, t, v]) => u === uA && t === 'evt_pago_antes' && N$(v) === 5000 && v.negocio) && mando.some(([u, t, v]) => u === 'negocio' && t === 'evt_pago' && N$(v) === 2000) && !mando.some(([u, , v]) => u === 'negocio' && [5000, 4000].includes(N$(v))), 'a cada quien le avisan de lo suyo: al anterior como persona, al negocio solo lo del nuevo');
    // El organizador nuevo, por dueño: soltar lo del anterior no le da confianza al de hoy.
    ok(G.length === 2, 'la grande también tiene dos');
    const eq = (await q1(`select u.id::text as id from staff_members m join users u on u.id = m.user_id where u.phone = '+15705550199'`)).id;
    const otra = await crudo(async (k) => (await k.query(`insert into event_settlements (event_date_id, event_id, business_id, city_id, pay_on, idem_key, tramo, status, hold_kind, held_at) select d.id, d.event_id, $2, d.city_id, current_date, 'evt-liq-' || d.id, 0, 'held', 'nuevo', now() from event_dates d where d.id = $1::bigint returning id::text`, [futura.f, id])).rows[0].id);
    ok(/vendiste cuando el negocio era tuyo/.test((await LQ.soltarLiquidacion({ id: uA, cities: [] }, otra, 'todo bien')).msg ?? '') && /vendiste cuando/.test((await LQ.retenerLiquidacion({ id: uA, cities: [] }, otra, 'todo bien')).msg ?? ''), 'quien vendió no suelta ni retiene su propio pago, aunque ya no sea el dueño');
    ok((await LQ.soltarLiquidacion({ id: eq, cities: [] }, otra, 'La miramos')).ok && (await q1(`select cleared_nuevo as c from event_settlements where id = $1::bigint`, [otra])).c && !(await q1(`select 1 as x from event_organizers where business_id = $1 and payout_cleared_at is not null`, [id])), 'soltar lo del anterior queda en su liquidación y no le da confianza al de hoy');
    ok(/no cambia de qué fecha es/.test(await db.query(`update event_settlements set tramo = $2::bigint where id = $1::bigint`, [otra, tB]).then(() => '', (e) => e.message)) && /no es de este negocio/.test(await db.query(`insert into event_settlements (event_date_id, tramo) values ($1::bigint, 999999999)`, [futura.f]).then(() => '', (e) => e.message)), 'una liquidación no cambia de dueño ni nace con uno ajeno');
    await crudo((k) => k.query(`delete from event_settlements where id = $1::bigint`, [otra]));
    await crudo((k) => k.query(`update event_settlements set base_cents = base_cents + 700, net_cents = net_cents + 700 where event_date_id = $1::bigint`, [vieja.f]));
    const debe = async (a) => (await q1(`select evt_liq_deuda_de($1, $2) as d`, [id, a])).d;
    ok((await debe(a1)) === 700 && (await debe(a2)) === 0, 'lo que el anterior queda debiendo no se le descuenta al nuevo');
    const LP = await LQ.liquidacionesPanel(id, null), LA = await LQ.liquidacionesPanel(id, null, true), deF = (P) => P.filas.filter((x) => x.fecha === futura.f);
    ok(LP.deuda === 0 && !LP.filas.some((x) => x.fecha === vieja.f) && deF(LP).length === 1 && deF(LP)[0].bruto === 2000 && LP.filas.every((x) => x.dueno === null), 'el dueño nuevo ve solo lo que vendió él');
    ok(LA.filas.some((x) => x.fecha === vieja.f) && deF(LA).length === 2 && deF(LA).some((x) => x.bruto === 3100 && x.dueno === 'Ana Primera') && new Set(LA.filas.map((x) => x.k)).size === LA.filas.length, 'el equipo ve las dos partes y de quién es cada una');
    const BO = cargarApp('apps/web/lib/boletos.ts', { 'apps/web/lib/db.ts': D }), vp = await BO.ventasPanel(id, futura.e, null, true);
    ok(vp.dinero.bruto === 2000 && vp.dinero.neto === 2000 && vp.kpi.ordenes === 3 && vp.kpi.antes === 2 && vp.compradores.filter((x) => x.antes).length === 2, 'en la ficha del evento salen todas las órdenes y el dinero de las suyas');
    // 28 dic · Con el rol de la app, como servido: la lista de tramos sale solo para ese negocio, y al dueño nuevo le da lo suyo.
    const tramos = async (quien, neg = id) => { const c = await db.connect(); try { await c.query('begin'); if (quien) await AC.ponerAcceso(c, quien); await c.query('set local role tolatino_app'); return (await c.query(`select tramo::text as t from evt_tramos_de_hoy($1) order by 1`, [neg])).rows.map((x) => x.t).join(); } finally { await c.query('rollback').catch(() => undefined); c.release(); } };
    ok((await tramos({ negocio: id })) === String(tB), 'con el rol de la app, el negocio ve solo el tramo de su dueño de hoy');
    ok((await tramos(null)) === '' && (await tramos({ usuario: uB })) === '' && (await tramos({ negocio: 'barberia-0' })) === '', 'sin decir quién pide, como persona o desde otro negocio, nada');
    const BD = cargarApp('apps/web/lib/boletos-despues.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': AV }), dv = await BD.devolverDesdePanel(id, uB, deA.num, ['TL-ABC-2345'], crypto.randomUUID());
    ok(!dv.ok && /dueño anterior/.test(dv.msg.es), 'el nuevo no devuelve lo que cobró el anterior (el boleto volvería a la venta para él)');
    const cx = await crudo(async (k) => (await k.query(`insert into event_cancellations (event_id, event_date_id, business_id, city_id, scope, reason_key, by_kind, status) values ($1::bigint, $2::bigint, $3, 'hzl', 'date', 'clima', 'business', 'done') returning id::text`, [futura.e, futura.f, id])).rows[0].id);
    const EC = cargarApp('apps/web/lib/evt-cambios.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': AV }); mando.length = 0;
    const dev = (op, m, llave) => crudo((k) => k.query(`insert into refunds (payment_id, amount_cents, initiated_by, status, idem_key) select id, $2, 'event_cancelled', 'done', $3 from payments where operation_id = $1::bigint`, [op, m, llave]));
    await dev(deA.op, 60, `evtcx-${cx}-${deA.op}`); await dev(deA.op, 40, `prueba-${hex()}`); await EC.avisarAntesCx(cx);
    ok(mando.length === 1 && mando[0][0] === uA && mando[0][1] === 'evt_cancelado_antes' && N$(mando[0][2]) === 60, 'si el nuevo cancela, el anterior se entera de cuánto sale de su pago');
    // Cada compra con su boleto: lo que vuelve al cancelar son boletos que siguen valiendo.
    await crudo(async (k) => { const tt = (await k.query(`insert into ticket_types (event_id, city_id, cfg_key, name, price_cents, quantity) values ($1::bigint, 'hzl', 'general', '{"es":"General","en":"General"}'::jsonb, 2000, 100) returning id::text`, [futura.e])).rows[0].id;
      await k.query(`insert into tickets (event_id, event_date_id, operation_id, city_id, kind, status, price_cents, code, ticket_type_id, holder_user_id) select $1::bigint, $2::bigint, o.id, 'hzl', 'paid', 'valid', o.total_cents, 'TL-' || translate(upper(substr(md5(random()::text), 1, 3)), '01', 'XY') || '-' || (2222 + row_number() over ()), $4::bigint, $3::uuid from operations o where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = $2::bigint`, [futura.e, futura.f, uB, tt]);
      await k.query(`insert into ticket_stock (ticket_type_id, event_date_id, city_id, quantity, sold_n) values ($1::bigint, $2::bigint, 'hzl', 100, 3)`, [tt, futura.f]); });
    const cxp = await EC.cambiosPanel(id, futura.e, true), cxe = await EC.cambiosPanel(id, futura.e, true, true), fp = (P) => P.fechas.find((x) => x.id === futura.f).monto;
    ok(fp(cxp) === 2000 && fp(cxe) === 5000, `al cancelar, el nuevo ve cuánto se devuelve de lo suyo; el equipo, todo, menos los $1 que ya volvieron (${fp(cxp)}, ${fp(cxe)})`);
    await crudo(async (k) => { await k.query(`delete from refunds where payment_id = $1::bigint`, [deA.p]); await k.query(`delete from event_cancellations where id = $1::bigint`, [cx]); });
    const DI = cargarApp('apps/web/lib/disputas.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': AV }); mando.length = 0;
    const disputa = (op) => crudo(async (k) => (await k.query(`insert into disputes (payment_id, operation_id, stripe_dispute_id, amount_cents, status) select id, operation_id, $2, 100, 'needs_response' from payments where operation_id = $1::bigint limit 1 returning id::text`, [op, `dp_cdn_${hex()}`])).rows[0].id);
    const dA = await disputa(deA.op); await DI.avisarDisputa({ id: dA, biz: id, op: deA.op }, 100); await DI.avisarCierreDisputa({ id: dA, biz: id, op: deA.op, st: 'lost' });
    const deBop = (await q1(`select id::text from operations where business_id = $1 and kind = 'tickets' and total_cents = 700`, [id])).id; const dB = await disputa(deBop); await DI.avisarDisputa({ id: dB, biz: id, op: deBop }, 700);
    ok(mando.map(([u, t]) => `${u === uA ? 'A' : u}:${t}`).join() === 'A:biz_dispute_antes,A:biz_dispute_end_antes,negocio:biz_dispute', `la disputa de un boleto se le dice a quien lo vendió (${mando.map(([u, t]) => `${u === uA ? 'A' : u}:${t}`).join()})`);
    await crudo((k) => k.query(`delete from disputes where id = any($1::bigint[])`, [[dA, dB]]));
    mando.length = 0; await crudo((k) => k.query(`insert into event_changes (event_id, event_date_id, city_id, kind, before, after, by_kind, at) select event_id, id, city_id, 'moved', '{"dia":"2026-12-01","h0":1200}'::jsonb, '{"dia":"2026-12-05","h0":1200}'::jsonb, 'business', now() - interval '3 minutes' from event_dates where id = $1::bigint`, [futura.f]));
    await EC.barrerCancelaciones(); ok(mando.filter(([u, t]) => u === uA && t === 'evt_movido_antes').length === 1, 'si se mueve la fecha, quien vendió antes sabe que su pago espera');
    const SP = cargarApp('apps/web/lib/su-persona.ts', { 'apps/web/lib/db.ts': D });
    ok((await SP.vendioEsosBoletos(db, uA, deA.op)) && !(await SP.vendioEsosBoletos(db, uA, deBop)) && !(await SP.vendioEsosBoletos(db, eq, deA.op)), 'nadie del equipo decide sobre los boletos que vendió');
    const AY = cargarApp('apps/web/lib/ayuda-cita.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': AV, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } }), hid = await crudo(async (k) => (await k.query(`insert into help_requests (operation_id, business_id, user_id, city_id, number, reason, wants, body, amount_cents) values ($1::bigint, $2, $3, 'hzl', $4, 'otro', 'devolver', 'No puedo ir ese día', 100) returning id::text`, [deA.op, id, uB, `AY-${hex()}`])).rows[0].id);
    const ra = await AY.responderAyudaCita(id, deA.num, { decision: 'ok', texto: 'Claro que sí', clave: crypto.randomUUID() }, uB, true);
    ok(!ra.ok && /ya cambió/.test(ra.msg.es) && (await q1(`select status as s, reply as r from help_requests where id = $1::bigint`, [hid])).s === 'open' && !(await q1(`select 1 as x from refunds where payment_id = $1::bigint`, [deA.p])), 'ni contestando la Ayuda devuelve lo que cobró el anterior: esa solicitud ya no es suya'); await crudo((k) => k.query(`delete from help_requests where id = $1::bigint`, [hid]));
    ok((await BD.boletosOrdenPanel(id, deA.num)).length === 0, 'ni abre los boletos de esa orden');
    const XP = cargarApp('apps/web/lib/datos/exportar.ts', { 'apps/web/lib/db.ts': D }), sqlDe = Object.fromEntries(XP.datosDeNegocio(id).map((x) => [x.nombre, x.sql])), ops = await q(sqlDe.operaciones, [id]);
    ok(ops.find((x) => x.numero === deA.num).total_cents === null && ops.filter((x) => x.tipo === 'tickets' && x.total_cents !== null).every((x) => [2000, 150000, 700].includes(x.total_cents)) && (await q(sqlDe.clientes, [id])).find((x) => x.tipo === 'tickets').total_cents === 154700, 'el archivo del negocio trae las órdenes del anterior sin sus montos');
    // Lo que ve en su panel, en teléfono y en computadora.
    await db.query(`update businesses set modules_on = array_append(modules_on, 'eventos') where id = $1 and not 'eventos' = any(modules_on)`, [id]);
    const pbc = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: CAP ? 2 : 1, storageState: await pb.context().storageState() }), pbe = await pbc.newPage(); pbe.on('pageerror', (e) => errores.push(e.message.slice(0, 160)));
    for (const [p, k] of [[pb, 'telefono'], [pbe, 'escritorio']]) {
      await p.goto(`${B}/panel/${id}/eventos?det=evt:${futura.e}`); await p.getByText('del dueño anterior: esos boletos valen igual en tu puerta', { exact: false }).first().waitFor({ timeout: 20000 });
      ok((await vis(p.getByText('La vendió el dueño anterior', { exact: false }))) && !(await vis(p.getByText('$51', { exact: false }))) && !(await vis(p.getByText('$31', { exact: false }))), `su panel dice cuáles vendió el anterior, sin su dinero (${k})`); await foto(p, `eventos-1-ficha-${k}`);
      // 28 dic · Servido, con el rol de la app: lo que él vendió, y no $0.
      const cifras = (await p.locator('body').innerText()).replace(/\s+/g, ' '); ok(/BRUTO \$20(?![\d,]|\.[1-9])/.test(cifras), `y enseña los $20 que vendió él (${k}: ${/BRUTO \S+/.exec(cifras)?.[0]})`);
      await clic(p.getByRole('button', { name: 'Cancelar evento', exact: true })); await p.getByText('Devolvemos todo a los 3 que compraron', { exact: false }).first().waitFor({ timeout: 10000 });
      ok((await vis(p.getByText('De tus ventas salen $20.', { exact: false }))) && (await vis(p.getByText('2 de esas órdenes las vendió el dueño anterior', { exact: false }))), `y al cancelar, qué parte es suya (${k})`); await foto(p, `eventos-2-cancelar-${k}`);
    }
    const CO = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': D }), cp = await CO.cobrosPanel(id), num1 = (await q1(`select number as n from operations where id = $1::bigint`, [p1.op])).n;
    ok(cp.cobros.length > 0 && !cp.cobros.some((x) => x.num === num1), 'Cobros del dueño nuevo no enseña los cobros que le llegan al anterior');
    // 1147 · Quién era el dueño en cada momento, y el archivo del negocio: lo de antes no es del nuevo.
    const al = async (dt) => (await q1(`select negocio_dueno_al($1, now() + $2::interval)::text as u`, [id, dt])).u, de = async (op) => (await q1(`select operacion_de_dueno_anterior($1, $2::bigint) as x`, [id, op])).x;
    ok((await al('-20 days')) === uA && (await al('0')) === uB, 'la base sabe quién era el dueño en cada momento');
    const hoyB = await cobro(), vendido = (await q1(`select o.id::text from operations o where o.business_id = $1 and o.kind = 'tickets' order by o.id limit 1`, [id])).id;
    ok((await de(p1.op)) && (await de(vendido)) && !(await de(hoyB.op)), 'lo cobrado y los boletos vendidos antes son del anterior; lo de hoy, del nuevo');
    const sin = await q(sqlDe.operaciones, [id]), nB = (await q1(`select number as n from operations where id = $1::bigint`, [hoyB.op])).n, suma = (await q1(`select coalesce(sum(total_cents) filter (where not operacion_de_dueno_anterior($1, id)), 0)::int as hoy, sum(total_cents)::int as todo from operations where business_id = $1 and kind = 'appointment'`, [id]));
    ok(sin.find((x) => x.numero === num1).total_cents === null && sin.find((x) => x.numero === nB).total_cents === 5000 && suma.hoy < suma.todo && (await q(sqlDe.clientes, [id])).filter((x) => x.tipo === 'appointment').reduce((a, x) => a + (x.total_cents ?? 0), 0) === suma.hoy, 'y lo mismo con sus demás operaciones: la del anterior sin monto, la del nuevo con el suyo');
    const cq = sqlDe.cobros; // la consulta ya armada, la que corre
    const arch = (await q(cq, [id])).map((x) => x.operacion), numB = (await q1(`select number as n from operations where id = $1::bigint`, [hoyB.op])).n;
    ok(arch.includes(numB) && !arch.includes(num1), 'el archivo del negocio trae sus cobros y no los del anterior');
    await crudo((k) => k.query(`update event_settlements set base_cents = base_cents - 700, net_cents = net_cents - 700 where event_date_id = $1::bigint`, [vieja.f]));

    console.log('4 · El banco, la pausa y la vuelta');
    const PB = cargarApp('apps/web/lib/pagos-banco.ts', { 'apps/web/lib/db.ts': D });
    const po = `po_cd_${hex()}`; await PB.registrarPayout(a1, { id: po, amount: 4000, status: 'paid', arrival_date: Math.floor(Date.now() / 1000) });
    ok((await q1(`select business_id as b from payouts where stripe_payout_id = $1`, [po]))?.b === id, 'el pago al banco del anterior queda en el libro con su negocio');
    ok(!(await PB.pagosAlBancoDe(id)).some((x) => x.id === po), 'y el dueño nuevo no lo ve');
    await db.query(`update stripe_accounts set payouts_paused = true, paused_reason = 'Prueba', paused_at = now() where business_id = $1`, [id]);
    await transferir(uA);
    ok((await viva(id)) === a1 && (await q(`select 1 from stripe_accounts_past where business_id = $1 and stripe_account_id = $2 and restored_at is null`, [id, a2])).length === 1, 'si el primer dueño vuelve, vuelve su cuenta y se guarda la del otro');
    ok((await cta(vieja.f, 0)) === a1 && (await cta(mixta.f, tB)) === a2 && (await cta(mixta.f, await tramo())) === a1 && (await q1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [id])).p, 'con lo suyo, y la pausa que el equipo tenía puesta sigue');
    const telC = N.telLibre(), pc = await pagina(br, false); await N.entrarComo(pc, telC, { nombre: 'Carla', apellido: 'Tercera' });
    await db.query(`update stripe_accounts set payouts_paused = true, paused_reason = 'Prueba', paused_at = now() where business_id = $1`, [id]);
    await transferir((await q1(`select id::text as u from users where phone = $1`, [`+1${telC}`])).u);
    await conectar(pc, id); await foto(pc, 'cobros-3-escritorio');
    const a3 = await q1(`select stripe_account_id as a, payouts_paused as p from stripe_accounts where business_id = $1`, [id]);
    ok(![a1, a2].includes(a3.a) && a3.p, 'cambiar de dueño no quita la pausa del equipo: la cuenta nueva nace en pausa');

    const cuatro = async (nombre) => { const t = N.telLibre(), p = await pagina(br, true); await N.entrarComo(p, t, { nombre, apellido: 'Prueba' }); return (await q1(`select id::text as u from users where phone = $1`, [`+1${t}`])).u; };
    const uD = await cuatro('Dora'), uE = await cuatro('Eva');
    await transferir(uD); const deDora = await fecha(0, 2000), tD = await tramo(); // la vende Dora, que nunca conectó
    await transferir(uE);
    ok((await cta(deDora.f, tD)) === undefined && (await q1(`select evt_tramo_de_hoy($1, $2::bigint) as h`, [id, tD])).h === false, 'los boletos de un dueño que nunca conectó esperan: no se le pagan al siguiente');
    await transferir((await q1(`select id::text as u from users where phone = $1`, [`+1${telC}`])).u);
    ok((await viva(id)) === a3.a, 'y al volver su dueña, vuelve su cuenta');

    console.log('5 · Super Admin');
    const ad = await pagina(br, false); await N.entrarComo(ad, '5705550199'); await ad.goto(`${B}/admin/negocios/${id}?tab=din`); await ad.getByText('CUENTAS ANTERIORES').first().waitFor({ timeout: 15000 });
    ok(!!(await vis(ad.getByText('Beto Segundo', { exact: false }))) && !!(await vis(ad.getByText('Ana Primera', { exact: false }))), 'el equipo ve las cuentas anteriores, de quién y hasta cuándo'); await foto(ad, 'admin-1-anteriores');
    await ad.goto(`${B}/admin/eventos/${futura.e}`); await ad.getByText('Lo vendió Ana Primera, dueño anterior', { exact: false }).first().waitFor({ timeout: 20000 }); ok(true, 'y en el evento, cuál pago es de quién'); await foto(ad, 'admin-2-evento');
    await ad.goto(`${B}/admin/negocios/${id}?tab=din`); await ad.getByText('CUENTAS ANTERIORES').first().waitFor({ timeout: 15000 });
    const pausada = (a) => q1(`select payouts_paused as p, payouts_sync_at is null as listo from stripe_accounts_past where stripe_account_id = $1 and restored_at is null`, [a]);
    await db.query(`update stripe_accounts_past set payouts_paused = false where stripe_account_id = $1 and restored_at is null`, [a2]); await ad.reload();
    await clic(ad.getByText('Beto Segundo', { exact: false })); await ad.locator('textarea').last().fill('Revisión de una disputa'); await clic(ad.getByRole('button', { name: 'Pausar', exact: true }).last());
    await ad.getByText('Pagos de la cuenta anterior en pausa', { exact: false }).first().waitFor({ timeout: 15000 });
    const z = await pausada(a2); ok(z.p && z.listo && (await viva(id)) === a3.a, 'y puede pausar los pagos de una anterior sin tocar la de hoy');
    ok(errores.length === 0, 'sin errores en las pantallas' + errores.join(' · '));
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await br.close(); await db.end().catch(() => undefined); }
})().catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 900)); process.exit(1); });
