// 24 dic · «Lo que vendes · Citas» de un taller y de un servicio del hogar, por la pantalla: abre, GUARDA, recarga y comprueba, en teléfono y computadora.
//   1. Con «Más depósito en trabajos grandes» apagado y el mínimo vacío, guarda; la base queda en nulo, no en 0.   2. Encendido, guarda los dos montos y el mínimo.   3. Encendido sin sus montos no
//   deja guardar y dice qué falta.   4. Un monto que pasa del tope no se guarda como otro (ni en la pantalla ni por la acción).   5. El depósito que se cobra es el guardado.
//   6. El precio de un servicio que pasa del tope se dice, no se recorta.   7. La limpieza de 0729 se puede repetir y no toca lo que sí se puso.
// Uso: node pruebas/e2e/citas-deposito-guardar.cjs (base y app arriba). Las capturas quedan en PRUEBAS_SALIDA (dep-*.png).
const { chromium } = require('playwright'); const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, ok, accion, idDe, malo, bien, B, ENT } = X;
const T = require('../lib/ts-servidor.cjs');
const MIGRA = ENT.RAIZ + '/packages/db/migrations/0729_citas_monto_vacio.sql';
const pol = (n) => sql(`select deposit_cents || '|' || coalesce(deposit_big_cents::text, 'nulo') || '|' || coalesce(deposit_big_over_cents::text, 'nulo') || '|' || coalesce(deposit_min_price_cents::text, 'nulo') from booking_policies where business_id = '${n.id}'`);

