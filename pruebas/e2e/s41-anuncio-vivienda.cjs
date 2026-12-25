// S-41 (23 dic) · Anuncios de Bienes Raíces, con los archivos REALES (lib/inmuebles.ts, inmuebles-publico.ts, inventario-buscar.ts, visitas-inm.ts, vivienda-cola.ts):
//   mayores de 62 → no sale en la ficha, en Buscar ni se le pide visita hasta que se confirma; otra dirección la devuelve a revisión; solo textos: sigue a la vista y
//                   reabre su caso;
//   solo la zona   → la dirección escrita de otra forma, en cualquier texto que sale, no se guarda.
// Cada comprobación escribe «✓ …» o «✗ …». Precondiciones propias (corre dos veces seguidas). Uso: node pruebas/e2e/s41-anuncio-vivienda.cjs   (sin servidor)
const A = require('../lib/alt-fin.cjs');
const { db, q1, n1, ok } = A;
const V = A.modulo('apps/web/lib/visitas-inm.ts');
const COLA = A.modulo('apps/web/lib/vivienda-cola.ts', { './visitas-inm': V });
const I = A.modulo('apps/web/lib/inmuebles.ts', { './visitas-inm': V, './vivienda-cola': COLA, './fotos-catalogo': { fotosDeCatalogoOk: async () => true, fotosPorAviso: async () => null } });
const PUB = A.modulo('apps/web/lib/inmuebles-publico.ts');
const { diceLaDireccion } = A.modulo('apps/web/lib/direccion-oculta.ts');
const BUS = A.modulo('apps/web/lib/inventario-buscar.ts');
const conTx = async (f) => { const c = await db.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };

