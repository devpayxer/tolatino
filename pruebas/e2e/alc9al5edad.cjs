// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4.2 y §4.5) · «Edad»: la fecha de nacimiento al pedir y lo que la base exige después. Contra la base de pruebas,
// sin servidor; lo propio de la corrida queda con su id y lo global (banderas, versión de la regla) se deshace (pruebas/lib/alcohol-venta-base.cjs).
//   1. edadAlPedir (lib/alcohol-venta.ts): sin fecha o sin alcohol en el carrito no declara; solo acepta AAAA-MM-DD; con 21+ declara con la ciudad DEL
//      NEGOCIO; con «menor» devuelve los artículos de alcohol que salen del carrito; la fecha no se guarda.
//   2. LA decisión: sin declaración vigente → «edad»; menor → «edad»; con 21+ → vende (licencia, regla, ml); sin alcohol → no decide; lo de solo en la
//      tienda (tabaco) nunca.
//   3. La base, como la app: una operación con alcohol sin 21+ no nace (alc_edad); con 21+ nace con su declaración y la ata al pedido (sin que la app
//      toque age_attestations); con otra licencia no (alc_licencia); no se le pone alcohol después ni cambia su licencia, regla, ml o declaración
//      (alc_congelado); una línea de alcohol solo en una operación con alcohol y nunca un 21+ sin clase (alc_linea); al confirmar se vuelve a decidir, también
//      al cambiar la cantidad (alc_venta: el límite, un segundo pedido con alcohol activo).
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al5edad.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al5edad', { ok, resumen: () => ({ checks, fallas }) });
const { q1, AV, pista, comoApp, persona, hace, negocio, mundo, decidir, motivo, operacion, linea } = T;

