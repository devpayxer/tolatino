// 23 dic (Transporte TR-2, reglas 4 a 6 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · Con el servidor real, en una transacción que se deshace:
//   4. Un negocio con varios caminos ve los ajustes de todos; el tipo forzado por el equipo manda.   5. «Te falta esto» sale de la base: cada cosa aparece, lleva a su sitio y se cumple sola;
//   cada permiso con su estado y su fecha.   6. El asiento de niño queda en su filtro y no en el de la rampa.
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-falta.cjs (solo la base; no hace falta el servidor)
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require('../../apps/web/node_modules/pg');
const ok = (c, m, d) => { if (!c) throw new Error(`ASSERT ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d)}`); console.log('  ✓', m); };
const TX = 'taxi-latino-hzl';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let cola = Promise.resolve(); const q = (t, p) => { const r = cola.then(() => C.query(t, p)); cola = r.catch(() => undefined); return r; }, v1 = async (t, p) => (await q(t, p)).rows[0];
  const st = { 'apps/web/lib/db.ts': { db: () => ({ query: q }), tx: (f) => f(C) }, 'next/cache': { revalidatePath() {} } };
  const T = cargarApp('apps/web/lib/transporte.ts', st), F = cargarApp('apps/web/lib/viajes-falta.ts', st), K = cargarApp('apps/web/lib/transporte-comun.ts', st);
  try {
    await q('begin');
    const yo = (await v1(`select id::text from users order by created_at, users.id limit 1`)).id, subs = (...l) => q(`update businesses set subcategory_ids = $2 where id = $1`, [TX, l.map((x) => `NEG-TRANS-${x}`)]);
    await q(`update items set removed_at = now() where business_id = $1 and module = 'svc'`, [TX]); await q(`update trans_settings set kind_override = null where business_id = $1`, [TX]);

    // 4 · varios caminos
    const tipo = async (l) => (await q(`select id from subcategories where category_id = 'NEG-TRANS' and status = 'on' and business_type = $1 order by id limit 1`, [l])).rows[0].id.slice(10);
    await subs(await tipo('taxi'), await tipo('caja'), await tipo('van')); let h = await T.herramientaTrans(TX);
    ok(['taxi', 'caja', 'van'].every((k) => h.tipos.includes(k)) && K.haceCaja(h) && K.tituloHerrTrans(h, true) === 'Salidas y servicio', '4 · taxi, cajas y rutas: ve los ajustes de los tres', h.tipos);
    await subs(await tipo('taxi')); h = await T.herramientaTrans(TX); ok(h.tipos.join() === 'taxi' && !K.haceCaja(h) && K.tituloHerrTrans(h, true) === K.tituloTrans('taxi', true), '4 · solo taxi: como siempre');
    await subs(await tipo('taxi'), await tipo('caja')); await q(`insert into trans_settings (business_id, kind_override) values ($1, 'mud') on conflict (business_id) do update set kind_override = 'mud'`, [TX]);
    h = await T.herramientaTrans(TX); ok(h.forzado && h.kind === 'mud' && h.tipos.join() === 'mud', '4 · el tipo que forzó el equipo manda', h.tipos); await q(`update trans_settings set kind_override = null where business_id = $1`, [TX]);

    // 5 · lo que falta
    await q(`update licenses set status = 'withdrawn' where business_id = $1`, [TX]); await q(`update businesses set modules_on = '{svc}', subcategory_ids = $2 where id = $1`, [TX, [`NEG-TRANS-${await tipo('van')}`]]);
    const f = async () => (await F.faltaViajes(TX, C)), de = (L, k) => L.find((x) => x.k === k), falta = (L) => L.filter((x) => !x.ok).map((x) => x.k).join();
    ok(falta(await f()) === 'muestra,citas', '5 · sin servicios: mostrar uno y encender las reservas', await f());
    const id = (await v1(`insert into items (business_id, module, section_id, name, price_cents, svc_kind, svc_attrs, sell) select $1, 'svc', (select id from item_sections where business_id = $1 and module = 'svc' and removed_at is null order by id limit 1), '{"es":"Hazleton → Nueva York","en":"Hazleton → New York"}', 0, 'asiento', '{}', false returning id::text`, [TX])).id;
    ok(falta(await f()) === 'precio,destino,salidas,asientos,muestra,citas,foto', '5 · recién creado: precio, a dónde va, horas, asientos, mostrarlo, reservas y foto', falta(await f()));
    const pon = (t, ...p) => q(`update items set ${t} where id = $1::bigint`, [id, ...p]);
    await pon(`svc_attrs = '{"st":"NY"}'`); let L = await f(); ok(de(L, 'permiso') && !de(L, 'permiso').ok && de(L, 'permiso').href.endsWith('/pagina/lic') && !falta(L).includes('destino'), '5 · al marcar que va a Nueva York pide el permiso de ir a otro estado, y lleva a Tus licencias', L);
    const kind = (await v1(`select kind from license_rules where license_class = 'pasajeros_entre_estados' and status = 'on' order by (scope = 'US') desc, kind limit 1`)).kind, pl = (est, v) => q(`insert into licenses (business_id, kind, title, number, status, checked_at, city_id, expires_on) values ($1, $2, '{"es":"Prueba","en":"Test"}', 'X-9', $3, now(), 'hzl', $4::date) returning id`, [TX, kind, est, v]);
    const lid = (await pl('review', null)).rows[0].id; L = await f(); ok(de(L, 'permiso').rev && !de(L, 'permiso').ok, '5 · en revisión lo dice'); await q(`update licenses set status = 'withdrawn' where id = $1`, [lid]);
    await pl('valid', '2031-05-01'); L = await f(); ok(L.filter((x) => x.k === 'permiso').every((x) => x.ok) && de(L, 'permiso').vence === '2031-05-01', '5 · verificado: sale con su fecha', L.filter((x) => x.k === 'permiso'));
    await pon(`price_cents = 3500, svc_attrs = '{"st":"NY","sal":[6],"pax":14,"to":{"es":"Nueva York","en":"New York"}}', sell = true, photos = array['/medios/n/prueba/x.jpg']`); await q(`update businesses set modules_on = '{svc,citas}' where id = $1`, [TX]);
    ok(falta(await f()) === '', '5 · al cumplirse, no falta nada', await f());
    ok((await F.faltaViajes('barberia-el-primo', C)) === null, '5 · solo Transporte');

    // 6 · el asiento de niño
    await q(`update trans_settings set child_seat = false, ramp = false where business_id = $1`, [TX]); await T.guardarTrans(C, TX, { nino: true }, yo); await T.recalcularFiltrosTrans(C, TX);
    const fv = (await v1(`select filter_values as f from businesses where id = $1`, [TX])).f; ok(fv.includes('nino') && !fv.includes('silla'), '6 · sale en «Asiento de niño» y no en «Rampa»', fv);
    ok((await v1(`select count(*)::int as n from businesses b where category_id = 'NEG-TRANS' and 'silla' = any (filter_values) and not exists (select 1 from trans_settings t where t.business_id = b.id and t.ramp) and category_attrs->'onb'->'tool'->>'silla' = 'true'`)).n === 0, '6 · lo ya publicado quedó arreglado');
    console.log('VIAJES-FALTA en verde');
  } finally { await C.query('rollback').catch(() => undefined); await C.end(); }
})().catch((e) => { console.error(e); process.exit(1); });
