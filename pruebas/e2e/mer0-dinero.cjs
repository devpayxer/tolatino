// MER-0a (Seguridad · S-48, Mercados) · El peso, lo aprobado y lo que se dice del dinero. Con los archivos REALES (mercado, cobros, pesar, verificacion, mi-cuenta, admin-tx…), el papel de
// la app en la base (tolatino_app, con RLS) y el simulador real de la pasarela (sim_intents): cada regla y cada carrera se mira hasta lo que quedó cobrado y retenido en la tarjeta.
//   1 · «Está bien, cobrar» manda lo que la persona ve · 2 · el orden al aprobar y sus carreras · 3 · la retención de más (3-D Secure, dos repesos) · 4 · el tope de lo aprobado
//   5 · corregir un pedido ya mandado · 6 · al enviarlo · 7 · no quedó nada · 8 · Mi cuenta · 9 · Transacciones · 10 · alérgenos · 11 · pesarUna
//   12 · lo que la pasarela no soltó · 13 · la verificación que ya no va · 14 · el proceso cortado · 15 · el terminado no se toca · 16 · dos de más: devolución, disputa y conciliación
// Precondiciones propias (su mercado, sus personas, sus pedidos); al final borra lo suyo. Vale en una base recién sembrada y dos veces seguidas.
// Uso: node pruebas/e2e/mer0-dinero.cjs [parte del título de un bloque]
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
  async liberar(pi) { if (g.caida || g.caidaDe === pi) return { ok: false, codigo: 'red' }; return SIM.liberar(pi); },
  async cobrar(pi, n, fee) { if (g.noCobra) return { ok: false, codigo: 'red' }; const f = g.alCobrar; g.alCobrar = null; if (f) await f(); return SIM.cobrar(pi, n, fee); },
}, D), LIBERAR = P.liberar;
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/pagos/pasarela.ts': { ...cargarApp('apps/web/lib/pagos/pasarela.ts', { 'apps/web/lib/db.ts': D }), pasarela: P }, 'next/cache': { revalidatePath() {} },
  'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }, 'apps/web/lib/entorno.ts': { ENTORNO: 'pruebas' } };
const COB = cargarApp('apps/web/lib/cobros.ts', S); S['apps/web/lib/cobros.ts'] = COB;
const VER = cargarApp('apps/web/lib/pagos/verificacion.ts', S); S['apps/web/lib/pagos/verificacion.ts'] = VER;
const MER = cargarApp('apps/web/lib/mercado.ts', S); S['apps/web/lib/mercado.ts'] = MER;

