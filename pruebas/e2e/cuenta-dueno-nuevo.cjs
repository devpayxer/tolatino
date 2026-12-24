// 24 dic (VIII · 1144) · Una cuenta de cobro por dueño, contra el simulador de Stripe. Un negocio publicado por la pantalla real cambia de dueño por el camino del Super Admin
//   (lib/negocio-cambios › aplicarTransferencia):
//   1 · la base: la cuenta sale de la viva y queda guardada; nadie cobra; lo retenido, lo devuelto y lo renovado siguen con ella; la cuenta y el banco no los ve el dueño nuevo;
//   2 · el dueño nuevo, en el teléfono: Cobros le dice que conecte la suya, la conecta (es otra) y no hereda nada; el que salió no puede conectar;
//   3 · eventos: la fecha que terminó antes se le liquida al anterior y la de después al nuevo; las deudas no se cruzan;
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
    const fecha = (dias, monto) => crudo(async (k) => {
      const e = (await k.query(`insert into events (slug, city_id, business_id, format, title, start_date, start_min, end_min, entry, status, approved_at) values ($1, 'hzl', $2, 'noche', '{"es":"Prueba cuenta","en":"Test account"}'::jsonb, current_date + $3::int, 1200, 1320, 'tickets', 'live', now()) returning id::text`, [`cd-${hex()}`, id, dias])).rows[0].id;
      const f = (await k.query(`insert into event_dates (event_id, city_id, starts_at, ends_at, doors_at, local_date) values ($1::bigint, 'hzl', now() + make_interval(days => $2::int, hours => -2), now() + make_interval(days => $2::int), now() + make_interval(days => $2::int, hours => -3), current_date + $2::int) returning id::text`, [e, dias])).rows[0].id;
      const op = (await k.query(`insert into operations (number, kind, city_id, business_id, user_id, pay_mode, client_key, status, total_cents, subtotal_cents, details) values ($1, 'tickets', 'hzl', $2, $3, 'app', gen_random_uuid(), 'confirmed', $4, $4, jsonb_build_object('event_date_id', $5::bigint, 'event_id', $6::bigint)) returning id::text`, [`B-9${++num}`, id, uB, monto, f, e])).rows[0].id;
      await k.query(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, fee_cents, status, captured_at, transfer_group) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, $5, 0, 'captured', now(), $6)`, [op, uB, id, `pi_sim_cd_${hex()}`, monto, `evt-${e}`]);
      return { e, f };
    });
    const vieja = await fecha(-10, 4000), futura = await fecha(9, 3000);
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
    const cta = async (f) => (await q1(`select stripe_account_id as c from evt_liq_cuenta($1::bigint)`, [f]))?.c;
    ok((await cta(vieja.f)) === a1 && (await cta(futura.f)) === a2, 'la fecha que terminó antes es del dueño anterior; la que falta, del nuevo');
    const LQ = cargarApp('apps/web/lib/evt-liquidacion.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': { avisar: async () => undefined, avisarMuchos: async () => undefined, avisarNegocio: async () => undefined } });
    const liq = () => q1(`select status as st, destination as d, net_cents::int as net, transfer_id as tr from event_settlements where event_date_id = $1::bigint`, [vieja.f]);
    for (let i = 0; i < 5 && (await liq())?.st !== 'paid'; i++) await LQ.liquidar();
    const L = await liq();
    ok(L?.st === 'paid' && L.d === a1 && (await q1(`select destination as d from sim_transfers where id = $1`, [L.tr])).d === a1, `la liquidación de esa fecha le llega al anterior ($${L.net / 100})`);
    await crudo((k) => k.query(`update event_settlements set base_cents = base_cents + 700, net_cents = net_cents + 700 where event_date_id = $1::bigint`, [vieja.f]));
    const debe = async (a) => (await q1(`select evt_liq_deuda_de($1, $2) as d`, [id, a])).d;
    ok((await debe(a1)) === 700 && (await debe(a2)) === 0, 'lo que el anterior queda debiendo no se le descuenta al nuevo');
    const LP = await LQ.liquidacionesPanel(id, null), LA = await LQ.liquidacionesPanel(id, null, true);
    ok(LP.deuda === 0 && !LP.filas.some((x) => x.fecha === vieja.f) && LP.filas.some((x) => x.fecha === futura.f) && LA.filas.some((x) => x.fecha === vieja.f), 'ni sale en su panel, donde solo están sus fechas; el equipo ve todas');
    const CO = cargarApp('apps/web/lib/cobros.ts', { 'apps/web/lib/db.ts': D }), cp = await CO.cobrosPanel(id), num1 = (await q1(`select number as n from operations where id = $1::bigint`, [p1.op])).n;
    ok(cp.cobros.length > 0 && !cp.cobros.some((x) => x.num === num1), 'Cobros del dueño nuevo no enseña los cobros que le llegan al anterior');
    // 1147 · Quién era el dueño en cada momento, y el archivo del negocio: lo de antes no es del nuevo.
    const al = async (dt) => (await q1(`select negocio_dueno_al($1, now() + $2::interval)::text as u`, [id, dt])).u, de = async (op) => (await q1(`select operacion_de_dueno_anterior($1, $2::bigint) as x`, [id, op])).x;
    ok((await al('-20 days')) === uA && (await al('0')) === uB, 'la base sabe quién era el dueño en cada momento');
    const hoyB = await cobro(), vendido = (await q1(`select o.id::text from operations o where o.business_id = $1 and o.kind = 'tickets' order by o.id limit 1`, [id])).id;
    ok((await de(p1.op)) && (await de(vendido)) && !(await de(hoyB.op)), 'lo cobrado y los boletos vendidos antes son del anterior; lo de hoy, del nuevo');
    const EX = fs.readFileSync(path.join(ENT.RAIZ, 'apps/web/lib/datos/exportar.ts'), 'utf8'), cq = /L\("cobros", `([^`]+)`/.exec(EX)[1];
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
    ok((await cta(vieja.f)) === a1 && (await q1(`select payouts_paused as p from stripe_accounts where business_id = $1`, [id])).p, 'con lo suyo, y la pausa que el equipo tenía puesta sigue');
    const telC = N.telLibre(), pc = await pagina(br, false); await N.entrarComo(pc, telC, { nombre: 'Carla', apellido: 'Tercera' });
    await db.query(`update stripe_accounts set payouts_paused = true, paused_reason = 'Prueba', paused_at = now() where business_id = $1`, [id]);
    await transferir((await q1(`select id::text as u from users where phone = $1`, [`+1${telC}`])).u);
    await conectar(pc, id); await foto(pc, 'cobros-3-escritorio');
    const a3 = await q1(`select stripe_account_id as a, payouts_paused as p from stripe_accounts where business_id = $1`, [id]);
    ok(![a1, a2].includes(a3.a) && a3.p, 'cambiar de dueño no quita la pausa del equipo: la cuenta nueva nace en pausa');

    const cuatro = async (nombre) => { const t = N.telLibre(), p = await pagina(br, true); await N.entrarComo(p, t, { nombre, apellido: 'Prueba' }); return (await q1(`select id::text as u from users where phone = $1`, [`+1${t}`])).u; };
    const uD = await cuatro('Dora'), uE = await cuatro('Eva');
    await transferir(uD); const deDora = await fecha(0, 2000); // termina ahora, con Dora, que nunca conectó
    await transferir(uE);
    ok((await cta(deDora.f)) === undefined && (await q1(`select evt_liq_de_hoy($1::bigint) as h`, [deDora.f])).h === false, 'los boletos de un dueño que nunca conectó esperan: no se le pagan al siguiente');
    await transferir((await q1(`select id::text as u from users where phone = $1`, [`+1${telC}`])).u);
    ok((await viva(id)) === a3.a, 'y al volver su dueña, vuelve su cuenta');

    console.log('5 · Super Admin');
    const ad = await pagina(br, false); await N.entrarComo(ad, '5705550199'); await ad.goto(`${B}/admin/negocios/${id}?tab=din`); await ad.getByText('CUENTAS ANTERIORES').first().waitFor({ timeout: 15000 });
    ok(!!(await vis(ad.getByText('Beto Segundo', { exact: false }))) && !!(await vis(ad.getByText('Ana Primera', { exact: false }))), 'el equipo ve las cuentas anteriores, de quién y hasta cuándo'); await foto(ad, 'admin-1-anteriores');
    const pausada = (a) => q1(`select payouts_paused as p, payouts_sync_at is null as listo from stripe_accounts_past where stripe_account_id = $1 and restored_at is null`, [a]);
    await db.query(`update stripe_accounts_past set payouts_paused = false where stripe_account_id = $1 and restored_at is null`, [a2]); await ad.reload();
    await clic(ad.getByText('Beto Segundo', { exact: false })); await ad.locator('textarea').last().fill('Revisión de una disputa'); await clic(ad.getByRole('button', { name: 'Pausar', exact: true }).last());
    await ad.getByText('Pagos de la cuenta anterior en pausa', { exact: false }).first().waitFor({ timeout: 15000 });
    const z = await pausada(a2); ok(z.p && z.listo && (await viva(id)) === a3.a, 'y puede pausar los pagos de una anterior sin tocar la de hoy');
    ok(errores.length === 0, 'sin errores en las pantallas' + errores.join(' · '));
    console.log(`\n${n} comprobaciones en verde`);
  } finally { await br.close(); await db.end().catch(() => undefined); }
})().catch((e) => { console.error('✗ ' + (e.stack || e.message).slice(0, 900)); process.exit(1); });
