// 23 dic (Br-2; plan bienes-raices-completa.md §5 «Licencias»; 1048) · Quién puede ofrecer lo que pide licencia en Bienes Raíces, sobre la base: agente, hipoteca, avalúo y título, solo con SU
//   licencia verificada y vigente en su estado; lo del abogado, con ninguna; quien vende o renta lo suyo, sin licencia. Todo se deshace.
// Uso: node pruebas/e2e/br2-permisos.cjs (solo la base)
const ENT = require('../lib/entorno.cjs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const S = (n) => `NEG-INMUEBLE-${n}`;
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  const q = async (t, a = []) => (await C.query(t, a)).rows;
  try {
    const { PERMISO_ETIQ } = cargarApp('apps/web/lib/catalogo-sub-comun.ts');
    const K = await q(`select right(subcategory_id, 2) as n, control, license_need as need from subcategory_controls where subcategory_id like 'NEG-INMUEBLE-%' order by 1`);
    ok(K.filter((x) => x.control === 'permiso').map((x) => x.n).join() === '01,02,03,04,22,23,24,25,27,28', 'diez subcategorías piden licencia');
    ok(K.filter((x) => x.control === 'abogado').map((x) => x.n).join() === '30,31,32,33,34', 'cinco esperan al abogado');
    ok(K.every((x) => !x.need || (PERMISO_ETIQ[x.need]?.es && PERMISO_ETIQ[x.need]?.en)), 'cada licencia que se pide tiene su nombre en los dos idiomas');
    await C.query(`update categories set catalog_on = true where id = 'NEG-INMUEBLE'`);
    const b = (await q(`insert into businesses (id, name, category_id, city_id, status) select 'br2lic-prueba', 'Prueba', 'NEG-INMUEBLE', 'hzl', 'active' returning id, city_id`))[0];
    const pasa = async (n) => (await q(`select articulo_permitido($1, null, $2, now() + interval '1 second') as v`, [b.id, S(n)]))[0].v;
    const pide = ['01', '02', '03', '04', '22', '23', '24', '25', '27', '28'], abo = ['30', '31', '32', '33', '34'], suyo = ['05', '14', '15', '16', '26', '39'];
    for (const n of [...pide, ...abo]) if (await pasa(n)) ok(false, `${n} sale sin licencia`);
    ok(true, 'sin licencia no sale ninguna de las quince');
    for (const n of suyo) if (!(await pasa(n))) ok(false, `${n} pide licencia a quien vende o renta lo suyo`);
    ok(true, 'quien vende o renta lo suyo publica sin licencia');
    const pon = (kind, status = 'valid') => C.query(`insert into licenses (business_id, city_id, kind, title, number, status, verified_at, checked_at, expires_on) select $1, $2, key, title, 'X-1', $4, now(), now(), case when $4 = 'valid' then current_date + 300 end from license_kinds where key = $3`, [b.id, b.city_id, kind, status]);
    const abre = async (kind, ns, m) => {
      await C.query('savepoint l'); await pon(kind, 'review');
      for (const n of ns) if (await pasa(n)) ok(false, `${kind} sin verificar abre ${n}`);
      await C.query(`update licenses set status = 'valid', checked_at = now() + interval '1 second', expires_on = current_date + 30 where business_id = $1 and kind = $2`, [b.id, kind]);
      const si = []; for (const n of [...pide, ...abo]) if (await pasa(n)) si.push(n);
      ok(si.join() === ns.join(), `${m}: verificada abre lo suyo y nada más (${si.join()})`);
      const v = (await q(`select permiso_vigente($1, (select license_need from subcategory_controls where subcategory_id = $2), now() + interval '40 days') as v`, [b.id, S(ns[0])]))[0].v;
      ok(v === false, `${m}: vencida deja de valer sola`);
      await C.query('rollback to savepoint l');
    };
    await abre('pa_corredor', ['01', '02', '03', '04', '28'], 'corredor');
    await abre('nmls_inm', ['22', '23', '24'], 'prestamista');
    await abre('pa_avaluador', ['25'], 'avaluador');
    await abre('pa_titulo', ['27'], 'título');
    // Una propiedad: el agente (aunque también tenga «Casas en venta») no la publica sin licencia; quien solo vende lo suyo, sí.
    const N = cargarApp('apps/web/lib/inmuebles.ts'), sub = (...n) => C.query(`update businesses set subcategory_ids = $2 where id = $1`, [b.id, n.map(S)]);
    const casa = { deal: 'renta', kind: 'apto', name: { es: 'Prueba br2lic', en: '' }, desc: { es: '', en: '' }, fotos: [], beds: 2, baths: 1, sqft: null, rent: 100000, price: null, dep: 0, appFee: 0, fees: [], downPct: null, disponible: null, utilities: [], laundry: 'no',
      papers: { es: '', en: '' }, lease: { es: '', en: '' }, addr: '312 Alter St', zip: '18201', visitas: [{ dow: 6, min: 600, on: true }], cupo: 1 };
    const dueno = (await q(`select id from users limit 1`))[0].id, guarda = () => N.guardarPropiedad(C, b.id, 'new', casa, dueno);
    await C.query('savepoint p'); await sub('01', '05');
    let r = await guarda(); ok(!r.ok && /licencia verificada/.test(r.es) && /license must be verified/.test(r.en), `un agente con otras subcategorías tampoco publica una casa sin su licencia (${r.es ?? 'entró'})`);
    await sub('05', '14'); r = await guarda(); ok(r.ok, `quien vende o renta lo suyo la publica (${r.es ?? 'bien'})`);
    const id = (await q(`select item_id::text as id from property_listings where business_id = $1`, [b.id]))[0].id;
    ok((await N.cambiarEstadoPropiedad(C, b.id, id, 'hidden')).ok, 'la oculta'); await sub('28');
    r = await N.cambiarEstadoPropiedad(C, b.id, id, 'available'); ok(!r.ok && /licencia/.test(r.es), 'quien administra casas de otros no la vuelve a publicar sin licencia');
    await pon('pa_corredor'); r = await N.cambiarEstadoPropiedad(C, b.id, id, 'available'); ok(r.ok, 'y con su licencia verificada, sí');
    await C.query('rollback to savepoint p');
    await C.query(`update cities set state = 'ZZ' where id = 'hzl'`); await pon('pa_corredor'); await pon('nmls_inm');
    ok(!(await pasa('01')), 'en un estado sin su regla no sale, aunque la licencia sea de otro'); ok(await pasa('22'), 'el registro federal de hipotecas vale en todos');
    console.log('OK br2-permisos');
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
