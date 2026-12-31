// 25 dic (dinero) · Los motores que retienen al pedir y cobran después, con todo lo suyo recién creado: cada uno da { C, b, du, llave, toca(pm, clave) } y lo que sigue. Con el simulador
// de pagos, el rol de la app (RLS) y la pasarela envuelta: se puede hacer que la suelta tarde o no conteste, y que la base corte al guardar.
// Lo usan guardar-con-retencion, cobro-dicho y no-se-entrega-sin-cobro. Nada queda listado: cierra() esconde los negocios.
const { hoyCiudad } = require('./hoy-ciudad.cjs'), ENT = require('./entorno.cjs'), crypto = require('crypto');
const { cargar, cargarApp, baseDelCodigo } = require('./ts-servidor.cjs'), { telLibre } = require('./negocio-nuevo.cjs');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
const RUN = crypto.randomBytes(3).toString('hex'), id = () => crypto.randomUUID(), J = (x) => JSON.stringify(x), dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const db = cargar('apps/web/lib/db.ts').db(), q = (s, v = []) => db.query(s, v), q1 = async (s, v) => (await q(s, v)).rows[0];
const DA = cargar('apps/web/lib/db.ts'); DA.db().on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => process.exit(1)); });
const STUBS = { 'apps/web/lib/db.ts': DA, 'next/headers': { cookies: async () => ({ get: () => undefined, set() {}, delete() {} }), headers: async () => new Map([['host', 'pruebas.local']]) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const PAS = cargarApp('apps/web/lib/pagos/pasarela.ts', STUBS), P = PAS.pasarela; STUBS['apps/web/lib/pagos/pasarela.ts'] = PAS; // una sola pasarela para todos
const YA = {}, lib = (f) => (YA[f] ??= cargarApp(`apps/web/lib/${f}.ts`, STUBS)), K = lib('llave-servidor'), negocios = [];
// La próxima suelta (o captura) hace lo que se diga: tardar, no contestar, o que el banco cancele antes.
const plan = { liberar: null, cobrar: null }, lib0 = P.liberar.bind(P), cob0 = P.cobrar.bind(P);
P.liberar = async (pi) => { const f = plan.liberar; plan.liberar = null; return f ? f(pi, lib0) : lib0(pi); };
P.cobrar = async (pi, a, b) => { const f = plan.cobrar; plan.cobrar = null; if (f) await f(pi); return cob0(pi, a, b); };
// La base corta al guardar el cobro, una vez: una sentencia que falla de verdad en la misma transacción.
let falla = null; const DEL_CODIGO = baseDelCodigo(DA).db(), cone = DEL_CODIGO.connect.bind(DEL_CODIGO); // la conexión del servidor, no la de la prueba
DEL_CODIGO.connect = async (...a) => { if (a.length) return cone(...a); const c = await cone(); if (!falla) return c; const F = falla, q0 = c.query.bind(c), s0 = c.release.bind(c);
  c.query = (s, ...r) => (typeof s === 'string' && /insert into payments /.test(s) && ++F.n === 1 ? q0(`do $$ begin raise exception 'prueba: se cortó al guardar'; end $$`) : q0(s, ...r));
  c.release = (...z) => { c.query = q0; c.release = s0; return s0(...z); }; return c; };
const cortaUna = () => { const F = falla = { n: 0 }; return () => { falla = null; return F.n; }; };
const cancela = (pi) => q(`update sim_intents set status = 'canceled' where id = $1 and status = 'requires_capture'`, [pi]); // el banco la soltó por su cuenta
// ── personas y negocios ──
async function persona(nom = 'Ana') { const u = (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, email, email_verified) values ($1, now(), $2, 'Prueba', 'hzl', 'es', true, 'mot-' || gen_random_uuid() || '@example.com', true) returning id::text`, [`+1${telLibre()}`, nom])).id;
  return { id: u, tarjeta: async (l4 = '4242') => { const pm = `pm_sim_visa_${l4}_${id().slice(0, 8)}`; await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', $3, '12/30', false, true)`, [u, pm, l4]); return pm; },
    sims: async () => (await q(`select s.id, s.status as st, s.captured_cents as cap, s.amount_cents as monto from sim_intents s where s.card in (select stripe_pm_id from payment_methods where user_id = $1) or s.id in (select stripe_payment_intent from payments where user_id = $1) order by s.created_at`, [u])).rows,
    pagos: async () => (await q(`select p.id::text, p.kind, p.status as st, p.stripe_payment_intent as pi, p.failure_code as fallo, o.number as num, o.status as op from payments p join operations o on o.id = p.operation_id where p.user_id = $1 order by p.id`, [u])).rows }; }
