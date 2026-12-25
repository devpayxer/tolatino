// Hogar H-2, pieza 3 (docs/diseno/plan/hogar-2.md) · Las unidades de «por medida»: pie lineal, cuadro de techo (100 pies cuadrados), yarda cúbica y punto (toma, luz o
// salida de pared), además de pie², cuarto y salida de aire. Por las funciones REALES del servidor (lib/visitas.ts, lib/onb/alta-catalogo.ts y la acción del panel):
//   1. La pregunta, el plural y el tope de cada una, en español e inglés; ninguna cae a «ejes».  2. La cuenta: precio × cantidad, mínimo, depósito y tope de $20,000.
//   3. Sin unidad, o con una que no existe: el servidor no la guarda ni la reserva.  4. Si la unidad cambió desde que la persona vio el precio, no se reserva.
//   5. Una cita de antes conserva su unidad y su total.  6. Los sugeridos por medida dicen la suya y se crean y se guardan con ella.
//   7. La migración 0753 sobre servicios de antes: el borrador toma la de su plantilla, lo publicado no cambia, y repetida no hace nada.
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/hogar-unidades.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), fs = require('fs'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify, PM = `pm_sim_visa_4242_${RUN}`;
const LAT = 41.9, LNG = -76.9, MI = 0.01449; // un punto lejos de la semilla; una milla de latitud

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    if (/^(savepoint|release savepoint|rollback to savepoint) /.test(w)) { await cola; return C.query(t); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const retenido = [], avisos = { __esModule: true, avisar: async () => true, avisarNegocio: async () => true };
  const PAS = { __esModule: true };
  const base = { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos }, L = (f, mas = {}) => cargarApp(`apps/web/lib/${f}.ts`, { ...base, ...mas });
  try {
    await C.query('begin');
    // La pasarela de siempre (sin llaves, la simulada), contando lo que retiene.
    const P0 = L('pagos/pasarela').pasarela; PAS.pasarela = Object.assign(Object.create(P0), { retener: async (o) => { retenido.push(o.centavos); return P0.retener(o); } });
    const TX = L('oficios-texto'), H = L('cobro/hogar').HOGAR, V = L('visitas', { 'apps/web/lib/pagos/pasarela.ts': PAS }), AC = L('onb/alta-catalogo'), CS = L('catalogo-sub');

    console.log('1 · La pregunta, el plural y el tope de cada unidad');
    const DICE = { // unidad: [tope, pregunta ES, pregunta EN, uno ES, varios ES, uno EN, varios EN, junto al precio ES, EN]
      pie2: [20000, '¿CUÁNTO MIDE? · PIE²', 'HOW BIG IS IT? · SQ FT', '1 pie²', '12 pie²', '1 sq ft', '12 sq ft', '$9/pie²', '$9/sq ft'],
      pie: [5000, '¿CUÁNTO MIDE? · PIES LINEALES', 'HOW LONG IS IT? · LINEAR FT', '1 pie lineal', '12 pies lineales', '1 linear ft', '12 linear ft', '$9/pie lineal', '$9/linear ft'],
      cuarto: [20, '¿CUÁNTOS CUARTOS?', 'HOW MANY ROOMS?', '1 cuarto', '12 cuartos', '1 room', '12 rooms', '$9/cuarto', '$9/room'],
      cuadro: [200, '¿CUÁNTOS CUADROS DE TECHO?', 'HOW MANY ROOFING SQUARES?', '1 cuadro de techo (100 pie²)', '12 cuadros de techo (1,200 pie²)', '1 roofing square (100 sq ft)', '12 roofing squares (1,200 sq ft)', '$9/cuadro', '$9/square'],
      yarda: [200, '¿CUÁNTAS YARDAS CÚBICAS?', 'HOW MANY CUBIC YARDS?', '1 yarda cúbica', '12 yardas cúbicas', '1 cubic yard', '12 cubic yards', '$9/yarda cúbica', '$9/cubic yard'],
      punto: [100, '¿CUÁNTAS TOMAS O LUCES?', 'HOW MANY OUTLETS OR LIGHTS?', '1 toma o luz', '12 tomas o luces', '1 outlet or light', '12 outlets or lights', '$9/punto', '$9/outlet or light'],
      salida: [60, '¿CUÁNTAS SALIDAS DE AIRE?', 'HOW MANY VENTS?', '1 salida de aire', '12 salidas de aire', '1 vent', '12 vents', '$9/salida', '$9/vent'],
    };
    ok(J([...H.unidades].sort()) === J(Object.keys(DICE).sort()), 'son siete', H.unidades);
    for (const [u, [tope, ...t]] of Object.entries(DICE)) {
      const s = { k: 'area', cents: 900, a: { u } }, c = (x, es) => TX.cantidadTexto({ n: x, u, m: null }, es);
      const hay = [TX.cantidadPregunta(u, true), TX.cantidadPregunta(u, false), c(1, true), c(12, true), c(1, false), c(12, false), TX.precioL(s, true), TX.precioL(s, false)];
      ok(J(hay) === J(t) && !/ejes|axles/i.test(hay.join(' ')), `${u}: ${hay[0]} · ${hay[3]} · ${hay[5]} · ${hay[6]}`, hay);
      ok(TX.unidadDe(s) === u && TX.TOPE_UNIDAD[u] === tope && TX.cantidadValida(s, tope) && !TX.cantidadValida(s, tope + 1) && !TX.cantidadValida(s, 0) && !TX.cantidadValida(s, 1.5) && TX.puedeNoSaber(u), `${u}: de 1 a ${tope}, entera, y «No sé la medida» vale`);
    }
    ok(/100 pies cuadrados/.test(TX.unidadNota('cuadro', true).larga) && /100 square feet/.test(TX.unidadNota('cuadro', false).larga) && /cúbica/.test(TX.unidadNota('yarda', true).larga), 'el cuadro se explica como 100 pies cuadrados y la yarda es cúbica');

    // Una persona con su casa y un negocio de Hogar con depósito de $50, lejos de la semilla.
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora');
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [yo, LNG, LAT])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [yo, PM]);
    const b = `hun-${RUN}`, SUBS = ['NEG-HOGAR-05', 'NEG-HOGAR-09', 'NEG-HOGAR-12', 'NEG-HOGAR-14', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-31', 'NEG-HOGAR-34', 'NEG-HOGAR-55'];
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', 'NEG-HOGAR', $2, 'active', '{svc,citas}', $3::text[], '+15705550999', 20, st_setsrid(st_point($4::float8, $5::float8), 4326)::geography)`, [b, `Unidades ${RUN}`, SUBS, LNG, LAT + MI]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents, deposit_kinds, deposit_min_price_cents) values ($1, true, 5000, null, null, '{}', null) on conflict (business_id) do update set auto_approve = true, deposit_cents = 5000`, [b]);
    // Aquí se manda más de lo que una persona puede en un día a un mismo negocio (lib/tope-persona.ts, prueba tope-persona): se sube dentro de la transacción.
    await q(`update config_keys set def = max where key like 'tope_persona_%'`);
    const servicio = async (nom, cents, a, { sub = null, tpl = null, sell = true } = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id) values ($1, 'svc', $2::jsonb, $3, 'area', 60, $4::jsonb, $5, 'live', $6, $7::bigint) returning id::text`, [b, J({ es: nom, en: nom }), cents, J(a), sell, sub, tpl])).id;
    const pedir = (id, x) => ({ svc: id, opts: {}, adds: [], z: null, w: null, n: x });
    const cuesta = async (id, x) => (await V.horasVisita(b, pedir(id, x), 1, null))?.cents ?? null;
    const enviar = async (id, x, visto) => { let r; for (let i = 1; i < 8; i++) for (let m = 480; m < 1200; m += 120) { r = await V.enviarVisita(yo, b, { ...pedir(id, x), visto, i, m, acceso: 'casa', pm: PM, clave: randomUUID() }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    const cita = (num) => v1(`select id::text, total_cents as total, deposit_cents as dep, details as det from operations where number = $1`, [num]);

    console.log('2 · La cuenta en el servidor');
    const CASOS = [['pie2', 900, 500, 450000, 60000], ['pie', 1200, 80, 96000, 30000], ['cuarto', 25000, 3, 75000, null], ['cuadro', 45000, 20, 900000, 90000], ['yarda', 9500, 6, 57000, 19000], ['punto', 14500, 4, 58000, null], ['salida', 3500, 12, 42000, 28000]], IDS = {};
    for (const [u, precio, x, total, min] of CASOS) {
      const id = IDS[u] = await servicio(`Por ${u}`, precio, { u, ...(min ? { min } : {}) });
      const piso = min ?? precio, menos = await cuesta(id, 1);
      ok((await cuesta(id, x)) === total && menos === Math.max(precio, piso) && (await cuesta(id, null)) === piso, `${u}: ${x} × $${precio / 100} = $${total / 100}; con 1 o sin saber la medida, $${piso / 100}`, [await cuesta(id, x), menos]);
      const ant = retenido.length, r = await enviar(id, x, { total, dep: 5000, u }), o = r.ok ? await cita(r.numero) : null, l = o ? (await q(`select qty, line_total_cents as tot from operation_lines where operation_id = $1::bigint`, [o.id])).rows : [];
      ok(o?.total === total && o.dep === 5000 && retenido.length === ant + 1 && retenido.at(-1) === 5000 && o.det.n === x && o.det.u === u && l.length === 1 && l[0].qty === 1 && l[0].tot === total, `${u}: se reserva con $${total / 100}, $50 de depósito y su unidad`, r.ok ? o : r);
    }
    ok((await cuesta(IDS.cuadro, 44)) === 1980000 && (await cuesta(IDS.cuadro, 45)) === null, 'ninguna reserva pasa de $20,000: 44 cuadros a $450 sí, 45 no');
    const gr = await enviar(IDS.cuadro, 45, { total: 2025000, dep: 5000, u: 'cuadro' }); ok(!gr.ok && /presupuesto/.test(gr.msg.es) && /quote/.test(gr.msg.en), 'y pide un presupuesto', gr);
    const ns = await enviar(IDS.yarda, null, { total: 19000, dep: 5000, u: 'yarda' }), cn = ns.ok ? await cita(ns.numero) : null; ok(cn?.det.nose === true && TX.sinMedida(cn.det), 'sin saber la medida: el mínimo, y no se cierra sin un estimado', ns);

    console.log('3 · Una unidad que falta o no existe');
    const st = { ...base, 'next/cache': { revalidatePath() {}, revalidateTag() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: b, city_id: 'hzl' }, yo: { id: DU }, partes: ['all'] }) }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: DU }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } };
    const AO = cargarApp('apps/web/app/panel/acciones-oficios.ts', st), forma = (a, x) => ({ name: 'Por medida', en: '', desc: '', descEn: '', sec: '', newSec: 'Trabajos', k: 'area', cents: 900, dur: 60, a, foto: null, visible: true, ...x });
    for (const [que, a] of [['sin unidad', {}], ['«metro»', { u: 'metro' }], ['un número', { u: 2 }], ['«constructor»', { u: 'constructor' }]]) { const r = await AO.oficioGuardar(b, 'new', forma(a)); ok(!r.ok && /Elige por qué unidad cobras/.test(J(r)), `${que}: el panel no lo guarda y lo dice`, r); }
    for (const u of H.unidades) { const r = await AO.oficioGuardar(b, 'new', forma({ u })), g = r.ok ? await v1(`select svc_attrs->>'u' as u from items where id = $1::bigint`, [r.id]) : null; ok(g?.u === u, `«${u}» se guarda`, r); }
    for (const [que, a] of [['sin unidad', {}], ['con una que no existe', { u: 'metro' }]]) { const id = await servicio(que, 900, a), r = await enviar(id, 1, { total: 900, dep: 900, u: null }); ok((await cuesta(id, 1)) === null && (await cuesta(id, 500)) === null && !r.ok && TX.precioL({ k: 'area', cents: 900, a }, true) === '$9', `un servicio ${que} no se reserva como pie²`, r); }

    console.log('4 · Se reserva la unidad que se vio');
    const id4 = await servicio('Cambia', 900, { u: 'pie2' }); await q(`update items set svc_attrs = '{"u":"yarda"}' where id = $1::bigint`, [id4]);
    const ant4 = retenido.length, r4 = await enviar(id4, 10, { total: 9000, dep: 5000, u: 'pie2' });
    ok(!r4.ok && r4.precio === true && retenido.length === ant4, 'vio 10 pie² y ahora son 10 yardas con el mismo total: no se reserva ni se retiene nada', r4);
    ok((await enviar(id4, 10, { total: 9000, dep: 5000, u: 'yarda' })).ok, 'con la unidad de ahora, sí');

    console.log('5 · Una cita de antes no cambia');
    const id5 = await servicio('Zócalos', 900, { u: 'pie2' }), v5 = await enviar(id5, 500, { total: 450000, dep: 5000 }), a5 = v5.ok ? await cita(v5.numero) : null;
    ok(!!a5, 'una pantalla de antes, que no manda la unidad, sigue reservando', v5);
    const e5 = await AO.oficioGuardar(b, id5, forma({ u: 'pie' }, { name: 'Zócalos', cents: 1500 })), d5 = await cita(v5.numero);
    ok(e5.ok && J(d5) === J(a5) && TX.cantidadTexto(TX.cantidadMedidaDe(d5.det), true) === '500 pie²' && d5.total === 450000, 'el negocio pasa a pie lineal: la cita sigue siendo de 500 pie² y $4,500', e5);
    ok(TX.cantidadTexto(TX.cantidadMedidaDe({ n: 12, u: 'salida' }), true) === '12 salidas de aire', 'una por salida se lee igual que antes');

    console.log('6 · Los sugeridos por medida');
    const T = (await q(`select t.id::text, t.key, t.subcategory_id as sub, t.name->>'es' as nom, t.attrs->>'u' as u, p.kinds from service_templates t join subcategory_profiles p on p.subcategory_id = t.subcategory_id where t.subcategory_id like 'NEG-HOGAR-%' and t.svc_kind = 'area' order by t.id`)).rows;
    ok(T.length === 28 && T.every((t) => H.unidades.includes(t.u) && t.kinds.includes('area')), 'las 28 plantillas dicen su unidad y su especialidad admite «por medida»', T.filter((t) => !H.unidades.includes(t.u) || !t.kinds.includes('area')));
    const de = (k) => T.filter((t) => t.key === k).map((t) => t.u); ok(J([de('zocalos_y_molduras_por_pie_lineal'), de('luces_empotradas_recessed'), de('cableado_de_red_por_salida')]) === '[["pie","pie"],["punto","punto"],["punto"]]', 'zócalos por pie lineal; luces empotradas y salidas de red por punto');
    const admiten = (await q(`select subcategory_id as s from subcategory_profiles where subcategory_id = any($1::text[]) and 'area' = any(kinds)`, [['NEG-HOGAR-09', 'NEG-HOGAR-23', 'NEG-HOGAR-24', 'NEG-HOGAR-31', 'NEG-HOGAR-34']])).rowCount; ok(admiten === 5, 'carpintería, techos, canaletas, cercas y jardinería admiten «por medida»', admiten);
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    const mias = (await AC.plantillasCat('NEG-HOGAR', SUBS, { query: q })).filter((t) => t.k === 'area'), pf = await CS.perfilesDe(SUBS, { query: q });
    ok(mias.length === T.filter((t) => SUBS.includes(t.sub)).length && mias.every((t) => AC.motorSvc('NEG-HOGAR', pf.get(t.sub), 'casa', t.k, t.a)?.a.u === t.a.u), 'el alta las crea todas, con su unidad', mias.map((t) => t.name.es));
    const nac = await AC.altaCatalogo({ query: q }, { cat: 'NEG-HOGAR', negocio: b, ciudad: 'hzl', actor: DU, op: 'casa', tpls: mias.map((t) => t.id), cust: [] });
    const filas = (await q(`select i.id::text, i.template_id::text as tpl, i.subcategory_id as sub, i.svc_attrs as a, i.sell, i.price_cents as c, i.name->>'es' as nom from items i where i.business_id = $1 and i.template_id is not null`, [b])).rows;
    const una = AC.pedidasDe(mias, SUBS, mias.map((t) => t.id)); // el mismo servicio de dos especialidades se crea una vez (BEL-22): cuáles, lo dice la regla de la app
    ok(una.length >= mias.length - 1 && nac === una.length && filas.length === una.length && una.every((id) => filas.some((f) => f.tpl === id)) && filas.every((f) => f.a.u === mias.find((t) => t.id === f.tpl).a.u && !f.sell && f.c === 0), `nacen ${nac}, a $0, sin vender y con la unidad de su plantilla`, filas.map((f) => f.a));
    const mal6 = []; for (const f of filas) { const r = await AO.oficioGuardar(b, f.id, forma(f.a, { name: f.nom, cents: 2000, sub: f.sub, tpl: f.tpl, subcategory_id: f.sub, template_id: f.tpl })); if (!r.ok) mal6.push([f.nom, r]); }
    ok(!mal6.length, 'y cada una se guarda con precio desde el panel', mal6);
    for (const [sub, u] of [['NEG-HOGAR-23', 'cuadro'], ['NEG-HOGAR-34', 'yarda'], ['NEG-HOGAR-24', 'pie'], ['NEG-HOGAR-31', 'pie']]) { const r = await AO.oficioGuardar(b, 'new', forma({ u }, { subcategory_id: sub })); ok(r.ok, `${sub}: un servicio propio por ${u} se guarda`, r); }

    console.log('7 · Lo que ya existía (0753)');
    const luz = T.find((t) => t.key === 'luces_empotradas_recessed' && t.sub === 'NEG-HOGAR-05'), zoc = T.find((t) => t.key === 'zocalos_y_molduras_por_pie_lineal' && t.sub === 'NEG-HOGAR-09');
    const c7 = async (cents, a, x) => servicio('De antes', cents, a, x), L7 = {
      borrador: await c7(0, { days: [1, 2] }, { sub: luz.sub, tpl: luz.id, sell: false }), viejo: await c7(900, { min: 5000 }), otra: await c7(900, { u: 'pie2' }, { sub: luz.sub, tpl: luz.id }), propio: await c7(0, {}, { sell: false }), sal: await c7(900, { u: 'salida' }),
      zoc: (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id) values ($1, 'svc', '{"es":"Zocalos","en":"Baseboards"}', 0, 'fijo', 60, '{"w":"espera"}', false, 'live', $2, $3::bigint) returning id::text`, [b, zoc.sub, zoc.id])).id };
    const SQL = fs.readFileSync(path.join(ENT.RAIZ, 'packages/db/migrations/0753_plantillas_con_su_unidad.sql'), 'utf8').replace(/^(begin|commit);$/gm, '');
    const lee = async () => { const o = {}; for (const [k, i] of Object.entries(L7)) o[k] = (await v1(`select svc_kind || ':' || coalesce(svc_attrs->>'u', '-') || ':' || price_cents as x from items where id = $1::bigint`, [i])).x; return o; };
    const huella = async () => (await v1(`select md5((select string_agg(i.id || i.svc_attrs::text, '|' order by i.id) from items i where i.svc_kind = 'area') || (select string_agg(t.id || t.svc_kind || t.attrs::text, '|' order by t.id) from service_templates t)) as h`)).h;
    await q(SQL); const d7 = await lee(), h7 = await huella();
    ok(d7.borrador === 'area:punto:0' && d7.zoc === 'fijo:-:0', 'el borrador sin unidad toma la de su plantilla; el de zócalos a precio cerrado se queda igual', d7);
    ok(d7.viejo === 'area:pie2:900' && d7.otra === 'area:pie2:900' && d7.sal === 'area:salida:900', 'lo que ya tenía precio no cambia: sin unidad era pie² y queda escrito', d7);
    ok(d7.propio === 'area:-:0', 'un borrador propio sin unidad sigue sin ella: el editor la pide', d7);
    await q(SQL); ok((await huella()) === h7, 'aplicada otra vez, no cambia nada');
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); } finally { await cola; await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); }
  console.log(`\nhogar-unidades: ${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`); process.exit(fallas ? 1 : 0);
})();
