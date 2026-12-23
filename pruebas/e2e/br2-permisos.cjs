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
    const pon = (kind, status = 'valid') => C.query(`insert into licenses (business_id, city_id, kind, title, number, status, verified_at, checked_at) select $1, $2, key, title, 'X-1', $4, now(), now() from license_kinds where key = $3`, [b.id, b.city_id, kind, status]);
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
    await C.query(`update cities set state = 'ZZ' where id = 'hzl'`); await pon('pa_corredor'); await pon('nmls_inm');
    ok(!(await pasa('01')), 'en un estado sin su regla no sale, aunque la licencia sea de otro'); ok(await pasa('22'), 'el registro federal de hipotecas vale en todos');
    console.log('OK br2-permisos');
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
