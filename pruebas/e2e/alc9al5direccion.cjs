// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4.3 y §4.5) · «Dirección»: cómo llega el alcohol (modo) y a dónde (dirección), los dos últimos motivos antes
// del pedido activo. Contra la base de pruebas, sin servidor; lo global (banderas, regla, zona) se deshace (pruebas/lib/alcohol-venta-base.cjs).
//   1. Para recoger: sin dirección vende; el negocio que no lo dejó recoger → modo.
//   2. A domicilio con el repartidor del negocio: vende con su dirección; sin entrega del negocio, sin la bandera alcohol.entrega, con la regla que exige
//      RAMP (la de fábrica), con una clase que la regla no entrega o sin repartidor fijo activo → modo. Otro modo → modo.
//   3. La dirección: la de otra persona o ninguna → direccion (ubicacion); sin número exacto → ubicacion; el estado guardado fuera de PA (aunque el zip sea
//      de PA) → fuera_de_pa; sin estado guardado → ubicacion; en una zona sin entrega → zona, con su texto.
//   4. El orden: el modo va antes que la dirección; la dirección antes que el pedido activo.
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al5direccion.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al5direccion', { ok, resumen: () => ({ checks, fallas }) });
const { AV, comun, persona, hace, negocio, direccion, mundo, decidir, motivo, operacion } = T;

