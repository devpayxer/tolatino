// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4.5 y §5) · «Recorrido»: un pedido de comida y uno del mercado CON ALCOHOL de punta a punta, con los
// archivos REALES (pedir, mercado, cobros, la pasarela con su simulador, alcohol-venta) transpilados por pruebas/lib/ts-servidor.cjs y su «./db» atada a la
// conexión del mundo (pruebas/lib/alcohol-venta-base.cjs › mundo): cada transacción de la app es un punto de guardado de esa conexión, su «commit» dispara
// en ese momento lo diferido (set constraints … immediate) y su «rollback» vuelve al punto. Todo corre como la app (tolatino_app) y TODO se deshace al
// final (banderas, regla, cuentas de cobro, horarios, tarjeta, cupón, pedidos, cobros e intenciones del simulador): nada queda.
//   1. Comida (crearPedido): la base dice «no» AL CONFIRMAR (la bandera se apaga entre la decisión y el commit) → un «no» con su texto ES/EN (apagado),
//      sin pedido y con la retención soltada; el cupón no toma el alcohol (su compra mínima se mide sin la cerveza); con el cupón y el precio visto, el
//      pedido sale con alcohol, la licencia, la regla y los ml congelados, el impuesto del alcohol sin descuento y el cobro A NOMBRE DEL NEGOCIO (0441).
//   2. Mercado (crearPedidoMercado): sale con alcohol y a nombre del negocio; un sustituto de alcohol que pasa el límite no se acepta (y no queda nada); el
//      que cabe sí (el pedido entero vuelve a pasar por LA decisión); el peso real pasa lo retenido y lo de más se retiene a nombre del MISMO negocio.
// Comparado con DoorDash e Instacart (alcohol: la tienda es el vendedor de registro; el sustituto de alcohol lo acepta el cliente y vuelve a contar el
// límite; el cupón de la tienda no descuenta alcohol).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al5recorrido.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al5recorrido', { ok, resumen: () => ({ checks, fallas }) });
const { comun, ED, comoApp, persona, hace, negocio, mundo } = T;

// ── «./db» de la app, atada a la conexión del mundo ──
let W = null, NSP = 0, DIFERIDAS = '';
// Todo corre en una transacción con savepoints: cómo acabó cada «commit» lo dice esta prueba, como pg_xact_status lo diría de una transacción de verdad.
let ACABO = null;
const cliente = () => {
  const pila = [];
  return {
    async query(t, v) {
      const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
      if (k === 'begin') { const n = `app_${++NSP}`; await W.query(`savepoint ${n}`); pila.push(n); return { rows: [], rowCount: 0 }; }
      if (k === 'commit') {
        const n = pila[pila.length - 1]; ACABO = 'aborted';
        // Lo que la base deja para el commit (initially deferred) corre aquí, como en un commit de verdad; después vuelve a quedar diferido.
        await W.query(`set constraints ${DIFERIDAS} immediate`); await W.query(`set constraints ${DIFERIDAS} deferred`);
        await W.query(`release savepoint ${n}`); pila.pop(); ACABO = 'committed'; return { rows: [], rowCount: 0 };
      }
      if (k === 'rollback') { const n = pila.pop(); if (n) { await W.query(`rollback to savepoint ${n}`); await W.query(`release savepoint ${n}`); } return { rows: [], rowCount: 0 }; }
      return W.query(t, v);
    },
    release() {},
  };
};
const tx = async (fn) => { const c = cliente(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } };
const D = { db: () => ({ query: async (t, v) => (/pg_xact_status/.test(t) ? { rows: [{ st: ACABO }], rowCount: 1 } : W.query(t, v)), connect: async () => cliente() }), tx, enTx: (cx, fn) => (cx ? fn(cx) : tx(fn)),
  txAuditada: (al, fn) => tx(async (c) => { const r = await fn(c); if (r.ok && al) await al(c, r); return r; }) };

