// DF (22 dic, «Que baje el cargo») · Mercado de siempre: el cargo de servicio es el MENOR entre el que la persona vio al pedir y la misma cuenta, con la regla que ese pedido congeló,
// sobre lo que de verdad recibe; nunca sube. Con los archivos REALES (mercado, cobros, admin-tx) contra la base de pruebas y una pasarela de mentira, sin servidor. Lo de mayoreo, en prd3-mayoreo.
// En cada caso: lo cobrado, la comisión del negocio, el application_fee, lo que le llega al negocio, lo que se le pidió a la pasarela y lo que dicen las pantallas cuadran al centavo.
// Datos propios (su ciudad «zcg», apagada, con sus reglas; corre dos veces seguidas; no toca la semilla). Uso: node pruebas/e2e/merc-cargo.cjs
const ENT = require('../lib/entorno.cjs');
const { completarPasarela } = require('../lib/pasarela-mentira.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RUN = crypto.randomBytes(4).toString('hex'), B = `merc-cargo-${RUN}`, CIU = 'zcg';
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = (s, v = []) => db.query(s, v), q1 = async (s, v = []) => (await db.query(s, v)).rows[0];
let nPi = 0;
const P = completarPasarela({
  modo: () => 'simulador', cobros: [], liberadas: [], noCobra: new Set(), cliente: async () => null,
  async retener() { return { ok: true, pi: `pi_fake_mcg_${RUN}_mas${++nPi}`, estado: 'retenido', marca: 'visa', ultimos4: '4242', huella: null }; },
  async cobrar(pi, n, fee) { if (this.noCobra.delete(pi)) return { ok: false, codigo: 'red' }; this.cobros.push({ pi, n, fee }); return { ok: true, cobrado: n }; },
  async liberar(pi) { this.liberadas.push(pi); return { ok: true }; },
}, D);
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true }, 'apps/web/lib/pagos/pasarela.ts': { pasarela: P }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false },
  'apps/web/lib/admin.ts': { auditar: async () => undefined }, 'apps/web/lib/soporte.ts': { avisarCaso: async () => undefined } };
const MER = require('../lib/merc-visto.cjs')(cargarApp('apps/web/lib/mercado.ts', S)), C = cargarApp('apps/web/lib/cobros.ts', S), TX = cargarApp('apps/web/lib/admin-tx.ts', S), K = cargarApp('apps/web/lib/margenes-calculo.ts', S);
const usd = (n) => `$${(n / 100).toFixed(2)}`;

