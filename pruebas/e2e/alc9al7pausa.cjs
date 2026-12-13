// 13 dic (9al-7, decisión BQ; plan docs/diseno/plan/alcohol.md §4.5 y §7.2) · «Pausas»: lo que el equipo pausa (alcohol_bloqueos, 0444) lo respeta LA decisión
// de venta (0442, redefinida en 0444 con la misma firma). Contra la base de pruebas, sin servidor; lo propio de la corrida queda con su id y lo global se
// deshace (pruebas/lib/alcohol-venta-base.cjs). Las pausas se escriben dentro del mundo: se deshacen con él.
//   1. Sin pausas: vende (la decisión, el catálogo y alcohol_vendible).
//   2. Un artículo pausado: «articulo» al pedir; fuera del catálogo; los demás siguen. Reanudarlo (otra fila) lo devuelve.
//   3. El negocio pausado: «negocio» al pedir (dato pausa equipo); el catálogo no lo vende; reanudarlo lo devuelve.
//   4. Una cuenta pausada: «edad» al pedir (dato pausa cuenta); las demás personas siguen. Como la app (tolatino_app) también.
//   5. La pausa sigue a la persona (cuenta_que_queda): una cuenta pausada que se fusiona en otra deja pausada a la que queda; levantarla en la que queda
//      la levanta.
//   6. El mostrador de un pedido del MERCADO con alcohol para recoger: sin una revisión de identificación en regla no pasa a «Lo recogió» (sin_revision de 0444 o
//      alcohol_entrega de 0443, que corre antes por nombre).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al7pausa.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al7pausa', { ok, resumen: () => ({ checks, fallas }) });
const { AV, pista, comoApp, persona, hace, negocio, mundo, decidir, motivo, operacion } = T;

