// MER-0b · El pedido del mercado, en el servidor, con los archivos REALES, el papel de la app en la base (RLS) y el simulador de la pasarela: el «OK por más» con plazo, «no lo cambies», el plazo con el
// local abierto y el tope por persona, Gratis y sin envío, DoorDash en el carrito y al despachar, los pedidos que nadie cierra y la marca EBT.
// Precondiciones propias; `reparto.drive` se enciende solo para su bloque y se devuelve como estaba. Vale en una base recién sembrada y dos veces seguidas.
// Uso: node pruebas/e2e/mer0-envio-servidor.cjs [parte del título de un bloque]
const ENT = require('../lib/entorno.cjs');
const crypto = require('crypto');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
if (!ENT.DBURL || !process.env.DATABASE_URL_APP) { console.error('✗ faltan DATABASE_URL y DATABASE_URL_APP (corre pruebas/servir/base.sh)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m, x) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${x === undefined ? '' : ` · ${JSON.stringify(x)}`}`); } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// La dueña prepara y mira; el código entra como la app.
const DB = cargar('apps/web/lib/db.ts'), due = DB.db();
process.env.DATABASE_URL = process.env.DATABASE_URL_APP;
const D = cargar('apps/web/lib/db.ts'), app = D.db();
const q = async (s, v = []) => (await due.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const avisados = [], anota = async (_a, t, v) => { avisados.push([t, v]); return true; };
const avisos = { avisar: anota, avisarNegocio: anota, avisarMuchos: async () => undefined, avisarEntregado: async () => undefined };
const SIM = completarPasarela({}, D), g = { alRetener: null, alCobrar: null, noCobra: false };
const P = completarPasarela({
  async retener(x) { const r = await SIM.retener(x); const f = g.alRetener; g.alRetener = null; if (f) await f(x); return r; },
  async cobrar(pi, n, fee) { if (g.noCobra) return { ok: false, codigo: 'red' }; const f = g.alCobrar; g.alCobrar = null; if (f) await f(); return SIM.cobrar(pi, n, fee); },
}, D);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': { ...cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), pasarela: P }, 'next/cache': { revalidatePath() {} },
  'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }, 'apps/web/lib/entorno.ts': { ENTORNO: 'pruebas' } };
const COB = cargarApp('apps/web/lib/cobros.ts', S); S['apps/web/lib/cobros.ts'] = COB;
const VER = cargarApp('apps/web/lib/pagos/verificacion.ts', S); S['apps/web/lib/pagos/verificacion.ts'] = VER;
const MER = cargarApp('apps/web/lib/mercado.ts', S); S['apps/web/lib/mercado.ts'] = MER;

const ACC = cargarApp('apps/web/lib/acceso-db.ts', S);
const RUN = crypto.randomBytes(4).toString('hex'), B = `mer0b-${RUN}`, ops = [], personas = [];
let U, DUENA, NUM = Number(String(Date.now()).slice(-7)), CARNE, ARROZ, JABON, TABACO, CARO, MEDIO, PAPA;
const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Mer0') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id; personas.push(id); return id; };
const foto = async () => (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', $1::text, $2, $1::text::uuid, 'visible', true) returning id::text`, [DUENA, `privado/mer0-${RUN}-${crypto.randomBytes(6).toString('hex')}.jpg`])).id;
/* Un pedido aceptado: 2 lb de carne a $10/lb (estimado $20) y lo retenido en el simulador ($22 si no se dice otra cosa). `uni`: además, algo de $5 por unidad. */
async function pedido(o = {}) {
  const num = `M-7${String(++NUM).padStart(8, '0')}`, pi = `pi_sim_mer0_${RUN}_${num}`, ret = o.ret ?? 2200, local = !!o.local, pm = `pm_sim_visa_${o.l4 ?? '4242'}`;
  if (!local) await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, 'requires_capture', 0, 0, $4, 'manual')`, [pi, ret, `acct_sim_${B}`, pm]);
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status)
    values ($1, 'market_order', 'hzl', $2, $3, 'confirmed', 'preparando', 'accepted', 'pickup', now() + interval '2 hours', $4::jsonb, 2000, 2000, $5, gen_random_uuid(), true, $6) returning id::text`,
  [num, B, U, JSON.stringify({ est_cents: 2000, sub: o.sub ?? 'similar' }), local ? 'local' : 'app', local ? null : 'held'])).id;
  ops.push(op);
  const L = [(await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, $2, '{"es":"Carne mer0","en":"Beef mer0"}', 1, 1000, 2000, 0, '[]', 2) returning id::text`, [op, CARNE])).id];
  if (o.uni) L.push((await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2, '{"es":"Arroz mer0","en":"Rice mer0"}', 1, 500, 500, 0, '[]') returning id::text`, [op, ARROZ])).id);
  if (!local) await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
    values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, $5, $5, 0, 'held', 'visa', $6, now(), true, $7)`, [op, U, B, pi, ret, o.l4 ?? '4242', pm]);
  return { num, op, L };
}
const pesa = async (m, lb, i = 0, f) => MER.pesarLinea(B, m.num, m.L[i], lb, f ?? await foto(), DUENA);
const paso = (m, p) => MER.pasoMercado(B, m.num, p, DUENA);
const aprueba = (m, total, deposito) => MER.aprobarPeso(U, m.num, total === undefined ? undefined : { total, ...(deposito ? { deposito } : {}) });
const vista = (m) => MER.vistaMercado(m.num, { userId: U });
const est = (m) => q1(`select status as st, status_detail as d, details as det from operations where id = $1::bigint`, [m.op]);
const libro = (m) => q(`select id::text, kind as k, seq::int, status as st, amount_cents::int as amt, held_cents::int as held, fee_cents::int as fee, stripe_payment_intent as pi from payments where operation_id = $1::bigint order by payments.id`, [m.op]);
// Lo que de verdad pasó con la tarjeta: lo cobrado y lo que sigue retenido, en la pasarela (también lo que la base no sabe: las retenciones de más van por su llave).
const tarjeta = (m) => q1(`select coalesce(sum(captured_cents - refunded_cents), 0)::int as paga, coalesce(sum(amount_cents) filter (where status = 'requires_capture'), 0)::int as viva from sim_intents
  where id in (select stripe_payment_intent from payments where operation_id = $1::bigint) or id like 'pi_sim_merc-mas-' || $1 || '-%'`, [m.op]);
const cuantos = (t, n0) => avisados.slice(n0).filter((a) => a[0] === t).length;
/* Pesa, manda (o pide el OK por más) y dice lo que la persona ve. */
async function mandado(o = {}, lb = 2) { const m = await pedido(o); let r = await pesa(m, lb); if (r.ok) r = await paso(m, o.mas ? 'mas' : 'mandar'); if (!r.ok) throw new Error(JSON.stringify(r)); return m; }
const propon = async (m, i = 0, item = JABON) => { const r = await MER.noHay(B, m.num, m.L[i], item, DUENA); if (!r.ok) throw new Error(JSON.stringify(r)); return (await vista(m)).props.at(-1).id; };

const DDSP = cargarApp('apps/web/lib/drive-despacho.ts', S), DDIN = cargarApp('apps/web/lib/drive-dinero.ts', S), DCLI = cargarApp('apps/web/lib/drive-cliente.ts', S), TARDE = cargarApp('apps/web/lib/entrega-tarde.ts', S), CXP = cargarApp('apps/web/lib/pedido-cancelar.ts', S);
const cancelaNeg = (m) => CXP.cancelarAceptadoNegocio({ negocio: B, numero: m.num, userId: DUENA, motivo: 'agotado', texto: '', puedeDrive: true });
const pasa = (m, min) => q(`update operations set details = jsonb_set(details, '{weighed_at}', to_jsonb(now() - make_interval(mins => $2::int))) where id = $1::bigint`, [m.op, min]);
/* Lo que manda la pantalla: con lo que dan las opciones. */
async function envia(o = {}) {
  const O = await MER.opcionesMercado(B, o.u ?? U), d = O.dias[1], F = o.modo === 'delivery' ? d.dl : d.pk;
  return MER.crearPedidoMercado(o.u ?? U, { negocio: B, clave: o.clave ?? crypto.randomUUID(), lineas: o.lineas ?? [{ item: ARROZ, q: 3 }], modo: o.modo ?? 'pickup', sub: o.sub ?? 'call', dia: 'man', hora: F[0].v, pago: o.modo === 'delivery' || o.pm ? { tipo: 'tarjeta', pm: 'pm_sim_visa_4242' } : { tipo: 'local' },
    direccion: O.dir?.id ?? null, regla: O.cargos?.clave ?? O.cargos?.regla ?? null, reglaEntrega: o.reglaEntrega ?? null, avisosDrive: o.avisosDrive, visto: o.visto ?? { envio: 5000, total: 90000, retener: 90000 } }, 'pruebas').then((r) => { if (!r.ok && o.modo !== 'delivery' && !o.u) console.log('   ', JSON.stringify(r)); return r; });
}
const deNum = (n) => { if (!n) throw new Error('no nació el pedido'); return q1(`select id::text, status as st, status_detail as d, delivery_cents::int as envio, respond_by, sent_at, answer_from from operations where number = $1`, [n]); };
const quita = (n) => q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'user', sent_at = sent_at - interval '2 days' where number = $1`, [n]);

