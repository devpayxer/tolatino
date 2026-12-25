// 22 dic (CA-7a, porción C, C-b; migración 0585; docs/diseno/plan/ca7a-c.md, reglas 10 a 15) · El impuesto por clase llega al cobro, con el servidor REAL (pedir, mercado,
// apartados, encargos, alcohol-entrega, el panel) y el simulador de la pasarela, dentro del mundo que se deshace (pruebas/lib/alcohol-venta-base.cjs › mundo): reglas de impuesto
// con tres decimales, negocios, pedidos y cobros; nada queda.
//   1. Comida: comida, bebida, algo de antes y alcohol en un pedido; con y sin cupón; pantalla = servidor = base; las dos tasas de cada línea; sin tasa; la tasa cambia entre ver y pagar.
//   2. El alcohol devuelto de un pedido con cupón: se cobraron $21.20 por él y vuelven $21.20 menos la reposición.
//   3. Mercado: por línea; lo visto con lo que se cobra (y la app de antes, sin el campo); sin tasa; el sustituto (rechazado: nada marcado; aceptado: con su tasa) y el total final.
//   4. Tiendas: apartado en la caja, pagado y encargo; sin tasa en cada uno; la tasa cambia entre ver y pagar.
//   5. El panel: la tasa que enseña es la que se cobra; con la categoría encendida lo nuevo dice qué es; duplicar conserva la clase; lo de antes no cambia.
// Uso: DATABASE_URL=… node pruebas/e2e/impuesto-cobro.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
let checks = 0, fallas = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 600)}`); } };
const T = base('impuesto-cobro', { ok, resumen: () => ({ checks, fallas }) });

// ── «lib/db.ts» atada a la conexión del mundo: cada transacción de la app es un punto de guardado (como alc9al5recorrido.cjs) ──
let W = null, NSP = 0, DIFERIDAS = '';
const cliente = () => {
  const pila = [];
  return { async query(t, v) {
    const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (k === 'begin') { const n = `app_${++NSP}`; await W.query(`savepoint ${n}`); pila.push(n); return { rows: [], rowCount: 0 }; }
    if (k === 'commit') { const n = pila[pila.length - 1]; await W.query(`set constraints ${DIFERIDAS} immediate`); await W.query(`set constraints ${DIFERIDAS} deferred`); await W.query(`release savepoint ${n}`); pila.pop(); return { rows: [], rowCount: 0 }; }
    if (k === 'rollback') { const n = pila.pop(); if (n) { await W.query(`rollback to savepoint ${n}`); await W.query(`release savepoint ${n}`); } return { rows: [], rowCount: 0 }; }
    return W.query(t, v);
  }, release() {} };
};
const tx = async (fn) => { const c = cliente(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } };
const D = { db: () => ({ query: (t, v) => W.query(t, v), connect: async () => cliente() }), tx, enTx: (cx, fn) => (cx ? fn(cx) : tx(fn)), txAuditada: (al, fn) => tx(async (c) => { const r = await fn(c); if (r.ok && al) await al(c, r); return r; }) };
const nada = async () => undefined;
const S = { 'apps/web/lib/db.ts': D, 'apps/web/lib/entorno.ts': { ENTORNO: 'pruebas' }, 'apps/web/lib/vista-equipo.ts': { soloLectura: () => false, vistaEquipo: () => null },
  'apps/web/lib/avisos.ts': { avisar: async () => true, avisarMuchos: nada, avisarNegocio: async () => true, avisarPedido: nada, avisarEntregado: nada } };
S['apps/web/lib/acceso-db.ts'] = cargarApp('apps/web/lib/acceso-db.ts', S);
S['apps/web/lib/pagos/pasarela.ts'] = cargarApp('apps/web/lib/pagos/pasarela.ts', S);
let panel = null;
S['apps/web/lib/cuenta.ts'] = { mismoOrigen: async () => true, yo: async () => null, ipCliente: async () => null };
S['apps/web/lib/panel.ts'] = { accesoPanel: async (id) => (panel && panel.negocio.id === id ? panel : null) };
const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, S);
const PEDIR = L('pedir'), MER = require('../lib/merc-visto.cjs')(L('mercado')), APT = L('apartados'), AE = L('alcohol-entrega'), MENU = L('menu'), DC = L('dinero-comun'), MARG = L('margenes-calculo');
const ACM = cargarApp('apps/web/app/panel/acciones-menu.ts', S);
// La cuenta de la pantalla, la de verdad (MenuCliente.tsx › calc), sin sus piezas de dibujo.
const { calc } = cargarApp('apps/web/app/(app)/n/[id]/MenuCliente.tsx', { '@tolatino/ui': new Proxy({}, { get: () => () => null }), 'next/navigation': {}, './Corazon': {}, './encargo': {}, './Lleva': {} });
const PAS = S['apps/web/lib/pagos/pasarela.ts'].pasarela;

(async () => {
  try {
    const F = await T.negocio({ comida: true }), M = await T.negocio(), ANA = await T.persona('Ana'), PM = `pm_sim_visa_4242_${T.RUN}`, CUPON = `IMP${T.RUN.slice(0, 5).toUpperCase()}`;
    const ed = await T.AV.edadAlPedir(ANA, T.hace(35), F.B, [F.I.cerveza]);
    if (!ed?.ok) throw new Error('no se declaró la edad');
    await T.mundo(F, {}, async (c) => {
      W = c;
      DIFERIDAS = (await c.query(`select string_agg(distinct quote_ident(conname), ', ') as n from pg_constraint where condeferrable and condeferred`)).rows[0].n;
      const q = async (s, v = []) => { await c.query('reset session authorization'); const r = (await c.query(s, v)).rows; await c.query('set session authorization tolatino_app'); return r; }, q1 = async (s, v) => (await q(s, v))[0];
      // ── El material, dentro del mundo ──
      const TI = `impc-${T.RUN}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on) values ($1, 'hzl', 'NEG-TIENDA', 'Tienda de impuestos', 'active', '{shop,pedidos}')`, [TI]);
      await q(`insert into business_stats_cache (business_id) values ($1) on conflict do nothing`, [TI]);
      await q(`insert into business_members (business_id, kind, display_name, user_id, status) values ($1, 'owner', 'Dueña', $2::uuid, 'active')`, [TI, F.DUENA]);
      await q(`update feature_flags set enabled = true, scope = 'all', cities = '{}' where key = 'tiendas.pago_recoger'`);
      for (const B of [F.B, M.B, TI]) {
        await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [B]);
        await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [B, `acct_sim_${B}`]);
        for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, $3::jsonb)`, [B, d, B === TI ? '[["09:00","18:00"]]' : '[["00:00","00:00"]]']);
        await q(`insert into delivery_settings (business_id) values ($1) on conflict (business_id) do nothing`, [B]);
        await q(`update delivery_settings set pickup = true, pay_card = true, auto_accept = false, min_order_cents = 0 where business_id = $1`, [B]);
      }
      await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1::uuid, $2, 'visa', '4242', '12/30', true, true, 'active')`, [ANA, PM]);
      await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1::uuid, 'business', $2)`, [ANA, F.B]);
      await q(`insert into business_posts (business_id, city_id, kind, title, body, coupon_code, coupon_off_cents, coupon_min_cents, coupon_uses, ends_at, created_by)
               values ($1, 'hzl', 'cupon', 'Cupón', '$10 menos en pedidos de $15 o más.', $2, 1000, 1500, 5, now() + interval '1 day', $3::uuid)`, [F.B, CUPON, F.DUENA]);
      const regla = async (clase, tasa) => q(`insert into tax_class_rules (city_id, tax_class, rate_pct, effective_from, reason, source) values ('hzl', $1, $2, now(), 'prueba', 'https://ejemplo.test/x')`, [clase, tasa]);
      await regla('general', 8.875); await regla('bebida_azucarada', 8.875);
      const plantilla = (await q1(`insert into service_templates (subcategory_id, key, name, module, unit, shop_kind, status) values ('NEG-MERC-01', $1, '{"es":"Dudoso","en":"Unsure"}', 'shop', 'u', 'unid', 'off') returning id`, [`impc_${T.RUN}`])).id;
      await q(`insert into retail_settings (business_id, pay_pickup) values ($1, true) on conflict (business_id) do update set pay_pickup = true`, [TI]);
      const secF = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Dishes"}'::jsonb) returning id::text`, [F.B])).id;
      const art = async (B, es, cents, o = {}) => (await q1(`insert into items (business_id, module, section_id, channels, name, descr, price_cents, tax_pct, shop_kind, unit, sell, status, tax_class, template_id, stock_mode, stock_left)
          values ($1, $2, $3::bigint, '{dlv,pick}', $4::jsonb, '{"es":"","en":""}', $5, $6, $7, $8, true, 'live', $9, $10, 'none', 0) returning id::text`,
        [B, B === F.B ? 'menu' : 'shop', B === F.B ? secF : null, JSON.stringify({ es, en: `${es} EN` }), cents, o.tax ?? 6, B === F.B ? null : o.peso ? 'peso' : 'unid', o.peso ? 'lb' : 'u', o.clase ?? null, o.duda ? plantilla : null])).id;
      const cuponRegla = (await q1(`select regla_id::text as r from margen_vigente('hzl')`))?.r ?? null;
      await c.query('set session authorization tolatino_app');
      ok((await c.query('select current_user::text as u')).rows[0].u === 'tolatino_app', '(precondición) corre como la app');
      const retenidas = [], retener0 = PAS.retener; PAS.retener = async function (x) { retenidas.push(x.centavos); return retener0.call(this, x); };
      const operacion = (k) => q1(`select o.id::text, o.number, o.subtotal_cents::int as sub, o.discount_cents::int as desc, o.tax_cents::int as tax, o.total_cents::int as tot from operations o where o.user_id = $1::uuid and o.client_key = $2`, [ANA, k]);
      const lineasDe = (op) => q(`select l.id::text, l.item_id::text as item, l.tax_pct::text as dos, l.tax_pct_exact::text as tres, tasa_de_linea(l)::float8 as t, l.line_total_cents::int as c, l.status from operation_lines l where l.operation_id = $1::bigint order by l.id`, [op]);

      console.log('1 · Comida');
      const POLLO = await art(F.B, 'Pollo', 777, { clase: 'comida_preparada' }), MALTA = await art(F.B, 'Malta', 333, { clase: 'bebida_azucarada' }), VIEJO = await art(F.B, 'De antes', 777, { tax: 6 }), LIBRE = await art(F.B, 'Libre', 499, { tax: 0 }), DUDA = await art(F.B, 'Dudoso', 500, { duda: true }), VEINTE = await art(F.B, 'Bandeja', 2000, { clase: 'comida_preparada' });
      await q(`update items set price_cents = 2000 where id = $1::bigint`, [F.I.cerveza]);
      const pedir = (lineas, k, visto, x = {}) => PEDIR.crearPedido(ANA, { negocio: F.B, lineas: lineas.map(([item, n]) => ({ item, ch: {}, q: n })), cuando: 'asap', clave: k, modo: 'pickup', pago: { tipo: 'tarjeta', pm: PM }, regla: cuponRegla, visto, ...x }, 'pruebas');
      const pantalla = async (lineas, off = 0) => { const m = await PEDIR.menuPublico(F.B, 'es', ANA), C = calc(m, lineas.map(([id, n]) => ({ id, ch: {}, k: {}, nt: '', q: n }))), cup = Math.min(off, C.subCupon);
        const tax = DC.impuestoConDescuento(C.taxBase, C.subCupon, cup) + C.taxAlc, K = MARG.cargosDe(m.cargos, C.sub - cup, true); return { m, C, tax, total: C.sub - cup + tax + K.servicio + K.pequeno }; };
      const cierra = () => q(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'system' where user_id = $1::uuid and status in ('pending', 'confirmed')`, [ANA]);
      const mide = async (que, lineas, x, espera) => {
        const p = await pantalla(lineas, x.cupon ? 1000 : 0), k = crypto.randomUUID(), r = await pedir(lineas, k, { envio: 0, propina: 0, total: p.total }, x), o = r.ok ? await operacion(k) : null;
        ok(r.ok && o.tax === espera && o.tax === p.tax && o.tot === p.total, `${que}: impuesto ${espera} ¢ y total ${p.total} ¢, igual en la pantalla y en lo cobrado`, { r, o, tax: p.tax, total: p.total });
        if (!r.ok) return null;
        const b = (await q1(`with g as (select l.item_id = $2::bigint as alc, round(sum(l.line_total_cents * tasa_de_linea(l) / 100)) as i, sum(l.line_total_cents) as s from operation_lines l where l.operation_id = $1::bigint group by 1)
            select sum(case when alc or $3::int = 0 then i else round(i * (s - $3::int) / s) end)::int as t from g`, [o.id, F.I.cerveza, o.desc])).t;
        ok(b === o.tax, `…y la base, con la tasa guardada en cada línea, da lo mismo (${b} ¢)`); return o;
      };
      // 3 × 777 × 6 % + 2 × 333 × 8.875 % + 777 × 6 % + 0 = 139.86 + 59.1075 + 46.62 = 245.5875 → 246
      let o = await mide('comida, bebida, algo de antes y algo exento', [[POLLO, 3], [MALTA, 2], [VIEJO, 1], [LIBRE, 1]], {}, 246);
      let li = o ? await lineasDe(o.id) : [];
      const de = (id) => li.find((l) => l.item === id);
      ok(de(MALTA)?.dos === '8.88' && Number(de(MALTA)?.tres) === 8.875 && de(MALTA)?.t === 8.875 && Number(de(POLLO)?.tres) === 6 && de(LIBRE)?.t === 0 && de(LIBRE)?.tres !== null, 'cada línea guarda su tasa con tres decimales y con dos', li);
      const viejos = await mide('un pedido solo con lo de antes (sin clase) cobra lo de siempre', [[VIEJO, 1]], {}, 47);
      ok(viejos && (await lineasDe(viejos.id))[0].dos === '6.00', '…el 6 % de su ciudad');
      await cierra();
      // 6 % de 777 = 46.62; 8.875 % de 333 = 29.55 → 76 (una vez). El alcohol, aparte: 6 % de 2000 = 120.
      o = await mide('comida, bebida y alcohol en un pedido', [[POLLO, 1], [MALTA, 1], [F.I.cerveza, 1]], {}, 196); await cierra();
      const antesR = retenidas.length, D0 = await pantalla([[POLLO, 1], [DUDA, 1]]);
      ok(D0.m.items[DUDA].tax === null && D0.m.items[DUDA].nosell === true && D0.m.items[POLLO].nosell === false && D0.C.sin?.id === DUDA && D0.C.tax === 47, 'un plato sin tasa se ve en la carta, sin botón de compra; no cuenta como 0', { duda: D0.m.items[DUDA], C: D0.C.tax });
      let r = await pedir([[POLLO, 1], [DUDA, 1]], crypto.randomUUID(), { envio: 0, propina: 0, total: D0.total });
      ok(!r.ok && r.msg.es.includes('Dudoso') && r.msg.en.includes('Dudoso EN') && retenidas.length === antesR, `si llega a pedirse, se rechaza sin retener nada: «${r.msg?.es}»`, r);
      const v0 = await pantalla([[MALTA, 3]]); await regla('bebida_azucarada', 9.125);
      const k1 = crypto.randomUUID(); r = await pedir([[MALTA, 3]], k1, { envio: 0, propina: 0, total: v0.total });
      const v1 = await pantalla([[MALTA, 3]]);
      ok(!r.ok && r.cargos === true && r.precio.total === v1.total && v1.total !== v0.total && retenidas.length === antesR, `la tasa cambió entre ver y pagar: no se cobra y se dice el nuevo (${v0.total} → ${v1.total} ¢)`, r);
      r = await pedir([[MALTA, 3]], k1, { envio: 0, propina: 0, total: v1.total }); ok(r.ok && retenidas.at(-1) === v1.total, '…y con el nuevo sale', r); await cierra();

      console.log('2 · El alcohol devuelto de un pedido con cupón');
      // $20 de comida y $20 de cerveza, cupón de $10: comida 1000 + 60; cerveza 2000 + 120 (el cupón no la toca).
      o = await mide('$20 de comida, $20 de cerveza y cupón de $10', [[VEINTE, 1], [F.I.cerveza, 1]], { cupon: CUPON }, 180);
      ok(o?.desc === 1000 && o.sub === 4000, 'el cupón baja $10 a la comida');
      if (o) {
        await q(`update operation_lines set returned_at = now() where operation_id = $1::bigint and item_id = $2::bigint`, [o.id, F.I.cerveza]);
        for (const rep of [0, 300]) {
          await q(`update config_keys set def = $1::int where key = 'alcohol_reposicion_cents'`, [rep]);
          const v = await AE.alcoholDevuelto(o.id); ok(v === 2120 - rep, `se cobraron 2120 ¢ por la cerveza y vuelven ${2120 - rep} ¢${rep ? ` (menos ${rep} ¢ por reponer)` : ''}`, v);
        }
      }
      await cierra();

      console.log('3 · Mercado');
      const JABON = await art(M.B, 'Jabon', 333, { clase: 'general' }), ESPONJA = await art(M.B, 'Esponja', 333, { clase: 'general' }), ARROZ = await art(M.B, 'Arroz', 499, { clase: 'comida_casa' }), QUESO = await art(M.B, 'Queso', 777, { tax: 6 }), DUDAM = await art(M.B, 'Sin tasa', 400, { duda: true });
      await q(`delete from item_encargo where business_id = $1`, [M.B]);
      let opc = await MER.opcionesMercado(M.B, ANA);
      const hora = () => opc.dias.find((x) => x.k === 'man')?.pk?.find((f) => !f.lleno)?.v, prod = (id) => opc.prods.find((x) => x.id === id);
      ok(prod(DUDAM)?.tax === null && prod(DUDAM).puede === false && prod(JABON).puede === true && prod(JABON).tax === 8.875, 'un producto sin tasa se ve y no se puede pedir', prod(DUDAM));
      const veM = (ls) => { const x = ls.map(([id, n]) => { const p = prod(id), t = p.cents * n; return { t, i: DC.impuestoDeLinea(t, p.tax) }; }), sub = x.reduce((a, y) => a + y.t, 0), tax = x.reduce((a, y) => a + y.i, 0), K = MARG.cargosDe(opc.cargos, sub, true), total = sub + tax + K.servicio + K.pequeno; return { tax, visto: { envio: 0, total, retener: total } }; };
      const pedirM = (ls, k, x = {}) => MER.crearPedidoMercado(ANA, { negocio: M.B, clave: k, lineas: ls.map(([item, n]) => ({ item, q: n, o: null })), modo: 'pickup', sub: 'call', dia: 'man', hora: hora(), regla: cuponRegla, pago: { tipo: 'tarjeta', pm: PM }, ...x }, 'pruebas');
      const LM = [[JABON, 1], [ESPONJA, 1], [ARROZ, 1], [QUESO, 1]], vm = veM(LM), km = crypto.randomUUID();
      r = await pedirM(LM, km, { visto: vm.visto }); let om = r.ok ? await operacion(km) : null;
      ok(r.ok && om.tax === 107 && om.tax === vm.tax && om.tot === vm.visto.total && retenidas.at(-1) === vm.visto.retener, 'por línea: 30 + 30 + 0 + 47 = 107 ¢, igual en la pantalla, en el pedido y en lo retenido', { r, om, vm });
      li = om ? await lineasDe(om.id) : []; ok(de(JABON)?.dos === '8.88' && de(JABON)?.t === 8.875 && de(ARROZ)?.t === 0, 'cada línea con sus dos tasas', li);
      let n = retenidas.length;
      for (const [que, v] of [['un total menor', { ...vm.visto, total: vm.visto.total - 1 }], ['una retención menor', { ...vm.visto, retener: vm.visto.retener - 1 }], ['algo que no es un precio', 'x'], ['nulo', null], ['nada', undefined]]) {
        r = await pedirM(LM, crypto.randomUUID(), { visto: v }); ok(!r.ok && r.cargos === true && (v && v !== 'x' ? /precio cambió/ : /Revisa el precio/).test(r.msg.es) && (v && v !== 'x' ? /price changed/ : /Check the price/).test(r.msg.en) && retenidas.length === n, `con ${que} no se envía ni se retiene`, r);
      }
      const viejoM = veM([[JABON, 3]]); await regla('general', 9.125);
      r = await pedirM([[JABON, 3]], crypto.randomUUID(), { visto: viejoM.visto }); ok(!r.ok && r.cargos === true && retenidas.length === n, 'la tasa cambió entre ver y pagar: no se cobra', r);
      r = await pedirM([[JABON, 3]], crypto.randomUUID()); ok(r.ok, 'una app de antes, que no manda lo que vio, sigue', r);
      n = retenidas.length; r = await pedirM([[JABON, 1], [DUDAM, 1]], crypto.randomUUID()); ok(!r.ok && r.msg.es.includes('Sin tasa') && r.msg.en.includes('Sin tasa EN') && retenidas.length === n, `sin tasa se rechaza: «${r.msg?.es}»`, r);
      if (om) {
        ok((await MER.pasoMercado(M.B, om.number, 'aceptar', M.DUENA)).ok, 'el mercado acepta');
        const linea = de(ARROZ).id, st = async () => (await lineasDe(om.id)).find((l) => l.id === linea).status, props = async () => (await q(`select id::text from change_proposals where operation_id = $1::bigint and status = 'open'`, [om.id]));
        for (const [que, s] of [['sin tasa', DUDAM], ['el mismo producto', ARROZ], ['el de otro negocio', POLLO]]) { r = await MER.noHay(M.B, om.number, linea, s, M.DUENA); ok(!r.ok && !!r.msg.en && await st() === 'ok' && !(await props()).length, `un sustituto que no vale (${que}) no deja la línea marcada: «${r.msg?.es}»`, r); }
        r = await MER.noHay(M.B, om.number, linea, JABON, M.DUENA); const pr = await props();
        ok(r.ok && await st() === 'out' && pr.length === 1, 'uno que vale sí la marca y se propone', r);
        r = await MER.decidirSustituto(ANA, om.number, pr[0]?.id, true); li = await lineasDe(om.id); const nueva = li.at(-1);
        ok(r.ok && nueva.item === JABON && nueva.t === 9.125 && nueva.dos === '9.13', 'el sustituto entra con su tasa de hoy (9.125 %)', { r, nueva });
        r = await MER.pasoMercado(M.B, om.number, 'mandar', M.DUENA); const vv = await MER.vistaMercado(om.number, { userId: ANA });
        // 8.875 % de 333 = 29.55 → 30 (dos veces); 9.125 % de 333 = 30.39 → 30; 6 % de 777 → 47
        const real = li.filter((l) => l.status !== 'out').reduce((a, l) => a + DC.impuestoDeLinea(l.c, l.t), 0); const cob = await MER.aprobarPeso(ANA, om.number), pg = await q1(`select status as st, amount_cents::int as amt from payments where operation_id = $1::bigint order by id limit 1`, [om.id]), KV = om.tot - om.sub - om.tax, SR = li.filter((l) => l.status !== 'out').reduce((a, l) => a + l.c, 0);
        // Decisión DF · el cargo de servicio baja con lo que de verdad se recibe y nunca sube: el que da la base para lo recibido.
        const KM = Number((await q1(`select k.servicio + k.pequeno as n from operations o cross join lateral cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, $2::int) k where o.id = $1::bigint`, [om.id, SR])).n);
        ok(r.ok && cob.ok && real === 137 && KM > 0 && KM <= KV && pg.amt === SR + 137 + KM, 'lo cobrado al final suma el impuesto de cada línea con la tasa que guardó (137 ¢)', { r, real, cob, pg, KM, vv: vv?.numero });
      }

      console.log('4 · Tiendas');
      const CARTERA = await art(TI, 'Cartera', 3333, { clase: 'ropa', tax: 0 }), VASO = await art(TI, 'Vaso', 1333, { clase: 'general' }), DEANTES = await art(TI, 'Gorra', 777, { tax: 6 }), DUDAT = await art(TI, 'Dudosa', 900, { duda: true });
      let oa = await APT.opcionesApartar(TI, ANA); const dia = [...oa.dias].reverse().find((x) => x.horas.length), VT = (id) => oa.arts.find((x) => x.id === id);
      ok(VT(DUDAT)?.sinTasa === true && VT(VASO).sinTasa === false && VT(DEANTES).sinTasa === false, 'en la tienda, el artículo sin tasa se ve marcado (sin botón de compra)', VT(DUDAT));
      const LT = [CARTERA, VASO, DEANTES].map((item) => ({ item, qty: 1 })), cuenta = (lineas, como) => APT.cuentaApartar(ANA, { negocio: TI, lineas, como }), aparta = (lineas, x = {}) => APT.apartar(ANA, { negocio: TI, lineas, dia: dia.f, hora: dia.horas[0], clave: crypto.randomUUID(), ...x }, 'pruebas');
      // 0 + 9.125 % de 1333 = 121.6 → 122 + 6 % de 777 = 46.6 → 47 = 169
      let ct = await cuenta(LT, 'pagado'); ok(ct.ok && ct.imp === 169 && ct.total === 5443 + 169, 'lo que se paga en línea: 0 + 122 + 47 = 169 ¢', ct);
      n = retenidas.length; r = await aparta(LT, { pago: { pm: PM }, visto: ct.total - 1 }); ok(!r.ok && retenidas.length === n, 'con otro total visto no se retiene', r);
      r = await aparta(LT, { pago: { pm: PM }, visto: ct.total }); let ot = r.ok ? await q1(`select id::text, tax_cents::int as tax, total_cents::int as tot from operations where number = $1`, [r.numero]) : null;
      li = ot ? await lineasDe(ot.id) : []; ok(r.ok && ot.tax === 169 && ot.tot === ct.total && retenidas.at(-1) === ct.total && de(VASO).t === 9.125 && de(VASO).dos === '9.13', 'apartado y pagado: el mismo centavo en la cuenta, el apartado, lo retenido y sus líneas', { r, ot, li });
      await regla('general', 7.375); n = retenidas.length; r = await aparta(LT, { pago: { pm: PM }, visto: ct.total }); ok(r.ok && retenidas.length === n + 1 && retenidas.at(-1) < ct.total, 'la tasa bajó entre ver y pagar: se retiene lo menor', r);
      { const baja = (await cuenta(LT, 'pagado')).total; await regla('general', 9.125); await cierra(); n = retenidas.length; r = await aparta(LT, { pago: { pm: PM }, visto: baja }); ok(!r.ok && retenidas.length === n, 'la tasa subió entre ver y pagar: no se cobra', r); } await regla('general', 7.375);
      await cierra(); r = await aparta(LT, { visto: 5443 }); ot = r.ok ? await q1(`select id::text, tax_cents::int as tax from operations where number = $1`, [r.numero]) : null; li = ot ? await lineasDe(ot.id) : [];
      ok(r.ok && ot.tax === 0 && li.every((l) => l.t === 0), 'lo que se paga en la caja no lleva impuesto en la app, como siempre', { r, li }); await cierra();
      const conDuda = [{ item: VASO, qty: 1 }, { item: DUDAT, qty: 1 }]; n = retenidas.length;
      for (const [que, f] of [['la cuenta', () => cuenta(conDuda, 'pagado')], ['apartarlo en la caja', () => aparta(conDuda)], ['pagarlo en línea', () => aparta(conDuda, { pago: { pm: PM }, visto: 1 })]]) { r = await f(); ok(!r.ok && r.msg.es.includes('Dudosa') && r.msg.en.includes('Dudosa EN') && retenidas.length === n, `sin tasa, ${que}: no, y dice cuál`, r); }
      await q(`insert into item_encargo (item_id, business_id, city_id, enabled, lead_days) select id, business_id, 'hzl', true, 2 from items where id = any($1::bigint[])`, [[VASO, DUDAT]]);
      panel = { yo: { id: F.DUENA }, negocio: { id: TI, city_id: 'hzl', category_id: 'NEG-TIENDA' }, partes: ['cat', 'ord'] };
      const AEN = cargarApp('apps/web/app/panel/acciones-encargos.ts', S); r = await AEN.encargoGuardarAjustes(TI, { cupoDia: 50, diasMax: 30, efectivo: true });
      const AE2 = L('apartados-encargo'), fe = await AE2.fechasEncargoTienda(TI, [{ item: VASO, qty: 1, q: 1 }]), df = fe.ok ? (fe.dias ?? fe.fechas ?? []).find((x) => (x.horas ?? []).length) : null;
      const enc = df ? { fecha: df.fecha ?? df.f, hora: typeof df.horas[0] === 'string' ? df.horas[0] : df.horas[0].h ?? df.horas[0].v } : null, ce = await cuenta([{ item: VASO, qty: 1 }], 'encargo');
      ok(!!enc && ce.ok && ce.imp === 98, 'un encargo: 7.375 % de $13.33 = 98 ¢', { fe: JSON.stringify(fe).slice(0, 300), ce });
      if (enc) {
        r = await aparta([{ item: VASO, qty: 1, campos: {} }], { dia: '', hora: 0, encargo: enc, pago: { pm: PM }, visto: ce.total }); ot = r.ok ? await q1(`select id::text, tax_cents::int as tax, total_cents::int as tot from operations where number = $1`, [r.numero]) : null; li = ot ? await lineasDe(ot.id) : [];
        ok(r.ok && ot.tax === 98 && ot.tot === ce.total && li[0].t === 7.375 && li[0].dos === '7.38', '…y se guarda con su tasa', { r, li });
        n = retenidas.length; r = await aparta([{ item: DUDAT, qty: 1, campos: {} }], { dia: '', hora: 0, encargo: enc, pago: { pm: PM }, visto: 1 }); ok(!r.ok && r.msg.es.includes('Dudosa') && retenidas.length === n, 'un encargo sin tasa: no, y dice cuál', r);
      }

      console.log('5 · El panel');
      const cat = (on) => q(`update categories set catalog_on = $1 where id = 'NEG-TIENDA'`, [on]);
      const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'shop', '{"es":"Todo","en":"All"}'::jsonb) returning id::text`, [TI])).id; await q(`update items set section_id = $2::bigint where business_id = $1`, [TI, sec]);
      const P = await MENU.menuPanel(TI, 'shop');
      const prueba = []; for (const k of ['ropa', 'comida_preparada', 'comida_casa', 'bebida_azucarada', 'general', 'exento']) { const id = await art(TI, `Clase ${k}`, 100, { clase: k }); prueba.push([k, P.tasas[k], (await q1(`select tasa_articulo($1::bigint, 'hzl')::float8 as t`, [id])).t]); }
      ok(prueba.every(([, a, b]) => a === b) && P.tasaCiudad === (await q1(`select tasa_articulo($1::bigint, 'hzl')::float8 as t`, [DEANTES])).t, `la tasa que enseña el editor es la que se cobra (${prueba.map(([k, a]) => `${k} ${a}`).join(', ')})`, prueba);
      ok(P.items.find((x) => x.id === DUDAT)?.sinTasa === true && P.items.find((x) => x.id === VASO)?.sinTasa === false, 'el panel sabe cuál no tiene tasa');
      const nuevo = { name: 'Plato hondo', en: 'Bowl', desc: '', descEn: '', price: '5', sec, tax: 6, photos: [], sell: true, ch: ['pick'], ago: false, agoU: 'hoy', stk: 'none', left: 0, par: 1, maxQ: 0, tags: [], extra: 0, feat: false, avail: 'cat', av: null, grp: [], shop: { k: 'unid', ebt: false, edad: 0, tienda: false, label: 'Talla', tallas: [] } };
      const g = (id, x) => ACM.platoGuardar(TI, id, x), clase = async (id) => (await q1(`select tax_class as k, tax_pct::float8 as t from items where id = $1::bigint`, [id]));
      await cat(false); r = await g('new', nuevo); ok(r.ok && (await clase(r.id)).k === null && (await clase(r.id)).t === 6, 'con la categoría apagada, como siempre: con impuesto o exento', r); const deSiempre = r.id;
      await cat(true); r = await g('new', nuevo); ok(!r.ok && /para el impuesto/.test(r.mensaje.es) && /for tax/.test(r.mensaje.en), 'encendida, un artículo nuevo sin decir qué es no se guarda para vender', r);
      r = await g('new', { ...nuevo, clase: 'general' }); ok(r.ok && (await clase(r.id)).k === 'general', 'diciendo qué es, sí', r); const conClase = r.id;
      r = await g(conClase, { clase: null }); ok(!r.ok && (await clase(conClase)).k === 'general', 'a lo que ya lo dice no se le quita', r);
      r = await g(deSiempre, { price: '6' }); ok(r.ok && (await clase(deSiempre)).k === null && (await clase(deSiempre)).t === 6, 'lo de antes se guarda y sigue cobrando lo de siempre', r);
      r = await g(deSiempre, { tax: 0 }); const au = (await q1(`select before->>'exento' as a, after->>'exento' as d from audit_entries where target_id = $1 and action = 'producto.editar' order by audit_entries.id desc limit 1`, [TI]));
      ok(r.ok && (await clase(deSiempre)).t === 0 && au?.a === 'false' && au?.d === 'true', 'pasar de «con impuesto» a «exento» queda en la auditoría', { r, au });
      r = await ACM.platoDuplicar(TI, conClase); ok(r.ok && (await clase(r.id)).k === 'general', 'duplicar conserva la clase', r);
      r = await ACM.platoDuplicar(TI, DUDAT); ok(r.ok && (await q1(`select tasa_articulo_o_nula($1::bigint, 'hzl') as t`, [r.id])).t === null, 'y la copia de uno sin tasa tampoco se vende', r);
    });
  } catch (e) { fallas++; checks++; console.log('  ✗ se cayó: ' + (e.stack ?? e)); }
  finally { await T.fin(); } // los ajustes de la semilla que toca viven en el mundo: T.mundo los deshace en su propio finally (rollback)
})();