(async () => {
  try {
    const N = await negocio();
    const ANA = await persona('Ana'), DAN = await persona('Dan');
    for (const u of [ANA, DAN]) { const d = await AV.edadAlPedir(u, hace(35), N.B, [N.I.cerveza]); if (!d?.ok) throw new Error('no se declaró la edad'); }
    const ZIP = String(10000 + (parseInt(T.RUN, 16) % 89999)).padStart(5, '0');
    const CASA = await direccion(ANA, '18201'), CAMPUS = await direccion(ANA, ZIP), CALLE = await direccion(ANA, '18201', 'calle'), DE_DAN = await direccion(DAN, '18201');
    const EN_NJ = await direccion(ANA, '18201', 'numero', 'NJ'), SIN_ESTADO = await direccion(ANA, '18201', 'numero', null);
    const una = [{ item: N.I.cerveza, q: 1 }];
    const dom = (x = {}) => ({ u: ANA, lineas: una, modo: 'delivery', dir: CASA, ...x });

    console.log('1 · Para recoger');
    await mundo(N, {}, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, modo: 'pickup' })) === 'ok', 'para recoger, sin dirección: vende');
    });
    await mundo(N, { negocio: { pickup: false, entrega: true } }, async (c) => {
      const r = await decidir(c, N, { u: ANA, lineas: una, modo: 'pickup' });
      ok(motivo(r) === 'modo' && r.dato?.modo === 'pickup', 'el negocio no lo deja recoger: «modo» (pickup)', r);
      ok(motivo(await decidir(c, N, dom())) === 'ok', '…pero a domicilio sí');
    });

    console.log('2 · A domicilio');
    await mundo(N, {}, async (c) => {
      const r = await decidir(c, N, dom());
      ok(r.ok && r.alcohol && r.licencia === N.LIC, 'con el repartidor del negocio y su dirección: vende', r);
      ok(motivo(await decidir(c, N, dom({ lineas: [{ item: N.I.vino, q: 1 }, { item: N.I.cerveza, q: 2 }] }))) === 'ok', 'cerveza y vino (las dos clases que la regla entrega): vende');
      const otro = await decidir(c, N, { u: ANA, lineas: una, modo: 'dine', dir: CASA });
      ok(motivo(otro) === 'modo' && otro.dato?.modo === 'dine', 'otro modo: «modo»', otro);
      await c.query(`update delivery_drivers set status = 'removed' where business_id = $1`, [N.B]);
      ok(motivo(await decidir(c, N, dom())) === 'modo', 'sin repartidor fijo activo: «modo»');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, modo: 'pickup' })) === 'ok', '…para recoger sigue');
    });
    await mundo(N, { negocio: { entrega: false } }, async (c) => {
      const r = await decidir(c, N, dom());
      ok(motivo(r) === 'modo' && r.dato?.modo === 'delivery', 'el negocio no entrega alcohol: «modo» (delivery)', r);
    });
    await mundo(N, { entrega: false }, async (c) => {
      ok(motivo(await decidir(c, N, dom())) === 'modo', 'la bandera alcohol.entrega apagada: «modo»');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, modo: 'pickup' })) === 'ok', '…para recoger sí');
    });
    await mundo(N, { exige_ramp: true }, async (c) => {
      ok(motivo(await decidir(c, N, dom())) === 'ok', 'con la RAMP vigente del repartidor del negocio: lo lleva');
      // 9al-6: la RAMP se exige siempre; vencida (se deshace con el mundo), nadie lo lleva.
      await c.query(`update driver_alcohol_certs set status = 'expired' where business_id = $1`, [N.B]);
      ok(motivo(await decidir(c, N, dom())) === 'modo', 'la RAMP del repartidor vencida: nadie lo lleva');
    });
    await mundo(N, { entrega_clases: ['cerveza'] }, async (c) => {
      ok(motivo(await decidir(c, N, dom({ lineas: [{ item: N.I.vino, q: 1 }] }))) === 'modo', 'una clase que la regla no entrega (vino): «modo»');
      ok(motivo(await decidir(c, N, dom())) === 'ok', '…la cerveza sí');
    });

    console.log('3 · La dirección');
    await mundo(N, {}, async (c) => {
      const ajena = await decidir(c, N, dom({ dir: DE_DAN }));
      ok(motivo(ajena) === 'direccion' && ajena.dato?.motivo === 'ubicacion', 'la dirección de otra persona: «direccion» (ubicacion)', ajena);
      ok(motivo(await decidir(c, N, dom({ dir: null }))) === 'direccion', 'sin dirección: «direccion»');
      const calle = await decidir(c, N, dom({ dir: CALLE }));
      ok(motivo(calle) === 'direccion' && calle.dato?.motivo === 'ubicacion' && calle.msg.es === comun.MOTIVO_DIRECCION.ubicacion.es, 'sin el número exacto (solo la calle): «ubicacion», con su texto', calle);
      const nj = await decidir(c, N, dom({ dir: EN_NJ }));
      ok(motivo(nj) === 'direccion' && nj.dato?.motivo === 'fuera_de_pa' && nj.msg.es === comun.MOTIVO_DIRECCION.fuera_de_pa.es && nj.msg.en === comun.MOTIVO_DIRECCION.fuera_de_pa.en,
        'un zip de PA con el estado guardado NJ: «fuera_de_pa» (manda el estado, no el zip), con su texto ES/EN', nj);
      const sin = await decidir(c, N, dom({ dir: SIN_ESTADO }));
      ok(motivo(sin) === 'direccion' && sin.dato?.motivo === 'ubicacion', 'sin estado guardado: «ubicacion»', sin);
      ok(motivo(await decidir(c, N, dom({ dir: CAMPUS }))) === 'ok', '(precondición) el zip de la zona todavía no está cerrado');
      const z = (await c.query(`insert into alcohol_zonas_sin_entrega (city_id, kind, name, zips, reason, created_by) values ('hzl', 'campus', 'Campus de prueba', array[$1], 'Prueba 9al-5', $2::uuid) returning id::text`, [ZIP, N.ADMIN])).rows[0].id;
      const zona = await decidir(c, N, dom({ dir: CAMPUS }));
      ok(motivo(zona) === 'direccion' && zona.dato?.motivo === 'zona' && String(zona.dato?.zona) === z && zona.dato?.nombre === 'Campus de prueba', 'en una zona sin entrega: «zona», con cuál', zona);
      ok(zona.msg.es === comun.MOTIVO_DIRECCION.zona.es && zona.msg.en === comun.MOTIVO_DIRECCION.zona.en, 'con su texto ES/EN');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, modo: 'pickup', dir: CAMPUS })) === 'ok', 'para recoger, la zona no importa');
      ok(motivo(await decidir(c, N, dom())) === 'ok', 'su otra dirección: vende');
    });

    console.log('4 · El orden');
    await mundo(N, { negocio: { entrega: false } }, async (c) => {
      ok(motivo(await decidir(c, N, dom({ dir: DE_DAN }))) === 'modo', 'sin entrega y con una dirección ajena: primero «modo»');
    });
    await mundo(N, {}, async (c) => {
      const si = await decidir(c, N, dom());
      await operacion(c, N, ANA, { lic: si.licencia, regla: si.regla });
      ok(motivo(await decidir(c, N, dom({ dir: CALLE }))) === 'direccion', 'con un pedido activo y una dirección sin número: primero «direccion»');
      ok(motivo(await decidir(c, N, dom())) === 'activo', 'con su dirección buena: «activo»');
    });
  } catch (e) { ok(false, 'la prueba no terminó', String(e.stack || e).slice(0, 400)); }
  // Lo global (banderas, regla, Configuración, zona) se cambió solo dentro de mundo(), que lo deshace con su rollback; aquí se cierra la conexión.
  finally { await T.fin(); }
})();
