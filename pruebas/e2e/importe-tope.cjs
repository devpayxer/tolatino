// 24 dic · Un importe que escribe el negocio y se pasa de su límite se dice y no se guarda (dinero). Las acciones REALES del panel contra la base, con su sesión, sin navegador:
//   servicio y silla rentada, renta de la silla, opciones del menú, boletos, mesas y extras de un evento, y lo que se agrega al publicar un negocio. En cada uno: el tope exacto pasa,
//   un centavo más no guarda y dice el tope, y un negativo tampoco. Auto y Hogar, por limpiarOficio. Guardián importeSinRecorte.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/importe-tope.cjs
const { panelAcciones } = require('../lib/panel-acciones.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const fallas = [];
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas.push(m); console.log('  ✗', m); } };
const MAX = (n) => [`Escribe ${n} como máximo.`, n], RAN = (q, a, b) => [`${q ? `${q}: ` : ''}Escribe un número de ${a} a ${b}.`, `${a} to ${b}`], SIG = (q) => [`${q ? `${q}: ` : ''}Escribe el número sin signo: 15`, '15'];
const dice = (r, [es, en], m) => ok(r && !r.ok && r.mensaje?.es === es && r.mensaje?.en?.includes(en) && r.mensaje.en !== es, `${m} → «${r?.mensaje?.es ?? JSON.stringify(r)}»`);
(async () => {
  const P = panelAcciones(), { q1 } = P;
  try {
    const yo = await P.persona('Tope'), { id: B, miembro } = await P.negocio('NEG-BELL', yo, 'Salón del tope');
    await P.sesion(yo);
    const silla = await P.equipoCon(B, null, [], 'Silla dos');
    await q1(`update businesses set modules_on = array['svc','citas','staff'] where id = $1 returning id`, [B]);
    const sec = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'svc', '{"es":"Cortes","en":"Cuts"}') returning id::text`, [B])).id;

    console.log('1 · Un servicio');
    const svc = (x) => ({ name: 'Corte', en: 'Cut', desc: '', descEn: '', sec, newSec: '', price: 20, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, opts: [], hacen: { [miembro]: null }, ...x });
    let r = await P.servicios.servicioGuardar(B, 'new', svc({ price: 10000 })); const S = r.id, precio = async () => (await q1(`select price_cents as c from items where id = $1`, [S])).c;
    ok(r.ok && await precio() === 1000000, `$10,000 exactos se guardan ${r.ok ? '' : JSON.stringify(r)}`);
    await P.servicios.servicioGuardar(B, S, svc({ price: 25 }), [{ campo: 'precio', antes: 1000000, ahora: 2500 }]);
    dice(await P.servicios.servicioGuardar(B, S, svc({ price: 10000.01 })), MAX('$10,000'), 'un centavo más, no');
    dice(await P.servicios.servicioGuardar(B, S, svc({ price: -5 })), SIG(), 'negativo, no');
    r = await P.servicios.servicioGuardar(B, S, svc({ price: NaN })); ok(!r.ok && /número/.test(r.mensaje.es), `lo que no es un número, tampoco → «${r.mensaje?.es}»`);
    r = await P.servicios.servicioGuardar(B, S, svc({ price: 25, opts: [{ t: 'Largo', tEn: 'Length', o: [{ n: 'Corto', nEn: 'Short', p: 0, m: 0 }, { n: 'Largo', nEn: 'Long', p: 500.01, m: 0 }] }] })); ok(!r.ok && /Una opción cambia/.test(r.mensaje.es), 'una opción que se pasa, tampoco');
    ok(await precio() === 2500, 'y sigue el precio de antes');

    console.log('2 · La silla rentada');
    r = await P.servicios.modeloGuardar(B, 'chair', 5000, null); const renta = async () => (await q1(`select svc_rent_cents as c from businesses where id = $1`, [B])).c;
    ok(r.ok && await renta() === 500000, `la renta de $5,000 exactos se guarda ${r.ok ? '' : JSON.stringify(r)}`);
    dice(await P.servicios.modeloGuardar(B, 'chair', 5000.01, null), MAX('$5,000'), 'un centavo más, no');
    dice(await P.servicios.modeloGuardar(B, 'chair', -1, null), SIG(), 'negativa, no');
    ok(await renta() === 500000, 'y sigue la renta de antes');
    const deSilla = async () => (await q1(`select price_cents as c from staff_services where item_id = $1 and member_id = $2`, [S, silla]))?.c;
    r = await P.servicios.servicioGuardar(B, S, svc({ price: 25, hacen: { [miembro]: 25, [silla]: 10000 } })); ok(r.ok && await deSilla() === 1000000, `una silla a $10,000 exactos se guarda ${r.ok ? '' : JSON.stringify(r)}`);
    dice(await P.servicios.servicioGuardar(B, S, svc({ price: 25, hacen: { [miembro]: 25, [silla]: 10000.01 } })), MAX('$10,000'), 'un centavo más, no');
    dice(await P.servicios.servicioGuardar(B, S, svc({ price: 25, hacen: { [miembro]: 25, [silla]: -5 } })), SIG(), 'negativa, no');
    r = await P.servicios.servicioGuardar(B, S, svc({ price: 25, hacen: { [miembro]: 25, [silla]: -1 } })); ok(r.ok && await deSilla() === undefined, '«No lo hace» (-1) sigue quitando a esa persona');

    console.log('3 · Una opción del menú');
    const F = (await P.negocio('NEG-FOOD', yo, 'Fonda del tope')).id;
    const grupo = (id, p) => P.menu.grupoGuardar(F, id, { es: 'Tamaño', en: 'Size', req: false, max: 1, o: [{ es: 'Chico', en: 'Small', p: '', on: true }, { es: 'Grande', en: 'Large', p, on: true }], use: [] });
    r = await grupo('new', '1000'); const G = r.id, suma = async () => (await q1(`select options as o from option_groups where id = $1`, [G])).o.map((o) => o.cents).join();
    ok(r.ok && await suma() === '0,100000', `$1,000 exactos se guardan, y vacío no suma nada ${r.ok ? '' : JSON.stringify(r)}`);
    dice(await grupo(G, '1000.01'), MAX('$1,000'), 'un centavo más, no');
    dice(await grupo(G, '-5'), SIG(), 'negativa, no (antes se leía 5)');
    ok(await suma() === '0,100000', 'y siguen las de antes');

    console.log('4 · Boletos, mesas y extras de un evento');
    const V = cargarApp('apps/web/lib/evt.ts', { 'apps/web/lib/db.ts': P.D }), C = cargarApp('apps/web/lib/evt-comun.ts'), N = (await P.negocio('NEG-NOCHE', yo, 'Club del tope')).id;
    const fmt = (await V.formatosDe('NEG-NOCHE')).find((f) => f.f.mesas && f.f.adds && f.ofrece), hoy = (await q1(`select (now() at time zone 'America/New_York')::date::text as d`)).d;
    const evt = (b = 1500, min = 12000, dep = 4000, ex = 2000) => ({ ...C.nuevoBorrador(fmt, hoy), ti: { es: 'Noche del tope', en: 'Limit night' }, entrada: 'tickets', boletos: [{ id: 't1', n: { es: 'General', en: 'General' }, s: { es: '', en: '' }, p: b, cap: 20, off: false }],
      mesas: [{ id: 'm1', z: { es: 'VIP', en: 'VIP' }, seats: 4, min, dep, cap: 2 }], extras: [{ id: 'a1', n: { es: 'Detalle', en: 'Setup' }, s: { es: '', en: '' }, p: ex, kind: 'detalle', mesa: false }] });
    const guarda = async (id, x) => { const z = await V.guardarEvento({ userId: yo, negocio: N }, id, x, { enviar: false }); return { ...z, mensaje: z.msg }; };
    r = await guarda(null, evt(50000, 300000, 300000, 100000)); const EV = r.id, cfg = async () => { const x = await q1(`select tickets_cfg as t, tables_cfg as m, addons_cfg as a from events where id = $1`, [EV]); return [x.t[0].p, x.m[0].min, x.m[0].dep, x.a[0].p].join(); };
    ok(r.ok && await cfg() === '50000,300000,300000,100000', `los topes exactos se guardan ${r.ok ? '' : JSON.stringify(r)}`);
    for (const [x, q] of [[evt(50001), RAN('Precio del boleto', '$0', '$500')], [evt(-100), SIG('Precio del boleto')],
      [evt(1500, 300001), RAN('Consumo mínimo de la mesa', '$20', '$3,000')], [evt(1500, 1999), RAN('Consumo mínimo de la mesa', '$20', '$3,000')],
      [evt(1500, 12000, 12001), RAN('Depósito de la mesa', '$5', '$120')], [evt(1500, 12000, 4000, 100001), RAN('Precio del extra', '$1', '$1,000')],
      [evt(1500, 12000, 4000, -1), SIG('Precio del extra')]]) dice(await guarda(EV, x), q, 'no se guarda');
    ok(await cfg() === '50000,300000,300000,100000', 'y sigue lo de antes');

    console.log('5 · Lo que se agrega al publicar un negocio');
    const otra = await P.persona('Alta'); await P.sesion(otra); const A = P.accion('app/(app)/publica/acciones'), alta = (p) => A.publicar({ name: 'Tope', cust: [{ n: 'Paquete', p }], subs: [] });
    dice(await alta(1000000.01), RAN('', '$0', '$1,000,000'), 'un centavo más, no');
    dice(await alta(-1), SIG(), 'negativo, no');
    r = await alta(1000000); ok(!r.ok && !/Paquete/.test(r.mensaje?.es ?? ''), 'el tope exacto no se rechaza por el precio');

    console.log('6 · Auto y Hogar');
    {
      const { limpiarOficio: L } = cargarApp('apps/web/lib/oficios.ts', { 'apps/web/lib/db.ts': P.D }), no = (rub, x, es, m) => { const z = L(rub, { dur: 60, ...x }); ok(!z.ok && z.es === es, `${m} → «${z.es ?? 'se guardó'}»`); };
      let z = L('hogar', { k: 'fijo', cents: 2000000, dur: 60, a: {} }); ok(z.ok && z.v.cents === 2000000, '$20,000 exactos valen');
      no('hogar', { k: 'fijo', cents: 2000001, a: {} }, 'El precio llega hasta $20,000.', 'precio'); no('hogar', { k: 'pres', cents: 0, a: { rng: [100, 10000001] } }, 'El rango llega hasta $100,000.', 'rango de Hogar');
      no('hogar', { k: 'emer', cents: 100, a: { sur: 100001 } }, 'El recargo llega hasta $1,000.', 'recargo'); no('auto', { k: 'cotiza', a: { rng: [100, 5000001] } }, 'El rango llega hasta $50,000.', 'rango de Auto');
      no('auto', { k: 'lav', a: { sz: [100, 200, 200001] } }, 'El precio de cada tamaño llega hasta $2,000.', 'tamaño'); no('hogar', { k: 'fijo', cents: 100, a: { x: [{ n: { es: 'Llave' }, p: 200001 }] } }, 'El extra «Llave» llega hasta $2,000.', 'extra');
      no('hogar', { k: 'visita', cents: -500, a: {} }, SIG()[0], 'visita negativa'); no('auto', { k: 'fijo', cents: 'abc', a: {} }, 'Escribe el número.', 'lo que no es un número');
      no('hogar', { k: 'fijo', cents: 100, a: { x: [{ n: { es: 'Llave' }, p: -1 }] } }, SIG()[0], 'extra negativo'); no('hogar', { k: 'emer', cents: 100, a: { sur: -1 } }, SIG()[0], 'recargo negativo');
      no('hogar', { k: 'area', cents: 100, a: { u: 'pie2', min: -1 } }, SIG()[0], 'mínimo negativo');
      z = L('hogar', { k: 'visita', cents: 0, dur: 60, a: {} }); ok(z.ok && z.v.cents === 0, 'la visita a $0 sigue valiendo'); z = L('auto', { k: 'diag', cents: 0, dur: 60, a: { alt: 5000 } }); ok(z.ok && z.v.a.alt === 5000, 'y el diagnóstico gratis con el arreglo');
    }
  } finally { await P.cerrarSesiones(); }
  if (fallas.length) { console.error(`ASSERT ${fallas.length} de ${n}:\n- ${fallas.join('\n- ')}`); process.exit(1); }
  console.log(`\n${n} comprobaciones: un importe que se pasa se dice y no se guarda`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