async function negocio(cat, nom, mods) { const b = `mot-${nom}-${RUN}`; if (negocios.some((x) => x.b === b)) return negocios.find((x) => x.b === b); const du = (await persona('Dora')).id, x = { b, du }; negocios.push(x);
  await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', $2, $3, 'active', $4::text[])`, [b, cat, `Motor ${nom} ${RUN}`, mods]);
  await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, du]);
  await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
  await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
  await q(`insert into delivery_settings (business_id, pay_card) values ($1, true) on conflict (business_id) do update set pay_card = true`, [b]);
  for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
  return x; }
const licencias = (b, svc) => q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) select $1, k.kind, '{"es":"Prueba","en":"Test"}', 'X-1', 'valid', now(), 'hzl', current_date + 90
  from viaje_clases($2::bigint) c(clase) cross join lateral (select r.kind from license_rules r where r.license_class = c.clase and r.status = 'on' order by (r.scope = 'US') desc, r.kind limit 1) k`, [b, svc]);
// ── cada motor: caso() da una persona nueva con su operación lista; toca(pm, clave) es el envío ──
const item = async (b, nom, cents, k, attrs = '{}') => (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, true, 'live') returning id::text`, [b, J({ es: nom, en: nom }), cents, k, attrs])).id;
const S = {};
const M = {
  async viaje() { const { b, du } = await negocio('NEG-TRANS', 'via', ['svc', 'citas', 'envios', 'viajes']), V = lib('viajes'), C = await persona();
    if (!S.via) { S.via = await item(b, 'Viaje local', 2500, 'priv', '{"st":"PA","pax":4}'); await licencias(b, S.via); S.d3 = (await q1(`select ((now() at time zone 'America/New_York')::date + 3)::text as d`)).d; }
    const casa = (await q1(`insert into user_addresses (user_id, street, zip, city_id) values ($1, '12 Prueba St', '18201', 'hzl') returning id::text`, [C.id])).id;
    return { C, b, du, llave: async (no) => (await K.darLlave(C.id, 'viaje', b, no ? { no } : null)).clave,
      toca: (pm, clave) => V.reservarViaje(C.id, b, { svc: S.via, day: S.d3, m: 600, adults: 1, pickup: casa, pm, clave, visto: { total: 2500 } }, 'pruebas') }; },
  async precio() { const { b, du } = await negocio('NEG-TRANS', 'mud', ['envios', 'viajes']), EN = lib('envios'), C = await persona(), num = `V-${crypto.randomInt(1e8, 1e9)}`;
    if (!S.mud) { S.mud = await item(b, 'Mudanza', 0, 'cotiza'); await licencias(b, S.mud); }
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, details, total_cents, pay_mode, respond_by, client_key, is_test) values ($1, 'trip', 'hzl', $2, $3, 'pending', 'precio', now() + interval '9 days', '{"k":"cotiza","svc":{"es":"Mudanza","en":"Move"}}'::jsonb || jsonb_build_object('svcId', $4::text), 0, 'app', now() + interval '1 day', gen_random_uuid(), true) returning id::text`, [num, b, C.id, S.mud])).id;
    await q(`insert into written_totals (operation_id, business_id, city_id, version, fee_cents, total_cents, valid_until, status) values ($1::bigint, $2, 'hzl', 1, 50000, 50000, now() + interval '1 day', 'sent')`, [op, b]);
    return { C, b, du, num, llave: async (no) => (await K.darLlave(C.id, 'viaje_precio', num, no ? { no } : null)).clave, toca: (pm, clave) => EN.aceptarPrecio(C.id, num, 1, pm, null, clave) }; },
  async evp() { const { b, du } = await negocio('NEG-FOOD', 'evp', ['citas']), EP = lib('evento-privado'), C = await persona(), comun = cargar('apps/web/lib/evento-privado-comun.ts');
    if (!S.evp) { await EP.guardarAjustesEvp(b, du, { on: true }); S.evp = await EP.ajustesEvp(b); S.dia = 20; }
    const f = (await q1(`select ((now() at time zone 'America/New_York')::date + $1::int)::text as d`, [++S.dia])).d;
    const s = await EP.pedirEvp(C.id, b, { fecha: f, m: comun.HORAS_EVP[12], horas: 3, personas: 20, occ: comun.OCASIONES(true)[0][0], area: 'salon', menu: S.evp.menus[0].k, bud: comun.PRESUPUESTOS(true)[1][0], ext: [], clave: id() }, 'pruebas'); if (!s.ok) throw new Error('pedirEvp ' + J(s));
    const p = await EP.proponerEvp(b, s.numero, du, { tipo: 'quote', horas: 3, personas: 20, lineas: [{ k: 'menu', l: 'Menú por persona', lEn: 'Menu per guest', q: 20, unit: 2000 }], incluye: 'Comida, refrescos y el salón' }); if (!p.ok) throw new Error('proponerEvp ' + J(p));
    return { C, b, du, num: s.numero, llave: async (no) => (await K.darLlave(C.id, 'evento_privado_ok', s.numero, no ? { no } : null)).clave, toca: (pm, clave) => EP.aceptarEvp(C.id, s.numero, p.v, pm, null, clave) }; },
  async estimado() { const { b, du } = await negocio('NEG-AUTO', 'tal', ['svc', 'citas']), E = lib('estimados'), C = await persona(), num = `C-${crypto.randomInt(1e8, 1e9)}`;
    S.tal ??= await item(b, 'Diagnóstico', 5000, 'diag');
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, duration_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at) values ($1, 'appointment', 'hzl', $2, $3, 'confirmed', 'in', now(), 60, $4::jsonb, 5000, 5000, 0, 'local', gen_random_uuid(), true, now()) returning id::text`, [num, b, C.id, J({ rubro: 'auto', svcId: S.tal, k: 'diag', svc: { es: 'Diagnóstico', en: 'Diagnostic' } })])).id;
    const m = await E.mandarEstimado(b, num, du, [{ urg: 'soon', t: 'Frenos', why: 'Están gastados', piezas: [{ n: 'Pastillas', cents: 20000 }], horas: 0, foto: null }]); if (!m.ok) throw new Error('mandarEstimado ' + J(m));
    const L = (await q(`select l.id::text from estimate_lines l where l.operation_id = $1::bigint`, [op])).rows.map((x) => x.id);
    return { C, b, du, num, llave: async () => null, toca: (pm) => E.decidirEstimado(C.id, num, L, pm) }; },
  async extra() { const x = await M.estimado(), E = lib('estimados'); const a = await E.decidirEstimado(x.C.id, x.num, (await q(`select l.id::text from estimate_lines l join operations o on o.id = l.operation_id where o.number = $1`, [x.num])).rows.map((y) => y.id), await x.C.tarjeta()); if (!a.ok) throw new Error('decidirEstimado ' + J(a));
    const fo = (await q1(`insert into media (owner_kind, owner_id, url, w, h, status, uploaded_by) values ('user', $1::text, '/medios/n/x.jpg', 100, 100, 'visible', $1::uuid) returning id::text`, [x.du])).id;
    const e = await E.pedirExtra(x.b, x.num, x.du, { urg: 'now', t: 'Disco', why: 'Está rayado', piezas: [{ n: 'Disco', cents: 7000 }], horas: 0, foto: fo }); if (!e.ok) throw new Error('pedirExtra ' + J(e));
    const previo = (await x.C.pagos()).length; return { ...x, previo, toca: (pm) => E.decidirExtra(x.C.id, x.num, true, pm) }; },
  async cuota(o = {}) { const { b, du } = await negocio('NEG-TIENDA', o.tienda ?? 'lay', []) /* tienda: una propia, aparte de las demás */, LAY = lib('layaway'), C = await persona(), num = `A-${crypto.randomInt(1e8, 1e9)}`;
    const pend = !!o.pend, op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, details, total_cents, pay_mode, confirmed_at, respond_by, client_key, is_test) values ($1, 'hold', 'hzl', $2, $3, $4, $5::jsonb, 10000, $6, case when $4 = 'confirmed' then now() end, case when $4 = 'pending' then now() + interval '1 day' end, gen_random_uuid(), true) returning id::text`, [num, b, C.id, pend ? 'pending' : 'confirmed', pend ? '{"como":"plan"}' : '{}', pend ? 'app' : 'local'])).id;
    const l = (await q1(`insert into layaway_plans (operation_id, city_id, total_cents, down_pct, down_cents, n_payments, every_days, cancel_pct, terms, accepted_version, status, next_due_at) values ($1::bigint, 'hzl', 10000, 20, 2000, 2, 14, 10, '{"es":"x","en":"x"}', 'v', $2, case when $2 = 'active' then now() + interval '10 days' end) returning id::text`, [op, pend ? 'pending' : 'active'])).id;
    if (pend) await q(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status) values ($1::bigint, 0, now(), 2000, 'due'), ($1::bigint, 1, null, 4000, 'due'), ($1::bigint, 2, null, 4000, 'due')`, [l]);
    else await q(`insert into layaway_payments (plan_id, seq, due_at, amount_cents, status, paid_at, paid_where) values ($1::bigint, 0, now(), 2000, 'waived', now(), 'store'), ($1::bigint, 1, now() + interval '10 days', 4000, 'due', null, null), ($1::bigint, 2, now() + interval '24 days', 4000, 'due', null, null)`, [l]);
    if (pend) { const pi = `pi_sim_mot_${id()}`; await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 2000, 0, $2, 'requires_capture', 0, 0, $3, 'manual')`, [pi, `acct_sim_${b}`, o.pm]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method) values ($1::bigint, $2, $3, 'hzl', 'deposit', 'card', $4, 2000, 2000, 0, 'held', 'visa', '4242', now(), true, $5)`, [op, C.id, b, pi, o.pm]); }
    return { C, b, du, num, plan: l, llave: async () => null, toca: (pm) => LAY.pagarCuota(C.id, num, pm, { seq: 1, monto: 4000 }) }; },
  async mercBase() { const x = await negocio('NEG-MERC', 'mer', ['pedidos']); if (!S.mer) { S.mer = true; const { b } = x; await q(`update businesses set subcategory_ids = array['NEG-MERC-17'], address = '1 W Broad St, Hazleton, PA 18201', geo = st_geogfromtext('POINT(-75.9746 40.9584)'), geo_publico = st_geogfromtext('POINT(-75.9746 40.9584)') where id = $1`, [b]);
      await q(`update delivery_settings set pickup = true where business_id = $1`, [b]); await q(`insert into retail_settings (business_id, slot_cap) values ($1, 6) on conflict (business_id) do update set slot_cap = 6`, [b]);
      const it = async (n, c, k, u, st) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, stock_left, sell, status, tax_pct) values ($1, 'shop', $2::jsonb, $3, $4, $5, $6, $7, true, 'live', 0) returning id::text`, [b, J({ es: n, en: n }), c, k, u, st, st === 'qty' ? 9000 : 0])).id;
      S.arroz = await it('Arroz', 2500, 'unid', 'u', 'none'); S.carne = await it('Carne', 1000, 'peso', 'lb', 'none'); S.cola = await it('Cola', 1800, 'unid', 'u', 'qty');
      await q(`insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, min_cajas, escalones) values ($1::bigint, $2, 'hzl', true, 'caja', 24, '{"es":"latas","en":"cans"}', 1, '[]'::jsonb)`, [S.cola, b]);
      await q(`insert into mayoreo_settings (business_id, city_id, enabled, min_cents, local_tarjeta) values ($1, 'hzl', true, 9000, true)`, [b]); } return x; },
  async merc() { const { b, du } = await M.mercBase(), MER = lib('mercado'), C = await persona(), o = await MER.opcionesMercado(b, C.id), hora = o.dias[1].pk.filter((f) => !f.lleno)[(S.nh = (S.nh ?? 0) + 1) % 6].v, x = { C, b, du };
    x.toca = async (pm, clave) => { const p = { negocio: b, clave, lineas: [{ item: S.arroz, q: 1, o: null }], modo: 'pickup', sub: 'call', dia: 'man', hora, regla: o.cargos.regla, pago: { tipo: 'tarjeta', pm } }; if (!x.visto) { const r = await MER.crearPedidoMercado(C.id, p, 'pruebas'); if (!r.vigente) return r; x.visto = { envio: 0, total: r.vigente.total, retener: r.vigente.deposito }; }
      const r = await MER.crearPedidoMercado(C.id, { ...p, visto: x.visto }, 'pruebas'); if (r.ok) x.num = r.numero; return r; };
    await x.toca('pm_sim_visa_4242_nadie', id()).catch(() => 0); // solo para aprender el monto: esa tarjeta no es suya y no retiene nada
    x.llave = async (no) => (await K.darLlave(C.id, 'mercado', b, no ? { no } : null)).clave; return x; },
  // el peso: pedido de 2 lb aceptado, cobro original vivo; pesó 3 lb y pide el OK por más
  async peso(o = {}) { const { b, du } = await M.mercBase(), MER = lib('mercado'), C = await persona(), num = `M-${crypto.randomInt(1e8, 1e9)}`, lb = o.lb ?? 3, pm = o.pm ?? await C.tarjeta(o.l4), pi = `pi_sim_mot_${id()}`;
    await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 2200, 0, $2, 'requires_capture', 0, 0, $3, 'manual')`, [pi, `acct_sim_${b}`, pm]);
    const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status) values ($1, 'market_order', 'hzl', $2, $3, 'confirmed', 'preparando', 'accepted', 'pickup', now() + interval '2 hours', '{"est_cents":2000,"sub":"similar"}', 2000, 2000, 'app', gen_random_uuid(), true, 'held') returning id::text`, [num, b, C.id])).id;
    const l = (await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, $2, '{"es":"Carne","en":"Beef"}', 1, 1000, 2000, 0, '[]', 2) returning id::text`, [op, S.carne])).id;
    await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method) values ($1::bigint, $2, $3, 'hzl', 'full', 'card', $4, 2200, 2200, 0, 'held', 'visa', '4242', now(), true, $5)`, [op, C.id, b, pi, pm]);
    const fo = (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', $1::text, $2, $1::text::uuid, 'visible', true) returning id::text`, [du, `privado/mot-${id()}.jpg`])).id;
    let r = await MER.pesarLinea(b, num, l, lb, fo, du); if (r.ok) r = await MER.pasoMercado(b, num, lb > 2.2 ? 'mas' : 'mandar', du); if (!r.ok) throw new Error('pesar ' + J(r));
    return { C, b, du, num, previo: 1, pi, llave: async () => null, toca: () => MER.aprobarPeso(C.id, num, { total: lb * 1000, ...(lb > 2.2 ? { deposito: lb * 1000 - 2200 } : {}) }) }; },
  async mayor() { const { b, du } = await M.mercBase(), MA = lib('mayoreo'), CM = lib('mayoreo-comun'), C = await persona(), cat = await MA.catalogoMayoreo(b, C.id), dia = cat.dias.at(-1), k = cat.cargos, s = CM.sumar([{ q: 10, unit: 1800, tax: cat.productos.find((p) => p.id === S.cola).tax }]), serv = Math.min(k.max, Math.max(k.min, Math.floor((s.sub * k.bp + 5000) / 10000)));
    const x = { C, b, du, llave: async (no) => (await K.darLlave(C.id, 'mercado', `may:${b}`, no ? { no } : null)).clave };
    x.toca = async (pm, clave) => { const r = await MA.crearPedidoMayoreo(C.id, { negocio: b, clave, lineas: [{ item: S.cola, q: 10, visto: 1800 }], modo: 'pickup', fecha: dia.fecha, hora: dia.recoger[2], pago: { tipo: 'tarjeta', pm }, regla: k.regla, total: s.sub + s.tax + serv + (s.sub < k.bajo ? k.pequeno : 0) }, 'pruebas'); if (r.ok) x.num = r.numero; return r; }; return x; },
};
// ── los que piden con llave de la pantalla: el local de noche, la matrícula, la fiesta y la tienda ──
Object.assign(M, {
  async noche() { const { b, du } = await negocio('NEG-NOCHE', 'noc', ['svc', 'rsv']), N = lib('noche-reservas'), G = lib('noche-comun'), C = await persona();
    if (!S.noc) { await q(`update business_hours set ranges = '[["18:00","04:00"]]' where business_id = $1`, [b]); await q(`insert into noche_settings (business_id, city_id, cover_cents) values ($1, 'hzl', 1000) on conflict (business_id) do update set cover_cents = 1000`, [b]);
      S.noc = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs, deposit_cents) values ($1, 'svc', '{"es":"Mesa","en":"Table"}', 20000, 'mesa', true, 'live', '{"pax":10,"tables":90,"cov":true}', 5000) returning id::text`, [b])).id; }
    const n = (await N.bookingNoche(b, S.noc, null)).noches.filter((z) => z.abre)[1], h = n.slots[2], visto = G.montosNoche({ gratis: false, hr: false, cents: 20000, cover: n.cover, after: n.after, llega: h, cov: true, pax: 4 }, 5000), x = { C, b, du, llave: async () => id() };
    x.toca = async (pm, clave) => { const r = await N.reservarNoche(C.id, b, { svc: S.noc, noche: n.fecha, llega: h, pax: 4, clave, pm, visto }, 'pruebas'); if (r.ok) x.num = r.numero; return r; };
    x.confirma = () => N.responderMesa(b, x.num, 'confirmar', du); return x; },
  async insc() { const { b, du } = await negocio('NEG-EDU', 'edu', ['svc', 'citas', 'insc']), I = lib('inscripciones'), C = await persona();
    if (!S.edu) { S.edu = await item(b, 'Curso', 24000, 'curso'); await q(`update items set deposit_cents = 5000 where id = $1::bigint`, [S.edu]);
      S.gru = (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, purpose) values ($1, 'hzl', $2::bigint, '{"es":"Grupo","en":"Group"}', current_date + 12, current_date + 72, 90, 'insc') returning id::text`, [b, S.edu])).id; }
    const x = { C, b, du, llave: async () => id() }; x.toca = async (pm, clave) => { const r = await I.inscribirme(C.id, b, { svc: S.edu, grupo: S.gru, para: 'yo', clave, pm, visto: { total: 24000, deposito: 5000 } }, 'pruebas', null); if (r.ok) x.num = r.numero; return r; };
    x.confirma = () => I.responderInsc(b, x.num, 'confirmar', du); return x; },
  async fiesta() { const { b, du } = await negocio('NEG-FIESTA', 'fie', ['svc', 'citas']), X = lib('fiestas-reservas'), C = await persona();
    if (!S.fie) { await q(`insert into fiesta_settings (business_id, deposit_cents, events_per_day) values ($1, 20000, 20)`, [b]); await q(`update businesses set subcategory_ids = coalesce((select subcategory_ids from businesses where id = 'salon-imperial'), subcategory_ids) where id = $1`, [b]);
      S.fie = await item(b, 'Paquete', 80000, 'pack', '{"h":1}'); S.fd = 40; }
    const day = hoyCiudad(undefined, new Date(Date.now() + S.fd++ * 864e5)), x = { C, b, du, llave: async () => id() };
    x.toca = async (pm, clave) => { const r = await X.pedirFecha(C.id, b, { svc: S.fie, day, m: 720, e: X.EVT ? X.EVT[0][0] : 'quince', g: 40, donde: null, clave, pm, visto: { total: 80000, deposito: 20000 }, vistoCancel: 90 }, 'pruebas', null); if (r.ok) x.num = r.numero; return r; };
    x.confirma = () => X.responderFecha(b, x.num, 'confirmar', du); return x; },
  // La tienda: con envío, pagado en línea para recoger, o en un plan de pagos.
  async tienda(como) { const { b, du } = await negocio('NEG-TIENDA', 'tie', ['shop', 'pedidos']), AP = lib('apartados'), LAY = lib('layaway'), C = await persona();
    if (!S.tie) { await q(`update delivery_settings set pickup = true, delivery = false, ship = true, ship_fee_cents = 500, ship_free_over_cents = 0, ship_days = '3-5' where business_id = $1`, [b]);
      await q(`insert into retail_settings (business_id, pay_pickup, layaway, lay_down_pct, lay_payments, lay_every_days, lay_cancel_pct) values ($1, true, true, 20, 2, 14, 10)`, [b]);
      S.tie = {}; for (const [k, c, sk] of [['suelto', 5000, null], ['plan', 9000, 'plan']]) S.tie[k] = (await q1(`insert into items (business_id, module, name, price_cents, tax_pct, sell, status, stock_mode, stock_left, shop_kind) values ($1, 'shop', '{"es":"Camisa","en":"Shirt"}', $2, 0, true, 'live', 'qty', 500, $3) returning id::text`, [b, c, sk])).id; }
    const d = [...(await AP.opcionesApartar(b, C.id)).dias].find((z) => z.horas.length > 0), dir = (await q1(`insert into user_addresses (user_id, label, street, zip, city_id, state) values ($1, 'casa', '12 W Broad St', '18201', 'hzl', 'PA') returning id::text`, [C.id])).id;
    const regla = como === 'plan' ? await LAY.reglaPlan(b) : null, cu = regla && LAY.cuotas(9000, regla), x = { C, b, du, llave: async () => id() };
    x.toca = async (pm, clave) => { const r = await AP.apartar(C.id, { negocio: b, clave, lineas: [{ item: S.tie[como === 'plan' ? 'plan' : 'suelto'], qty: 1, v: null }], ...(como === 'envio' ? { envio: { pm, dir }, visto: 6500 } : como === 'plan' ? { plan: { pm, acepto: true, visto: { abono: cu.abono, cuota: cu.pagos[0], regla } }, visto: 9000 } : { dia: d.f, hora: d.horas[0], pago: { pm }, visto: 6000 }) }, 'pruebas'); if (r.ok) x.num = r.numero; return r; };
    x.paso = (que) => AP.apartadoNegocio(b, x.num, que === 'recogio' ? { que, identificacion: true } : { que }, du); return x; },
  envio: () => M.tienda('envio'), pagado: () => M.tienda('pagado'), apartadoPlan: () => M.tienda('plan'),
});
const seguro = (p) => p.catch((e) => ({ ok: false, tiro: String(e.message).slice(0, 160) }));
/* Un pedido con el cargo de servicio encendido: se congela al pedir, así que aquí se pone como si hubiera nacido con él (sin los disparadores, solo en esta base de pruebas). */
const conCargo = async (num, svc) => { if (!/^[A-Z]-\d+$/.test(num)) throw new Error(num); await q(`begin; set local session_replication_role = replica; update operations set service_fee_cents = ${Number(svc)}, margin_rule_id = (select id from margin_rules where city_id = 'hzl' order by effective_from desc, id desc limit 1) where number = '${num}'; commit`); return Number((await q1(`select count(*)::int as n from operations where number = $1 and service_fee_cents = $2::int`, [num, svc])).n); };
const avisos = async (x) => (await q(`select case when user_id = $1::uuid then 'persona' else 'negocio' end as a, tpl, title, body from notifications where user_id = any($2::uuid[]) and ref_id = $3 order by id`, [x.C.id, [x.C.id, x.du], x.num])).rows;
const alertas = async (pagos) => (await q(`select a.subject_id as s, (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) as ult from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = any($1::text[])`, [pagos.flatMap((p) => ['cobrar:' + p.id, 'suelta:' + p.pi])])).rows.filter((a) => !/^resuelta/.test(a.ult ?? ''));
const cierra = () => q(`update businesses set status = 'hidden' where id = any($1::text[])`, [negocios.map((x) => x.b)]).catch(() => undefined);
// Cuenta y termina, como las demás pruebas.
const cuenta = () => { let f = 0, n = 0; const ok = (c, m, d) => { n++; if (c) console.log(`  ✓ ${m}`); else { f++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + J(d).slice(0, 700)}`); } };
  return { ok, corre: async (t) => { try { await t(); } catch (e) { f++; console.log('✗', String(e.stack ?? e).slice(0, 900)); } finally { await cierra(); } console.log(`\n${n - f}/${n} comprobaciones · ${f ? 'FALLA' : 'OK'}`); process.exit(f ? 1 : 0); } }; };
module.exports = { conCargo, q, q1, id, J, dormir, lib, PAS, P, plan, cortaUna, cancela, M, persona, negocio, seguro, avisos, alertas, cuenta };