const ACC = cargarApp('apps/web/lib/acceso-db.ts', S);
const RUN = crypto.randomBytes(4).toString('hex'), B = `mer0-${RUN}`, ops = [], personas = [];
let U, DUENA, NUM = Number(String(Date.now()).slice(-7)), CARNE, ARROZ, JABON;
const SOLA = cargarApp('apps/web/lib/devolucion-sola.ts', S);
const persona = async (n) => { const id = (await q1(`insert into users (phone, first_name, last_name) values ($1, $2, 'Mer0') returning id::text`, [await require('../lib/telefono-libre.cjs').telNuevo(q1), n])).id; personas.push(id); return id; };
const foto = async () => (await q1(`insert into media (owner_kind, owner_id, url, uploaded_by, status, private) values ('user', $1::text, $2, $1::text::uuid, 'visible', true) returning id::text`, [DUENA, `privado/mer0-${RUN}-${crypto.randomBytes(6).toString('hex')}.jpg`])).id;
/* Un pedido aceptado: 2 lb de carne a $10/lb (estimado $20) y lo retenido en el simulador ($22 si no se dice otra cosa). `uni`: además, algo de $5 por unidad. */
async function pedido(o = {}) {
  const num = `M-7${String(++NUM).padStart(8, '0')}`, pi = `pi_sim_mer0_${RUN}_${num}`, ret = o.ret ?? 2200, local = !!o.local, pm = `pm_sim_visa_${o.l4 ?? '4242'}`;
  if (!local) await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, $2, 0, $3, 'requires_capture', 0, 0, $4, 'manual')`, [pi, ret, `acct_sim_${B}`, pm]);
  const op = (await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, stage, mode, scheduled_at, details, subtotal_cents, total_cents, pay_mode, client_key, is_test, pay_status)
    values ($1, 'market_order', 'hzl', $2, $3, 'confirmed', 'preparando', 'accepted', 'pickup', now() + interval '2 hours', $4::jsonb, 2000, 2000, $5, gen_random_uuid(), true, $6) returning id::text`,
  [num, B, U, JSON.stringify({ est_cents: 2000, sub: 'similar' }), local ? 'local' : 'app', local ? null : 'held'])).id;
  ops.push(op);
  const L = [(await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options, weight_est) values ($1::bigint, $2, '{"es":"Carne mer0","en":"Beef mer0"}', 1, 1000, 2000, 0, '[]', 2) returning id::text`, [op, CARNE])).id];
  if (o.uni) L.push((await q1(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct, options) values ($1::bigint, $2, '{"es":"Arroz mer0","en":"Rice mer0"}', 1, 500, 500, 0, '[]') returning id::text`, [op, ARROZ])).id);
  if (!local) await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated, payment_method)
    values ($1::bigint, $2::uuid, $3, 'hzl', 'full', 'card', $4, $5, $5, 0, 'held', 'visa', $6, now(), true, $7)`, [op, U, B, pi, ret, o.l4 ?? '4242', pm]);
  return { num, op, L };
}
const pesa = async (m, lb, i = 0, f) => MER.pesarLinea(B, m.num, m.L[i], lb, f ?? await foto(), DUENA);
const paso = (m, p) => MER.pasoMercado(B, m.num, p, DUENA, p === 'rechazar' ? { m: 'agotado', t: '' } : undefined);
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

/* Un pedido que el mercado todavía no contesta. cobrada: Stripe ya cobró la retención y la base no lo sabe. */
async function porContestar(o = {}) {
  const m = await pedido(o); await q(`update operations set status = 'pending', status_detail = null, stage = null, respond_by = now() + interval '1 hour' where id = $1::bigint`, [m.op]);
  if (o.cobrada) await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [`pi_sim_mer0_${RUN}_${m.num}`]);
  return m;
}
const devs = async (m) => (await q(`select r.amount_cents::int as amt, r.status as st from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint`, [m.op])).map((r) => `${r.amt} ${r.st}`).join(',');
const alEquipo = async (m) => (await q1(`select count(*)::int as n from money_alerts where kind in ('refund_stuck', 'refund_failed', 'hold_stuck') and (detail::text like '%' || $1 || '%' or subject_id in (select 'cobrada:' || id from payments where operation_id = $2::bigint))`, [m.num, m.op])).n;
const deuda = async (m) => (await q1(`select status || ' ' || (told_at is not null) as x from refund_dues where idem_key = $1`, [`sal-${m.num}`]))?.x;
const otraVuelta = async (m) => { await q(`update refund_dues set created_at = now() - interval '10 minutes', next_at = now() where operation_id = $1::bigint`, [m.op]); await SOLA.barrerDeudas(m.num); };
const loQueDijo = (t, n0) => avisados.slice(n0).filter((a) => a[0] === t).map((a) => a[1].dinero?.es ?? '').join('|');

const BLOQUES = [
  ['El mercado no puede: el dinero vuelve solo', async () => {
    // Nada retenido (paga en el mercado).
    let m = await porContestar({ local: true }), n0 = avisados.length, r = await paso(m, 'rechazar');
    ok(r.ok && !r.soltada && r.mensaje.es === 'Listo: el cliente sabe.' && loQueDijo('merc_no', n0).endsWith(' No se cobró nada.') && !/reten/.test(loQueDijo('merc_no', n0)) && await deuda(m) === 'done true', 'nada retenido: ni la pantalla ni el aviso hablan de una retención', [r, loQueDijo('merc_no', n0), await deuda(m)]);
    // Retenida y se suelta.
    m = await porContestar(); n0 = avisados.length; r = await paso(m, 'rechazar'); let t = await tarjeta(m);
    ok(r.ok && !r.soltada && /se soltó la retención de \$22/.test(r.mensaje.es) && /la retención de \$22.* se suelta/.test(loQueDijo('merc_no', n0)) && t.viva === 0 && t.paga === 0 && await deuda(m) === 'done true' && await alEquipo(m) === 0, 'retenida: se suelta y se dice en los dos lados', [r, t, await deuda(m)]);
    // Stripe ya la había cobrado: vuelve sola, una vez, sin nadie del equipo.
    m = await porContestar({ cobrada: true }); n0 = avisados.length; r = await paso(m, 'rechazar'); t = await tarjeta(m);
    ok(r.ok && !r.soltada && /Se le devolvieron \$22/.test(r.mensaje.es) && /Te devolvimos \$22/.test(loQueDijo('merc_no', n0)) && t.paga === 0 && t.viva === 0, 'ya cobrada: vuelve entera y los dos lo leen', [r, loQueDijo('merc_no', n0), t]);
    ok(await devs(m) === '2200 done' && await alEquipo(m) === 0 && await deuda(m) === 'done true', '… una sola devolución y ninguna alerta al equipo', [await devs(m), await alEquipo(m), await deuda(m)]);
    await otraVuelta(m); await Promise.all([otraVuelta(m), MER.repararMercado(B), paso(m, 'rechazar')]);
    ok(await devs(m) === '2200 done' && (await tarjeta(m)).paga === 0 && cuantos('merc_no', n0) === 1 && cuantos('dev_sola', n0) === 0, '… y no se repite, ni el aviso, pase lo que pase después', [await devs(m), avisados.slice(n0).map((a) => a[0])]);
    // La pasarela caída: sigue retenida, se dice, y la próxima vuelta la termina. Con el barrido del mercado y el de las deudas a la vez, una sola vez.
    for (const cobrada of [false, true]) {
      const que = cobrada ? 'pasarela caída y ya cobrada' : 'pasarela caída';
      m = await porContestar({ cobrada }); n0 = avisados.length; g.caida = true; try { r = await paso(m, 'rechazar'); } finally { g.caida = false; }
      ok(r.ok && r.soltada?.e === 'retenida' && r.soltada.monto === 2200 && /todavía no se soltó/.test(loQueDijo('merc_no', n0)) && await deuda(m) === 'open true' && (await est(m)).st === 'declined', `${que}: rechazado, y las dos partes leen que sigue retenida`, [r, loQueDijo('merc_no', n0), await deuda(m)]);
      await Promise.all([otraVuelta(m), MER.repararMercado(B), MER.repararMercado(B)]); await otraVuelta(m); await otraVuelta(m); t = await tarjeta(m);
      const E = (await q1(`select count(*) filter (where kind = 'payment_released')::int as l, count(*) filter (where kind = 'payment_captured')::int as c from operation_events where operation_id = $1::bigint`, [m.op]));
      ok(t.paga === 0 && t.viva === 0 && await devs(m) === (cobrada ? '2200 done' : '') && E.l === (cobrada ? 0 : 1) && E.c === (cobrada ? 1 : 0) && await deuda(m) === 'done true', `… la próxima vuelta lo termina, con los dos barridos a la vez: una sola vez`, [t, await devs(m), E, await deuda(m)]);
    }
  }],
  ['El peso doble', async () => {
    const m = await mandado({ ret: 4400 }), v = await vista(m);
    await pesa(m, 4); // después de mandarlo, el doble
    const r = await aprueba(m, v.t.real), t = await tarjeta(m);
    ok(v.t.real === 2000 && t.paga === 0 && t.viva === 4400 && !r.ok, 'vio $20, el mercado pesó el doble después: el toque no cobra $40', [r, t]);
  }],
  ['1 · Lo que la persona ve', async () => {
    let m = await mandado(), r = await aprueba(m), t = await tarjeta(m), e = await est(m);
    ok(!r.ok && r.cambio && r.vigente?.total === 2000 && t.paga === 0 && t.viva === 2200 && !e.det.approved_at, 'sin decir lo que vio (una pantalla de antes) no cobra: enseña el total', r);
    r = await aprueba(m, 1999); ok(!r.ok && r.cambio && (await tarjeta(m)).paga === 0, 'un centavo menos que lo de ahora: no cobra', r);
    r = await aprueba(m, 2000); t = await tarjeta(m); e = await est(m);
    ok(r.ok && !r.bajo && t.paga === 2000 && t.viva === 0 && e.det.approved_total === 2000, 'lo mismo que vio: cobra $20, suelta el resto y lo aprobado queda escrito', [r, t]);
    m = await mandado(); r = await aprueba(m, 2600); ok(r.ok && r.bajo && (await tarjeta(m)).paga === 2000, 'vio $26 y ahora son $20: cobra $20 y dice que bajó', r);
    m = await mandado({ local: true }); r = await aprueba(m, 2000); ok(!r.ok && !(await est(m)).det.approved_at && (await libro(m)).length === 0, 'el que se paga en el mercado no se aprueba por aquí', r);
    m = await mandado({ mas: true }, 3); const v = await vista(m); r = await aprueba(m, v.t.real);
    ok(v.t.real === 3000 && v.okMas === 800 && !r.ok && r.cambio && r.vigente.deposito === 800 && /se retienen además \$8/.test(r.msg.es) && (await libro(m)).length === 1, 'si se retiene de más, también tiene que haberlo visto', [v.okMas, r]);
    r = await aprueba(m, 3000, 799); ok(!r.ok && (await libro(m)).length === 1, 'y un centavo de menos tampoco vale');
    r = await aprueba(m, 3000, 800); t = await tarjeta(m); ok(r.ok && t.paga === 3000 && t.viva === 0, 'con los dos montos: retiene $8 más y cobra $30', [r, t]);
  }],
  ['2 · Las carreras', async () => {
    // Lo que nunca puede pasar, gane quien gane: cobrar más de lo que vio, cobrar sin aprobar, o dejar algo retenido de un pedido cobrado o cerrado.
    const mal = [], n = { gana: 0, pierde: 0 };
    const mira = async (que, m, visto, r) => {
      const e = await est(m), t = await tarjeta(m), L = await libro(m), ap = !!e.det.approved_at;
      if (r.ok) n.gana++; else n.pierde++;
      if (t.paga > visto || (t.paga > 0 && !ap) || (ap && e.st === 'confirmed' && !t.paga) || (ap && t.viva) || (!ap && L.some((p) => p.k === 'extra' && p.st === 'held')) || (['declined', 'cancelled'].includes(e.st) && (t.viva || t.paga)) || (!ap && e.st === 'confirmed' && t.viva !== L.filter((p) => p.st === 'held').reduce((a, p) => a + p.held, 0))) mal.push([que, r, e.st, e.d, ap, t, L]);
      if (r.ok !== ap) mal.push([que, 'contesta otra cosa', r, ap]);
    };
    const corre = async (que, veces, nuevo, visto, dep, otro) => {
      for (let i = 0; i < veces; i++) { const m = await nuevo(), F = [() => aprueba(m, visto, dep), () => otro(m)]; const R = await Promise.all((i % 2 ? [...F].reverse() : F).map((f) => f())); await MER.repararMercado(B); await mira(que, m, visto, R[i % 2 ? 1 : 0]); }
    };
    const { cancelarAceptadoNegocio } = cargarApp('apps/web/lib/pedido-cancelar.ts', S);
    const cancela = (m) => cancelarAceptadoNegocio({ negocio: B, numero: m.num, userId: DUENA, motivo: 'agotado', texto: '', puedeDrive: true });
    for (const [que, mas] of [['', false], [' con más', true]]) {
      const nuevo = () => mandado(mas ? { mas: true } : { ret: 4400 }, mas ? 3 : 2), vio = mas ? 3000 : 2000, dep = mas ? 800 : 0;
      await corre(`aprobar y pesar${que}`, 6, nuevo, vio, dep, (m) => pesa(m, 4));
      await corre(`aprobar y «no hay»${que}`, 4, nuevo, vio, dep, (m) => MER.noHay(B, m.num, m.L[0], null, DUENA));
      await corre(`aprobar y cancelar${que}`, 6, nuevo, vio, dep, cancela);
    }
    ok(!mal.length && n.gana > 0, `aprobar contra pesar, «no hay» y cancelar, en los dos órdenes (${n.gana} ganó aprobar, ${n.pierde} el otro)`, mal.slice(0, 2));
    { let m = await mandado({ mas: true }, 3); const R = await Promise.all([aprueba(m, 3000, 800), aprueba(m, 3000, 800), aprueba(m, 3000, 800)]), t = await tarjeta(m), L = await libro(m);
      ok(R.every((r) => r.ok) && t.paga === 3000 && t.viva === 0 && L.filter((p) => p.k === 'extra').length === 1, 'tres toques a la vez: una sola retención de más y un solo cobro', [R, L]); }
    { const m = await pedido({ ret: 4400 }); await pesa(m, 2); const [r] = await Promise.all([paso(m, 'mandar'), pesa(m, 4)]), e = await est(m), w = (await q1(`select weight_final::float as w from operation_lines where id = $1`, [m.L[0]])).w;
      ok(r.ok && w === 4 && (e.d === 'preparando' ? !e.det.weighed_at : e.det.weighed_at), 'mandar y pesar a la vez: o se manda el peso nuevo o falta mandarlo', [e, w]); const r2 = await aprueba(m, 2000); ok(!r2.ok && (await tarjeta(m)).paga === 0, 'y el total de antes ya no vale', r2); }
    { let malS = 0; for (let i = 0; i < 6; i++) { const m = await pedido({ uni: true, ret: 6000 }); await pesa(m, 2); const p = await propon(m, 1);
        const F = [() => MER.decidirSustituto(U, m.num, p, true), () => paso(m, 'mandar')], R = await Promise.all((i % 2 ? F.reverse() : F).map((f) => f())), v = await vista(m), e = await est(m), acepta = R[i % 2 ? 1 : 0];
        if (!acepta.ok || v.props.length || v.t.real !== 2300 || (e.d === 'pesado') !== R[i % 2 ? 0 : 1].ok) malS++; }
      ok(!malS, 'aceptar un cambio y mandar a la vez: nunca se manda con el cambio sin contestar'); }
    { const m = await mandado({ mas: true }, 3); g.alRetener = () => q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [m.op]);
      const r = await aprueba(m, 3000, 800), t = await tarjeta(m), L = await libro(m), e = await est(m);
      ok(!r.ok && r.cambio && t.paga === 0 && t.viva === 2200 && L[1]?.st === 'released' && !e.det.approved_at, 'cambió mientras el banco contestaba: lo de más se suelta (también en la pasarela), no cobra y lo dice', [r, t, L]); }
    { const m = await mandado({ mas: true }, 3); let cx; g.alRetener = () => { cx = cancela(m); }; const r = await aprueba(m, 3000, 800); await cx; await MER.repararMercado(B); const t = await tarjeta(m), e = await est(m);
      ok(e.st === 'cancelled' && t.paga === 0 && t.viva === 0 && (r.ok || !e.det.approved_at), 'el mercado lo cancela mientras se retiene lo de más: todo vuelve, también lo recién retenido', [r, t, e.st]); }
    { const m = await mandado(); await q(`update operations set details = details || '{"ok_mas_no": "x", "ok_mas": 1}' where id = $1::bigint`, [m.op]); const r = await aprueba(m, 2000); ok(!r.ok && (await tarjeta(m)).paga === 0, 'después de «No, que corten», el peso de antes no se cobra', r); }
  }],
  ['3 · La retención de más', async () => {
    let m = await mandado({ mas: true }, 3);
    // Primer repeso: el OK se retiene y el mercado corrige antes de anotarlo; segundo: se vuelve a pedir y otra vez igual; al tercero, sale.
    const corta = () => q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [m.op]);
    for (const lb of [3, 3]) { g.alRetener = corta; await aprueba(m, 3000, 800); await pesa(m, lb); const r = await paso(m, 'mas'); if (!r.ok) throw new Error(JSON.stringify(r)); }
    const v = await vista(m), r = await aprueba(m, 3000, 800), L = await libro(m), t = await tarjeta(m), X = L.filter((p) => p.k === 'extra');
    ok(v.t.ret === 2200 && v.okMas === 800 && v.t.mas === 800, 'lo soltado ya no cuenta como retenido: otra vez pide $8', v.t);
    ok(r.ok && X.length === 3 && X.map((p) => p.seq).join() === '1,2,3' && X.map((p) => p.st).join() === 'released,released,captured' && new Set(X.map((p) => p.pi)).size === 3, 'dos repesos seguidos con el mismo monto: cada retención con su número y su llave', L);
    ok(t.paga === 3000 && t.viva === 0, 'y al final $30 cobrados, nada retenido', t);
    m = await mandado({ mas: true }, 3); { const pi = `pi_sim_merc-mas-${m.op}-vieja`;
      await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 100, 0, $2, 'requires_capture', 0, 0, 'pm_sim_visa_4242', 'manual')`, [pi, `acct_sim_${B}`]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, held_at, simulated, payment_method) values ($1::bigint, $2::uuid, $3, 'hzl', 'extra', 'card', $4, 100, 100, 0, 'held', now(), true, 'pm_sim_visa_4242')`, [m.op, U, B, pi]);
      const w = await vista(m), a = await aprueba(m, 3000, 800), l = await libro(m), y = await tarjeta(m);
      ok(w.okMas === 800 && a.ok && l[1].st === 'released' && l[2].held === 800 && y.paga === 3000 && y.viva === 0, 'una retención de más que no alcanza se suelta y se retiene la que sí', [w.okMas, a, l, y]); }
    // 3-D Secure al retener de más.
    m = await mandado({ mas: true, l4: '3184' }, 3); let a = await aprueba(m, 3000, 800), e = await est(m);
    ok(!a.ok && a.verificar?.monto === 800 && !e.det.approved_at && (await tarjeta(m)).paga === 0, 'el banco pide confirmar: todavía no se cobra', a);
    const pi1 = a.verificar?.pi; await VER.simularBanco(U, pi1, true); await pesa(m, 3.5); await paso(m, 'mas');
    a = await aprueba(m, 3500, 1300); const est1 = await q1(`select a.status as st, i.status as s from payment_actions a join sim_intents i on i.id = a.pi where a.pi = $1`, [pi1]);
    ok(!a.ok && a.verificar?.monto === 1300 && est1.st === 'soltada' && est1.s === 'canceled', 'pesó otra cosa: la confirmación del monto de antes se suelta y se pide la nueva', [a, est1]);
    await VER.simularBanco(U, a.verificar.pi, true); a = await aprueba(m, 3500, 1300); const y = await tarjeta(m);
    ok(a.ok && y.paga === 3500 && y.viva === 0, 'confirmada, el mismo toque retiene una vez y cobra $35', [a, y, await libro(m)]);
    // La pasarela no contesta al soltar: lo termina el barrido.
    m = await mandado({ mas: true }, 3); g.alRetener = corta; const lib0 = SIM.liberar; let cae = true; P.liberar = async (x) => (cae ? { ok: false, codigo: 'red' } : lib0(x)); await aprueba(m, 3000, 800);
    const antes = await tarjeta(m); cae = false; await MER.repararMercado(B); const desp = await tarjeta(m); P.liberar = LIBERAR;
    ok(antes.viva === 3000 && desp.viva === 2200, 'si la pasarela no la soltó, el barrido la suelta', [antes, desp]);
  }],
  ['4 · El tope de lo aprobado', async () => {
    let m = await mandado({ ret: 4400 }); g.noCobra = true; let r = await aprueba(m, 2000); g.noCobra = false;
    ok(r.ok && (await tarjeta(m)).paga === 0 && (await est(m)).det.approved_total === 2000, 'aprobado, y la pasarela no contesta');
    await q(`update operation_lines set weight_final = 4 where id = $1::bigint`, [m.L[0]]); await MER.liquidarMercado(m.op); let t = await tarjeta(m), L = await libro(m);
    ok(t.paga === 2000 && t.viva === 0, 'al reintentar nunca pasa de lo aprobado, aunque el total de la base diga más', [t, L]);
    m = await mandado({ ret: 1500, mas: true }, 3); g.noCobra = true; await aprueba(m, 3000, 1500); g.noCobra = false; await q(`update operations set details = details || '{"approved_total": 2000}' where id = $1::bigint`, [m.op]); await MER.liquidarMercado(m.op); L = await libro(m);
    const fee = L.reduce((a, p) => a + p.fee, 0), com = (await q1(`select fee_cents::int as f from payments where id = $1::bigint`, [L[0].id])).f;
    ok(L.map((p) => p.amt).join() === '1500,500' && Math.abs(com - Math.round(fee * 0.75)) <= 1, 'con dos retenciones, la comisión se reparte sobre lo aprobado', L);
    m = await mandado({ ret: 4400 }, 3); await q(`update operations set status = 'done', status_detail = 'done', details = details || jsonb_build_object('approved_at', now()) where id = $1::bigint`, [m.op]); await MER.liquidarMercado(m.op);
    ok((await tarjeta(m)).paga === 3000, 'lo aprobado antes de este cambio (sin su monto) se cobra como hasta hoy');
    m = await mandado({ ret: 2600 }); await paso(m, 'listo'); await paso(m, 'entregado'); ok((await tarjeta(m)).paga === 2000, 'sin tocar nada, al recogerlo se cobra lo real');
  }],
  ['5 · Corregir un pedido mandado', async () => {
    let m = await mandado({ mas: true }, 3), n0 = avisados.length, f0 = await foto();
    let r = await pesa(m, 3, 0, f0), e = await est(m); ok(r.ok && e.d === 'pesado' && e.det.ok_mas === 800 && !cuantos('merc_corrige', n0), 'cambiar solo la foto no cambia nada más', e);
    r = await pesa(m, 2); e = await est(m); let v = await vista(m);
    ok(r.ok && e.d === 'preparando' && !['ok_mas', 'ok_mas_no', 'weighed_at', 'rec10'].some((k) => k in e.det) && v.corrige && cuantos('merc_corrige', n0) === 1, 'cambiar el peso: vuelve a «preparando», borra el OK de antes y avisa', [e, avisados.slice(n0)]);
    await pesa(m, 2.1); ok(cuantos('merc_corrige', n0) === 1, 'otra corrección antes de mandarlo no repite el aviso');
    r = await aprueba(m, 2100); ok(!r.ok && (await tarjeta(m)).paga === 0, 'mientras lo corrigen no se cobra', r);
    ok(!(await paso(m, 'listo')).ok, 'ni sale'); await paso(m, 'mandar'); v = await vista(m); r = await aprueba(m, 2100); ok(!v.corrige && r.ok && (await tarjeta(m)).paga === 2100, 'mandado otra vez, se aprueba lo nuevo');
    r = await pesa(m, 1); ok(!r.ok, 'aprobado no se repesa', r);
    m = await mandado({ uni: true, ret: 6000 }); n0 = avisados.length; await MER.noHay(B, m.num, m.L[1], null, DUENA); ok((await est(m)).d === 'preparando' && cuantos('merc_corrige', n0) === 1, '«No hay» en un pedido mandado: igual');
    m = await mandado({ uni: true, ret: 6000 }); const p = await propon(m, 1); await q(`update operations set status_detail = 'pesado' where id = $1::bigint`, [m.op]); r = await MER.decidirSustituto(U, m.num, p, true); ok(r.ok && (await est(m)).d === 'preparando', 'aceptar un cambio con el pedido mandado: igual', r);
    m = await pedido({ uni: true, ret: 6000 }); const p2 = await propon(m, 1); await q(`update operations set status_detail = 'listo', details = details || jsonb_build_object('approved_at', now()) where id = $1::bigint`, [m.op]); r = await MER.decidirSustituto(U, m.num, p2, true);
    ok(!r.ok && Number((await q1(`select count(*)::int as n from operation_lines where operation_id = $1::bigint`, [m.op])).n) === 2, 'aprobado, un cambio viejo ya no entra', r);
    m = await mandado({ local: true }); await pesa(m, 3); ok((await est(m)).d === 'preparando', 'también el que se paga en el mercado');
  }],
  ['6 · Al enviarlo', async () => {
    const o = await MER.opcionesMercado(B, U), hora = o?.dias.find((d) => d.k === 'man')?.pk.find((f) => !f.lleno)?.v, regla = o?.cargos.regla ?? null, n = () => q1(`select count(*)::int as n from operations where business_id = $1`, [B]).then((x) => x.n), n0 = await n();
    const pide = (visto, tarj = true) => MER.crearPedidoMercado(U, { negocio: B, clave: crypto.randomUUID(), lineas: [{ item: CARNE, q: 2, o: null }], modo: 'pickup', sub: 'call', dia: 'man', hora, regla, pago: tarj ? { tipo: 'tarjeta', pm: `pm_sim_visa_4242` } : { tipo: 'local' }, ...(visto === undefined ? {} : { visto }) }, 'pruebas');
    let r = await pide(); const V = r.vigente; ok(!r.ok && r.cargos && V?.deposito > V?.total && await n() === n0, 'sin decir lo que vio, no se envía ni se retiene', r);
    for (const x of [{ envio: 0, total: V.total - 1, retener: V.deposito }, { envio: 0, total: V.total, retener: V.deposito - 1 }]) r = await pide(x), ok(!r.ok && r.cargos && await n() === n0, 'con un centavo menos en cualquiera de los dos, tampoco', r);
    r = await pide({ envio: 0, total: V.total + 100, retener: V.deposito + 100 }); const p = r.ok && await q1(`select o.id::text, p.held_cents::int as h from operations o join payments p on p.operation_id = o.id where o.number = $1`, [r.numero]); if (p) ops.push(p.id);
    ok(r.ok && p.h === V.deposito, 'si bajó, se retiene lo menor', [r, p]);
    r = await pide({ envio: 0, total: V.total, retener: 0 }, false); const l = r.ok || !r.vigente ? r : await pide({ envio: 0, total: r.vigente.total, retener: 0 }, false); ok(l.ok, 'pagando en el mercado se compara el total', l);
  }],
  ['7 · No quedó nada', async () => {
    let m = await pedido(), n0 = avisados.length, p = await propon(m), r = await MER.decidirSustituto(U, m.num, p, false), e = await est(m), t = await tarjeta(m);
    ok(r.ok && e.st === 'declined' && t.paga === 0 && t.viva === 0 && cuantos('merc_no', n0) === 1, 'rechaza el último cambio: se cierra solo, sin cobro y con su aviso', [r, e, t]);
    m = await pedido(); await propon(m); await q(`update change_proposals set respond_by = now() - interval '1 minute' where operation_id = $1::bigint`, [m.op]); n0 = avisados.length;
    await Promise.all([MER.vencerMercado({ numero: m.num }), MER.vencerMercado({ negocio: B }), vista(m)]); e = await est(m); t = await tarjeta(m);
    ok(e.st === 'declined' && t.viva === 0 && t.paga === 0 && cuantos('merc_no', n0) === 1, 'se vence el último cambio (tres a la vez): se cierra una vez', [e, t]);
    m = await pedido({ uni: true, ret: 6000 }); p = await propon(m, 1); await MER.decidirSustituto(U, m.num, p, false); ok((await est(m)).st === 'confirmed', 'si queda algo, sigue');
    m = await pedido(); p = await propon(m); const [a] = await Promise.all([MER.decidirSustituto(U, m.num, p, false), MER.vencerMercado({ negocio: B })]); ok(a.ok && (await est(m)).st === 'declined' && (await tarjeta(m)).viva === 0, 'rechazar y vencer a la vez: un solo cierre');
    // Lo que se le dice, con todos sus cobros; y lo retenido de más con su OK también se suelta en el acto.
    const deMas = async (m) => { const pi = `pi_sim_merc-mas-${m.op}-x`; await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 800, 0, $2, 'requires_capture', 0, 0, 'pm_sim_visa_4242', 'manual')`, [pi, `acct_sim_${B}`]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, seq, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, held_at, simulated) values ($1::bigint, $2::uuid, $3, 'hzl', 'extra', 1, 'card', $4, 800, 800, 0, 'held', 'visa', '4242', now(), true)`, [m.op, U, B, pi]); return pi; };
    m = await pedido({ local: true }); p = await propon(m); n0 = avisados.length; r = await MER.decidirSustituto(U, m.num, p, false);
    ok(r.ok && r.mensaje?.es === 'No quedó nada de lo que pediste: el pedido se cerró. No se cobró nada.' && loQueDijo('merc_no', n0).endsWith('No se cobró nada.'), 'se paga en el mercado: lo dice y no habla de una retención', [r, loQueDijo('merc_no', n0)]);
    m = await pedido(); await deMas(m); p = await propon(m); n0 = avisados.length; r = await MER.decidirSustituto(U, m.num, p, false); t = await tarjeta(m);
    ok(r.ok && t.viva === 0 && t.paga === 0 && (await libro(m)).every((x) => x.st === 'released') && await deuda(m) === 'done true' && /No se cobró nada/.test(r.mensaje.es), 'con lo de más retenido: las dos se sueltan en el acto, sin esperar al barrido', [r, t, await libro(m)]);
    m = await pedido(); g.caidaDe = await deMas(m); p = await propon(m); n0 = avisados.length; r = await MER.decidirSustituto(U, m.num, p, false); t = await tarjeta(m);
    ok(r.ok && t.viva === 800 && /\$8.*todavía no se soltó/.test(r.mensaje.es) && /\$8.*todavía no se soltó/.test(loQueDijo('merc_no', n0)), 'si la pasarela no suelta la de más, se dice en la pantalla y en el aviso', [r, loQueDijo('merc_no', n0), t]);
    g.caidaDe = null; await q(`update payments set updated_at = now() - interval '1 hour' where operation_id = $1::bigint`, [m.op]); await MER.repararMercado(B); ok((await tarjeta(m)).viva === 0, '… y la termina el barrido');
    const yaCobrada = (m) => q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [`pi_sim_mer0_${RUN}_${m.num}`]);
    m = await pedido(); await deMas(m); await yaCobrada(m); p = await propon(m); r = await MER.decidirSustituto(U, m.num, p, false); t = await tarjeta(m);
    ok(r.ok && t.viva === 0 && t.paga === 0 && /Te devolvimos \$22/.test(r.mensaje.es) && /\$8/.test(r.mensaje.es) && !/No se cobró nada/.test(r.mensaje.es), 'una ya cobrada y otra retenida: dice las dos cosas', r);
    for (const cobrada of [false, true]) { m = await pedido(); if (cobrada) await yaCobrada(m); r = await MER.noHay(B, m.num, m.L[0], null, DUENA); r = await paso(m, 'mandar'); t = await tarjeta(m);
      ok(r.ok && t.viva === 0 && t.paga === 0 && /el pedido se cerró y el cliente lo sabe/.test(r.mensaje?.es) && (cobrada ? /Se le devolvieron \$22/ : /se soltó la retención de \$22/).test(r.mensaje.es), `el mercado manda un pedido sin nada${cobrada ? ', ya cobrado' : ''}: el panel dice que se cerró y qué pasó con el dinero`, r); }
  }],
  ['8 · Mi cuenta', async () => {
    const MC = cargarApp('apps/web/lib/mi-cuenta.ts', S), fila = async (m) => (await MC.misPedidos(U, 'todo', null, 'es')).filas.find((x) => x.num === m.num);
    let m = await pedido(), x = await fila(m); ok(x.total === 2000 && x.real === null, 'sin pesar: el estimado', x);
    await pesa(m, 2.1); x = await fila(m); ok(x.real === null, 'pesado y sin mandar: sigue el estimado'); await paso(m, 'mandar'); x = await fila(m); ok(x.real === 2100 && x.cobro.cob === 0, 'mandado: el total real', x);
    await aprueba(m, 2100); await q(`update payments set refunded_cents = 600, status = 'partially_refunded' where operation_id = $1::bigint`, [m.op]); x = await fila(m); ok(x.cobro.cob - x.cobro.dev === 1500, 'cobrado y con una devolución: lo neto', x);
    m = await mandado({ local: true }, 2.5); x = await fila(m); ok(x.real === 2500, 'se paga en el mercado y ya se pesó: el real', x);
  }],
  ['9 · Transacciones', async () => {
    const TX = cargarApp('apps/web/lib/admin-tx.ts', S), staff = await persona('Equipo'); await q(`insert into staff_members (user_id, role, status) values ($1::uuid, 'admin', 'active')`, [staff]);
    const fila = async (m) => (await TX.listaTx({ id: staff, role: 'admin', roles: ['admin'], cities: [], puede: () => true }, { q: m.num, st: [], tab: 'all', pag: 1, dias: null, neg: '', k: '' })).filas.filter((x) => x.num === m.num);
    const cuadra = (d) => d && d.ret === d.cob + d.lib + d.sigue;
    let m = await mandado({ mas: true }, 3); g.alRetener = () => q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [m.op]); await aprueba(m, 3000, 800); let F = await fila(m), d = F[0]?.mDin;
    ok(F.length === 1 && cuadra(d) && d.ret === 3000 && d.lib === 800 && d.sigue === 2200 && !d.cob, 'una soltada y una viva: una sola fila que cuadra', F.map((x) => x.mDin));
    await pesa(m, 2.9); await paso(m, 'mas'); await aprueba(m, 2900, 700); F = await fila(m); d = F[0]?.mDin; ok(F.length === 1 && cuadra(d) && d.cob === 2900 && d.ret === 3700 && d.lib === 800 && !d.sigue, 'cobrado con tres retenciones: cuadra', d);
    await q(`update payments set refunded_cents = 500, status = 'partially_refunded' where operation_id = $1::bigint and kind = 'full'`, [m.op]); d = (await fila(m))[0]?.mDin; ok(cuadra(d) && d.cob === 2900 && d.dev === 500, 'lo devuelto va aparte: no baja lo cobrado', d);
  }],
  ['10 · Alérgenos', async () => {
    const PUB = cargarApp('apps/web/lib/merc-publico.ts', { ...S, 'apps/web/lib/retail.ts': { herramientaRetail: async () => ({ pk: true, env: false }) } }), p = (await PUB.mercPublico(B, U)).prods.find((x) => x.id === CARNE), on = (await q1(`select catalog_on as c from categories where id = 'NEG-MERC'`)).c;
    ok(p.tags.includes('mar') && p.tags.includes('nuez'), 'lo que puede contener un producto propio sale con el catálogo encendido o apagado', p.tags);
    ok(on === p.tags.includes('pica'), 'lo demás, solo con el catálogo encendido', [on, p.tags]);
  }],
  ['11 · pesarUna', async () => {
    const { pesarUna } = cargarApp('apps/web/lib/pesar.ts', S), m = await pedido(), con = (x) => D.tx((c) => pesarUna(c, { op: m.op, linea: m.L[0], lb: 2, actor: DUENA, ...x })), f = await foto();
    let r = await con({ foto: f, lb: 2.6, tope: 1.25 }); ok(!r.ok && /2\.5 lb/.test(r.msg.es), 'el tope lo pone quien llama', r);
    r = await con({ foto: f, lb: 2.4, tope: 1.25 }); ok(r.ok && r.cambio, 'pesa con su foto', r); r = await con({ foto: f, lb: 2.4 }); ok(r.ok && !r.cambio, 'el mismo peso: no cambió');
    r = await con({ foto: f, lb: 0 }); ok(!r.ok, 'sin peso no'); r = await con({ foto: crypto.randomUUID() }); ok(!r.ok, 'con una foto que no es suya, no', r); r = await con({ foto: f, lb: 6.01 }); ok(!r.ok, 'sin tope, el triple');
  }],
  ['12 · Lo que la pasarela no soltó', async () => {
    const TX = cargarApp('apps/web/lib/admin-tx.ts', S), MOV = cargarApp('apps/web/lib/movimientos.ts', S), staff = await persona('Equipo2'); await q(`insert into staff_members (user_id, role, status) values ($1::uuid, 'admin', 'active')`, [staff]);
    const din = async (m) => (await TX.listaTx({ id: staff, role: 'admin', roles: ['admin'], cities: [], puede: () => true }, { q: m.num, st: [], tab: 'all', pag: 1, dias: null, neg: '', k: '' })).filas.find((x) => x.num === m.num).mDin;
    const mov = async (m) => (await MOV.misMovimientos(U, null, 200)).items.filter((x) => x.numero === m.num).map((x) => x.tipo).sort().join();
    const extra = (m) => q1(`select status as st, failure_code as fc, amount_cents::int as amt, stripe_payment_intent as pi from payments where operation_id = $1::bigint and kind = 'extra' order by id desc limit 1`, [m.op]);
    const alerta = async (pi) => Number((await q1(`select count(*)::int as n from money_alerts a where a.kind = 'hold_stuck' and a.subject_id = $1 and coalesce((select x.action from money_alert_notes x where x.alert_id = a.id order by x.at desc, x.id desc limit 1), '') <> 'resuelta_sola'`, [`suelta:${pi}`])).n);
    const lib0 = SIM.liberar, corta = (m) => () => q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [m.op]);
    let m = await mandado({ mas: true }, 3); g.alRetener = corta(m); P.liberar = async () => ({ ok: false, codigo: 'red' }); await aprueba(m, 3000, 800);
    let x = await extra(m), n1 = await alerta(x.pi), t = (await vista(m)).t, d = await din(m), mv = await mov(m);
    ok(x.st === 'released' && x.fc === 'soltar' && n1 === 0, 'al primer fallo se cuenta y no alerta', [x, n1]);
    ok(t.soltando === 800 && t.liberado === 0 && d.sol === 800 && d.lib === 0 && d.ret === d.cob + d.lib + d.sigue + d.sol && mv === 'retenido,retenido', 'mientras no salga, ni la vista, ni Transacciones, ni Pagos dicen «liberado»', [t.soltando, t.liberado, d, mv]);
    await MER.repararMercado(B); const n2 = await alerta(x.pi); await MER.repararMercado(B); const n3 = await alerta(x.pi); ok(n2 === 0 && n3 === 1, 'alerta al tercer intento, no antes', [n2, n3]);
    P.liberar = LIBERAR; await MER.repararMercado(B); t = (await vista(m)).t; d = await din(m); ok(t.soltando === 0 && t.liberado === 800 && d.lib === 800 && !d.sol && await alerta(x.pi) === 0 && (await tarjeta(m)).viva === 2200, 'cuando sale, se dice liberado y la alerta se cierra sola', [t, d]);
    m = await mandado({ mas: true }, 3); g.alRetener = corta(m); P.liberar = async (pi) => { await q(`update sim_intents set status = 'succeeded', captured_cents = amount_cents where id = $1`, [pi]); return { ok: false, codigo: 'cobrada', cobrado: 800 }; }; await aprueba(m, 3000, 800); P.liberar = LIBERAR;
    x = await extra(m); d = await din(m); ok(x.st === 'captured' && x.amt === 800 && x.fc === null && d.cob === 800 && !d.lib && !d.sol && await alerta(x.pi) === 1, 'si la pasarela dice «cobrada», el libro dice cobrada y el equipo lo sabe', [x, d]);
    await pesa(m, 2.5); await paso(m, 'mandar'); const r = await aprueba(m, 2500); ok(r.ok && (await tarjeta(m)).paga === 2500, 'y lo ya cobrado cuenta: en total, $25', [r, await tarjeta(m)]);
    // Cancelado con una por soltar: el pedido no dice «soltado» hasta que salga.
    m = await mandado({ mas: true }, 3); g.alRetener = corta(m); P.liberar = async (pi) => (pi.includes('merc-mas') ? { ok: false, codigo: 'red' } : lib0(pi)); await aprueba(m, 3000, 800); await q(`update operations set status = 'cancelled' where id = $1::bigint`, [m.op]);
    const s = Object.fromEntries((await MER.dineroDelCancelado(m.op, { es: 'Prueba', en: 'Test' })).map((x) => [x.e, x.monto])), p1 = (await q1(`select pay_status as p from operations where id = $1::bigint`, [m.op])).p; P.liberar = LIBERAR; await MER.repararMercado(B); const p2 = (await q1(`select pay_status as p from operations where id = $1::bigint`, [m.op])).p;
    ok(s.retenida === 800 && s.liberada === 2200 && p1 === 'held' && p2 === 'released' && (await tarjeta(m)).viva === 0, 'al cerrar el pedido tampoco se dice soltada la que no salió', [s, p1, p2]);
    // 6 · La cola: lo que lleva más sin intentarse va primero, aunque sea lo más nuevo.
    const V = []; for (let i = 0; i < 22; i++) { const k = await pedido(), pi = `pi_sim_merc-mas-${k.op}-cola`; await q(`insert into sim_intents (id, amount_cents, fee_cents, destination, status, captured_cents, refunded_cents, card, capture_method) values ($1, 100, 0, $2, 'requires_capture', 0, 0, 'pm_sim_visa_4242', 'manual')`, [pi, `acct_sim_${B}`]);
      await q(`insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, failure_code, held_at, released_at, simulated, payment_method, updated_at) values ($1::bigint, $2::uuid, $3, 'hzl', 'extra', 'card', $4, 100, 100, 0, 'released', 'soltar', now(), now(), true, 'pm_sim_visa_4242', now() - $5::int * interval '1 minute')`, [k.op, U, B, pi, i]); V.push(pi); }
    P.liberar = async () => ({ ok: false, codigo: 'red' }); await MER.repararMercado(B); const toc = (await q(`select stripe_payment_intent as pi from payments where stripe_payment_intent = any($1::text[]) and updated_at > now() - interval '20 seconds' and operation_id <> $2::bigint`, [V, (await q1(`select operation_id::text as o from payments where stripe_payment_intent = $1`, [V[0]])).o])).map((z) => z.pi);
    ok(toc.length === 20 && V.slice(2).every((pi) => toc.includes(pi)), 'con más de 20 atascadas, primero las que llevan más sin intentarse', toc.length);
    P.liberar = async (pi) => (V.slice(2).includes(pi) ? { ok: false, codigo: 'red' } : lib0(pi)); await MER.repararMercado(B); P.liberar = LIBERAR;
    ok((await q(`select 1 from payments where stripe_payment_intent = any($1::text[]) and failure_code is null`, [V.slice(0, 2)])).length === 2, 'y en la siguiente vuelta les toca a las demás'); await MER.repararMercado(B); await MER.repararMercado(B);
  }],
  ['13 · La verificación que ya no va', async () => {
    const nueva = async () => { const m = await mandado({ mas: true, l4: '3184' }, 3), a = await aprueba(m, 3000, 800); if (!a.verificar) throw new Error(JSON.stringify(a)); await VER.simularBanco(U, a.verificar.pi, true); return { m, pi: a.verificar.pi }; };
    const como = (pi) => q1(`select a.status as st, i.status as s from payment_actions a join sim_intents i on i.id = a.pi where a.pi = $1`, [pi]), suelta = (e) => e.st === 'soltada' && e.s === 'canceled';
    let { m, pi } = await nueva(); await q(`update operation_lines set weight_final = 3.5 where id = $1::bigint`, [m.L[0]]); let r = await aprueba(m, 3000, 800), e = await como(pi); ok(!r.ok && r.cambio && suelta(e), 'el segundo toque contesta «cambió»: la confirmación del banco se suelta', [r, e]);
    ({ m, pi } = await nueva()); await pesa(m, 2); e = await como(pi); ok(suelta(e) && (await tarjeta(m)).viva === 2200, 'el mercado corrige: también', e);
    ({ m, pi } = await nueva()); await MER.noMasMercado(U, m.num); e = await como(pi); ok(suelta(e), '«No, que corten»: también', e);
    ({ m, pi } = await nueva()); r = await aprueba(m, 2999, 800); e = await como(pi); ok(!r.ok && e.st === 'verificada' && e.s === 'requires_capture', 'una pantalla vieja no suelta la del monto que todavía se pide', [r, e]); r = await aprueba(m, 3000, 800); ok(r.ok && (await tarjeta(m)).paga === 3000, 'y con ella se cobra', r);
  }],
  ['14 · El proceso cortado', async () => {
    // El proceso muere entre retener lo de más y la segunda mirada: lo retenido queda en el libro y nadie lo aprobó.
    const cortado = async () => { const m = await mandado({ mas: true }, 3); let corte = false; g.alRetener = () => { corte = true; }; await MER.aprobarPeso(U, m.num, { deposito: 800, get total() { if (corte) throw new Error('corte'); return 3000; } }).then(() => { throw new Error('no se cortó'); }, (e) => { if (e.message !== 'corte') throw e; });
      const L = await libro(m); if (L[1]?.st !== 'held' || (await est(m)).det.approved_at) throw new Error(JSON.stringify(L)); return m; };
    let m = await cortado(), r = await MER.noMasMercado(U, m.num), t = await tarjeta(m); ok(r.ok && t.viva === 2200 && (await libro(m))[1].st === 'released', 'corte y después «No, que corten»: lo de más vuelve', [r, t]);
    r = await paso(m, 'listo'); ok(!r.ok, 'y no sale', r); await pesa(m, 2.2); await paso(m, 'mandar'); await paso(m, 'listo'); await paso(m, 'entregado'); t = await tarjeta(m); ok(t.paga === 2200 && t.viva === 0, 'cortado, se cobra solo de lo primero', t);
    m = await cortado(); r = await paso(m, 'listo'); ok(!r.ok && /Falta el OK/.test(r.msg.es), 'corte: sin su OK no sale', r); await MER.repararMercado(B); ok((await libro(m))[1].st === 'held', 'con el OK pedido en pie, el barrido no la toca'); r = await aprueba(m, 3000, 800); t = await tarjeta(m); ok(r.ok && t.paga === 3000 && t.viva === 0, 'si vuelve a tocar, se aprueba con lo ya retenido', [r, t]);
    m = await cortado(); await q(`update operations set details = details || '{"ok_mas_no": "x"}' where id = $1::bigint`, [m.op]); await MER.repararMercado(B); t = await tarjeta(m); ok(t.viva === 2200 && (await libro(m))[1].st === 'released', 'sin un OK en pie, el barrido la suelta', t);
    m = await cortado(); await paso(m, 'mas'); const e = await est(m); t = await tarjeta(m); ok(t.viva === 2200 && e.det.ok_mas === 800, 'el mercado manda otra vez: se suelta y se vuelve a pedir', [t, e.det.ok_mas]);
    m = await cortado(); await q(`update operations set status = 'done', status_detail = 'done' where id = $1::bigint`, [m.op]); await MER.liquidarMercado(m.op); t = await tarjeta(m); ok(t.paga === 2200 && t.viva === 0, 'terminado sin su OK, nunca se cobra de lo de más', t);
    m = await mandado({ mas: true }, 3); let nm; g.alRetener = async () => { nm = MER.noMasMercado(U, m.num); await esperar(60); }; r = await aprueba(m, 3000, 800); const n = await nm; await MER.repararMercado(B); t = await tarjeta(m); const f = await est(m);
    ok(r.ok !== n.ok && (r.ok ? t.paga === 3000 && !f.det.ok_mas_no : t.paga === 0 && t.viva === 2200 && !f.det.approved_at), '«que corten» mientras se retiene: gana uno solo', [r, n, t]);
  }],
  ['15 · El terminado no se toca', async () => {
    // Con el pedido cerrado a mitad, soltar es de quien lo cerró (soltarMercado) o de quien lo cobra (liquidarMercado): la marca de «por soltar» no entra.
    const m = await mandado({ mas: true }, 3); g.alRetener = () => q(`update operations set status = 'done', status_detail = 'done' where id = $1::bigint`, [m.op]); const r = await aprueba(m, 3000, 800), L = await libro(m), t = await tarjeta(m);
    ok(!r.ok && L[1].st === 'held' && t.viva === 3000, 'el pedido se terminó mientras se retenía: la marca no lo toca', [r, L]); await MER.repararMercado(B); const y = await tarjeta(m); ok(y.viva === 0 && y.paga === 2200, 'y lo cierra el cobro: solo de lo primero', y);
  }],
  ['16 · Dos de más: devolución, disputa y conciliación', async () => {
    // Una de más soltada y otra cobrada, con la primera cobrada: tres filas en el libro.
    let m = await mandado({ mas: true }, 3); g.alRetener = () => q(`update operations set status_detail = 'preparando', details = details - 'ok_mas' - 'weighed_at' where id = $1::bigint`, [m.op]); await aprueba(m, 3000, 800); await pesa(m, 3); await paso(m, 'mas'); await aprueba(m, 3000, 800);
    const L = await libro(m), X = L[2]; ok(L.map((p) => `${p.k}:${p.st}:${p.amt}`).join() === 'full:captured:2200,extra:released:800,extra:captured:800', 'el libro: una soltada y dos cobradas', L);
    const dev = await D.tx(async (c) => { await ACC.ponerAcceso(c, { sistema: 'cobros' }); return COB.anotarDevolucionOperacion(c, { opId: m.op, centavos: 2500, kinds: ['full', 'extra'], por: 'admin', actorId: null, motivo: 'prueba', idem: `mer0-${RUN}-dev` }); });
    for (const id of dev.ids ?? []) await COB.ejecutarDevolucionPago(id); let t = await tarjeta(m); const dos = await libro(m); ok(dev.ok && dev.ids.length === 2 && t.paga === 500, 'el equipo devuelve $25: se reparte entre las dos cobradas y nunca toca la soltada', [dev, t, dos]);
    const DIS = cargarApp('apps/web/lib/disputas.ts', S), sid = `dp_sim_mer0_${RUN}`; await DIS.registrarDisputa({ stripeId: sid, pi: X.pi, amount: 800, reason: 'general', status: 'needs_response', dueBy: null, simulated: true }); const d = await q1(`select payment_id::text as p, operation_id::text as o from disputes where stripe_dispute_id = $1`, [sid]);
    ok(d?.p === X.id && d.o === m.op, 'la disputa queda en su cobro, no en el otro', d);
    const { comparar } = cargarApp('apps/web/lib/conciliacion.ts', S), F = await q(`select p.stripe_payment_intent as pi, p.status, p.amount_cents::int as amount, p.held_cents::int as held, p.refunded_cents::int as refunded, p.business_id as biz, p.city_id as city, '' as at, p.id::text, i.status as s, i.amount_cents::int as im, i.captured_cents::int as ic, i.refunded_cents::int as ir from payments p join sim_intents i on i.id = p.stripe_payment_intent where p.operation_id = $1::bigint`, [m.op]);
    const cmp = comparar({ intents: F.map((f) => ({ id: f.pi, estado: f.s, monto: f.im, capturado: f.ic, devuelto: f.ir, creado: null })), refunds: [], transfers: [], reversals: [], payouts: [], disputes: [] }, { P: F, PA: [], PRO: [], R: [], S: [], V: [], O: [], D: [] }, () => true, new Set(F.map((f) => f.pi)));
    ok(cmp.length === 0, 'la conciliación cuadra las tres', cmp);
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
    for (const t of ['change_proposals', 'payments', 'order_business_cancellations', 'delivery_codes', 'refund_dues', 'operation_events', 'operation_lines']) await c.query(`delete from ${t} where operation_id = any($1::bigint[])`, [O]);
    await c.query(`delete from operations where id = any($1::bigint[])`, [O]);
    for (const t of ['items', 'stripe_accounts', 'business_stats_cache', 'delivery_settings', 'retail_settings', 'business_hours']) await c.query(`delete from ${t} where business_id = $1`, [B]);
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
    U = await persona('Cliente'); DUENA = await persona('Dueña');
    const solo = process.argv[2];
    for (const [t, f] of BLOQUES) if (!solo || t.toLowerCase().includes(solo.toLowerCase())) { console.log(t); U = await persona('Cliente'); await f(); } // cada bloque con su persona: los topes por persona no se heredan
  } catch (e) { fallas++; console.error('✗', e); }
  finally { await esperar(50); await limpiar().catch((e) => { fallas++; console.error('✗ limpiar', e.message); }); await due.end(); await app.end(); }
  console.log(`${fallas ? '✗' : '✓'} mer0-dinero: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