const BLOQUES = [
  ['1 · El OK por más tiene plazo (S10)', async () => {
    const m = await mandado({ mas: true }, 3), n0 = avisados.length;
    await pasa(m, 4); await MER.vencerMercado({ numero: m.num }); ok(avisados.length === n0 && (await vista(m)).okMas === 800, 'a los 4 minutos no pasa nada');
    await pasa(m, 6); await MER.vencerMercado({ negocio: B }); await MER.vencerMercado({ negocio: B }); ok(cuantos('merc_rec_mas', n0) === 1, 'a los 5, un recordatorio y solo uno', avisados.slice(n0));
    const vio = await vista(m); ok(!!vio.okMasVence, 'la pantalla sabe hasta cuándo contestar');
    await pasa(m, 11); await MER.vencerMercado({}); await MER.vencerMercado({ numero: m.num });
    let v = await vista(m), t = await tarjeta(m), L = await libro(m);
    ok(cuantos('merc_mas_venc', n0) === 1 && cuantos('biz_merc_mas_venc', n0) === 1 && v.noMas && v.noMasSolo && v.okMas === null, 'a los 10 vence, por el barrido: un aviso a cada uno y ya no se pide', avisados.slice(n0));
    ok(t.paga === 0 && t.viva === 2200 && L.length === 1, 'el silencio no cobra ni retiene más', [t, L]);
    const r = await aprueba(m, 3000, 800); ok(!r.ok && (await tarjeta(m)).paga === 0, 'el toque que llega tarde no cobra', r);
    ok((await pesa(m, 2)).ok && (await paso(m, 'mandar')).ok, 'el mercado corta a lo retenido y lo manda otra vez');
    v = await vista(m); ok(!v.noMas && !v.noMasSolo && v.t.real === 2000 && (await aprueba(m, 2000)).ok && (await tarjeta(m)).paga === 2000, 'y se cobra lo cortado: $20');
    const n1 = avisados.length, x = await mandado({ mas: true, uni: true, ret: 2700 }, 3); await pasa(x, 11); await MER.vencerMercado({ negocio: B });
    ok(cuantos('merc_rec_mas', n1) === 0 && cuantos('merc_mas_venc', n1) === 1, 'si nadie lo miró hasta que venció, no sale el recordatorio de «te quedan minutos»: solo que venció', avisados.slice(n1));
    const dc = await aprueba(x, 3500, 800), dn = await paso(x, 'listo'); ok(/venció el tiempo/.test(dc.msg?.es) && /ran out/.test(dc.msg?.en) && /venció el tiempo/.test(dn.msg?.es) && /ran out/.test(dn.msg?.en), 'a los dos se les dice que se venció, no que dijo que no', [dc, dn]);
    const z = await mandado({ mas: true }, 3); await pasa(z, 11); await MER.vencerMercado({ negocio: B }); if (!(await paso(z, 'mas')).ok) ok(false, 'pedir el OK otra vez'); await MER.noMasMercado(U, z.num);
    const zc = await aprueba(z, 3000, 800), zn = await paso(z, 'listo'); ok(/Dijiste que no/.test(zc.msg?.es) && /Dijo que no/.test(zn.msg?.es), 'y si después contesta que no, sí se dice que dijo que no', [zc, zn]);
    const nh = await MER.noHay(B, x.num, x.L[1], null, DUENA); ok(nh.ok, 'o quita algo', nh);
    const mal = []; for (let i = 0; i < 6; i++) { const y = await mandado({ mas: true }, 3); await pasa(y, 11); const F = [() => aprueba(y, 3000, 800), () => MER.vencerMercado({ negocio: B })]; const R = await Promise.all((i % 2 ? F.reverse() : F).map((f) => f())), a = R[i % 2 ? 1 : 0], e = await est(y), tt = await tarjeta(y);
      if (a.ok ? tt.paga !== 3000 || e.det.ok_mas_no : tt.paga !== 0 || tt.viva !== 2200) mal.push([a, e.det, tt]); }
    ok(!mal.length, 'contestar y vencer a la vez: gana uno solo y el dinero va con él', mal[0]);
  }],
  ['2 · «No lo cambies» (S5)', async () => {
    const m = await pedido({ sub: 'no', uni: true, ret: 3000 }); let r = await MER.noHay(B, m.num, m.L[1], JABON, DUENA);
    ok(!r.ok && /no le cambien nada/.test(r.msg.es) && !(await vista(m)).props.length, 'el servidor no deja proponerle otro', r);
    r = await MER.noHay(B, m.num, m.L[1], null, DUENA); ok(r.ok, 'quitarlo sí');
  }],
  ['3 · Plazo y tope', async () => {
    await q(`delete from business_hours where business_id = $1`, [B]); for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","24:00"]]'::jsonb)`, [B, d]);
    let r = await envia(), o = await deNum(r.numero), esp = (await q1(`select extract(epoch from vence - now())::int as s from plazo_negocio($1, now(), 10)`, [B])).s, real = Math.round((new Date(o.respond_by) - new Date(o.sent_at)) / 1000);
    ok(r.ok && Math.abs(real - esp) < 20, 'el plazo es el que cuenta la base (10 minutos con el local abierto)', [real, esp]);
    let v = await MER.vistaMercado(r.numero, { userId: U }); ok(v.plazo?.hasta?.h, 'y la pantalla lee la hora guardada', v.plazo); await quita(r.numero);
    // Cerrado ahora: abre dentro de unas horas (la franja de hoy que ya pasó y la de mañana entera).
    const hh = Number((await q1(`select to_char(now() at time zone 'America/New_York', 'HH24') as h`)).h), ab = hh < 12 ? '14:00' : '01:00', ci = hh < 12 ? '23:00' : '11:00';
    await q(`update business_hours set ranges = $2::jsonb where business_id = $1`, [B, JSON.stringify([[ab, ci]])]);
    r = await envia(); o = await deNum(r.numero); const abre = (await q1(`select abre from plazo_negocio($1, now(), 10)`, [B])).abre;
    ok(r.ok && new Date(o.respond_by) - new Date(abre) >= 9 * 6e4 && new Date(o.answer_from) > new Date(), 'cerrado: el plazo empieza cuando abre', [o.respond_by, abre]);
    await MER.vencerMercado({ negocio: B }); ok((await deNum(r.numero)).st === 'pending', 'y no vence mientras está cerrado'); await quita(r.numero);
    await q(`update business_hours set ranges = '[["00:00","24:00"]]'::jsonb where business_id = $1`, [B]);
    const u2 = await persona('Muchos'), clave = crypto.randomUUID(), N = []; let ult; for (let i = 0; i < 8; i++) { ult = await envia({ u: u2, clave: i ? undefined : clave }); if (!ult.ok) break; N.push(ult.numero); }
    ok(!ult.ok && N.length >= 1 && N.length <= 6, `el tope por persona corta en ${N.length}`, ult);
    const otra = await envia({ u: u2, clave }); ok(otra.ok && otra.numero === N[0], 'la misma llave repetida devuelve su pedido, aun con el tope lleno', otra); for (const n of N) await quita(n);
  }],
  ['4 · Gratis y sin envío (D5)', async () => {
    const cap = (await q1(`select cfg_int('free_ops_cap') as n`)).n;
    await q(`update business_stats_cache set plan = 'free' where business_id = $1`, [B]);
    let O = await MER.opcionesMercado(B, U); ok(O && !O.paro, 'un Gratis toma pedidos hasta su tope');
    await q(`insert into operations (number, kind, city_id, business_id, user_id, status, mode, scheduled_at, subtotal_cents, total_cents, pay_mode, client_key, is_test, confirmed_at, free_quota_month) select 'M-6' || lpad((${++NUM * 1000}::bigint + g)::text, 11, '0'), 'market_order', 'hzl', $1, $2, 'done', 'pickup', now(), 100, 100, 'local', gen_random_uuid(), true, now(), to_char(now() at time zone 'America/New_York', 'YYYY-MM') from generate_series(1, $3::int) g`, [B, DUENA, cap]);
    O = await MER.opcionesMercado(B, U); const r = await envia({ u: await persona('Tarde') });
    ok(O.paro && !r.ok, 'lleno: la pantalla lo dice y el servidor también', [O.paro, r]);
    const PUB = cargarApp('apps/web/lib/merc-publico.ts', S), pub = await PUB.mercPublico(B); ok(pub && !pub.ord && pub.lleno && pub.prods.length > 0, 'y su página no ofrece pedir, dice por qué y sigue enseñando sus productos', [pub?.ord, pub?.lleno]);
    const PIDE = cargarApp('apps/web/lib/pide-en-app.ts', S); ok(!(await PIDE.recibenPedidos([B])).has(B), 'ni las listas dicen «Ordenar»');
    await q(`delete from operations where business_id = $1 and user_id = $2 and status = 'done'`, [B, DUENA]); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]);
    await q(`update delivery_settings set delivery = true, who = 'team', zone_mi = 5, fee_cents = 400, min_order_cents = 0, free_over_cents = 0 where business_id = $1`, [B]);
    O = await MER.opcionesMercado(B, U); ok(!O.env && O.sinEnvio === 'punto', 'sin su punto en el mapa no se ofrece envío y se sabe por qué', [O.env, O.sinEnvio]);
    const rr = await envia({ modo: 'delivery' }); ok(!rr.ok && /mapa/.test(rr.msg.es) && !/tu dirección/i.test(rr.msg.es), 'el servidor tampoco lo acepta y no culpa a la dirección', rr);
    await q(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)') where id = $1`, [B]); await q(`update stripe_accounts set charges_enabled = false where business_id = $1`, [B]);
    O = await MER.opcionesMercado(B, U); ok(!O.env && O.sinEnvio === 'tarjeta' && !O.tarjeta, 'sin cuenta que cobre no se ofrece envío ni tarjeta', [O.env, O.sinEnvio, O.tarjeta]); ok(await PUB.sinEnvioDe(B) === 'tarjeta', 'el panel dice lo mismo');
    await q(`update stripe_accounts set charges_enabled = true where business_id = $1`, [B]); O = await MER.opcionesMercado(B, U); ok(O.env && O.sinEnvio === null, 'con las dos cosas, sí', O.sinEnvio);
    const PD = await PUB.mercPublico(B); ok(!PD.lleno && PD.ord, 'con Pro no hay tope que decir');
    await q(`update delivery_settings set pickup = false where business_id = $1`, [B]); const li = async () => (await PIDE.recibenPedidos([B])).has(B); const con = await li(); await q(`update businesses set geo = null where id = $1`, [B]); const sin = await li();
    ok(con && !sin, 'un mercado que solo hace envíos sale en las listas si los puede hacer, y sin su punto no', [con, sin]); await q(`update delivery_settings set pickup = true where business_id = $1`, [B]); await q(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)') where id = $1`, [B]);
  }],
  ['5 · DoorDash en el carrito (D1 y lo que no lleva)', async () => {
    await q(`update businesses set geo = st_geogfromtext('POINT(-75.9746 40.9584)') where id = $1`, [B]); await q(`update delivery_settings set delivery = true, who = 'team', zone_mi = 5, fee_cents = 400, min_order_cents = 0, free_over_cents = 0 where business_id = $1`, [B]);
    const f0 = await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`);
    try {
      await q(`insert into user_addresses (user_id, label, street, apt, zip, city_id, is_default, geo, geo_quality) values ($1, 'casa', '420 N Wyoming St', 'Apt 2', '18201', 'hzl', true, st_geogfromtext('POINT(-75.97818 40.95560)'), 'numero')`, [U]);
      ok(!(await MER.opcionesMercado(B, U)).drive, 'apagado: no se menciona');
      await q(`update feature_flags set enabled = true, scope = 'city', cities = array['hzl'] where key = 'reparto.drive'`);
      const g0 = await DDIN.guardarReglaDrive(B, DUENA, { modo: 'fallback', cliente: 'fixed', cargo: 550, desde: 0, rebajado: 0, tope: 800 }, null); if (!g0.ok) throw new Error(JSON.stringify(g0));
      const O = await MER.opcionesMercado(B, U); ok(O.drive && O.env, 'encendido: la pantalla sabe que hay que preguntar');
      const of = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 2000, true, [ARROZ], 0); ok(of?.cargo === 550 && of.clave, 'y el servidor da el cargo de este carrito', of);
      let r = await envia({ modo: 'delivery', avisosDrive: true }); ok(!r.ok && r.cargos && /cargo de entrega cambió/.test(r.msg.es), 'sin la regla que vio no se envía: se enseña el cargo', r);
      r = await envia({ modo: 'delivery', reglaEntrega: of.clave }); ok(!r.ok && !r.cargos && /avisos/.test(r.msg.es), 'sin aceptar los avisos tampoco', r);
      const g1 = await DDIN.guardarReglaDrive(B, DUENA, { modo: 'fallback', cliente: 'fixed', cargo: 700, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [B])).id); if (!g1.ok) throw new Error(JSON.stringify(g1));
      r = await envia({ modo: 'delivery', reglaEntrega: of.clave, avisosDrive: true }); ok(!r.ok && r.cargos && /cargo de entrega cambió/.test(r.msg.es), 'el cargo subió con la pantalla abierta: no se cobra el nuevo', r);
      const o2 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 2000, true, [ARROZ], 0); r = await envia({ modo: 'delivery', reglaEntrega: o2.clave, avisosDrive: true });
      const op = r.ok ? await deNum(r.numero) : null; ok(op?.envio === 700 && !!(await q1(`select 1 as x from operation_drive_splits where operation_id = $1::bigint`, [op?.id ?? 0])), 'con el que vio, sí: el envío es ese y su reparto queda congelado', r);
      // El peso
      const ph = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 2000, true, [CARNE], 51); ok(ph === null, '51 lb con equipo propio: no se ofrece DoorDash (lo lleva el mercado)', ph);
      const g2 = await DDIN.guardarReglaDrive(B, DUENA, { modo: 'always', cliente: 'fixed', cargo: 700, desde: 0, rebajado: 0, tope: 800 }, (await q1(`select (drive_regla_negocio($1)).id::text as id`, [B])).id); if (!g2.ok) throw new Error(JSON.stringify(g2));
      const p2 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 2000, true, [CARNE], 51); ok(/50 (lb|libras)/.test(p2?.soloPickup?.es ?? '') && !p2.clave, 'y si siempre va por DoorDash: solo para recoger, y dice que es por el peso', p2);
      const p3 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 2000, true, [ARROZ, TABACO], 0); ok(/Tabaco mer0b/.test(p3?.soloPickup?.es ?? ''), 'con algo que no lleva, dice cuál', p3);
      // El sustituto
      await MER.pasoMercado(B, r.numero, 'aceptar', DUENA); const ln = (await q1(`select id::text from operation_lines where operation_id = $1::bigint`, [op.id])).id;
      let s = await MER.noHay(B, r.numero, ln, TABACO, DUENA); ok(!s.ok, 'tabaco en lugar de otro: no', s);
      s = await MER.noHay(B, r.numero, ln, CARO, DUENA); ok(!s.ok && /DoorDash/.test(s.msg.es), 'un sustituto con el que DoorDash ya no llevaría el pedido no se propone, y dice por qué', s);
      s = await MER.noHay(B, r.numero, ln, JABON, DUENA); ok(s.ok, 'uno que sí lleva, sí', s);
      // Los sustitutos que ya esperan respuesta cuentan: la persona puede aceptarlos todos.
      const dosLineas = async () => { const of4 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 1800, true, [ARROZ, JABON], 0), r4 = await envia({ modo: 'delivery', reglaEntrega: of4.clave, avisosDrive: true, lineas: [{ item: ARROZ, q: 3 }, { item: JABON, q: 1 }] }); if (!r4.ok) throw new Error(JSON.stringify(r4)); await MER.pasoMercado(B, r4.numero, 'aceptar', DUENA);
        const x = { num: r4.numero, op: (await deNum(r4.numero)).id }; await q(`update operation_lines set qty = 1 where operation_id = $1::bigint`, [x.op]); x.L = (await q(`select id::text from operation_lines where operation_id = $1::bigint order by operation_lines.id`, [x.op])).map((l) => l.id); return x; };
      const tope = (await q1(`select order_max_cents::int as n from drive_city_rules where city_id = 'hzl' order by id desc limit 1`))?.n ?? 30000; await q(`update items set price_cents = $2 where id = $1`, [MEDIO, Math.round(tope * 0.6)]);
      const v1 = await dosLineas(); let a1 = await MER.noHay(B, v1.num, v1.L[0], MEDIO, DUENA), a2 = await MER.noHay(B, v1.num, v1.L[1], MEDIO, DUENA); ok(a1.ok && !a2.ok && /DoorDash/.test(a2.msg.es), 'dos sustitutos que cada uno cabe: el primero sí; el segundo no, porque juntos pasan de lo que DoorDash lleva', [a1, a2]);
      await q(`update change_proposals set respond_by = now() - interval '1 second' where operation_id = $1::bigint`, [v1.op]); a2 = await MER.noHay(B, v1.num, v1.L[1], MEDIO, DUENA); ok(a2.ok, 'si el primero ya venció, el segundo sí', a2); await cancelaNeg(v1);
      const v2 = await dosLineas(); await q(`update operation_lines set weight_est = 30 where id = $1::bigint`, [v2.L[0]]); a1 = await MER.noHay(B, v2.num, v2.L[0], PAPA, DUENA); await q(`update operation_lines set weight_est = 30 where id = $1::bigint`, [v2.L[1]]); a2 = await MER.noHay(B, v2.num, v2.L[1], PAPA, DUENA);
      ok(a1.ok && !a2.ok && /50 (lb|libras)/.test(a2.msg.es), 'y en peso igual: 30 lb y 30 lb no caben en 50', [a1, a2]); await cancelaNeg(v2);
      const m = await pedido(); await q(`update operation_lines set weight_est = 51 where operation_id = $1::bigint`, [m.op]); ok((await q1(`select drive_prohibido_op($1::bigint)->>'motivo' as m`, [m.op])).m === 'peso', 'al despachar se mide el peso del pedido');
      await q(`update operation_lines set weight_est = 2 where operation_id = $1::bigint`, [m.op]); await q(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, status) values ($1::bigint, $2, '{"es":"Tabaco mer0b","en":"Tobacco"}', 1, 300, 300, 0, '[]', 'out')`, [m.op, TABACO]);
      ok(!(await q1(`select drive_prohibido_op($1::bigint) as p`, [m.op])).p, 'lo que no hubo ya no cuenta'); await q(`update operation_lines set status = 'ok' where operation_id = $1::bigint and item_id = $2`, [m.op, TABACO]);
      const pa = (await q1(`select drive_prohibido_op($1::bigint) as p`, [m.op])).p; ok(pa?.motivo === 'articulo' && pa.es === 'Tabaco mer0b', 'y lo que queda y no lleva se dice por su nombre', pa);
      // Se perdió la lectura de «recogido»: la primera que llega es la vuelta a la tienda
      const o3 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 1500, true, [ARROZ], 0), r3 = await envia({ modo: 'delivery', reglaEntrega: o3.clave, avisosDrive: true }); if (!r3.ok) throw new Error(JSON.stringify(r3));
      const m2 = { num: r3.numero, op: (await deNum(r3.numero)).id }, ret = (await libro(m2))[0].held; await MER.pasoMercado(B, m2.num, 'aceptar', DUENA); await q(`update operations set status_detail = 'listo', stage = 'ready' where id = $1::bigint`, [m2.op]);
      const dc = await due.connect(); let dl; try { await dc.query('begin'); await dc.query('set local session_replication_role = replica'); // el viaje ya terminado: sus pasos los prueba dlv9dd10
        dl = (await dc.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, picked_up_at, returned_at) values ('hzl', $1, $2::bigint, 1, $3, 'returned', now(), now()) returning id::text`, [B, m2.op, `tl-mer0b-${RUN}`])).rows[0].id; await dc.query('commit'); } finally { dc.release(); }
      const n0 = avisados.length; await MER.devueltoPorDoorDash(m2.op, dl).catch((e) => ok(false, 'devueltoPorDoorDash: ' + e.message)); await MER.devueltoPorDoorDash(m2.op, dl).catch(() => undefined);
      const e2 = await est(m2), t2 = await tarjeta(m2), otros = avisados.slice(n0);
      ok(e2.st === 'done' && e2.d === 'devuelto' && t2.paga <= ret && cuantos('merc_devuelto', n0) === 1 && cuantos('biz_merc_devuelto', n0) === 1, 'volvió a la tienda: cerrado, y cada aviso sale una sola vez aunque se lea dos', [e2.st, e2.d, t2, otros]);
      // El dinero de lo devuelto: solo si el pedido quedó cerrado así, y aunque se corte entre cerrar y cobrar.
      const vuelta = async () => { const o5 = await DCLI.ofertaDriveCliente(U, B, O.dir.id, 1500, true, [ARROZ], 0), r5 = await envia({ modo: 'delivery', reglaEntrega: o5.clave, avisosDrive: true }); if (!r5.ok) throw new Error(JSON.stringify(r5)); const x = { num: r5.numero, op: (await deNum(r5.numero)).id };
        await MER.pasoMercado(B, x.num, 'aceptar', DUENA); await q(`update operations set status_detail = 'listo', stage = 'ready' where id = $1::bigint`, [x.op]); const c5 = await due.connect();
        try { await c5.query('begin'); await c5.query('set local session_replication_role = replica'); await c5.query(`insert into drive_deliveries (city_id, business_id, operation_id, attempt, external_delivery_id, status, picked_up_at, returned_at) values ('hzl', $1, $2::bigint, 1, $3, 'returned', now(), now())`, [B, x.op, `tl-mer0b-${RUN}-${x.op}`]); await c5.query('commit'); } finally { c5.release(); } return x; };
      const w1 = await vuelta(), rp = (await q1(`insert into delivery_drivers (business_id, user_id, display_name, kind, status) values ($1, $2::uuid, 'Luz Mer0b', 'fixed', 'active') returning id::text`, [B, await persona('Luz')])).id; const toma = await q(`update operations set driver_id = $2::bigint where id = $1::bigint`, [w1.op, rp]).then(() => '', (er) => er.message);
      ok(/el equipo no lo toma/.test(toma), 'lo que DoorDash ya recogió no lo toma otro repartidor (0861)', toma);
      const c6 = await due.connect(); try { await c6.query('begin'); await c6.query('set local session_replication_role = replica'); await c6.query(`update operations set driver_id = $2::bigint where id = $1::bigint`, [w1.op, rp]); await c6.query('commit'); } finally { c6.release(); } // uno que ya lo tenía de antes de esa regla
      const n2 = avisados.length, c1 = await MER.devueltoPorDoorDash(w1.op); let e = await est(w1), t = await tarjeta(w1); ok(!c1 && e.st === 'confirmed' && t.paga === 0 && t.viva > 0 && avisados.length === n2, 'lo lleva ya un repartidor del mercado: no se cierra, no se cobra y no se avisa', [c1, e.st, t]);
      await q(`update operations set driver_id = null where id = $1::bigint`, [w1.op]); g.noCobra = true; const c2 = await MER.devueltoPorDoorDash(w1.op); g.noCobra = false; e = await est(w1); t = await tarjeta(w1); ok(c2 && e.st === 'done' && e.d === 'devuelto' && t.paga === 0, 'se cortó entre cerrar y cobrar: queda cerrado y sin cobrar', [c2, e.st, t]);
      await q(`update operations set done_at = now() - interval '3 days' where id = $1::bigint`, [w1.op]); await MER.devueltoPorDoorDash(w1.op); const t1 = await tarjeta(w1); await MER.devueltoPorDoorDash(w1.op); t = await tarjeta(w1); ok(t1.paga > 0 && t1.viva === 0 && t.paga === t1.paga, 'la vuelta siguiente cobra, aunque pasen días, y una sola vez', [t1, t]);
    } finally { g.noCobra = false; await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [f0.enabled, f0.scope, f0.cities]); }
  }],
  ['6 · Nadie viene, o se quedó preparando (A-1)', async () => {
    const L = await pedido(), P = await pedido(), n0 = avisados.length, suyo = () => avisados.slice(n0).filter((a) => a[0] === 'biz_merc_abierto' && [L.num, P.num].includes(a[1].num)).length;
    await q(`update operations set status_detail = 'listo', stage = 'ready' where id = $1::bigint`, [L.op]); const hace = (h) => q(`update operations set scheduled_at = now() - make_interval(mins => $2::int) where id = any($1::bigint[])`, [[L.op, P.op], h * 60]);
    const alerta = async (m) => (await q1(`select count(*)::int as n from money_alerts where subject_id = $1`, [`abierto:${m.op}`])).n;
    await hace(0.5); await TARDE.barrerMercadoSinCerrar(); ok(suyo() === 0, 'media hora después: nada');
    await q(`update operations set extra_min = 40 where id = any($1::bigint[])`, [[L.op, P.op]]); await hace(1.1); await TARDE.barrerMercadoSinCerrar(); ok(suyo() === 0, 'pidió 40 minutos más: la hora cuenta desde ahí'); await q(`update operations set extra_min = 0 where id = any($1::bigint[])`, [[L.op, P.op]]);
    await TARDE.barrerMercadoSinCerrar(); await TARDE.barrerMercadoSinCerrar(); ok(suyo() === 2 && !(await alerta(L)), 'a la hora: un aviso al mercado por cada uno, y uno solo', avisados.slice(n0));
    await hace(3.1); await TARDE.barrerMercadoSinCerrar(); await TARDE.barrerEntregasTarde(); ok(await alerta(L) === 1 && await alerta(P) === 1, 'a las 3 horas: lo ve el equipo, y el barrido de «en camino» no la toca');
    const SC = (await cargarApp('apps/web/lib/admin-pedidos-cierre.ts', S).pedidosSinCerrar({ cities: [] })).filter((x) => [L.num, P.num].includes(x.num)); ok(SC.every((x) => x.salio === false), 'y en Transacciones no dice que salió', SC);
    const t = await tarjeta(L); ok(t.paga === 0 && t.viva === 2200, 'el barrido no cobra ni suelta nada'); const c = await cancelaNeg(L); ok(c.ok && (await tarjeta(L)).viva === 0, 'el mercado lo cancela: se suelta todo', c);
    await TARDE.barrerMercadoSinCerrar(); const nota = await q1(`select n.action from money_alerts a join money_alert_notes n on n.alert_id = a.id where a.subject_id = $1 order by n.id desc limit 1`, [`abierto:${L.op}`]); ok(nota?.action === 'resuelta_sola', 'y la alerta se cierra sola', nota);
  }],
  ['8 · Cambia de repartidor', async () => {
    const m = await pedido(), rep = async (n) => { const u = await persona(n); return { u, id: (await q1(`insert into delivery_drivers (business_id, user_id, display_name, kind, status) values ($1, $2::uuid, $3, 'fixed', 'active') returning id::text`, [B, u, `${n} Mer0b`])).id }; };
    const A = await rep('Ana'), Z = await rep('Zoe'), pon = (k, u, min) => q(`insert into operation_events (operation_id, kind, actor, actor_id, at) values ($1::bigint, $2, $3, $4, now() - make_interval(mins => $5::int))`, [m.op, k, 'member', u, min]);
    const lleva = (r) => q(`update operations set mode = 'delivery', status_detail = 'listo', stage = 'ready', driver_id = $2::bigint where id = $1::bigint`, [m.op, r.id]);
    const dice = (r, t) => q(`insert into delivery_messages (operation_id, city_id, driver_id, kind, body, sender) values ($1::bigint, 'hzl', $2::bigint, 'texto', $3, 'driver')`, [m.op, r.id, t]);
    const mira = async () => [(await MER.vistaMercado(m.num, { userId: U })).reparto, (await MER.vistaMercado(m.num, { negocio: B })).reparto];
    await lleva(A); await pon('driver_assigned', DUENA, 30); await pon('driver_started', A.u, 25); await pon('driver_arrived', A.u, 20); await dice(A, 'Ya casi llego');
    let [c, p] = await mira(); ok(c.empezo && c.llego && p.empezo && p.llego && c.mensajes[0]?.de === 'Ana', 'la primera va por el pedido, llegó y firma su mensaje', [c, p]);
    await lleva(Z); await pon('driver_assigned', DUENA, 10); [c, p] = await mira();
    ok(c.rep.nombre === 'Zoe' && !c.empezo && !c.llego && !p.empezo && !p.llego, 'pasa a otra: lo que tocó la de antes no cuenta como suyo', [c, p]);
    await dice(Z, 'Voy yo'); await pon('driver_started', Z.u, 5); [c, p] = await mira();
    ok(c.empezo && !c.llego && c.mensajes.map((x) => x.de).join() === 'Ana,Zoe', 'y cada mensaje conserva la firma de quien lo escribió', c.mensajes);
  }],
  ['7 · EBT solo en comida', async () => {
    const cl = async (k) => { await q(`update items set tax_class = $2, ebt = true where id = $1`, [ARROZ, k]); return (await q1(`select ebt from items where id = $1`, [ARROZ])).ebt; };
    ok(!(await cl('general')) && !(await cl('comida_preparada')) && (await cl('comida_casa')) && (await cl('bebida_azucarada')), 'la marca se quita sola en lo que no es comida para la casa ni bebida'); await q(`update items set tax_class = null, ebt = false where id = $1`, [ARROZ]);
  }],
];

async function limpiar() {
  const c = await due.connect();
  try {
    await c.query('begin'); await c.query('set local session_replication_role = replica');
    const O = (await c.query(`select id::text from operations where business_id = $1`, [B])).rows.map((x) => x.id), pid = `(select id from payments where operation_id = any($1::bigint[]))`;
    await c.query(`delete from money_alert_notes where alert_id in (select id from money_alerts where business_id = $1)`, [B]); await c.query(`delete from money_alerts where business_id = $1`, [B]);
    await c.query(`delete from sim_intents where id like $1 or id in (select stripe_payment_intent from payments where operation_id = any($2::bigint[])) or id in (select pi from payment_actions where business_id = $3)`, [`pi_sim_mer0_${RUN}_%`, O, B]);
    for (const x of O) await c.query(`delete from sim_intents where id like 'pi_sim_merc-mas-' || $1 || '-%'`, [x]);
    await c.query(`delete from disputes where business_id = $1`, [B]); await c.query(`delete from payment_actions where business_id = $1`, [B]); await c.query(`delete from refunds where payment_id in ${pid}`, [O]);
    await c.query(`delete from media where uploaded_by = any($1::uuid[])`, [personas]);
    for (const t of ['delivery_messages', 'drive_deliveries', 'operation_drive_splits', 'change_proposals', 'payments', 'order_business_cancellations', 'delivery_codes', 'operation_events', 'operation_lines']) await c.query(`delete from ${t} where operation_id = any($1::bigint[])`, [O]);
    await c.query(`delete from operations where id = any($1::bigint[])`, [O]);
    await c.query(`delete from notif_once where key like any($1::text[])`, [O.flatMap((x) => [`merc_abierto:${x}`, `biz_merc_abierto:${x}`, `merc_devuelto:${x}`, `biz_merc_devuelto:${x}`])]); await c.query(`delete from user_addresses where user_id = any($1::uuid[])`, [personas]);
    for (const t of ['delivery_drivers', 'business_drive_rules', 'items', 'stripe_accounts', 'business_stats_cache', 'delivery_settings', 'retail_settings', 'business_hours']) await c.query(`delete from ${t} where business_id = $1`, [B]);
    await c.query(`delete from staff_members where user_id = any($1::uuid[])`, [personas]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  await q(`delete from businesses where id = $1`, [B]).catch(() => q(`update businesses set status = 'suspended' where id = $1`, [B]));
  await q(`delete from users where id = any($1::uuid[])`, [personas]).catch(() => undefined);
}

(async () => {
  try {
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-MERC', $2, 'active', '{pedidos}')`, [B, `Prueba mer0 ${RUN}`]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [B]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await q(`insert into delivery_settings (business_id, pickup, pay_card) values ($1, true, true) on conflict (business_id) do update set pickup = true, pay_card = true`, [B]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["08:00","20:00"]]'::jsonb)`, [B, d]);
    const item = async (n, cents, kind, tags = []) => (await q1(`insert into items (business_id, module, name, price_cents, shop_kind, unit, stock_mode, sell, status, tax_pct, tags) values ($1, 'shop', $2::jsonb, $3, $4, $5, 'none', true, 'live', 0, $6::text[]) returning id::text`, [B, JSON.stringify({ es: n, en: n }), cents, kind, kind === 'peso' ? 'lb' : 'u', tags])).id;
    CARNE = await item('Carne mer0', 1000, 'peso', ['mar', 'nuez', 'pica']); ARROZ = await item('Arroz mer0', 500, 'unid'); JABON = await item('Frijol mer0', 300, 'unid');
    TABACO = await item('Tabaco mer0b', 300, 'unid'); await q(`update items set restricted = 'tabaco' where id = $1`, [TABACO]);
    CARO = await item('Jamón entero mer0b', 11000, 'unid'); MEDIO = await item('Queso mer0b', 6000, 'unid'); PAPA = await item('Papa mer0b', 100, 'peso'); U = await persona('Cliente'); DUENA = await persona('Dueña');
    const solo = process.argv[2];
    for (const [t, f] of BLOQUES) if (!solo || t.toLowerCase().includes(solo.toLowerCase())) { console.log(t); U = await persona('Cliente'); await f(); } // cada bloque con su persona: los topes por persona no se heredan
  } catch (e) { fallas++; console.error('✗', e); }
  finally { await esperar(50); await limpiar().catch((e) => { fallas++; console.error('✗ limpiar', e.message); }); await due.end(); await app.end(); }
  console.log(`${fallas ? '✗' : '✓'} mer0-envio-servidor: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