(async () => {
  const br = await chromium.launch(), errores = [];
  try {
    const Dora = await X.persona(br, 'Dora'), { depositoDe } = T.cargarApp('apps/web/lib/total-servicio.ts');
    const pc = await (await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(); await X.entrar(pc, Dora.tel);
    for (const p of [Dora.p, pc]) p.on('pageerror', (e) => errores.push(e.message));
    const N = { auto: X.negocio('NEG-AUTO', 'depauto', Dora), hogar: X.negocio('NEG-HOGAR', 'dephogar', Dora) };
    const ver = (p, l) => l.filter({ visible: true }).first();
    const abre = async (p, n) => { await p.goto(B + `/panel/${n.id}/vendes/citas`); await ver(p, p.getByText(/DEPÓSITO AL PEDIR LA CITA/)).waitFor({ timeout: 20000 }); };
    const campo = (p, rotulo) => ver(p, p.getByLabel(rotulo, { exact: false }));
    const sale = (p, t) => ver(p, p.getByText(t)).waitFor({ timeout: 5000 }).then(() => true, () => false); // el porqué de un monto espera a que se pare de teclear (_aviso/avisoPanel.tsx)
    const escribe = async (p, rotulo, v) => { const c = campo(p, rotulo); await c.waitFor({ timeout: 10000 }); await c.fill(v); };
    const grande = (p) => ver(p, p.getByRole('switch', { name: /Más depósito en trabajos grandes/ }));
    const boton = (p) => p.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true }).last();
    const guarda = async (p) => { await boton(p).click(); await ver(p, p.getByText('Guardado.', { exact: true })).waitFor({ timeout: 15000 }); };
    const foto = async (p, k) => { await p.waitForTimeout(400); await p.screenshot({ path: ENT.OUT + `dep-${k}.png` }); };

    for (const [k, n] of Object.entries(N)) for (const [l, p] of [['tel', Dora.p], ['pc', pc]]) {
      console.log(`${k} · ${l}`);
      sql(`delete from booking_policies where business_id = '${n.id}'`);
      await abre(p, n); await escribe(p, 'DEPÓSITO', '20'); await guarda(p);
      ok(pol(n) === '2000|nulo|nulo|nulo', `apagado: guarda, y lo que no puso queda vacío (${pol(n)})`);
      await abre(p, n); ok(await campo(p, 'DEPÓSITO').inputValue() === '20' && await grande(p).getAttribute('aria-checked') === 'false', 'al recargar sigue el depósito y el interruptor, apagado'); await foto(p, `${k}-apagado-${l}`);
      await grande(p).click(); ok(await sale(p, 'Falta desde qué precio es un trabajo grande'), 'encendido sin sus montos dice qué falta');
      await escribe(p, 'TRABAJO GRANDE · DESDE', '1000'); await escribe(p, 'DEPÓSITO DEL TRABAJO GRANDE', '1500'); ok(await sale(p, /hasta \$1,000/), 'por encima del tope lo dice antes de guardar'); await foto(p, `${k}-tope-${l}`);
      await escribe(p, 'DEPÓSITO DEL TRABAJO GRANDE', '150'); await escribe(p, 'SOLO SI EL TRABAJO CUESTA DESDE', '50'); await guarda(p);
      ok(pol(n) === '2000|15000|100000|5000', `encendido: guarda los tres (${pol(n)})`);
      await abre(p, n); ok(await grande(p).getAttribute('aria-checked') === 'true' && await campo(p, 'DEPÓSITO DEL TRABAJO GRANDE').inputValue() === '150' && await campo(p, 'TRABAJO GRANDE · DESDE').inputValue() === '1000', 'al recargar está todo'); await foto(p, `${k}-encendido-${l}`);
      await grande(p).click(); await escribe(p, 'SOLO SI EL TRABAJO CUESTA DESDE', ''); await guarda(p); ok(pol(n) === '2000|nulo|nulo|nulo', `apagarlo otra vez también guarda (${pol(n)})`);
    }

    console.log('en qué servicios se pide');
    for (const [k, n, K, l] of [['auto', N.auto, 'desde,cotiza', /Se cotiza después de verlo/], ['hogar', N.hogar, 'fijo', /Precio cerrado/]]) {
      const tipos = () => sql(`select array_to_string(deposit_kinds, ',') from booking_policies where business_id = '${n.id}'`);
      sql(`update booking_policies set deposit_cents = 2000, response_min = 30, deposit_kinds = '{${K}}' where business_id = '${n.id}'`);
      await abre(pc, n); await ver(pc, pc.getByRole('button', { name: '1 h', exact: true })).click(); await guarda(pc);
      ok(tipos() === K && sql(`select response_min from booking_policies where business_id = '${n.id}'`) === '60', `${k}: cambiar otra cosa y guardar no toca en qué servicios se pide (${tipos()})`);
      await ver(pc, pc.getByRole('button', { name: l })).click(); await guarda(pc); ok(tipos() === K.split(',').filter((x) => x !== 'cotiza' && x !== 'fijo').join(','), `${k}: se quita y se pone desde la pantalla (${tipos() || 'en todos'})`); await foto(pc, `${k}-tipos-pc`);
    }

    console.log('por la acción');
    const G = idDe('citasOficioGuardar', 'acciones-oficios'), n = N.hogar, base = { auto: false, resp: 30, cxh: 2, pick: true, kinds: [], exp: 2, big: null, bigOver: null, min: null }, manda = (p, q = Dora.p) => accion(q, G, [n.id, { ...base, ...p }]);
    malo(await manda({ dep: 60000 }), /hasta \$500/, 'un depósito de $600 se rechaza'); ok(pol(n).startsWith('2000|'), 'y el que tenía sigue (antes quedaba en $0)');
    malo(await manda({ dep: 2000, big: 150000, bigOver: 100000 }), /hasta \$1,000/, 'un depósito grande de $1,500 se rechaza'); malo(await manda({ dep: 2000, big: 15000 }), /desde qué precio/, 'sin su precio, también');
    malo(await manda({ dep: 2000, kinds: ['desde'] }), /Elige de la lista/, 'una forma que ese negocio no tiene se rechaza'); ok(pol(n).startsWith('2000|') && sql(`select cardinality(deposit_kinds) from booking_policies where business_id = '${n.id}'`) === '0', 'y no cambia nada (antes se tiraba y quedaba «en todos»)');
    malo(await manda({ dep: 2050 }), /de 5 en 5/, 'a medias, no'); malo(await manda({ dep: -500 }), /de 5 en 5/, 'negativo, no'); bien(await manda({ dep: 2000, big: 0, bigOver: 0, min: '' }), 'vacío o 0'); ok(pol(n) === '2000|nulo|nulo|nulo', 'vacío o 0 es «no lo puso»');
    bien(await manda({ dep: 0, big: 15000, bigOver: 100000, min: 5000 }), 'sin depósito'); ok(pol(n) === '0|nulo|nulo|nulo', 'sin depósito no queda guardado un trabajo grande que no se ve');

    console.log('la dirección de Sillas y las reglas de Belleza');
    const todas = (z) => sql(`select md5((to_jsonb(p) - 'updated_at' - 'updated_by')::text) || (select svc_model from businesses where id = p.business_id) from booking_policies p where business_id = '${z.id}'`);
    for (const [k, z] of Object.entries(N)) {
      sql(`update booking_policies set deposit_cents = 2500, deposit_big_cents = 15000, deposit_big_over_cents = 100000, close_cut_min = 15, response_min = 30 where business_id = '${z.id}'`);
      for (const [l, p] of [['tel', Dora.p], ['pc', pc]]) {
        await p.goto(B + `/panel/${z.id}/vendes/sillas`); await ver(p, p.getByText(/DEPÓSITO AL PEDIR LA CITA/)).waitFor({ timeout: 20000 });
        ok(await campo(p, 'DEPÓSITO').inputValue() === '25' && await grande(p).getAttribute('aria-checked') === 'true', `${k} · ${l}: abre sus Citas con lo que guardó`); await foto(p, `${k}-sillas-${l}`);
        const otro = l === 'tel' ? '1 h' : '3 h'; await ver(p, p.getByRole('button', { name: otro, exact: true })).click(); await guarda(p);
        ok(pol(z).startsWith('2500|15000|100000|') && sql(`select response_min from booking_policies where business_id = '${z.id}'`) === (l === 'tel' ? '60' : '180'), `${k} · ${l}: guardar cambia eso y nada más (${pol(z)})`);
      }
      const era = todas(z), yo = sql(`select id from business_members where business_id = '${z.id}' and status = 'active' order by sort limit 1`), S = (f, a) => accion(Dora.p, idDe(f, 'acciones-servicios'), [z.id, ...a]), RE = /Lo que vendes › Citas/;
      malo(await S('citasGuardar', [{ auto: true, resp: 15, dep: 0, cxh: 72, pick: false }]), RE, `${k}: las reglas de Belleza no se guardan`); malo(await S('sillaGuardar', [yo, { auto: true, resp: 15, dep: 0, recibe: true }]), RE, 'ni las de una silla'); malo(await S('modeloGuardar', ['chair', null, null]), RE, 'ni «Rentan silla»');
      ok(todas(z) === era, 'y todo sigue como estaba');
      sql(`update businesses set svc_model = 'chair' where id = '${z.id}'`); bien(await S('modeloGuardar', ['emp', null, null]), 'volver a «Empleados» sí'); ok(todas(z) === era, 'quien llegó de otra categoría con sillas puede salir de ahí');
    }

    console.log('lo que se cobra');
    bien(await manda({ dep: 2000, big: 15000, bigOver: 100000, min: 5000 }), 'guardar'); const q = { dep: 2000, big: 15000, bigOver: 100000, min: 5000, kinds: [] }, d = (c) => depositoDe(q, { k: 'fijo', a: null }, c, []);
    ok(d(4900) === 0 && d(5000) === 2000 && d(99900) === 2000 && d(100000) === 15000, 'debajo del mínimo, nada; después el normal; desde $1,000, el grande');

    console.log('el precio de un servicio');
    const { limpiarOficio } = T.cargarApp('apps/web/lib/oficios.ts'), L = (r, k, cents, a = {}) => limpiarOficio(r, { k, cents, dur: 60, a });
    ok(L('hogar', 'fijo', 2_500_000).ok === false && /\$20,000/.test(L('hogar', 'fijo', 2_500_000).es) && L('hogar', 'fijo', 2_000_000).v?.cents === 2_000_000, 'un precio de $25,000 se rechaza (antes se guardaba $20,000); $20,000 sí');
    ok(L('auto', 'lav', 0, { sz: [2000, 2500, 250000] }).ok === false && L('hogar', 'pres', 0, { rng: [100000, 20_000_000] }).ok === false && L('hogar', 'fijo', 9000, { rng: [100000, 20_000_000] }).ok === true, 'los rangos y tamaños igual, y lo que esa forma de cobrar no usa no estorba');

    const X25 = { x: [{ n: { es: 'Cerámica completa', en: '' }, p: 250000, m: 30 }] }, conX = (k, cents, a) => L('auto', k, cents, { ...a, ...X25 });
    for (const [k, r] of Object.entries({ lav: conX('lav', 2000, { sz: [2000, 2500, 3000] }), cotiza: conX('cotiza', 10000, { rng: [10000, 20000] }), fijo: conX('fijo', 9000) })) ok(r.ok === false && /El extra «Cerámica completa» llega hasta \$2,000/.test(r.es), `${k}: un extra de $2,500 se rechaza y dice cuál es (${r.es})`);
    ok(L('auto', 'cotiza', 4_000_000, { rng: [4_000_000, 5_000_000] }).ok === true, 'un rango de $40,000 a $50,000 sigue valiendo'); const pl = L('hogar', 'plan', 5000, X25); ok(pl.ok === true && pl.v.a.x === undefined, 'en un plan, que no enseña extras, uno que quedó escrito no estorba ni se guarda');

    console.log('la limpieza');
    const M = fs.readFileSync(MIGRA, 'utf8'), z = N.auto; sql(`update booking_policies set deposit_cents = 2000, deposit_big_cents = 0, deposit_big_over_cents = 0, deposit_min_price_cents = 0 where business_id = '${z.id}'`);
    sql(M); sql(M); ok(pol(z) === '2000|nulo|nulo|nulo' && pol(n) === '2000|15000|100000|5000', 'los 0 quedan vacíos, dos veces da lo mismo, y lo que sí se puso sigue');
    ok(errores.length === 0, `sin errores de la página (${errores.join(' · ')})`);
  } finally { X.limpiar(); await br.close(); }
  console.log('citas-deposito-guardar ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
