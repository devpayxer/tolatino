// 9al-8 (decisión BQ; plan docs/diseno/plan/alcohol.md §4.5 y §7.2) · La pausa del equipo y el `dato` de LA decisión llegan a la pantalla por la RUTA DEL
// SERVIDOR: crearPedido (comida) y crearPedidoMercado (mercado), con los archivos REALES (pedir, mercado, cobros, la pasarela con su simulador,
// alcohol-venta, alcohol-comun) transpilados por pruebas/lib/ts-servidor.cjs y su «./db» atada a la conexión del mundo (como alc9al5recorrido: cada
// transacción de la app es un punto de guardado; TODO se deshace al final). Corre como la app (tolatino_app).
//   1. Un negocio pausado por el equipo (alcohol_bloqueos): el catálogo del pedido ya no deja pedir la cerveza (sin pedido); LA decisión, si se llega,
//      dice «negocio» con dato { pausa: 'equipo' } y el texto de la pausa (no «no vende por la app»). Comida y mercado.
//   2. Una cuenta pausada: «edad» (con edad: true), dato { pausa: 'cuenta' } y el texto de la pausa (no «confirma que tienes 21»); sin pedido. Las dos rutas.
//   3. Una sola fuente: el texto que dice el servidor es el mismo que la pantalla saca del dato (lib/alcohol-pantallas.ts › textoAlcohol).
//   4. Sin pausa: el límite llega con su dato (max, clase) y nada más; datoPublico no deja salir la zona ni su nombre.
// Comparado con DoorDash y Uber Eats (cuando la cuenta o la tienda no puede vender alcohol, el pago lo dice con su motivo y deja seguir sin el alcohol).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al8servidor.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const crypto = require('crypto');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al8servidor', { ok, resumen: () => ({ checks, fallas }) });
const { comun, ED, comoApp, persona, hace, negocio, mundo } = T;
const PANT = cargarApp('apps/web/lib/alcohol-pantallas.ts');

// ── «./db» de la app, atada a la conexión del mundo (como alc9al5recorrido) ──
let W = null, NSP = 0, DIFERIDAS = '';
const cliente = () => {
  const pila = [];
  return {
    async query(t, v) {
      const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
      if (k === 'begin') { const n = `app_${++NSP}`; await W.query(`savepoint ${n}`); pila.push(n); return { rows: [], rowCount: 0 }; }
      if (k === 'commit') {
        const n = pila[pila.length - 1];
        await W.query(`set constraints ${DIFERIDAS} immediate`); await W.query(`set constraints ${DIFERIDAS} deferred`);
        await W.query(`release savepoint ${n}`); pila.pop(); return { rows: [], rowCount: 0 };
      }
      if (k === 'rollback') { const n = pila.pop(); if (n) { await W.query(`rollback to savepoint ${n}`); await W.query(`release savepoint ${n}`); } return { rows: [], rowCount: 0 }; }
      return W.query(t, v);
    },
    release() {},
  };
};
const tx = async (fn) => { const c = cliente(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => undefined); throw e; } };
const D = { db: () => ({ query: (t, v) => W.query(t, v), connect: async () => cliente() }), tx, enTx: (cx, fn) => (cx ? fn(cx) : tx(fn)),
  txAuditada: (al, fn) => tx(async (c) => { const r = await fn(c); if (r.ok && al) await al(c, r); return r; }) };

class ErrorStripe extends Error {}
const PAS = cargar('apps/web/lib/pagos/pasarela.ts', { '../encendido-pendiente': { metaSinCobro: () => false }, '../db': D, '../entorno': { ENTORNO: 'pruebas' }, './stripe': { ErrorStripe, stripe: async () => { throw new Error('sin Stripe'); }, stripeArchivo: async () => { throw new Error('sin Stripe'); } },
  '../tiendas/revision': { pagoBloqueado: async () => null } }).pasarela;
const avisos = { avisar: async () => true, avisarMuchos: async () => undefined, avisarNegocio: async () => true, avisarPedido: async () => undefined, avisarEntregado: async () => undefined };
const alertas = cargar('apps/web/lib/dinero-alertas.ts', { './db': D, './avisos': avisos, './admin': { auditar: async () => undefined } });
const cobros = cargar('apps/web/lib/cobros.ts', { './correo/recibos': { reciboPedido: async () => undefined }, './pedido-sin-cobro': { decirSinCobro: async () => true }, './cobro-queda': cargar('apps/web/lib/cobro-queda.ts'), './db': D, './pagos/pasarela': { pasarela: PAS }, './vista-equipo': { soloLectura: () => false }, './avisos': avisos, './dinero-alertas': alertas,
  './soporte-equipo': {}, './soporte': { avisarCaso: async () => undefined }, './consulta-pasarela': { auditarCierre: async () => undefined }, './devolucion-consulta': {} });