// Seguridad · S-02 (0471) · El recorrido corre como la app (tolatino_app, con RLS): quién pide se declara DE VERDAD (lib/acceso-db.ts firmado, como
// alcohol-venta-base), no con el doble de ts-servidor (que no declara): sin eso, la base no deja anotar el cobro.
const ACC = cargar('apps/web/lib/acceso-db.ts', { './db': D });
// ── Los módulos reales, con la pasarela del simulador (como din9dd10) ──
class ErrorStripe extends Error {}
const PAS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../acceso-db': ACC, '@/lib/acceso-db': ACC, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true, avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './acceso-db': ACC, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './acceso-db': ACC, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const VER = cargar('apps/web/lib/pagos/verificacion.ts', { '../db': D, '../acceso-db': ACC, '@/lib/acceso-db': ACC, './pasarela': { pasarela: PAS } });
const valores = async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await W.query(`select cfg_int($1) as v`, [k])).rows[0].v); return o; };
const config = { valores, valor: async (k) => (await valores(k))[k], cfgSql: (k) => `cfg_int('${k}')` };
const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts');
const MENU = cargar('apps/web/lib/menu.ts', { './db': D, './acceso-db': ACC, './menu-ventas': MV, './motivo-seguridad': cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } }) });
const MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './acceso-db': ACC, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: PAS } });
const DD = { driveSePuede: async () => ({ ok: false }), soloPickupDrive: async () => null };
const AVreal = cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './acceso-db': ACC, './alcohol-comun': comun, './alcohol-edad': ED });
// La decisión REAL; `entreDecisionYCommit`, si está, corre justo después de decidir (lo que cambia antes de que la base vuelva a exigirlo al confirmar).
let entreDecisionYCommit = null;
const AV = { ...AVreal, decidirAlcohol: async (c, p) => { const d = await AVreal.decidirAlcohol(c, p); if (entreDecisionYCommit) await entreDecisionYCommit(c); return d; } };
const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': { carteraVale: async () => ({ ok: true, cartera: null }) }, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './guardia-retencion': cargar('apps/web/lib/guardia-retencion.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas, './acceso-db': ACC }), './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './punto': cargar('apps/web/lib/punto.ts'), './alcohol-venta': AV, './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': { platosGuardadosDe: async () => [] }, './config': config, './db': D, './acceso-db': ACC, './menu': MENU,
  './pedidos': { vencer: async () => undefined }, './cobros': cobros, './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': D, './acceso-db': ACC }), '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG,
  './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './drive-despacho': DD, './pagos/verificacion': VER, './avisos': avisos });
const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': AV, './dias-especiales': DE, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './acceso-db': ACC, './menu': MENU,
  './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': VER, './pedir': PEDIR, './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG, './drive-despacho': DD }));
const { impuestoConDescuento } = cargar('apps/web/lib/cupon-seguidores.ts', { './db': D, './acceso-db': ACC });

