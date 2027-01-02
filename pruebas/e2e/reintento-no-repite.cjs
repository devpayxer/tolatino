// Seguridad · S-65 · Con los archivos reales y el simulador de pagos: cuota de apartado, devolución por partes, mesa, viaje y comida (app servida, 390). Cuenta filas, no textos.
// Precondiciones propias (corre dos veces seguidas); lo que cambia en negocios de la semilla lo deja como estaba. Guardián: reintentoNoRepite.
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { chromium } = require('playwright');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { entrarComo, telLibre, abiertoTodoElDia, tarjeta, sql } = require('../lib/negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
const B = ENT.B, FOOD = 'sabor-dominicano', VAN = 'van-express-nyc', RUN = crypto.randomBytes(4).toString('hex'), id = () => crypto.randomUUID();
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const vis = async (l) => { const k = await l.count(); for (let i = 0; i < k; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
const clic = async (l) => { for (let i = 0; i < 60; i++) { const x = await vis(l); if (x && await x.isEnabled()) return x.click(); await dormir(250); } throw new Error('no visible: ' + l); };

const D = cargar('apps/web/lib/db.ts'), db = D.db(), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
const n = async (s, v) => Number((await q1(`select count(*)::int as n from ${s}`, v)).n);
const SES = { staff: null, panel: null };
const nada = async () => undefined;
const avisos = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : k === '__esModule' ? true : nada) });
const auditar = (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const STUBS = {
  'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/admin.ts': { staff: async () => SES.staff, requerir: async () => SES.staff, auditar },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
  'apps/web/lib/panel.ts': { accesoPanel: async () => SES.panel, telefonoBonito: (t) => t },
  'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
};
const lib = (f) => cargarApp(`apps/web/lib/${f}.ts`, STUBS);
const persona = async (nom) => {
  const tel = telLibre();
  const uid = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ($1, now(), $2, 'Reintento', 'hzl', 'es', true) returning id::text`, [`+1${tel}`, nom])).id;
  return { id: uid, tel, pm: tarjeta(tel) };
};

(async () => {
  const fin = [];   // lo que se devuelve a como estaba, pase lo que pase
  let b = null;
  try {
    const C = await persona('Clara'), DU = await persona('Dora'), F = await persona('Finanzas');
    const T = `reint-${RUN}`;
    await db.query(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-TIENDA', $2, 'active')`, [T, `Reintento ${RUN}`]);
    await db.query(`insert into business_members (business_id, user_id, kind, status, display_name) values ($1, $2, 'owner', 'active', 'Dora')`, [T, DU.id]);
    await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [T, `acct_sim_${T}`]);
    await db.query(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [T]);

    console.log('1 · La cuota de un apartado');
    {
      const LAY = lib('layaway');
      let k = 0;
      const plan = async () => {
        const num = `A-${String(Date.now()).slice(-7)}${++k}`;
        const o = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, confirmed_at, client_key, is_test) values ($1, 'hold', 'hzl', $2, $3, 'confirmed', '{}', 10000, 'local', now(), gen_random_uuid(), true) returning id::text`, [num, T, C.id])).id;
        const l = (await q1(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at)
          values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', 'active', now() + interval '10 days') returning id::text`, [o])).id;
        await db.query(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values ($1::bigint, 0, now(), 2000, 'waived', now(), 'store'),
          ($1::bigint, 1, now() + interval '10 days', 4000, 'due', null, null), ($1::bigint, 2, now() + interval '24 days', 4000, 'due', null, null)`, [l]);
        return { num, o, estados: async () => (await db.query(`select status from layaway_payments where plan_id = $1::bigint order by seq`, [l])).rows.map((x) => x.status).join(), pagos: () => n(`payments where operation_id = $1::bigint and status in ('held', 'captured')`, [o]) };
      };
      const p = await plan();
      const r1 = await LAY.pagarCuota(C.id, p.num, C.pm, { seq: 1, monto: 4000 }), r2 = await LAY.pagarCuota(C.id, p.num, C.pm, { seq: 1, monto: 4000 });
      ok(r1.ok && !r1.ya && r2.ok && r2.ya === true && r2.monto === 4000, 'la primera cobra; la segunda dice que ya estaba, con su monto', { r1, r2 });
      ok(await p.pagos() === 1 && await p.estados() === 'waived,paid,due', 'un cobro, y la cuota siguiente sigue por pagar', await p.estados());
      const dos = await Promise.all([LAY.pagarCuota(C.id, p.num, C.pm, { seq: 2, monto: 4000 }), LAY.pagarCuota(C.id, p.num, C.pm, { seq: 2, monto: 4000 })]);
      ok(dos.some((x) => x.ok) && await p.pagos() === 2 && await p.estados() === 'waived,paid,paid', 'dos toques a la vez en la última: un cobro más, no dos', dos);
      await db.query(`update stripe_accounts set charges_enabled = false where business_id = $1`, [T]);
      const sinTarjeta = await LAY.pagarCuota(C.id, p.num, C.pm, { seq: 2, monto: 4000 }), sinPagar = await LAY.pagarCuota(C.id, (await plan()).num, C.pm, { seq: 1, monto: 4000 });
      ok(sinTarjeta.ok && sinTarjeta.ya === true && sinTarjeta.monto === 4000 && await p.pagos() === 2 && !sinPagar.ok && /no está cobrando con tarjeta/.test(sinPagar.msg.es), 'la tienda dejó de aceptar tarjeta: la ya pagada dice que ya estaba; otra, que pague en la tienda', { sinTarjeta, sinPagar });
      await db.query(`update stripe_accounts set charges_enabled = true where business_id = $1`, [T]);
      const t = await plan();
      const s1 = await LAY.pagoEnTienda(T, t.num, 1, DU.id), s2 = await LAY.pagoEnTienda(T, t.num, 1, DU.id);
      ok(s1.ok && !s1.ya && s2.ok && s2.ya === true && await t.estados() === 'waived,waived,due', '«Pagó en la tienda» dos veces anota una', { s1, s2 });
    }

    console.log('2 · Devolver una parte, con la hoja reabierta');
    {
      const ATX = cargarApp('apps/web/app/admin/acciones-tx.ts', STUBS), APE = cargarApp('apps/web/app/panel/acciones-pedidos.ts', STUBS);
      SES.staff = { id: F.id, role: 'admin', roleName: 'Finanzas', cities: [], ciudadesRol: [], ciudadVista: null, colas: ['sop'], puede: () => true };
      SES.panel = { negocio: { id: T, city_id: 'hzl' }, yo: { id: DU.id } };
      const pi = `pi_sim_reint_${RUN}`;
      const o = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, stage, mode, pay_mode, subtotal_cents, tax_cents, total_cents, sent_at, done_at, client_key, is_test)
        values (nextval('operations_order_seq')::text, 'order', 'hzl', $1, $2, 'done', 'picked_up', 'pickup', 'app', 5000, 0, 5000, now() - interval '3 hours', now() - interval '2 hours', gen_random_uuid(), true) returning id::text, number`, [T, C.id]);
      await db.query(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, card) values ($1, 5000, 400, $2, 'succeeded', 5000, 'pm_sim_visa_4242')`, [pi, `acct_sim_${T}`]);
      const pid = (await q1(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, seq)
        values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 5000, 5000, 400, 'captured', 'visa', '4242', now() - interval '2 hours', true, 1) returning id::text`, [o.id, C.id, T, pi])).id;
      const cuenta = async () => { const x = await q1(`select (select count(*)::int from refunds where payment_id = $1::bigint) as n, refunded_cents::int as dev from payments where id = $1::bigint`, [pid]); return `${x.n}·${x.dev}`; };
      const tx = (monto, visto, k = id()) => ATX.devolverTx(o.number, monto, 'Llegó incompleto', k, visto);
      const k1 = id(), a = await tx('5.00', 0, k1), a2 = await tx('5.00', 0, k1);
      ok(a.ok && a2.ok && await cuenta() === '1·500', 'la misma clave: una devolución', { a, a2, c: await cuenta() });
      const c = await tx('5.00', 0);
      ok(!c.ok && await cuenta() === '1·500', 'la hoja reabierta (otra clave) que todavía veía 0 devuelto: no devuelve', { c, n: await cuenta() });
      const d = await tx('5.00', 500);
      ok(d.ok && await cuenta() === '2·1000', 'viendo lo devuelto, otra devolución sí sale', { d, n: await cuenta() });
      const e = await Promise.all([tx('7.00', 1000), tx('7.00', 1000)]);
      ok(e.filter((x) => x.ok).length === 1 && await cuenta() === '3·1700', 'dos hojas a la vez: sale una', { e, n: await cuenta() });
      const g = await APE.pedidoDevolver(T, o.number, 300, 'Faltó una bebida', id(), 1700), h = await APE.pedidoDevolver(T, o.number, 300, 'Faltó una bebida', id(), 1700);
      ok(g.ok && !h.ok && await cuenta() === '4·2000', 'el panel del negocio: la hoja reabierta tampoco repite', { g, h, n: await cuenta() });
    }

    console.log('3 · La mesa');
    {
      const R = lib('reservas');
      const mesas = () => n(`operations where user_id = $1 and kind = 'table'`, [C.id]);
      fin.push(() => db.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user' where user_id = $1 and kind = 'table' and status in ('pending', 'confirmed')`, [C.id]));
      const guardar = async (desde) => { for (let i = desde; i < 14; i++) for (const s of (await R.rsvHoras(FOOD, i, 2, '')).grupos.flatMap((z) => z.sl).filter((z) => z.free)) { const r = await R.rsvRetener(C.id, FOOD, i, s.h, 2, ''); if (r.ok) return r.hold; } throw new Error('sin mesa libre en la semilla'); };
      const h1 = await guardar(2), m1 = await R.rsvEnviar(C.id, h1, {}, 'pruebas'), m2 = await R.rsvEnviar(C.id, h1, {}, 'pruebas');
      ok(m1.ok && m2.ok && m1.numero === m2.numero && m2.ya === true && await mesas() === 1, 'enviarla otra vez devuelve la misma reserva', { m1, m2 });
      ok(await R.rsvDelIntento(C.id, h1) === m1.numero && await R.rsvDelIntento(DU.id, h1) === null, 'al recargar, su dueña la encuentra; otra persona no');
      const h2 = await guardar(4), dos = await Promise.all([R.rsvEnviar(C.id, h2, {}, 'pruebas'), R.rsvEnviar(C.id, h2, {}, 'pruebas')]);
      ok(dos.every((x) => x.ok) && dos[0].numero === dos[1].numero && await mesas() === 2, 'dos envíos a la vez: una reserva', dos);
    }

    console.log('4 · Un viaje: dos envíos a la vez con la misma clave');
    {
      const V = lib('viajes');
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)
        on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true`, [VAN]);
      const it = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status, duration_min) values ($1, 'svc', $2::jsonb, 6000, 'priv', '{}', true, 'live', 60) returning id::text`, [VAN, JSON.stringify({ es: `Viaje ${RUN}`, en: `Trip ${RUN}` })])).id;
      fin.push(() => db.query(`update items set removed_at = now(), status = 'hidden' where id = $1::bigint`, [it]));
      const dir = (await q1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '100 W Broad St', '18201', 'hzl') returning id::text`, [C.id])).id;
      const dia = (await q1(`select ((now() at time zone 'America/New_York')::date + 2)::text as d`)).d;
      const pedir = (clave) => V.reservarViaje(C.id, VAN, { svc: it, day: dia, m: 720, adults: 2, kids: 0, bagsExtra: 0, pickup: dir, pm: C.pm, clave, visto: { total: 6000 } }, 'pruebas');
      const clave = id(), r = await Promise.all([pedir(clave), pedir(clave), pedir(clave)]);
      const o = (await db.query(`select o.id::text, o.status as st, p.status as pago, p.stripe_payment_intent as pi, (select s.status from sim_intents s where s.id = p.stripe_payment_intent) as sim
        from operations o left join payments p on p.operation_id = o.id where o.user_id = $1 and o.kind = 'trip'`, [C.id])).rows;
      ok(r.every((x) => x.ok) && new Set(r.map((x) => x.numero)).size === 1, 'los tres contestan la misma reserva', r);
      ok(o.length === 1 && o[0].pago === 'held' && o[0].sim === 'requires_capture', 'una operación, un pago retenido y la retención sigue viva', o);
      if (r[0].ok) fin.push(() => V.viajeCliente(C.id, r[0].numero, 'cancelar'));
    }

    console.log('5 · Comida: se corta la respuesta, se recarga y se toca otra vez (390)');
    // Una espera sin tope dejaba la prueba colgada 25 minutos sin decir dónde (corrida 53214016418). Ahora la parte entera falla a los 5 minutos y dice en qué paso se quedó.
    let paso = 'preparar el restaurante';
    const tope = (p, s, que) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`ASSERT se quedó parada ${s} s: ${que()}`)), s * 1000); })]).finally(() => clearTimeout(t)); };
    await tope((async () => {
      const antes = await q1(`select pay_card, auto_accept from delivery_settings where business_id = $1`, [FOOD]);
      await db.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)
        on conflict (business_id) do update set status = 'enabled', charges_enabled = true, payouts_enabled = true, simulated = true, payouts_paused = false`, [FOOD]);
      await db.query(`update delivery_settings set pay_card = true, auto_accept = false where business_id = $1`, [FOOD]);
      if (antes) fin.push(() => db.query(`update delivery_settings set pay_card = $2, auto_accept = $3 where business_id = $1`, [FOOD, antes.pay_card, antes.auto_accept]));
      const horas = abiertoTodoElDia(FOOD); fin.push(async () => horas());
      await db.query(`update menu_settings set pause_until = null where business_id = $1`, [FOOD]);
      // Un plato propio, copiado de uno de la semilla.
      const cols = sql(`select string_agg(quote_ident(column_name), ', ' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'items' and column_name not in ('id', 'business_id', 'name', 'restricted', 'age_min') and is_generated = 'NEVER' and identity_generation is null`);
      const plato = (await q1(`insert into items (business_id, name, restricted, age_min, ${cols}) select '${FOOD}', $1::jsonb, null, 0, ${cols} from items where business_id = '${FOOD}' and name->>'es' = 'Flan de leche' and removed_at is null limit 1 returning id::text`, [JSON.stringify({ es: `Postre ${RUN}`, en: `Dessert ${RUN}` })])).id;
      await db.query(`update items set price_cents = 1450, sold_out = false, stock_mode = 'none', stock_left = greatest(stock_left, stock_par), stock_day = null, channels = '{dlv,pick}', status = 'live' where id = $1::bigint`, [plato]);
      fin.push(() => db.query(`update items set removed_at = now(), status = 'hidden' where id = $1::bigint`, [plato]));
      paso = 'abrir el navegador y entrar'; b = await chromium.launch();
      const cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await cx.newPage(), tel = telLibre();
      await entrarComo(p, tel, { nombre: 'Rita', apellido: 'Reintento' });
      const u = (await q1(`select id::text from users where phone = $1`, [`+1${tel}`])).id; tarjeta(tel);
      const filas = async () => { const x = await q1(`select (select count(*)::int from operations where user_id = $1) as o, (select count(*)::int from payments where user_id = $1 and status = 'held') as p, (select count(*)::int from payments where user_id = $1) as t`, [u]); return `${x.o}·${x.p}·${x.t}`; };
      paso = 'abrir el restaurante'; await p.goto(`${B}/n/${FOOD}`);
      await p.evaluate(([f, it]) => { localStorage.setItem('tl-carrito-v1', JSON.stringify({ [f]: { at: Date.now(), lines: [{ id: it, ch: {}, q: 1, nt: '', k: {} }] } })); localStorage.setItem('tl-modo-v1', JSON.stringify({ [f]: 'pickup' })); }, [FOOD, plato]);
      const enviar = () => clic(p.getByRole('button', { name: /^Enviar pedido · \$/ }));
      const listo = async () => { for (let i = 0; i < 120 && !(await vis(p.getByText(/Retenemos|Se cobran/))); i++) await dormir(250); };
      // Al abrir, la página le pide al servidor la clave del intento: si el corte la alcanza, el pedido ni sale. Se espera esa respuesta, y que la red quede quieta, antes de cortar.
      const clave = p.waitForResponse((r) => r.request().method() === 'POST' && !!r.request().headers()['next-action'] && (r.request().postData() ?? '').startsWith('["comida"'), { timeout: 60000 });
      paso = 'abrir el pago y pedir la clave del intento'; await Promise.all([clave, p.goto(`${B}/n/${FOOD}/pagar`)]); await listo(); paso = 'que acabe de llegar la clave del intento'; await tope((await clave).finished(), 60, () => paso); paso = 'que la red quede quieta'; await p.waitForLoadState('networkidle');
      // Las acciones llegan al servidor y su respuesta no vuelve al teléfono.
      let cortadas = 0;
      const corta = async (r) => { if (r.request().method() !== 'POST' || !r.request().headers()['next-action']) return r.fallback(); await r.fetch().catch(() => null); cortadas++; await r.abort('connectionreset').catch(() => null); };
      paso = 'enviar el pedido con la respuesta cortada'; await p.route('**/*', corta); await enviar();
      for (let i = 0; i < 80 && (await filas()) === '0·0·0'; i++) await dormir(250);
      for (let i = 0; i < 40 && !cortadas; i++) await dormir(250);
      ok(cortadas > 0 && await filas() === '1·1·1' && /\/pagar/.test(p.url()), 'el pedido nació y la pantalla no lo supo', { cortadas, f: await filas(), url: p.url() });
      paso = 'dejar de cortar'; await p.unroute('**/*', corta);
      ok(await p.evaluate((f) => !!sessionStorage.getItem(`tl_intento_comida_${f}`), FOOD), 'el intento quedó guardado junto al carrito');
      paso = 'recargar y ver lo ya pedido'; await p.reload(); await listo();
      // La llave del servidor: lo ya hecho se enseña al abrir, sin tocar «Enviar».
      await clic(p.getByRole('button', { name: 'Ver lo que pediste' }));
      await p.waitForURL(/\/pedido\/\d+/, { timeout: 20000 });
      const num = p.url().match(/\/pedido\/(\d+)/)[1];
      ok(await filas() === '1·1·1' && (await q1(`select number from operations where user_id = $1`, [u])).number === num, 'tras recargar, «Ya lo pediste» lleva al mismo pedido: un pedido y una retención', { f: await filas(), num });
      ok(await p.evaluate((f) => !sessionStorage.getItem(`tl_intento_comida_${f}`), FOOD), 'al ir a verlo, el intento guardado se borra');
    })(), 300, () => paso);
  } catch (e) { fallas++; console.log('  ✗ ' + (e.stack || e.message).split('\n').slice(0, 5).join(' · ')); }
  finally {
    if (b) await b.close().catch(() => undefined);
    for (const f of fin.reverse()) await Promise.resolve().then(f).catch((e) => { fallas++; console.log('  ✗ al dejarlo como estaba: ' + e.message); });
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones · ${fallas ? 'FALLA' : 'OK'}`);
  process.exit(fallas ? 1 : 0);
})();