(async () => {
  try {
    const N = await negocio();
    const ANA = await persona('Ana'), BEA = await persona('Bea'), CARL = await persona('Carl');

    console.log('1 · La fecha al pedir (edadAlPedir)');
    ok((await AV.edadAlPedir(ANA, undefined, N.B, [N.I.cerveza])) === null, 'sin fecha: no hay nada que declarar');
    ok((await AV.edadAlPedir(ANA, hace(30), N.B, [N.I.pan])) === null, 'sin alcohol en el carrito: no se declara');
    const mal = await AV.edadAlPedir(ANA, '01/15/1990', N.B, [N.I.cerveza, N.I.pan]);
    ok(mal && !mal.ok && mal.motivo === 'fecha' && JSON.stringify(mal.alcohol) === JSON.stringify([N.I.cerveza]), 'MM/DD/AAAA: no se adivina (fecha)', mal);
    ok(Number((await q1(`select count(*)::int as n from age_attestations where user_id = $1::uuid`, [ANA])).n) === 0, '…y no quedó ninguna declaración');
    const bien = await AV.edadAlPedir(ANA, hace(30), N.B, [N.I.cerveza]);
    ok(bien && bien.ok && bien.resultado === 'ok', 'AAAA-MM-DD con 21+: declarada', bien);
    const fila = await q1(`select city_id, result, context, operation_id from age_attestations a where a.user_id = $1::uuid order by a.id desc limit 1`, [ANA]);
    ok(fila?.city_id === 'hzl' && fila.result === 'ok' && fila.context === 'checkout' && fila.operation_id === null, 'con la ciudad del negocio, en el pago, todavía sin pedido', fila);
    const cols = (await T.q(`select column_name from information_schema.columns where table_name = 'age_attestations'`)).map((r) => r.column_name);
    ok(!cols.some((x) => /birth|nac|dob|fecha/.test(x)), `la fecha de nacimiento no se guarda (F3): ${cols.join(', ')}`);
    const menor = await AV.edadAlPedir(BEA, hace(18), N.B, [N.I.cerveza, N.I.vino, N.I.pan]);
    ok(menor && menor.ok && menor.resultado === 'menor' && JSON.stringify(menor.alcohol) === JSON.stringify([N.I.cerveza, N.I.vino].sort((a, b) => Number(a) - Number(b))), 'menor: el alcohol sale del carrito (lo demás se puede pedir)', menor);

    await mundo(N, {}, async (c) => {
      console.log('2 · LA decisión con la edad');
      const sin = await decidir(c, N, { u: CARL, lineas: [{ item: N.I.cerveza, q: 1 }] });
      ok(motivo(sin) === 'edad' && JSON.stringify(sin.items) === JSON.stringify([N.I.cerveza]), 'sin declaración vigente: «edad» (y qué artículos)', sin);
      ok(sin.msg && sin.msg.es && sin.msg.en, 'con su texto ES/EN');
      ok(motivo(await decidir(c, N, { u: BEA, lineas: [{ item: N.I.cerveza, q: 1 }] })) === 'edad', 'menor: «edad»');
      const si = await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 2 }, { item: N.I.pan, q: 1 }] });
      ok(si.ok && si.alcohol && si.licencia === N.LIC && si.ml && si.ml.cerveza === 710, 'con 21+: vende, con la licencia del negocio y lo que lleva (2 × 355 ml)', si);
      const pan = await decidir(c, N, { u: CARL, lineas: [{ item: N.I.pan, q: 3 }] });
      ok(pan.ok && pan.alcohol === false, 'sin alcohol: no decide nada (lo de siempre)', pan);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.tabaco, q: 1 }] })) === 'articulo', 'tabaco (solo en la tienda): nunca por la app');

      console.log('3 · La base, como la app');
      const quien = await comoApp(c, () => c.query('select current_user::text as u').then((r) => r.rows[0].u));
      ok(quien === 'tolatino_app' && (await c.query('select current_user::text as u')).rows[0].u !== 'tolatino_app', `(precondición) corre como la app (${quien}) y vuelve a ser la dueña`);
      ok((await pista(c, () => comoApp(c, () => operacion(c, N, CARL, { lic: si.licencia, regla: si.regla })))) === 'alc_edad', 'con alcohol sin 21+: no nace (alc_edad)');
      ok((await pista(c, () => comoApp(c, () => operacion(c, N, ANA, { lic: null, regla: si.regla })))) === 'alc_licencia', 'con alcohol sin la licencia vigente: no (alc_licencia)');
      ok((await pista(c, () => comoApp(c, () => operacion(c, N, ANA, { lic: si.licencia, regla: si.regla, kind: 'appointment' })))) === 'alc_tipo', 'una cita con alcohol: no (alc_tipo)');
      let op = null;
      ok((await pista(c, async () => { op = await comoApp(c, () => operacion(c, N, ANA, { lic: si.licencia, regla: si.regla, ml: si.ml })); })) === null, 'con 21+, la licencia y la regla vigentes: nace');
      const o = await c.query(`select alcohol_attestation_id::text as a from operations where id = $1::bigint`, [op]).then((r) => r.rows[0]);
      const at = await c.query(`select a.id::text, a.operation_id::text as op from age_attestations a where a.user_id = $1::uuid and a.result = 'ok' order by a.id desc limit 1`, [ANA]).then((r) => r.rows[0]);
      ok(o?.a && o.a === at?.id && at.op === op, 'la operación guarda la declaración que la permitió y la declaración queda atada al pedido', { o, at, op });
      const upd = await pista(c, () => comoApp(c, () => c.query(`update age_attestations set operation_id = null where user_id = $1::uuid`, [ANA])));
      const sigue = await c.query(`select operation_id::text as op from age_attestations where id = $1::bigint`, [at.id]).then((r) => r.rows[0]);
      ok(sigue?.op === op, `la app no la desata (${upd ?? 'sin filas'})`);
      let sinAlc = null;
      await pista(c, async () => { sinAlc = await comoApp(c, () => operacion(c, N, ANA, { alcohol: false })); });
      ok((await pista(c, () => comoApp(c, () => c.query(`update operations set alcohol = true where id = $1::bigint`, [sinAlc])))) === 'alc_congelado', 'no se le pone alcohol después (alc_congelado)');
      ok((await pista(c, () => comoApp(c, () => linea(c, sinAlc, N.I.cerveza)))) === 'alc_linea', 'una línea de alcohol en un pedido sin alcohol: no (alc_linea)');
      const l1 = await pista(c, () => comoApp(c, async () => { await linea(c, op, N.I.cerveza, 2); await c.query('set constraints operation_lines_alcohol_venta immediate'); }));
      ok(l1 === null, 'la línea de alcohol en su pedido: al confirmar la base vuelve a decidir y vende', l1);
      const cl = await c.query(`select alcohol_class, alcohol_ml from operation_lines where operation_id = $1::bigint`, [op]).then((r) => r.rows[0]);
      ok(cl?.alcohol_class === 'cerveza' && cl.alcohol_ml === 355, 'la línea copia la clase y el tamaño del artículo', cl);
      ok((await pista(c, () => comoApp(c, () => linea(c, op, N.I.tabaco)))) === 'alc_linea', 'un artículo de 21+ sin clase (tabaco), aun en un pedido con alcohol: no (alc_linea)');
      // Lo que se fijó al nacer no cambia (ni como la app ni como la dueña de la base).
      ok((await pista(c, () => comoApp(c, () => c.query(`update operations set alcohol_license_id = null where id = $1::bigint`, [op])))) === 'alc_congelado', 'la licencia del pedido no cambia (alc_congelado)');
      ok((await pista(c, () => comoApp(c, () => c.query(`update operations set alcohol_ml = '{}'::jsonb where id = $1::bigint`, [op])))) === 'alc_congelado', 'los ml del pedido no cambian (alc_congelado)');
      ok((await pista(c, () => c.query(`update operations set alcohol_rule_id = null, alcohol_attestation_id = null where id = $1::bigint`, [op]))) === 'alc_congelado', 'ni la dueña de la base cambia la regla o la declaración (alc_congelado)');
      // Al cambiar la cantidad la base vuelve a decidir: 17 × 355 ml = 6035 ml pasan el límite (5678 ml).
      const l3 = await pista(c, () => comoApp(c, async () => { await c.query(`update operation_lines set qty = 17, line_total_cents = 17 * unit_price_cents where operation_id = $1::bigint`, [op]); await c.query('set constraints operation_lines_alcohol_venta immediate'); }));
      ok(l3 === 'alc_venta', 'subir la cantidad por encima del límite: la base no lo deja al confirmar (alc_venta)', l3);
      const l4 = await pista(c, () => comoApp(c, async () => { await c.query(`update operation_lines set qty = 3, line_total_cents = 3 * unit_price_cents where operation_id = $1::bigint`, [op]); await c.query('set constraints operation_lines_alcohol_venta immediate'); }));
      ok(l4 === null, '…dentro del límite sí', l4);
      // Una línea que SALE (devuelta sin ID, 9al-6) no vuelve a decidir: con la venta ya apagada, el pedido igual se cierra; cambiarle la cantidad, no.
      await c.query('savepoint apagada');
      await c.query(`update feature_flags set enabled = false where key = 'alcohol.venta'`);
      await c.query('savepoint antes_de_cambiar');
      const cambia = await pista(c, () => comoApp(c, async () => { await c.query(`update operation_lines set qty = 2, line_total_cents = 2 * unit_price_cents where operation_id = $1::bigint`, [op]); await c.query('set constraints operation_lines_alcohol_venta immediate'); }));
      await c.query('rollback to savepoint antes_de_cambiar');
      const sale = await pista(c, () => comoApp(c, async () => { await c.query(`update operation_lines set status = 'removed' where operation_id = $1::bigint`, [op]); await c.query('set constraints operation_lines_alcohol_venta immediate'); }));
      await c.query('rollback to savepoint apagada');
      ok(sale === null && cambia === 'alc_venta', `con la venta apagada: la línea de alcohol que sale (removed) deja cerrar el pedido (${sale ?? 'ok'}); cambiarle la cantidad vuelve a decidir (${cambia})`);
      // Un segundo pedido con alcohol mientras el primero sigue activo: la regla de un pedido activo a la vez lo frena al confirmar.
      const l2 = await pista(c, () => comoApp(c, async () => {
        const op2 = await operacion(c, N, ANA, { lic: si.licencia, regla: si.regla });
        await linea(c, op2, N.I.cerveza, 1);
        await c.query('set constraints operation_lines_alcohol_venta immediate');
      }));
      ok(l2 === 'alc_venta', 'otro pedido con alcohol activo: la base no lo deja al confirmar (alc_venta)', l2);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 1 }] })) === 'activo', '…y la decisión dice «activo»');
    });
  } catch (e) { ok(false, 'la prueba no terminó', String(e.stack || e).slice(0, 400)); }
  // Lo global (banderas, regla, Configuración, zona) se cambió solo dentro de mundo(), que lo deshace con su rollback; aquí se cierra la conexión.
  finally { await T.fin(); }
})();