(async () => {
  try {
    const N = await negocio();
    const ANA = await persona('Ana'), BEA = await persona('Bea'), VIEJA = await persona('Vieja');
    for (const u of [ANA, BEA, VIEJA]) {
      const d = await AV.edadAlPedir(u, hace(30), N.B, [N.I.cerveza]);
      if (!d || !d.ok || d.resultado !== 'ok') throw new Error(`no se declaró la edad: ${JSON.stringify(d)}`);
    }
    const CER = [{ item: N.I.cerveza, q: 1 }];

    await mundo(N, {}, async (c) => {
      const pausa = (kind, sujeto, paused = true) => c.query(`insert into alcohol_bloqueos (subject_kind, subject_id, business_id, paused, motive, reason, by_staff)
          values ($1, $2, $3, $4, 'otro', 'Prueba 9al-7 (se deshace)', $5::uuid)`, [kind, sujeto, kind === 'user' ? null : N.B, paused, N.ADMIN]);
      const catalogo = async () => (await c.query(`select count(*)::int as n from alcohol_negocio_venta($1)`, [N.B])).rows[0].n;
      const vendible = async (i) => (await c.query(`select alcohol_vendible($1::bigint) as v`, [i])).rows[0].v;

      console.log('1 · Sin pausas');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok', 'vende la cerveza');
      ok((await catalogo()) === 1 && (await vendible(N.I.cerveza)) === true, 'el catálogo la vende (alcohol_negocio_venta, alcohol_vendible)');

      console.log('2 · Un artículo pausado');
      await pausa('item', N.I.cerveza);
      const a = await decidir(c, N, { u: ANA, lineas: CER });
      ok(motivo(a) === 'articulo', 'pedirlo: «articulo»', a);
      ok((await vendible(N.I.cerveza)) === false && (await catalogo()) === 1, 'fuera del catálogo; el negocio sigue vendiendo');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.vino, q: 1 }] })) === 'ok' && (await vendible(N.I.vino)) === true, 'los demás artículos siguen');
      await pausa('item', N.I.cerveza, false);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok' && (await vendible(N.I.cerveza)) === true, 'reanudarlo (otra fila) lo devuelve');

      console.log('3 · El negocio pausado');
      await pausa('business', N.B);
      const n = await decidir(c, N, { u: ANA, lineas: CER });
      const crudo = (await c.query(`select alcohol_puede_vender($1, $2::uuid, $3::jsonb, 'pickup', 'tarjeta', null, null, null) as d`, [N.B, ANA, JSON.stringify(CER)])).rows[0].d;
      ok(motivo(n) === 'negocio' && crudo.dato?.pausa === 'equipo', 'pedir: «negocio», con dato pausa equipo', { n, crudo });
      ok((await catalogo()) === 0 && (await vendible(N.I.cerveza)) === false, 'el catálogo no lo vende');
      await pausa('business', N.B, false);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok' && (await catalogo()) === 1, 'reanudarlo lo devuelve');

      console.log('4 · Una cuenta pausada');
      await pausa('user', ANA);
      const e = await decidir(c, N, { u: ANA, lineas: CER });
      const crudoU = (await c.query(`select alcohol_puede_vender($1, $2::uuid, $3::jsonb, 'pickup', 'tarjeta', null, null, null) as d`, [N.B, ANA, JSON.stringify(CER)])).rows[0].d;
      ok(motivo(e) === 'edad' && crudoU.dato?.pausa === 'cuenta', 'pedir: «edad», con dato pausa cuenta', { e, crudoU });
      ok(motivo(await decidir(c, N, { u: BEA, lineas: CER })) === 'ok', 'las demás personas siguen');
      const comoLaApp = await comoApp(c, () => decidir(c, N, { u: ANA, lineas: CER }));
      ok(motivo(comoLaApp) === 'edad', 'como la app (tolatino_app) también', comoLaApp);
      await pausa('user', ANA, false);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok', 'levantarla lo devuelve');

      console.log('5 · La pausa sigue a la persona (cuenta_que_queda)');
      await pausa('user', VIEJA);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok', '(antes de fusionar) la que queda pide');
      await c.query('set local session_replication_role = replica');
      await c.query(`update users set merged_into = $2::uuid where id = $1::uuid`, [VIEJA, ANA]);
      await c.query('set local session_replication_role = origin');
      ok((await c.query(`select cuenta_que_queda($1::uuid)::text as u`, [VIEJA])).rows[0].u === ANA, '(precondición) la vieja se fusionó en la que queda');
      const f = await decidir(c, N, { u: ANA, lineas: CER });
      ok(motivo(f) === 'edad', 'la cuenta que queda queda pausada', f);
      ok((await c.query(`select alcohol_bloqueado('user', $1) as b`, [ANA])).rows[0].b === true, 'alcohol_bloqueado de la que queda: sí');
      await pausa('user', ANA, false);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: CER })) === 'ok', 'levantarla en la que queda la levanta');
      ok((await c.query(`select alcohol_bloqueado('user', $1) as b`, [VIEJA])).rows[0].b === false, '…también para la fusionada (manda la última decisión)');
      ok((await c.query(`select alcohol_bloqueado('user', 'no-es-uuid') as b`)).rows[0].b === false, 'un id que no es una cuenta: no pausado');

      console.log('6 · El mostrador de un pedido del mercado');
      const d = await decidir(c, N, { u: ANA, lineas: CER });
      let op = null;
      const nace = await pista(c, async () => { op = await comoApp(c, () => operacion(c, N, ANA, { lic: d.licencia, regla: d.regla, ml: d.ml, kind: 'market_order' })); });
      ok(nace === null && op, 'un pedido del mercado con alcohol, para recoger', nace);
      await c.query(`update operations set status = 'confirmed', stage = 'ready', status_detail = 'listo' where id = $1::bigint`, [op]);
      const sin = await pista(c, () => comoApp(c, () => c.query(`update operations set status = 'done', status_detail = 'done', stage = 'picked_up', done_at = now() where id = $1::bigint`, [op])));
      ok(['sin_revision', 'alcohol_entrega'].includes(sin), '«Lo recogió» sin una revisión en regla: no (sin_revision o alcohol_entrega)', sin);
    });
  } catch (e) { ok(false, `error: ${e.stack || e}`); }
  await T.fin();
})();