(async () => {
  try {
    const B = await A.negocio('s41', 'NEG-INMUEBLE', 'Prueba S-41'), U = await A.usuario('S41');
    await db.query(`insert into inm_settings (business_id, city_id) values ($1, 'hzl') on conflict do nothing`, [B]);
    const base = { deal: 'renta', kind: 'apto', name: { es: 'Apartamento S-41', en: '' }, desc: { es: 'Dos recámaras con luz.', en: '' }, fotos: [], beds: 2, baths: 1, sqft: null, rent: 90100, price: null, dep: 0, appFee: 0, fee: null, downPct: null,
      disponible: null, furnished: false, pets: false, s8: true, ssnReq: false, utilities: [], parking: false, laundry: 'no', papers: { es: '', en: '' }, lease: { es: '', en: '' }, mayores: false, addr: '742 Prueba Oak St', zip: '18201', soloZona: false,
      visitas: [{ dow: 1, min: 600, on: true }], cupo: 1 };
    const guardar = (id, x) => conTx((c) => I.guardarPropiedad(c, B, id, { ...base, ...x }, U));
    const enFicha = async (id) => (await PUB.inmPublica(B)).props.some((p) => p.id === id);
    const enBuscar = async (id) => { let cur = null; for (let i = 0; i < 60; i++) { const r = await BUS.buscarCasas('hzl', { modo: 'renta', recamaras: 0, max: null }, cur, 100); if (r.filas.some((x) => x.id === id)) return true; cur = r.mas; if (!cur) return false; } return false; };
    const pide = async (id) => !!(await V.bookingVisita(B, id, null))?.item;
    const caso = (id) => n1(`select count(*)::int as n from queue_items where queue = 'vivienda' and subject_kind = 'listing' and subject_id = $1 and status = 'open'`, [id]);
    const senior = async (id) => (await q1(`select senior_status as s from property_listings where item_id = $1::bigint`, [id])).s;

    console.log('Mayores de 62: sale cuando se confirma');
    const normal = await guardar('new', {});
    ok(normal.ok && await enFicha(normal.id) && await enBuscar(normal.id) && await pide(normal.id), 'una propiedad normal sale al guardarla: ficha, Buscar y visita');
    const m = { kind: 'mayores', mayores: true, name: { es: 'Apartamento 62+ S-41', en: '' }, addr: '743 Prueba Oak St' }, M = await guardar('new', m);
    ok(M.ok && await senior(M.id) === 'review' && await caso(M.id) === 1, `se guarda por revisar y abre su caso${M.ok ? '' : ': ' + JSON.stringify(M)}`);
    ok(!(await enFicha(M.id)), 'por revisar: no sale en la ficha');
    ok(!(await enBuscar(M.id)), 'por revisar: no sale en Buscar');
    ok(!(await pide(M.id)), 'por revisar: no se le pide visita');
    const tarjeta = async () => (await q1(`select category_attrs->'tarjeta'->'eta'->>'es' as t from businesses where id = $1`, [B])).t ?? '';
    await conTx((c) => I.recalcularFiltrosInm(c, B));
    const t0 = await tarjeta();
    const rev = async () => (await q1(`select updated_at::text as r from property_listings where item_id = $1::bigint`, [M.id])).r, vista = await rev();
    await guardar(M.id, { ...m, addr: '745 Prueba Oak St' });
    const vieja = await conTx((c) => COLA.revisarMayores(c, B, M.id, true, 'En orden', U, vista));
    ok(!vieja.ok && vieja.cambio && await senior(M.id) === 'review', 'si el dueño la cambió después de abrir el caso, no se confirma');
    await guardar(M.id, m);
    await conTx(async (c) => COLA.revisarMayores(c, B, M.id, true, 'En orden', U, (await c.query(`select updated_at::text as r from property_listings where item_id = $1::bigint`, [M.id])).rows[0].r));
    ok(await enFicha(M.id) && await enBuscar(M.id) && await pide(M.id) && await caso(M.id) === 0, 'confirmada: sale en los tres sitios y el caso se cierra');
    const t1 = await tarjeta();
    ok(!/2 prop/.test(t0) && (!t1 || t0 !== t1), `la tarjeta la cuenta solo confirmada («${t0}» → «${t1}»)`);
    await guardar(M.id, m);
    ok(await senior(M.id) === 'ok' && await caso(M.id) === 0, 'guardar lo mismo no reabre nada');
    await guardar(M.id, { ...m, desc: { es: 'Otra descripción.', en: '' } });
    ok(await senior(M.id) === 'ok' && await enFicha(M.id) && await caso(M.id) === 1, 'solo textos: sigue a la vista y su caso se reabre');
    await guardar(M.id, { ...m, addr: '99 Prueba Pine St' });
    ok(await senior(M.id) === 'review' && !(await enFicha(M.id)) && !(await enBuscar(M.id)), 'otra dirección: vuelve a revisión y deja de salir');

    console.log('Solo la zona: la dirección no va en ningún texto que sale');
    const z = { soloZona: true, addr: '312 N Prueba Elm St' };
    const casos = [['el nombre, con «Street»', { name: { es: 'Apto en 312 Prueba Elm Street', en: '' } }], ['la descripción, sin el rumbo', { desc: { es: 'Queda en el 312 Prueba Elm.', en: '' } }], ['el inglés, al revés', { desc: { es: 'Con luz.', en: 'Prueba Elm St #312' } }],
      ['lo que piden', { papers: { es: 'Llevar a 312 North Prueba Elm St', en: '' } }], ['el contrato', { lease: { es: '1 año, 312 Prueba Elm', en: '' } }], ['otro pago', { fee: { label: { es: 'Llave 312 Prueba Elm', en: '' }, cents: 5000 } }]];
    for (const [q, x] of casos) { const r = await guardar('new', { ...z, ...x }); ok(!r.ok && /solo la zona/.test(JSON.stringify(r)), `en ${q}: no se guarda${r.ok ? ' (SE GUARDÓ)' : ''}`); }
    for (const [t, d, si] of [['En 22 Mt Laurel', '22 Mount Laurel Dr', true], ['22 Dr Martin Luther King', '22 Doctor Martin Luther King Blvd', true], ['1200 Rt 93', '1200 Route 93', true], ['10 N Street', '10 North St', true], ['Vive en 120 5th Ave', '120 5th Ave', true],
      ['Apt en 1st St, 2 recámaras', '2 1st St', false], ['cerca de la 5 avenida, 120 metros', '120 5th Ave', false]]) ok(diceLaDireccion(t, d) === si, `«${t}» ${si ? 'dice' : 'no dice'} ${d}`);
    const r = await guardar('new', { ...z, desc: { es: 'Cerca de Prueba Elm St, 3 cuadras del centro.', en: '' } });
    ok(r.ok, `nombrar la calle sin el número sí se puede${r.ok ? '' : ': ' + JSON.stringify(r)}`);
    ok((await guardar('new', { ...z, soloZona: false, name: { es: 'Apto 312 Prueba Elm St', en: '' } })).ok, 'sin «solo la zona», la dirección puede ir en el nombre');
  } catch (e) { A.fallo(e); }
  // Al salir (también si algo falló) no deja un negocio de prueba a la vista ni ajustes ni casos abiertos, que otras pruebas cuentan.
  await db.query(`update businesses set status = 'hidden' where id like 's41-%'`);
  await db.query(`delete from inm_settings where business_id like 's41-%'`);
  await db.query(`update queue_items set status = 'decided', decision = 'prueba', decided_at = now() where queue = 'vivienda' and business_id like 's41-%' and status = 'open'`);
  await A.cerrar('s41-anuncio-vivienda');
})();