const VER = cargar('apps/web/lib/pagos/verificacion.ts', { '../db': D, './pasarela': { pasarela: PAS } });
const valores = async (...ks) => { const o = {}; for (const k of ks) o[k] = Number((await W.query(`select cfg_int($1) as v`, [k])).rows[0].v); return o; };
const config = { valores, valor: async (k) => (await valores(k))[k], cfgSql: (k) => `cfg_int('${k}')` };
const DE = cargar('apps/web/lib/dias-especiales.ts'), MV = cargar('apps/web/lib/menu-ventas.ts'), VP = cargar('apps/web/lib/visible-publico.ts');
const MSEG = cargar('apps/web/lib/motivo-seguridad.ts', { './idioma': { idioma: async () => 'es' } });
const MENU = cargar('apps/web/lib/menu.ts', { './db': D, './menu-ventas': MV, './motivo-seguridad': MSEG });
const MARG = cargar('apps/web/lib/margenes.ts', { './db': D, './admin': { auditar: async () => undefined }, './pagos/pasarela': { pasarela: PAS } });
const DD = { driveSePuede: async () => ({ ok: false }), soloPickupDrive: async () => null };
const AV = cargar('apps/web/lib/alcohol-venta.ts', { './db': D, './alcohol-comun': comun, './alcohol-edad': ED });
const PEDIR = cargar('apps/web/lib/pedir.ts', { './tope-franja': { franjasHoy: async () => null, franjaPara: async () => null, errorFranja: () => null }, './pagos/carteras': { carteraVale: async () => ({ ok: true, cartera: null }) }, './combos': { leerCombos: async () => ({}) }, './recibe-otra': { leerRecibe: () => ({ ok: true, v: null }), errorRecibe: () => null }, './guardia-retencion': cargar('apps/web/lib/guardia-retencion.ts', { './db': D, './cobros': cobros, './dinero-alertas': alertas }), './alergia-pedido': { leerPeticion: () => ({ ok: true, peticion: null }), errorAlergia: () => null }, './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './encargos': { errorEncargo: () => null }, './apertura': { errorApertura: () => null }, './camion': { errorCamion: () => null }, './encargos-comun': {}, './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './punto': cargar('apps/web/lib/punto.ts'), './alcohol-venta': AV, './dias-especiales': DE, './menu-ventas': MV, './visible-publico': VP, './platos-guardados': { platosGuardadosDe: async () => [] }, './config': config, './db': D, './menu': MENU,
  './pedidos': { vencer: async () => undefined }, './cobros': cobros, './cupon-seguidores': cargar('apps/web/lib/cupon-seguidores.ts', { './db': D }), '@/lib/dos-idiomas': cargar('apps/web/lib/dos-idiomas.ts'), './margenes': MARG,
  './pedido-cancelar-comun': cargar('apps/web/lib/pedido-cancelar-comun.ts', { './apartado-soltar-comun': cargar('apps/web/lib/apartado-soltar-comun.ts'), './pedido-tarde-comun': require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/pedido-tarde-comun.ts'), './encargo-no-entregado-comun': cargar('apps/web/lib/encargo-no-entregado-comun.ts') }), './drive-despacho': DD, './pagos/verificacion': VER, './avisos': avisos });
const MER = require('../lib/merc-visto.cjs')(cargar('apps/web/lib/mercado.ts', { './partes-vivas': cargar('apps/web/lib/partes-vivas.ts', { './db': D }), './visible-publico': cargar('apps/web/lib/visible-publico.ts'), './merc-opciones': cargar('apps/web/lib/merc-opciones.ts'), './nota-linea': cargar('apps/web/lib/nota-linea.ts', { './resenas-filtro': cargar('apps/web/lib/resenas-filtro.ts'), './texto-datos': cargar('apps/web/lib/texto-datos.ts') }), './alcohol-venta': AV, './dias-especiales': DE, './cobros': cobros, './devolucion-cancelar': cargar('apps/web/lib/devolucion-cancelar.ts'), './db': D, './menu': MENU,
  './pagos/pasarela': { pasarela: PAS }, './pagos/verificacion': VER, './pedir': PEDIR, './avisos': avisos, './dinero-alertas': alertas, './margenes': MARG, './drive-despacho': DD }));

const mismo = (a, b) => !!a && !!b && a.es === b.es && a.en === b.en;

(async () => {
  try {
    const F = await negocio({ comida: true }), M = await negocio();
    const ANA = await persona('Ana');
    for (const N of [F, M]) { const d = await T.AV.edadAlPedir(ANA, hace(35), N.B, [N.I.cerveza]); if (!d?.ok) throw new Error('no se declaró la edad'); }
    const PM = `pm_sim_visa_4242_${T.RUN}`;
    await mundo(F, { cerveza: 4500 }, async (c) => {
      W = c;
      DIFERIDAS = (await c.query(`select string_agg(distinct quote_ident(conname), ', ') as n from pg_constraint where condeferrable and condeferred`)).rows[0].n;
      for (const N of [F, M]) {
        await c.query(`update business_stats_cache set plan = 'pro' where business_id = $1`, [N.B]);
        await c.query(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, $2, 'enabled', true, true, true)`, [N.B, `acct_sim_${N.B}`]);
        for (let dd = 0; dd < 7; dd++) await c.query(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["00:00","00:00"]]'::jsonb)`, [N.B, dd]);
        await c.query(`insert into delivery_settings (business_id) values ($1) on conflict (business_id) do nothing`, [N.B]);
        await c.query(`update delivery_settings set pickup = true, pay_card = true, auto_accept = false, min_order_cents = 0 where business_id = $1`, [N.B]);
      }
      await comoApp(c, () => c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ($1, 'hzl', true, true, true, 'negocio', $2::uuid, 'Prueba 9al-8')`, [M.B, M.DUENA]));
      await c.query(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated, status) values ($1::uuid, $2, 'visa', '4242', '12/30', true, true, 'active')`, [ANA, PM]);
      const regla = (await c.query(`select regla_id::text as r from margen_vigente('hzl')`)).rows[0]?.r ?? null;
      const pausa = (kind, sujeto, negocioId, paused = true) => c.query(`insert into alcohol_bloqueos (subject_kind, subject_id, business_id, paused, motive, reason, by_staff)
          values ($1, $2, $3, $4, 'otro', 'Prueba 9al-8 (se deshace)', $5::uuid)`, [kind, sujeto, negocioId, paused, F.ADMIN]);
      const duena = async (f) => { await c.query('reset session authorization'); try { return await f(); } finally { await c.query('set session authorization tolatino_app'); } };
      const pedidosDe = async () => (await duena(() => c.query(`select count(*)::int as n from operations where user_id = $1::uuid`, [ANA]))).rows[0].n;
      await c.query('set session authorization tolatino_app');
      ok((await c.query('select current_user::text as u')).rows[0].u === 'tolatino_app', '(precondición) corre como la app');

      const comida = (lineas) => PEDIR.crearPedido(ANA, { negocio: F.B, lineas, cuando: 'asap', clave: crypto.randomUUID(), modo: 'pickup', pago: { tipo: 'tarjeta', pm: PM }, regla }, 'pruebas');
      const op = await MER.opcionesMercado(M.B, ANA);
      const dia = op?.dias.find((x) => x.k === 'man'), hora = dia?.pk?.find((f) => !f.lleno)?.v;
      ok(!!hora, '(precondición) el mercado tiene una hora para recoger mañana', op?.dias);
      const mercado = (lineas) => MER.crearPedidoMercado(ANA, { negocio: M.B, clave: crypto.randomUUID(), lineas, modo: 'pickup', sub: 'call', dia: 'man', hora, pago: { tipo: 'tarjeta', pm: PM }, regla }, 'pruebas');
      const CER_F = [{ item: F.I.cerveza, ch: {}, q: 1 }, { item: F.I.postre, ch: {}, q: 1 }], CER_M = [{ item: M.I.cerveza, q: 1, o: null }, { item: M.I.pan, q: 1, o: null }];
      const n0 = await pedidosDe();

      console.log('1 · El negocio pausado por el equipo');
      // El catálogo del pedido ya pregunta a la base (alcohol_negocio_venta, pausada por 0444): el artículo de alcohol no se puede pedir antes de llegar a
      // LA decisión. La decisión, si se llega (la pausa entra entre leer el carrito y decidir), dice la pausa con su texto.
      for (const [ruta, N, pedir, lineas] of [['comida (crearPedido)', F, comida, CER_F], ['mercado (crearPedidoMercado)', M, mercado, CER_M]]) {
        await duena(() => pausa('business', N.B, N.B));
        const r = await pedir(lineas);
        ok(!r.ok && /Cerveza 12 oz/.test(r.msg?.es ?? '') && !r.alcohol, `${ruta}: la cerveza no se puede pedir (el catálogo la saca antes de decidir: «${r.msg?.es}»)`, r);
        const d = await AV.decidirAlcohol(c, { negocio: N.B, userId: ANA, lineas: [{ item: N.I.cerveza, q: 1 }], modo: 'pickup', pago: 'tarjeta', direccion: null, cuando: null });
        ok(!d.ok && d.motivo === 'negocio' && AV.datoPublico(d.dato)?.pausa === 'equipo' && mismo(d.msg, comun.TEXTO_PAUSA_NEGOCIO) && !mismo(d.msg, comun.MOTIVO_ALCOHOL.negocio),
          `${ruta}: LA decisión dice «negocio» con la pausa y su texto («${d.msg?.es}»)`, d);
        ok(!d.ok && mismo(PANT.textoAlcohol(d.motivo, AV.datoPublico(d.dato), d.msg), d.msg), `${ruta}: la pantalla dice lo mismo que el servidor (una sola fuente)`);
        await duena(() => pausa('business', N.B, N.B, false));
      }
      ok((await pedidosDe()) === n0, '…y no quedó ningún pedido');

      console.log('2 · La cuenta pausada por el equipo');
      await duena(() => pausa('user', ANA, null));
      for (const [ruta, pedir, lineas] of [['comida (crearPedido)', comida, CER_F], ['mercado (crearPedidoMercado)', mercado, CER_M]]) {
        const r = await pedir(lineas);
        ok(!r.ok && r.alcohol?.motivo === 'edad' && r.edad === true && r.alcohol?.dato?.pausa === 'cuenta', `${ruta}: «edad» (edad: true) con dato pausa cuenta`, r);
        ok(!r.ok && mismo(r.msg, comun.TEXTO_PAUSA_CUENTA) && !/21/.test(r.msg.es), `${ruta}: el texto de la pausa, no «confirma que tienes 21» («${r.msg?.es}»)`, r.msg);
        ok(!r.ok && mismo(PANT.textoAlcohol(r.alcohol?.motivo, r.alcohol?.dato, r.msg), r.msg) && PANT.salidaDeMotivo(r.alcohol?.motivo, r.alcohol?.dato) === 'quitar', `${ruta}: la pantalla dice lo mismo y solo ofrece quitar el alcohol`);
      }
      await duena(() => pausa('user', ANA, null, false));
      ok((await pedidosDe()) === n0, '…y no quedó ningún pedido');

      console.log('3 · Sin pausa: el dato del límite llega, y solo lo que sirve');
      const rl = await mercado([{ item: M.I.cerveza, q: 12, o: null }, { item: M.I.cerveza, q: 1, o: null }]);
      const dl = rl.alcohol?.dato ?? {};
      ok(!rl.ok && rl.alcohol?.motivo === 'limite' && dl.max === 4500 && dl.clase === 'cerveza', `13 cervezas pasan el límite: «limite» con max ${dl.max} y clase ${dl.clase}`, rl);
      ok(Object.keys(dl).every((k) => ['max', 'clase'].includes(k)), `…sin los ml del carrito ni nada más (${Object.keys(dl).join(', ')})`, dl);
      ok(!rl.ok && mismo(PANT.textoAlcohol('limite', dl, rl.msg), PANT.textoAlcohol('limite', { max: 4500 })) && /152 oz/.test(PANT.textoAlcohol('limite', dl).es), 'la pantalla dice el máximo en oz con ese dato');
      const z = AV.datoPublico({ motivo: 'zona', zona: 77, nombre: 'Campus X' });
      ok(z && z.motivo === 'zona' && !('zona' in z) && !('nombre' in z), 'datoPublico: de una zona sin entrega sale solo el motivo (ni su id ni su nombre)', z);
      ok(AV.datoPublico({ pausa: 'otra', items: [1] }) === null && AV.datoPublico(null) === null, 'datoPublico: lo que no se conoce no sale');
      ok(mismo(AV.textoMotivo('edad', { pausa: 'cuenta' }), comun.TEXTO_PAUSA_CUENTA) && mismo(AV.textoMotivo('negocio', { pausa: 'equipo' }), comun.TEXTO_PAUSA_NEGOCIO)
        && mismo(AV.textoMotivo('edad', {}), comun.MOTIVO_ALCOHOL.edad), 'textoMotivo: la pausa con su texto; sin pausa, el de siempre');
      ok(PANT.TEXTO_PAUSA_CUENTA === comun.TEXTO_PAUSA_CUENTA || mismo(PANT.TEXTO_PAUSA_CUENTA, comun.TEXTO_PAUSA_CUENTA), 'una sola fuente: las pantallas reexportan el texto de alcohol-comun');
    });
    ok((await T.q1(`select count(*)::int as n from operations where user_id = $1::uuid`, [ANA])).n === 0 && (await T.q1(`select count(*)::int as n from alcohol_bloqueos where reason = 'Prueba 9al-8 (se deshace)'`)).n === 0,
      'al terminar no quedó nada (ni pedidos ni pausas): el mundo se deshizo');
  } catch (e) { ok(false, 'la prueba no terminó', String(e.stack || e).slice(0, 600)); }
  finally { await T.fin(); }
})();
