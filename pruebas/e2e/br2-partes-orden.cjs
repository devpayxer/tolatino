// 24 dic · De quién es un caso (caso_partes) lo definieron dos migraciones, la 1046 y la 1123, y el orden no es el mismo en una base nueva y en una ya servida.
// Sobre la base, en los dos órdenes y con la 1320 después: un reporte de vivienda dice el negocio del que habla, y lo retenido dice quién lo subió.
// Uso: node pruebas/e2e/br2-partes-orden.cjs (solo la base; todo se deshace)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const D = path.join(__dirname, '..', '..', 'packages/db/migrations'), NEG = 'rentas-hazleton-latino';
const def = (n) => { const f = fs.readdirSync(D).find((x) => x.startsWith(n + '_')); return /create or replace function caso_partes\([\s\S]*?\nend \$\$;/.exec(fs.readFileSync(path.join(D, f), 'utf8'))[0]; };
(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect(); await C.query('begin');
  const uno = async (s, p) => (await C.query(s, p)).rows[0];
  try {
    const u = (await uno(`insert into users (phone, first_name, home_city_id, is_test) values ('+15705559811', 'Br2 Orden', 'hzl', true) returning id::text`)).id;
    const caso = (await uno(`insert into support_cases (number, user_id, city_id, topic, origin, priority) values ('TK-990011', $1, 'hzl', 'seguridad', 'form', 'alta') returning id::text`, [u])).id;
    await C.query(`insert into housing_reports (case_id, business_id, city_id) values ($1, $2, 'hzl')`, [caso, NEG]);
    const cola = async (q, k, id) => (await uno(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ($1, $2, $3, 'hzl') on conflict (queue, subject_kind, subject_id) where status = 'open' do update set city_id = excluded.city_id returning id::text`, [q, k, id])).id;
    const k1 = await cola('ticket', 'support_case', caso);
    const foto = (await uno(`insert into media (owner_kind, owner_id, uploaded_by, status, url) values ('user', $1::text, $1::uuid, 'review', '/x') returning id::text`, [u])).id;
    const r = (await uno(`insert into retencion_legal (media_id, sha256, owner_kind, owner_id, quien_subio, city_id, origen) values ($1::uuid, null, 'user', $2::text, $2::uuid, 'hzl', 'modelo') returning id::text`, [foto, u])).id;
    const k2 = await cola('medios', 'retencion_legal', r);
    const partes = (k) => uno(`select cuentas::text[] as cuentas, negocios, desconocido from caso_partes($1::bigint)`, [k]);
    for (const [n, orden] of [['la base tal como quedó', []], ['base ya servida: 1123, 1046, 1320', ['1123', '1046', '1320']], ['base nueva: 1046, 1123, 1320', ['1046', '1123', '1320']]]) {
      for (const m of orden) await C.query(def(m));
      const v = await partes(k1), t = await partes(k2);
      ok(!v.desconocido && v.negocios.includes(NEG) && v.cuentas.includes(u), `${n}: el reporte de vivienda es de quien lo hizo y del negocio del que habla`);
      ok(!t.desconocido && t.cuentas.includes(u), `${n}: lo retenido es de quien lo subió`);
    }
    // Sin la 1320, cada orden pierde una rama: la prueba distingue los dos casos.
    await C.query(def('1046')); ok((await partes(k2)).desconocido, 'con la 1046 al final, lo retenido queda sin dueño (por eso existe la 1320)');
    await C.query(def('1123')); ok(!(await partes(k1)).negocios.includes(NEG), 'con la 1123 al final, falta el negocio reportado (por eso existe la 1320)');
  } finally { await C.query('rollback'); await C.end(); }
})().catch((e) => { console.error(String(e)); process.exit(1); });