(async () => {
  try {
    await q(`insert into cities select (jsonb_populate_record(null::cities, to_jsonb(c) || '{"id":"zcg","name":"Zona Cargo","status":"off"}')).* from cities c where c.id = 'hzl' on conflict (id) do nothing`);
    const persona = async (n) => (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Cargo') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id;
    const U = await persona('Compra'), EQ = await persona('Equipo');
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, $2, 'NEG-MERC', $3, 'active', '{pedidos}')`, [B, CIU, `Mercado cargo ${RUN}`]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
    await q(`insert into delivery_settings (business_id, pickup, delivery, pay_card) values ($1, true, true, true) on conflict (business_id) do update set pay_card = true`, [B]);
    const bp = (await q1(`select margen_comision_hoy($1) as n`, [CIU])).n, com = (sub) => Math.floor((sub * bp + 5000) / 10000);
    // Una regla nueva de su ciudad: la que rige para los pedidos que se hagan desde ahora.
    const regla = async (r) => { const id = (await q1(`insert into margin_rules (city_id, commission_bp, service_bp, service_min_cents, service_max_cents, small_under_cents, small_fee_cents, created_by, reason) values ($1, $2, $3, $4, $5, $6, $7, $8::uuid, 'prueba merc-cargo') returning id::text`,
      [CIU, bp, r.bp, r.min, r.max, r.bajo, r.pequeno, EQ])).id; return { ...r, regla: id }; };
    const R0 = await regla({ bp: 800, min: 99, max: 499, bajo: 1200, pequeno: 200 });
    const foto = async () => (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', $1::text, $2, $1::text::uuid, 'visible', true) returning id::text`, [U, `privado/mcg-${RUN}-${++nPi}.jpg`])).id;
    let n = Number(String(Date.now()).slice(-7));
    // Un pedido ya aceptado y pesado. lineas: [centavos] o [precio por libra, libras pedidas]. ret: lo retenido (por omisión, el total que vio + 10 %).
    const pedido = async (lineas, o = {}) => {
      const r = o.regla ?? R0, sub = lineas.reduce((a, [c, lb]) => a + Math.round(c * (lb ?? 1)), 0), vio = K.cargosDe(r, sub, !o.local), envio = o.envio ?? 0, tot = sub + envio + vio.servicio + vio.pequeno, num = `M-8${String(++n).padStart(8, '0')}`, pi = `pi_fake_mcg_${RUN}_${n}`, ret = o.ret ?? Math.round(tot * 1.1);
      const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, mode, scheduled_at, details, subtotal_cents, delivery_cents, total_cents, pay_mode, client_key, is_test, pay_status, service_fee_cents, small_order_fee_cents, margin_rule_id)
        values ($1, 'market_order', $2, $3, $4::uuid, 'confirmed', 'pesado', $5, now(), jsonb_build_object('est_cents', $6::int), $7, $8, $6::int, $9, gen_random_uuid(), true, $10, $11, $12, $13::bigint) returning id::text`,
        [num, CIU, B, U, envio ? 'delivery' : 'pickup', tot, sub, envio, o.local ? 'local' : 'app', o.local ? null : 'held', vio.servicio, vio.pequeno, o.local ? null : r.regla])).id, L = [];
      for (const [c, lb] of lineas) L.push((await q1(`insert into operation_lines (operation_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, '{"es":"Artículo cargo","en":"Item cargo"}', 1, $2, $3, 0, '[]', $4::numeric) returning id::text`, [op, c, Math.round(c * (lb ?? 1)), lb ?? null])).id);
      const pago = (kind, p, m) => q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, service_cents, status, card_brand, card_last4, held_at, payment_method) values ($1::bigint, $2::uuid, $3, $4, $5, 'card', $6, $7, $7, $8, $8, 'held', 'visa', '4242', now(), 'pm_cargo_visa')`, [op, U, B, CIU, kind, p, m, kind === 'full' ? vio.servicio + vio.pequeno : 0]);
      if (!o.local) { await pago('full', pi, ret); if (o.extra) await pago('extra', `${pi}_x`, o.extra); }
      return { op, num, pi, L, sub, vio, tot, ret: ret + (o.extra ?? 0) };
    };
    const falta = (id) => q(`update operation_lines set status = 'out' where id = $1::bigint`, [id]);
    const pesa = async (id, lb) => q(`update operation_lines set weight_final = $2::numeric, weigh_photo_id = $3::uuid where id = $1::bigint`, [id, lb, await foto()]);
    const totales = async (x) => (await MER.vistaMercado(x.num, { userId: U })).t;
    const libro = async (x) => q1(`select coalesce(sum(amount_cents) filter (where status = 'captured'), 0)::int as monto, coalesce(sum(fee_cents) filter (where status = 'captured'), 0)::int as fee, coalesce(sum(service_cents) filter (where status = 'captured'), 0)::int as serv, count(*) filter (where status = 'held')::int as held, bool_and(service_cents <= fee_cents and amount_cents <= held_cents) as sano from payments where operation_id = $1::bigint`, [x.op]);
    const enTx = async (x) => (await TX.listaTx({ id: EQ, cities: [], ciudadesRol: [], puede: () => true }, { tab: 'all', st: [], q: x.num, pag: 1 })).filas?.[0];
    // Lo que tiene que salir, en todas las cuentas: recibe = subtotal de lo que recibe; servicio y pequeno, los reales.
    const suma = { monto: 0, com: 0, serv: 0, n: 0 };
    const cuadra = async (x, recibe, servicio, pequeno, que, envio = 0) => {
      const antes = await totales(x), total = recibe + envio + servicio + pequeno; await MER.liquidarMercado(x.op);
      const l = await libro(x), t = await totales(x), g = P.cobros.filter((c) => c.pi.startsWith(x.pi) || (x.mas && c.pi === x.mas)), tx = await enTx(x), cg = servicio + pequeno;
      suma.monto += l.monto; suma.com += l.fee - l.serv; suma.serv += l.serv; suma.n += g.length;
      const bien = antes.servicio === servicio && antes.pequeno === pequeno && antes.real === total && t.servicio === servicio && t.pequeno === pequeno && t.real === total && t.cobrado === total && t.liberado === x.ret - total && l.monto === total && l.serv === cg && l.fee === com(recibe) + cg && l.sano && l.held === 0
        && l.monto - l.fee === recibe + envio - com(recibe) && g.reduce((a, c) => a + c.n, 0) === total && g.reduce((a, c) => a + c.fee, 0) === l.fee && tx?.servicio === cg;
      ok(bien, `${que}: vio ${usd(x.vio.servicio + x.vio.pequeno)}, se cobra ${usd(cg)} de cargo y ${usd(total)} en total; al negocio le llegan ${usd(recibe + envio - com(recibe))}`);
      if (!bien) console.log('    ', JSON.stringify({ antes, t, l, g, tx: tx && { servicio: tx.servicio, comision: tx.comision } }));
    };

    console.log('Baja con lo que recibe, y nunca sube');
    let x = await pedido([[3000], [2000]]); await falta(x.L[1]); await cuadra(x, 3000, 240, 0, 'falta un artículo ($50 → $30)');
    x = await pedido([[500, 4]]); await pesa(x.L[0], 3); await cuadra(x, 1500, 120, 0, 'pesa menos ($20 → $15)');
    x = await pedido([[500, 4]], { ret: 3000 }); await pesa(x.L[0], 5); await cuadra(x, 2500, 160, 0, 'pesa más ($20 → $25): el que vio, no sube');
    x = await pedido([[2500], [500]]); await falta(x.L[0]); await cuadra(x, 500, 99, 0, 'cae en el mínimo ($30 → $5), sin pedido pequeño porque no lo tenía');
    x = await pedido([[8000], [2000]]); await falta(x.L[1]); await cuadra(x, 8000, 499, 0, 'sigue en el tope ($100 → $80)');
    x = await pedido([[3000]]); await cuadra(x, 3000, 240, 0, 'recibe todo: el que vio');
    x = await pedido([[2000], [2000]], { envio: 500 }); await falta(x.L[0]); await cuadra(x, 2000, 160, 0, 'con envío ($40 → $20): el envío no cambia', 500);

    console.log('Pedido pequeño');
    x = await pedido([[600], [400]]); await falta(x.L[1]); await cuadra(x, 600, 99, 200, 'lo tenía y recibe menos: sigue igual');
    x = await pedido([[200, 5]], { ret: 2500 }); await pesa(x.L[0], 7); await cuadra(x, 1400, 99, 0, 'lo tenía y recibe más de $12: ya no va');
    x = await pedido([[900], [500]]); await falta(x.L[1]); await cuadra(x, 900, 99, 0, 'no lo tenía y recibe menos de $12: no aparece');

    console.log('Falta todo, y en el local');
    x = await pedido([[2000]], { envio: 500 }); await falta(x.L[0]);
    const nC = P.cobros.length, t0 = await totales(x); await MER.liquidarMercado(x.op);
    ok(t0.real === 0 && t0.servicio === 0 && t0.envio === 0 && P.cobros.length === nC && P.liberadas.includes(x.pi) && (await libro(x)).monto === 0 && (await q1(`select status from payments where operation_id = $1::bigint`, [x.op])).status === 'released', 'falta todo: no se cobra nada, ni cargo ni envío; se suelta entero');
    x = await pedido([[2000]], { envio: 500 }); await falta(x.L[0]); const cie = await MER.pasoMercado(B, x.num, 'listo', U), fin = await q1(`select status, status_detail from operations where id = $1::bigint`, [x.op]);
    ok(cie.ok && fin.status === 'declined' && P.liberadas.includes(x.pi) && (await q1(`select status from payments where operation_id = $1::bigint`, [x.op])).status === 'released' && !(await MER.pasoMercado(B, x.num, 'entregado', U)).ok, 'si no quedó nada, «Listo» no lo manda vacío: el pedido se cierra, se suelta la tarjeta y ya no se puede entregar');
    x = await pedido([[2000]]); await falta(x.L[0]); await q(`insert into change_proposals (operation_id, kind, proposed, side, respond_by, created_by, line_id) values ($1::bigint, 'items', '{"item":"1","name":{"es":"Otro","en":"Other"},"cents":100,"q":1,"tax":0}', 'customer', now() + interval '10 minutes', $2::uuid, $3::bigint)`, [x.op, U, x.L[0]]);
    ok(!(await MER.pasoMercado(B, x.num, 'mandar', U)).ok && (await q1(`select status from operations where id = $1::bigint`, [x.op])).status === 'confirmed', 'con un sustituto esperando su respuesta, no se cierra todavía');
    x = await pedido([[2000], [1000]], { local: true }); await falta(x.L[1]); const tl = await totales(x);
    ok(tl.real === 2000 && tl.servicio === 0 && tl.pequeno === 0 && tl.mas === 0, 'pagando en el local no hay cargo');

    console.log('Dos retenciones y el OK por más peso');
    x = await pedido([[6000], [4000]], { ret: 3000, extra: 3500 }); await falta(x.L[1]); await q(`update operations set details = details || jsonb_build_object('approved_at', now()) where id = $1::bigint`, [x.op]); await cuadra(x, 6000, 480, 0, 'dos retenciones ($100 → $60)');
    x = await pedido([[6000], [4000]], { ret: 3000, extra: 3500 }); await falta(x.L[1]); await q(`update operations set details = details || jsonb_build_object('approved_at', now()) where id = $1::bigint`, [x.op]); P.noCobra.add(`${x.pi}_x`); await MER.liquidarMercado(x.op); const medio = await libro(x);
    ok(medio.monto === 3000 && medio.held === 1, 'la segunda no contesta: queda cobrada la primera');
    const g0 = P.cobros.length; await MER.liquidarMercado(x.op); const l2 = await libro(x), t2 = await totales(x);
    ok(P.cobros.length === g0 + 1 && l2.monto === 6480 && l2.serv === 480 && l2.fee === com(6000) + 480 && l2.sano && t2.servicio === 480 && t2.real === 6480, `el reintento cobra lo que falta, con la comisión y el cargo una sola vez (${usd(l2.fee)})`);
    suma.monto += l2.monto; suma.com += l2.fee - l2.serv; suma.serv += l2.serv; suma.n += 2;
    x = await pedido([[500, 4]], { ret: 2160 }); await pesa(x.L[0], 6); await q(`update operations set details = details || '{"ok_mas":1000}' where id = $1::bigint`, [x.op]);
    const tm = await totales(x), ap = await MER.aprobarPeso(U, x.num), lm = await libro(x);
    ok(tm.mas === 1000 && ap.ok && lm.monto === 3160 && lm.serv === 160 && lm.fee === com(3000) + 160 && lm.held === 0, 'pesa más de lo retenido: el OK es por $10.00 (sin más cargo) y se cobra $31.60');
    suma.monto += lm.monto; suma.com += lm.fee - lm.serv; suma.serv += lm.serv; suma.n += 2;

    console.log('Cada pedido con su regla, y lo cobrado no se toca');
    const viejo = await pedido([[3000], [2000]]), cobrado = await pedido([[3000], [2000]]);
    await falta(viejo.L[1]); await falta(cobrado.L[1]);
    await q(`update payments set status = 'captured', amount_cents = 3400, fee_cents = $2, service_cents = 400, captured_at = now() where operation_id = $1::bigint`, [cobrado.op, com(3000) + 400]);
    await q(`update operations set pay_status = 'captured' where id = $1::bigint`, [cobrado.op]);
    const R1 = await regla({ bp: 1500, min: 200, max: 900, bajo: 5000, pequeno: 500 });
    await cuadra(viejo, 3000, 240, 0, 'pedido hecho con la regla de antes, con otra vigente ahora: la suya (8 %)');
    x = await pedido([[6000], [1000]], { regla: R1 }); await falta(x.L[1]); await cuadra(x, 6000, 900, 0, 'uno con la regla nueva: 15 % y su tope');
    x = await pedido([[6000], [1000]], { regla: R1 }); await falta(x.L[0]); await cuadra(x, 1000, 200, 0, 'y su mínimo, sin pedido pequeño porque no lo tenía');
    const gc = P.cobros.length, tc = await totales(cobrado), rc = await MER.liquidarMercado(cobrado.op), lc = await libro(cobrado), xc = await enTx(cobrado);
    ok(tc.servicio === 400 && tc.real === 3400 && tc.cobrado === 3400 && rc.cobrado === 0 && P.cobros.length === gc && lc.monto === 3400 && lc.serv === 400 && xc.servicio === 400, 'un pedido ya cobrado no se toca: las pantallas dicen los $4.00 que se cobraron');
    suma.monto += lc.monto; suma.com += lc.fee - lc.serv; suma.serv += lc.serv; suma.n += 1;
    await regla({ bp: 800, min: 99, max: 499, bajo: 1200, pequeno: 200 });
    const F = async (base, s = 499, p = 200) => { const r = await q1(`select * from cargos_de_lo_recibido(null, $1, $2, $3)`, [s, p, base]), f = await q1(`select servicio_bp as bp, servicio_min as min, servicio_max as max, pequeno_bajo as bajo, pequeno_cargo as pequeno from margen_vigente(null)`), k = K.cargosDe(f, base, true); return r.servicio === Math.min(s, k.servicio) && r.pequeno === Math.min(p, k.pequeno); };
    ok((await Promise.all([0, 1, 1199, 1200, 1237, 1238, 5006, 5007, 6237, 90000].map((b) => F(b)))).every(Boolean) && (await F(5000, 0, 0)), 'sin regla de la ciudad, la de fábrica; la base y la app hacen la misma cuenta en los bordes');

    console.log('Cobros del panel: la semana suma lo mismo');
    const w = (await C.cobrosPanel(B)).semana;
    ok(w.n === suma.n && w.cobrado === suma.monto && w.comision === suma.com && w.servicio === suma.serv && w.neto === suma.monto - suma.com - suma.serv, `${w.n} cobros: ${usd(w.cobrado)} − comisión ${usd(w.comision)} − cargo ${usd(w.servicio)} = ${usd(w.neto)}`);
    if (fallas) console.log('    ', JSON.stringify({ w, suma }));
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await q(`update businesses set status = 'suspended' where id = $1`, [B]).catch(() => undefined); await db.end().catch(() => undefined); }
  console.log(`\n${fallas ? '✗' : '✓'} merc-cargo: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