(async () => {
  try {
    const F = await negocio({ comida: true }), M = await negocio();
    const ANA = await persona('Ana');
    const d = await T.AV.edadAlPedir(ANA, hace(35), F.B, [F.I.cerveza]);
    if (!d?.ok) throw new Error('no se declaró la edad');
    const PM = `pm_sim_visa_4242_${T.RUN}`, CODE = `ALC${T.RUN.slice(0, 5).toUpperCase()}`;
    // La regla de cerveza baja (4500 ml): 12 latas (4260 ml) caben y 13 (4615 ml) no.
    await mundo(F, { cerveza: 4500 }, async (c) => {
      W = c;
      DIFERIDAS = (await c.query(`select string_agg(distinct quote_ident(conname), ', ') as n from pg_constraint where condeferrable and condeferred`)).rows[0].n;
      // ── Lo de cobrar y abrir, dentro del mundo (como la dueña de la base) ──
      for (const N of [F, M]) {
        await c.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [N.B]);
        await c.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [N.B, `acct_sim_${N.B}`]);
        for (let dd = 0; dd < 7; dd++) await c.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [N.B, dd]);
        await c.query(`insert into delivery_settings (business_id) values ($1) on conflict (business_id) do nothing`, [N.B]);
        await c.query(`update delivery_settings set pickup = true, pay_card = true, auto_accept = false, min_order_cents = 0 where business_id = $1`, [N.B]);
      }
      await comoApp(c, () => c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ($1, 'hzl', true, true, true, 'negocio', $2::uuid, 'Prueba 9al-5')`, [M.B, M.DUENA]));
      await c.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1::uuid, $2, 'visa', '4242', '12/30', true, true, 'active')`, [ANA, PM]);
      await c.query(`insert into follows (follower_user_id, target_kind, target_id) values ($1::uuid, 'business', $2)`, [ANA, F.B]);
      await c.query(`insert into business_posts (business_id, city_id, kind, title, body, coupon_code, coupon_off_cents, coupon_min_cents, coupon_uses, ends_at, created_by)
                     values ($1, 'hzl', 'cupon', 'Cupón 9al-5', '$3 menos en pedidos de $10 o más.', $2, 300, 1000, 5, now() + interval '1 day', $3::uuid)`, [F.B, CODE, F.DUENA]);
      const regla = (await c.query(`select regla_id::text as r from margen_vigente('hzl')`)).rows[0]?.r ?? null;
      const duena = async (f) => { await c.query('reset session authorization'); try { return await f(); } finally { await c.query('set session authorization tolatino_app'); } };
      await c.query('set session authorization tolatino_app');
      ok((await c.query('select current_user::text as u')).rows[0].u === 'tolatino_app', '(precondición) el recorrido corre como la app');
      const retenidas = [], retener0 = PAS.retener;
      PAS.retener = async function (x) { const r = await retener0.call(this, x); retenidas.push({ x, r }); return r; };
      // Lo que se suelta: en el sandbox el simulador escribe con la conexión del mundo, dentro del pedido que se deshace; lo que se ve es que se pidió soltar.
      const liberadas = [], liberar0 = PAS.liberar;
      PAS.liberar = async function (pi) { liberadas.push(pi); return liberar0.call(this, pi); };
      const intento = async (pi) => (await duena(() => c.query(`select status, on_behalf_of as obo, amount_cents::int as amt from sim_intents where id = $1`, [pi]))).rows[0] ?? null;
      const cobrosDe = async (op) => (await duena(() => c.query(`select kind, status, stripe_payment_intent as pi, stripe_on_behalf_of as obo, held_cents::int as held from payments where operation_id = $1::bigint order by payments.id`, [op]))).rows;
      const pedido = (lineas, clave, visto, extra = {}) => PEDIR.crearPedido(ANA, { negocio: F.B, lineas, cuando: 'asap', clave, modo: 'pickup', pago: { tipo: 'tarjeta', pm: PM }, regla, visto, ...extra }, 'pruebas');
      // Con el precio que la pantalla vio (lo trae la primera respuesta, «el precio cambió», como la pantalla).
      const conPrecio = async (lineas, extra = {}) => { const k = crypto.randomUUID(); const r0 = await pedido(lineas, k, undefined, extra); return r0.ok || !r0.precio ? { r: r0, k } : { r: await pedido(lineas, k, r0.precio, extra), k, precio: r0.precio }; };

      console.log('1 · Comida (crearPedido)');
      // La base lo vuelve a exigir AL CONFIRMAR: entre la decisión y el commit se apaga la venta en la ciudad (la dueña de la base, dentro del pedido).
      const k1 = crypto.randomUUID(), cerv3 = [{ item: F.I.cerveza, ch: {}, q: 3 }, { item: F.I.postre, ch: {}, q: 3 }];
      const p1 = (await pedido(cerv3, k1, undefined)).precio;
      const antes = retenidas.length;
      entreDecisionYCommit = async (cx) => { await cx.query('reset session authorization'); await cx.query(`update feature_flags set enabled = false where key = 'alcohol.venta'`); await cx.query('set session authorization tolatino_app'); };
      let r1;
      try { r1 = await pedido(cerv3, k1, p1); } finally { entreDecisionYCommit = null; }
      ok(!r1.ok && r1.alcohol?.motivo === 'apagado' && r1.msg.es === comun.MOTIVO_ALCOHOL.apagado.es && r1.msg.en === comun.MOTIVO_ALCOHOL.apagado.en,
        `la base dice «no» al confirmar (alc_venta, apagado): un «no» con su texto ES/EN, no un error (${r1.msg?.es})`, r1);
      const pi1 = retenidas[antes]?.r?.pi;
      ok(!!pi1 && liberadas.includes(pi1), `…la retención que ya se había hecho se soltó (soltarSuelta → liberar ${pi1 ? 'la del pedido' : '¿?'})`, { pi1, liberadas });
      ok((await c.query(`select count(*)::int as n from operations where user_id = $1::uuid and client_key = $2`, [ANA, k1])).rows[0].n === 0, '…y no quedó pedido');
      ok((await c.query(`select enabled from feature_flags where key = 'alcohol.venta'`)).rows[0].enabled === true, '…y lo que se cambió dentro del pedido se deshizo con él');
      // El cupón no toma el alcohol: su compra mínima ($10) se mide sin la cerveza (3 × $9.99 + $4.50 con alcohol; $4.50 sin).
      const rc = await conPrecio([{ item: F.I.cerveza, ch: {}, q: 3 }, { item: F.I.postre, ch: {}, q: 1 }], { cupon: CODE });
      ok(!rc.r.ok && rc.r.cupon && rc.r.msg.es === 'Este cupón es para pedidos de $10 o más.' && rc.r.msg.en === 'This coupon is for orders of $10 or more.', `con $4.50 de comida y $29.97 de cerveza, el cupón de $10 no aplica: «${rc.r.msg?.es}»`, rc.r);
      // Con $13.50 de comida sí: el descuento sale de la comida y el impuesto de la cerveza no se rebaja.
      const rp = await conPrecio(cerv3, { cupon: CODE });
      const o = rp.r.ok ? (await duena(() => c.query(`select id::text, alcohol, alcohol_license_id::text as lic, alcohol_rule_id::text as regla, alcohol_ml as ml, alcohol_attestation_id::text as att,
          subtotal_cents::int as sub, discount_cents::int as desc, tax_cents::int as tax from operations where user_id = $1::uuid and client_key = $2`, [ANA, rp.k]))).rows[0] : null;
      ok(rp.r.ok && o?.alcohol === true, `el pedido de comida sale con alcohol (${rp.r.ok ? rp.r.numero : rp.r.msg?.es})`, rp.r);
      if (o) {
        const regA = (await c.query(`select id::text from alcohol_rules where state = 'PA' and type_key = 'R' order by alcohol_rules.id desc limit 1`)).rows[0]?.id;
        ok(o.lic === String(F.LIC) && o.regla === regA && o.ml?.cerveza === 1065 && !!o.att, `con la licencia, la regla y los ml congelados (cerveza ${o.ml?.cerveza} ml) y la declaración atada`, o);
        const esperado = impuestoConDescuento(Math.round(1350 * 0.06), 1350, 300) + Math.round(2997 * 0.06);
        ok(o.sub === 4347 && o.desc === 300 && o.tax === esperado, `cupón $3.00 sobre la comida; impuesto ${o.tax} ¢ = el de la comida con descuento + el de la cerveza entero (${esperado} ¢)`, o);
        const P = await cobrosDe(o.id);
        ok(P.length === 1 && P[0].obo === `acct_sim_${F.B}` && (await intento(P[0].pi))?.obo === `acct_sim_${F.B}`, `el cobro sale A NOMBRE DEL NEGOCIO (on_behalf_of ${P[0]?.obo}, también en el simulador)`, P);
        ok((await duena(() => c.query(`select count(*)::int as n from follower_coupon_uses where operation_id = $1::bigint`, [o.id]))).rows[0].n === 1, 'el uso del cupón queda con el pedido');
      }

      console.log('2 · Mercado (crearPedidoMercado)');
      const op = await MER.opcionesMercado(M.B, ANA);
      const pr = Object.fromEntries((op?.prods ?? []).map((x) => [x.id, x.puede]));
      ok(pr[M.I.cerveza] === true && pr[M.I.vino] === true && pr[M.I.licor] === false && pr[M.I.tabaco] === false && pr[M.I.pan] === true, 'el catálogo del mercado: cerveza y vino se piden; el licor (límite 0) y el tabaco (solo en la tienda) no', pr);
      const hora = op?.dias.find((x) => x.k === 'man')?.pk?.find((f) => !f.lleno)?.v;
      const km = crypto.randomUUID();
      const rm = await MER.crearPedidoMercado(ANA, { negocio: M.B, clave: km, lineas: [{ item: M.I.cerveza, q: 12, o: null }, { item: M.I.pan, q: 1, o: null }, { item: M.I.leche, q: 1, o: null }, { item: M.I.carne, q: 2, o: null }],
        modo: 'pickup', sub: 'call', dia: 'man', hora, pago: { tipo: 'tarjeta', pm: PM }, regla }, 'pruebas');
      const om = rm.ok ? (await duena(() => c.query(`select id::text, number, alcohol, alcohol_ml as ml from operations where user_id = $1::uuid and client_key = $2`, [ANA, km]))).rows[0] : null;
      ok(rm.ok && om?.alcohol === true && om.ml?.cerveza === 4260, `el pedido del mercado sale con alcohol: 12 cervezas (4260 ml), pan, leche y 2 lb de carne (${om?.number ?? rm.msg?.es})`, rm);
      if (om) {
        const P0 = await cobrosDe(om.id);
        ok(P0.length === 1 && P0[0].obo === `acct_sim_${M.B}`, `su retención sale a nombre del mercado (${P0[0]?.obo})`, P0);
        await duena(() => c.query(`update operations set status = 'confirmed', status_detail = 'preparando' where id = $1::bigint`, [om.id]));
        const L = Object.fromEntries((await duena(() => c.query(`select item_id::text as item, id::text from operation_lines where operation_id = $1::bigint`, [om.id]))).rows.map((x) => [x.item, x.id]));
        const prop = async () => (await duena(() => c.query(`select id::text from change_proposals where operation_id = $1::bigint and status = 'open' order by change_proposals.id desc limit 1`, [om.id]))).rows[0]?.id;
        // No hay leche: el mercado propone otra cerveza. 13 latas (4615 ml) pasan el límite: no se acepta y no queda nada.
        const nh = await MER.noHay(M.B, om.number, L[M.I.leche], M.I.cerveza, M.DUENA);
        const pl = await prop();
        const sl = await MER.decidirSustituto(ANA, om.number, pl, true);
        ok(nh.ok && !sl.ok && sl.msg.es.startsWith(comun.MOTIVO_ALCOHOL.limite.es) && sl.msg.en.startsWith(comun.MOTIVO_ALCOHOL.limite.en), `un sustituto de alcohol que pasa el límite no se acepta: «${sl.msg?.es}»`, sl);
        const tras = (await duena(() => c.query(`select (select count(*)::int from operation_lines where operation_id = $1::bigint and sub_of is not null) as subs, (select status from change_proposals where id = $2::bigint) as st`, [om.id, pl]))).rows[0];
        ok(tras.subs === 0 && tras.st === 'open', '…no entra la línea y el cambio sigue abierto (todo se deshizo)', tras);
        ok((await MER.decidirSustituto(ANA, om.number, pl, false)).ok, '…y la persona lo rechaza');
        // No hay pan: el mercado propone vino. Cabe (750 ml de 3000): se acepta y el pedido entero vuelve a pasar por LA decisión.
        const nv = await MER.noHay(M.B, om.number, L[M.I.pan], M.I.vino, M.DUENA);
        const sv = await MER.decidirSustituto(ANA, om.number, await prop(), true);
        const vino = (await duena(() => c.query(`select alcohol_class, sub_of::text as de from operation_lines where operation_id = $1::bigint and item_id = $2::bigint`, [om.id, M.I.vino]))).rows[0];
        ok(nv.ok && sv.ok && vino?.alcohol_class === 'vino' && vino.de === L[M.I.pan], `el vino en lugar del pan sí se acepta (clase ${vino?.alcohol_class}, en lugar de la línea ${vino?.de})`, sv);
        // El peso real (5 lb de las 2 pedidas) pasa lo retenido: con su OK, lo de más se retiene a nombre del MISMO negocio.
        const foto = (await duena(() => c.query(`insert into media (owner_kind, owner_id, url, uploaded_by, status) values ('user', $1::text, $2, $1::uuid, 'visible') returning id::text`, [M.DUENA, `/alc9al5-balanza-${T.RUN}.jpg`]))).rows[0].id;
        const pe = await MER.pesarLinea(M.B, om.number, L[M.I.carne], 5, foto, M.DUENA);
        await duena(() => c.query(`update operations set status_detail = 'pesado', details = details || jsonb_build_object('ok_mas', 1) where id = $1::bigint`, [om.id]));
        const ap = await MER.aprobarPeso(ANA, om.number);
        const P1 = await cobrosDe(om.id), ex = P1.find((x) => x.kind === 'extra');
        ok(pe.ok && ap.ok && ex && ex.held > 0, `pesado (5 lb) y aprobado: se retuvieron ${ex?.held ?? '?'} ¢ más (${ap.ok ? 'ok' : ap.msg?.es})`, { pe, ap, P1 });
        ok(ex?.obo === `acct_sim_${M.B}` && (await intento(ex?.pi))?.obo === `acct_sim_${M.B}`, `lo de más hereda el vendedor del primer cobro (on_behalf_of ${ex?.obo}, también en el simulador)`, ex);
      }
      PAS.retener = retener0; PAS.liberar = liberar0;
    });
    ok((await T.q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [ANA])).n === 0 && (await T.q1(`select enabled from feature_flags where key = 'alcohol.venta'`)).enabled !== true,
      'al terminar no quedó nada: ni pedidos ni la venta encendida (el mundo se deshizo)');
  } catch (e) { ok(false, 'la prueba no terminó', String(e.stack || e).slice(0, 600)); }
  // Lo global se cambió solo dentro de mundo(), que lo deshace con su rollback; aquí se cierra la conexión.
  finally { await T.fin(); }
})();
