// 9al-5 (BQ; plan docs/diseno/plan/alcohol.md §4.5 y §4.8) · «Horas y límites»: los motivos de LA decisión que no son de la persona ni de la dirección, en
// su orden, y el catálogo (alcohol_vendible). Contra la base de pruebas, sin servidor; lo global se deshace (pruebas/lib/alcohol-venta-base.cjs).
//   1. El candado de producción: fuera del sandbox no vende nada (produccion) hasta que una migración ponga alcohol.abogado_ok; la app no la puede poner.
//   2. Apagado (bandera de la ciudad) va antes que todo lo demás; sin licencia → licencia; el negocio sin encender → negocio (la dueña no enciende
//      DoorDash/Uber ni otra persona enciende su venta).
//   3. Artículo (licor con límite 0) y límite por clase (con su texto en oz).
//   4. Horas: ahora fuera de horas → hora (ahora); programado a una hora cerrada → hora (programado); programado a una hora abierta → vende.
//   5. Pago: con «solo tarjeta», efectivo no; sin esa regla, sí.
//   6. El catálogo (alcohol_vendible) sigue a la misma licencia, bandera, candado y negocio.
// Uso: DATABASE_URL=… node pruebas/e2e/alc9al5horas.cjs
const { base } = require('../lib/alcohol-venta-base.cjs');
let checks = 0, fallas = 0;
const ok = (c, m, det) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${det === undefined ? '' : ' · ' + JSON.stringify(det).slice(0, 300)}`); } };
const T = base('alc9al5horas', { ok, resumen: () => ({ checks, fallas }) });
const { AV, pista, comoApp, persona, hace, negocio, mundo, decidir, motivo } = T;
const CERRADO = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), null]));

(async () => {
  try {
    const N = await negocio();
    const ANA = await persona('Ana'), CARL = await persona('Carl');
    const d = await AV.edadAlPedir(ANA, hace(40), N.B, [N.I.cerveza]);
    if (!d?.ok) throw new Error('no se declaró la edad');
    const una = [{ item: N.I.cerveza, q: 1 }];
    const vendible = (c, it) => c.query(`select alcohol_vendible($1::bigint) as v`, [it]).then((r) => r.rows[0].v);

    console.log('1 · El candado de producción');
    await mundo(N, {}, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'ok' && (await vendible(c, N.I.cerveza)) === true, '(precondición) en el sandbox, con todo encendido: vende');
      await c.query(`update platform_config set value = '"produccion"'::jsonb where key = 'entorno'`);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'produccion', 'fuera del sandbox: «produccion», aunque todo lo demás esté bien');
      ok(motivo(await decidir(c, N, { u: CARL, lineas: una, pago: 'efectivo' })) === 'produccion', '…y va primero (antes que la edad y el pago)');
      ok((await vendible(c, N.I.cerveza)) === false, 'el catálogo tampoco lo pinta a la venta');
      ok((await pista(c, () => comoApp(c, () => c.query(`insert into platform_config (key, value) values ('alcohol.abogado_ok', 'true'::jsonb)`)))) === 'alc_candado', 'la app no pone la llave del abogado (alc_candado)');
      ok((await pista(c, () => comoApp(c, () => c.query(`update platform_config set key = 'alcohol.abogado_ok' where key = 'entorno'`)))) === 'alc_candado', '…ni renombrando otra clave');
      await c.query(`insert into platform_config (key, value) values ('alcohol.abogado_ok', 'true'::jsonb)`);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'ok', 'con la llave puesta por la dueña de la base (una migración): vende');
    });

    console.log('2 · Apagado, licencia y negocio');
    await mundo(N, { venta: false }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'apagado', 'bandera de la ciudad apagada: «apagado»');
      ok(motivo(await decidir(c, N, { u: CARL, lineas: [{ item: N.I.licor, q: 9 }], pago: 'efectivo' })) === 'apagado', '…antes que el artículo, el pago y la edad');
      ok((await vendible(c, N.I.cerveza)) === false, 'el catálogo apagado');
    });
    await mundo(N, {}, async (c) => {
      // Otro negocio igual, sin licencia (dentro del mundo: se deshace), con su venta encendida y su cerveza.
      await c.query(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', 'NEG-MERC', 'Sin licencia', 'active')`, [`${N.B}-x`]);
      await c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ($1, 'hzl', true, true, true, 'negocio', $2::uuid, 'Prueba 9al-5')`, [`${N.B}-x`, N.DUENA]);
      const it = (await c.query(`insert into items (business_id, module, name, price_cents, shop_kind, unit, sell, status, restricted, age_min, alcohol_class, alcohol_ml) values ($1, 'shop', '{"es":"Cerveza","en":"Beer"}', 999, 'unid', 'u', true, 'live', 'alcohol', 21, 'cerveza', 355) returning id::text`, [`${N.B}-x`])).rows[0].id;
      const r = await AV.decidirAlcohol(c, { negocio: `${N.B}-x`, userId: ANA, lineas: [{ item: it, q: 1 }], modo: 'pickup', pago: 'tarjeta', direccion: null, cuando: null });
      ok(motivo(r) === 'licencia' && r.dato === 'sin_licencia', 'sin licencia verificada: «licencia»', r);
      ok((await vendible(c, it)) === false, 'su cerveza no se pinta a la venta');
      // La cerveza de OTRO negocio en el carrito de este: no es su artículo.
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: it, q: 1 }] })) === 'articulo', 'un artículo de otro negocio: «articulo»');
    });
    await mundo(N, { negocio: { vende: false } }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'negocio', 'el negocio no la encendió: «negocio»');
      ok((await vendible(c, N.I.cerveza)) === false, 'el catálogo tampoco');
      ok((await pista(c, () => comoApp(c, () => c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, drive_ok, actor, created_by, reason) values ($1, 'hzl', true, true, true, true, 'negocio', $2::uuid, 'quiero DoorDash')`, [N.B, N.DUENA])))) === 'alc_drive_equipo', 'la dueña no enciende DoorDash/Uber con alcohol (alc_drive_equipo)');
      ok((await pista(c, () => comoApp(c, () => c.query(`insert into business_alcohol_rules (business_id, city_id, vende, pickup, entrega_equipo, actor, created_by, reason) values ($1, 'hzl', true, true, true, 'negocio', $2::uuid, 'no soy la dueña')`, [N.B, ANA])))) === 'alc_negocio_quien', 'otra persona no enciende su venta (alc_negocio_quien)');
      ok((await pista(c, () => comoApp(c, () => c.query(`update business_alcohol_rules set vende = true where business_id = $1`, [N.B])))) !== null, 'lo guardado no se cambia: se pone otra versión');
    });

    console.log('3 · Artículo y límite');
    await mundo(N, {}, async (c) => {
      const licor = await decidir(c, N, { u: ANA, lineas: [{ item: N.I.licor, q: 1 }, { item: N.I.cerveza, q: 1 }] });
      ok(motivo(licor) === 'articulo' && JSON.stringify(licor.dato?.items) === JSON.stringify([N.I.licor]), 'licor (límite 0 en la regla): «articulo», solo ese artículo', licor);
      ok((await vendible(c, N.I.licor)) === false && (await vendible(c, N.I.cerveza)) === true, 'el catálogo: el licor no, la cerveza sí');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 15 }] })) === 'ok', '15 × 355 ml = 5325 ml de cerveza: dentro del límite (5678 ml)');
      const lim = await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 10 }, { item: N.I.cerveza, q: 6 }] });
      ok(motivo(lim) === 'limite' && lim.dato?.clase === 'cerveza' && lim.dato?.ml === 5680 && lim.dato?.max === 5678, 'la misma cerveza en dos líneas se suma: 16 × 355 = 5680 ml pasa el límite', lim);
      ok(/oz/.test(lim.msg.es) && /oz/.test(lim.msg.en), `con su texto en onzas (${lim.msg.es})`);
      // Las cantidades raras van tal cual a la base (no se filtran en el cliente) y la base dice que no: el alcohol va por unidades enteras.
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 0 }] })) === 'articulo', 'cantidad 0 de cerveza: «articulo» (no se vende, no se ignora)');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.cerveza, q: 1.5 }] })) === 'articulo', 'cantidad 1.5 de cerveza: «articulo» (el alcohol va por unidades)');
    });

    console.log('4 · Horas');
    const hoy = (await T.q1(`select extract(isodow from now() at time zone 'America/New_York')::int as d, ((now() at time zone 'America/New_York')::date + 1)::text as manana,
                                    extract(isodow from (now() at time zone 'America/New_York') + interval '1 day')::int as dm`));
    await mundo(N, { horas: CERRADO }, async (c) => {
      const r = await decidir(c, N, { u: ANA, lineas: una });
      ok(motivo(r) === 'hora' && r.dato?.cuando === 'ahora', 'fuera de horas ahora: «hora» (ahora)', r);
      ok(motivo(await decidir(c, N, { u: ANA, lineas: [{ item: N.I.pan, q: 1 }] })) === 'sin_alcohol', 'el pan se vende a cualquier hora');
      ok((await vendible(c, N.I.cerveza)) === true, 'el catálogo lo pinta (la hora se decide al pedir, con la hora del pedido)');
    });
    const soloHoy = { ...CERRADO, [String(hoy.d)]: [0, 1440] };
    await mundo(N, { horas: soloHoy }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una })) === 'ok', 'hoy abierto: vende ahora');
      const p = await decidir(c, N, { u: ANA, lineas: una, cuando: { fecha: hoy.manana, min: 600, tz: 'America/New_York' } });
      ok(motivo(p) === 'hora' && p.dato?.cuando === 'programado', 'programado para mañana a las 10, que está cerrado: «hora» (programado)', p);
    });
    await mundo(N, { horas: { ...CERRADO, [String(hoy.d)]: [0, 1440], [String(hoy.dm)]: [540, 1380] } }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, cuando: { fecha: hoy.manana, min: 600, tz: 'America/New_York' } })) === 'ok', 'programado para mañana a las 10, abierto de 9 a 23: vende');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, cuando: { fecha: hoy.manana, min: 1400, tz: 'America/New_York' } })) === 'hora', '…y a las 23:20 no');
    });

    console.log('5 · Pago');
    await mundo(N, { solo_tarjeta: true }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, pago: 'efectivo' })) === 'pago', 'con «solo tarjeta»: en efectivo no');
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, pago: 'local' })) === 'pago', '…ni pagando en el local');
      ok(motivo(await decidir(c, N, { u: CARL, lineas: una, pago: 'efectivo' })) === 'pago', 'el pago va antes que la edad');
    });
    await mundo(N, { solo_tarjeta: false }, async (c) => {
      ok(motivo(await decidir(c, N, { u: ANA, lineas: una, pago: 'efectivo' })) === 'ok', 'sin esa regla: en efectivo sí');
    });
  } catch (e) { ok(false, 'la prueba no terminó', String(e.stack || e).slice(0, 400)); }
  // Lo global (banderas, regla, Configuración, zona) se cambió solo dentro de mundo(), que lo deshace con su rollback; aquí se cierra la conexión.
  finally { await T.fin(); }
})();
