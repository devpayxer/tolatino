// H-1b, pieza 1 (docs/diseno/plan/hogar-1b.md, P1) · «LLAMA DIRECTO»: a quién llamar cuando una urgencia de Hogar o de Auto no salió, por las funciones REALES
// del servidor (lib/solicitudes.ts y lib/oficios-publico.ts). Comprobaciones 1, 2 y 3 del plan:
//   1. Sin Pro sale el gratis con 24/7 y su teléfono, del más cerca al más lejos, hasta 5; no sale el que no hace ese trabajo, el que está fuera de su zona, el
//      pausado, el que no tiene punto, el que no tiene teléfono ni el que no atiende 24/7. Solo id, nombre, foto, teléfono y millas enteras.
//   2. Con un Pro el despacho lo elige a él y a nadie más; si no acepta, la lista trae a los demás sin repetirlo. En el tope del día, también hay lista.
//   3. Al gratis no le llega nada: ni la solicitud, ni un aviso, ni la dirección; tampoco puede tomarla. La lista de una solicitud es solo de quien la pidió.
//   Además: la ficha ofrece la emergencia solo si el despacho puede elegir a ese negocio (desp).
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/emergencia-llamar.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex');
// Un punto lejos de la semilla: aquí solo están los negocios de esta prueba. Una milla de latitud son ~0.01449 grados.
const LAT = 41.9, LNG = -76.9, MI = 0.01449;

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión, una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como vivo-motores).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [];
  const avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos });
  try {
    await C.query('begin');
    const S = L('solicitudes'), OP = L('oficios-publico'), tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), otra = await persona('Olga'), DU = await persona('Dora');
    const casaDe = async (u, geo) => { const d = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '77 Calle Secreta', '18201', 'hzl', case when $2 then st_setsrid(st_point($3::float8, $4::float8), 4326)::geography end, case when $2 then 'numero' end) returning id`, [u, geo, LNG, LAT])).id;
      await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [u, d]); return d; };
    const DIR = await casaDe(yo, true);
    // Un negocio a `mi` millas al norte del punto. sym: los tipos que marca en su servicio de emergencia (o de grúa); null = sin marcar.
    const negocio = async (nom, { cat = 'NEG-HOGAR', subs = ['NEG-HOGAR-03'], mi = 1, zona = 20, h24 = true, fono = '+15705550999', st = 'active', punto = true, pro = false, srv = false, sym = null } = {}) => {
      const b = `ell-${RUN}-${++n}`;
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', $2, $3, $4, '{svc,citas}', $5::text[], $6, $7, case when $8 then st_setsrid(st_point($9::float8, $10::float8), 4326)::geography end)`,
        [b, cat, nom, st, subs, fono, zona, punto, LNG, LAT + mi * MI]);
      await q(`insert into trade_settings (business_id, h24) values ($1, $2) on conflict (business_id) do update set h24 = excluded.h24`, [b, h24]);
      if (pro) await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      if (srv) await q(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status, svc_attrs) values ($1, 'svc', '{"es":"Urgencia","en":"Emergency"}', 9000, $2, true, 'live', $3::jsonb)`, [b, cat === 'NEG-AUTO' ? 'grua' : 'emer', JSON.stringify(sym ? { sym } : {})]);
      return b;
    };
    const ids = (X) => X.map((x) => x.id), pide = (ek, mas = {}) => S.pedirEm(yo, { ek, clave: randomUUID(), nota: '', ...mas });
    const cuenta = async () => (await v1(`select count(*)::int as n from service_requests where user_id = $1`, [yo])).n;

    console.log('1 · Hogar sin ningún Pro: sale el gratis 24 h con su teléfono');
    const lejos = await negocio('Plomería Lejana', { mi: 6 }), cerca = await negocio('Plomería Cercana', { mi: 2, srv: true });
    const no = { trabajo: await negocio('Cerrajería', { subs: ['NEG-HOGAR-52'] }), zona: await negocio('Fuera de zona', { mi: 15, zona: 10 }), punto: await negocio('Sin punto', { punto: false }), fono: await negocio('Sin teléfono', { fono: null }),
      horas: await negocio('Sin 24/7', { h24: false }), escondido: await negocio('Escondido', { st: 'hidden' }), cerrado: await negocio('Cerrado un tiempo', { st: 'temp_closed' }), equipo: await negocio('Cerrado por el equipo', { mi: 0.5 }), hoy: await negocio('Cerrado hoy', { mi: 0.5 }), dueno: await negocio('Su dueña borra la cuenta', { mi: 0.5 }), suspendido: await negocio('Suspendido', { st: 'suspended' }), auto: await negocio('De otro rubro', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-35'] }) };
    // El que el equipo cerró un tiempo (sigue activo), el que cerró hoy (la fecha de su ciudad) y el que se va porque su dueña borra la cuenta.
    await q(`update businesses set temp_closed_until = now() + interval '2 days' where id = $1`, [no.equipo]); await q(`update businesses b set closed_on = (now() at time zone c.timezone)::date from cities c where c.id = b.city_id and b.id = $1`, [no.hoy]);
    const EX = await persona('Elsa'); await q(`update businesses set owner_user_id = $2::uuid where id = $1`, [no.dueno, EX]); await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2::uuid, 'owner', 'Elsa', 'active', '{all}')`, [no.dueno, EX]); await q(`update users set delete_at = now() + interval '30 days' where id = $1::uuid`, [EX]);
    const ayer = await negocio('Cerró ayer', { mi: 0.6 }); await q(`update businesses b set closed_on = (now() at time zone c.timezone)::date - 1, temp_closed_until = now() - interval '1 hour' from cities c where c.id = b.city_id and b.id = $1`, [ayer]);
    ok(ids(await S.paraLlamarEm(yo, 'e:fuga'))[0] === ayer, 'el que cerró ayer y ya volvió: sale'); await q(`update businesses set status = 'hidden' where id = $1`, [ayer]);
    const L1 = await S.paraLlamarEm(yo, 'e:fuga');
    ok(JSON.stringify(ids(L1)) === JSON.stringify([cerca, lejos]), 'los dos que llegan, el más cerca primero', L1);
    for (const [k, b] of Object.entries(no)) ok(!ids(L1).includes(b), `no sale: ${k}`);
    ok(L1.every((x) => JSON.stringify(Object.keys(x).sort()) === '["foto","id","millas","nombre","telefono"]' && Number.isInteger(x.millas)) && L1[0].telefono === '+15705550999' && L1[0].millas === 2, 'solo id, nombre, foto, teléfono y millas enteras', L1[0]);
    ok(JSON.stringify(ids(await S.paraLlamarEm(yo, 'e:cerrado'))) === JSON.stringify([no.trabajo]), 'para «Te quedaste afuera» sale la cerrajería y no los plomeros');
    ok((await S.candidatosEm(yo, 'e:fuga')).length === 0, 'el despacho no tiene a quién mandarla');
    const r1 = await pide('e:fuga');
    ok(r1.ok === false && r1.directo === true && /Ningún negocio Pro 24\/7 llega/.test(r1.msg.es) && r1.msg.en !== r1.msg.es, 'pedirla dice que ningún Pro llega y pide la lista', r1);
    ok((await cuenta()) === 0 && avisados.length === 0, 'no se creó nada ni se avisó a nadie', avisados);
    ok((await S.paraLlamarEm(null, 'e:fuga')).length === 0 && (await S.paraLlamarEm(yo, 'e:nada')).length === 0, 'sin cuenta o con un tipo que no existe, nada');
    await casaDe(otra, false); ok((await S.paraLlamarEm(otra, 'e:fuga')).length === 0, 'una casa sin punto en el mapa: sin lista');
    for (let i = 0; i < 6; i++) await negocio(`Drenajes ${i}`, { subs: ['NEG-HOGAR-02'], mi: 3 + i / 10 });
    const L5 = await S.paraLlamarEm(yo, 'e:fuga'); ok(L5.length === 5 && L5[0].id === cerca && !ids(L5).includes(lejos), 'como mucho 5, los más cercanos', ids(L5));

    console.log('2 · Hogar con un Pro: el despacho elige al mismo de siempre');
    const pro = await negocio('Plomería Pro', { mi: 5, pro: true, srv: true, sym: ['e:fuga'] }), proSin = await negocio('Pro sin urgencias', { mi: 0.4, pro: true });
    ok(JSON.stringify(ids(await S.candidatosEm(yo, 'e:fuga'))) === JSON.stringify([pro]), 'candidatos: solo el Pro con servicio de emergencia');
    const r2 = await pide('e:fuga', { nota: 'Se reventó un tubo.', acceso: 'Puerta del lado' });
    ok(r2.ok === true, 'la urgencia sale', r2);
    const T = (await q(`select t.business_id as b from request_targets t join service_requests r on r.id = t.request_id where r.number = $1`, [r2.numero])).rows.map((x) => x.b);
    ok(JSON.stringify(T) === JSON.stringify([pro]) && avisados.length === 1 && avisados[0].b === pro && avisados[0].tpl === 'biz_em', 'la recibe y se le avisa solo a él', { T, avisados });
    ok((await S.paraLlamarDe(yo, r2.numero)).length === 0 && (await S.solicitudVista(yo, r2.numero)).llamar.length === 0, 'mientras busca, todavía no hay lista');

    console.log('3 · Al gratis no le llega nada; la lista es solo de quien pidió');
    ok((await S.emergenciasPanel(cerca)).length === 0 && (await S.emergenciasPanel(cerca, r2.numero)).length === 0, 'el gratis no la ve en Hoy ni abriendo su número');
    const ag = await S.aceptarEm(cerca, r2.numero, DU, 'pruebas'); ok(ag.ok === false && (await v1(`select status as s from service_requests where number = $1`, [r2.numero])).s === 'sent', 'ni la puede tomar', ag);
    await q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [r2.numero]);
    const v = await S.solicitudVista(yo, r2.numero), L3 = v?.llamar ?? [];
    ok(v?.st === 'nobody' && v.destinos.length === 1 && v.destinos[0].negocio.id === pro, 'nadie aceptó: sigue el Pro que la recibió', v?.st);
    ok(L3.length === 5 && L3[0].id === proSin && L3[0].millas === 0 && L3[1].id === cerca && !ids(L3).includes(pro), 'y además, a quién llamar: sin repetir al Pro que ya está', ids(L3));
    ok((await S.paraLlamarDe(otra, r2.numero)).length === 0 && (await S.paraLlamarDe(null, r2.numero)).length === 0 && (await S.solicitudVista(otra, r2.numero)) === null, 'otra persona, o sin cuenta: nada');
    ok(avisados.filter((x) => x.b).every((x) => x.b === pro) && !JSON.stringify(avisados).includes('Calle Secreta') && !JSON.stringify(L3).includes('Calle Secreta'), 'a los de la lista no se les avisó, y la dirección no sale en ningún aviso', avisados);
    const tope = (await v1(`select cfg_int('sol_em_dia') as t`)).t;
    await q(`update service_requests set form = jsonb_set(form, '{re}', (select jsonb_agg(to_jsonb(now())) from generate_series(1, $2::int))) where number = $1`, [r2.numero, tope]);
    const r3 = await pide('e:fuga'); ok(r3.ok === false && r3.directo === true && /Llegaste a/.test(r3.msg.es), 'en el tope del día: lo dice y pide la lista', r3);
    ok(ids(await S.paraLlamarEm(yo, 'e:fuga')).length === 5, 'y hay a quién llamar');

    console.log('4 · Auto: desde donde está el carro');
    const P = { lat: LAT, lng: LNG }, aux = await negocio('Auxilio Gratis', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-35'], mi: 4 });
    await negocio('Taller', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-01'], mi: 1 }); await negocio('Auxilio sin punto', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-35'], punto: false });
    const LA = await S.paraLlamarEm(yo, 'u:ponch', P);
    ok(ids(LA).includes(aux) && ids(LA).includes(no.auto) && LA.length === 2, 'ponchadura: los de auxilio que llegan, sin el taller ni el que no tiene punto', ids(LA));
    ok((await S.paraLlamarEm(yo, 'u:ponch')).length === 0 && (await S.paraLlamarEm(yo, 'u:ponch', { lat: LAT + 2, lng: LNG })).length === 0, 'sin el punto, o lejos de todos, ninguno');
    const r4 = await pide('u:ponch', { lugar: { dir: DIR, ref: '' } });
    ok(r4.ok === false && r4.directo === true && /Ningún negocio Pro 24\/7 llega ahora a donde estás/.test(r4.msg.es), 'sin Pro: no sale y pide la lista', r4);
    const proA = await negocio('Grúa Pro', { cat: 'NEG-AUTO', subs: ['NEG-AUTO-35'], mi: 2, pro: true, srv: true, sym: ['u:ponch'] });
    ok(JSON.stringify(ids(await S.candidatosEm(yo, 'u:ponch', { ...P, ciudad: 'hzl' }))) === JSON.stringify([proA]), 'con un Pro, el despacho lo elige a él');
    const r5 = await pide('u:ponch', { lugar: { dir: DIR, ref: '' } }); ok(r5.ok === true, 'la urgencia sale', r5);
    await q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [r5.numero]); await S.vencerEmergencias({ userId: yo });
    const LB = await S.paraLlamarDe(yo, r5.numero); ok(LB.length === 2 && ids(LB).includes(aux) && !ids(LB).includes(proA), 'nadie aceptó: los demás, desde el punto del carro y sin repetir', ids(LB));

    console.log('5 · La ficha: la emergencia se pide solo si el despacho puede elegir a ese negocio');
    const desp = async (b) => (await OP.oficiosPublico(b, null))?.servicios.find((s) => s.k === 'emer' || s.k === 'grua')?.desp;
    ok((await desp(pro)) === true, 'Pro con 24/7 y su tipo: sí');
    ok((await desp(cerca)) === false, 'gratis: no (se llama)');
    ok((await desp(await negocio('Pro sin 24/7', { pro: true, srv: true, h24: false }))) === false, 'Pro sin 24/7: no');
    ok((await desp(await negocio('Pro de otro tipo', { pro: true, srv: true, sym: ['e:luz'] }))) === false, 'Pro que marca un tipo que su subcategoría no atiende: no');
    ok((await desp(await negocio('Pro sin marcar', { pro: true, srv: true }))) === true, 'Pro sin tipos marcados: los de su subcategoría');
    ok((await desp(proA)) === true, 'la grúa de Auto, como hoy');
  } catch (e) { fallas++; console.log('  ✗ excepción:', e && e.stack || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} emergencia-llamar: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
