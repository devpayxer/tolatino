// Hogar H-2, pieza 4 (docs/diseno/plan/hogar-2.md) · Opciones con precio y secciones, por las funciones REALES del servidor (lib/visitas.ts, lib/onb/alta-catalogo.ts, lib/citas.ts y
// la acción del panel):
//   1. Lo que el servidor guarda y lo que rechaza (tres grupos, 2 a 5 opciones, cada una con su precio dicho; «6,75» es $6.75).  2. Ninguna combinación en $0 o menos; «Gratis» no cobra.
//   3. La cuenta: medida + opción + mínimo, por hora, extras una vez.  4. Lo que el cliente vio: precio y nombres.  5. Una cita vieja no cambia; «Reservar otra vez»; la garantía.
//   6. Las sugeridas sin precio no se publican; cambiar la plantilla no cambia lo publicado; la sección de la plantilla ordena la lista.  7. Auto y Belleza, como siempre.
//   8. Lo que dicen la ficha y el editor.
// Todo en UNA transacción que se deshace: no deja nada. Uso: node pruebas/e2e/hogar-opciones.cjs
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
    const OS = L('opciones-svc'), TX = L('oficios-texto'), V = L('visitas', { 'apps/web/lib/pagos/pasarela.ts': PAS }), AC = L('onb/alta-catalogo'), CS = L('catalogo-sub'), CI = L('citas');

    // Una persona con su casa y un negocio de Hogar con depósito de $50, lejos de la semilla.
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const yo = await persona('Clara'), DU = await persona('Dora');
    const dir = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [yo, LNG, LAT])).id;
    await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [yo, dir]);
    await q(`insert into payment_methods (user_id, stripe_pm_id, brand, last4, exp, is_default, simulated) values ($1, $2, 'visa', '4242', '12/30', true, true)`, [yo, PM]);
    const b = `hop-${RUN}`, SUBS = ['NEG-HOGAR-01', 'NEG-HOGAR-02', 'NEG-HOGAR-04'];
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', 'NEG-HOGAR', $2, 'active', '{svc,citas}', $3::text[], '+15705550999', 20, st_setsrid(st_point($4::float8, $5::float8), 4326)::geography)`, [b, `Opciones ${RUN}`, SUBS, LNG, LAT + MI]);
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
    await q(`insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, simulated) values ($1, 'acct_sim_' || $1, 'enabled', true, true, true)`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    for (let d = 0; d < 7; d++) await q(`insert into business_hours (business_id, module, weekday, open, ranges) values ($1, '', $2, true, '[["06:00","22:00"]]') on conflict (business_id, module, weekday) do update set open = true, ranges = excluded.ranges`, [b, d]);
    await q(`insert into booking_policies (business_id, auto_approve, deposit_cents, deposit_big_over_cents, deposit_big_cents, deposit_kinds, deposit_min_price_cents) values ($1, true, 5000, null, null, '{}', null) on conflict (business_id) do update set auto_approve = true, deposit_cents = 5000`, [b]);
    const servicio = async (nom, k, cents, a, opts = [], { sub = null, tpl = null, sell = true, neg = b } = {}) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, sell, status, subcategory_id, template_id) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, $6::jsonb, $7, 'live', $8, $9::bigint) returning id::text`, [neg, J({ es: nom, en: nom }), cents, k, J(a), J(opts), sell, sub, tpl])).id;
    const gr = (t, ...o) => ({ t: { es: t, en: `${t} EN` }, o: o.map(([n, p, m = 0]) => ({ n: { es: n, en: `${n} EN` }, p, m })) }); // como se guarda
    const fg = (t, ...o) => ({ t, tEn: `${t} EN`, o: o.map(([n, p, m = 0]) => ({ n, nEn: `${n} EN`, p, m })) }); // como llega del editor
    const pedir = (id, x, opts, adds) => ({ svc: id, opts, adds, z: null, w: null, n: x });
    const cuesta = async (id, x, opts = {}, adds = []) => (await V.horasVisita(b, pedir(id, x, opts, adds), 1, null))?.cents ?? null;
    const enviar = async (id, x, opts, visto, mas = {}) => { let r; for (let i = 1; i < 8; i++) for (let m = 480; m < 1200; m += 120) { r = await V.enviarVisita(yo, b, { ...pedir(id, x, opts, mas.adds ?? []), visto, i, m, acceso: 'casa', pm: PM, clave: randomUUID(), ...mas }, 'pruebas'); if (r.ok || !r.hora) return r; } return r; };
    const cita = (num) => v1(`select id::text, total_cents as total, deposit_cents as dep, details as det from operations where number = $1`, [num]);
    const deItem = (id) => v1(`select svc_opts as o, price_cents as c, sell, svc_kind as k, section_id::text as sec from items where id = $1::bigint`, [id]);
    const dueno = (neg) => cargarApp('apps/web/app/panel/acciones-oficios.ts', { ...base, 'next/cache': { revalidatePath() {}, revalidateTag() {} }, 'apps/web/lib/panel.ts': { accesoPanel: async () => ({ negocio: { id: neg, city_id: 'hzl' }, yo: { id: DU }, partes: ['all'] }) }, 'apps/web/lib/cuenta.ts': { mismoOrigen: async () => true, yo: async () => ({ id: DU }) }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' } });
    const AO = dueno(b), forma = (x) => ({ name: 'Con opciones', en: '', desc: '', descEn: '', sec: '', newSec: 'Trabajos', k: 'fijo', cents: 10000, dur: 60, a: {}, foto: null, visible: true, ...x });
    const guarda = (x, id = 'new', ok = null) => AO.oficioGuardar(b, id, forma(x), ok), dijo = (r) => r?.mensaje?.es ?? r?.msg?.es ?? J(r);

    console.log('1 · Lo que se guarda y lo que no');
    const bien = await guarda({ opts: [fg('Tamaño', ['Chico', '0'], ['Mediano', '6,75', 15], ['Grande', '+1250', 60]), fg('Retiro', ['Sin retiro', '-20'], ['Con retiro', '35'])] }), g1 = bien.ok ? await deItem(bien.id) : null;
    ok(J(g1?.o.map((g) => g.o.map((o) => [o.p, o.m]))) === '[[[0,0],[675,15],[125000,60]],[[-2000,0],[3500,0]]]', '«6,75» se guarda como $6.75; +$0 dicho, un número grande y uno que resta también', bien.ok ? g1.o : bien);
    ok(g1?.o[0].t.en === 'Tamaño EN' && g1.o[0].o[1].n.en === 'Mediano EN', 'con sus nombres en los dos idiomas');
    const dos = [['A', '0'], ['B', '5']], MAL = [
      ['cuatro grupos', [1, 2, 3, 4].map((z) => fg(`G${z}`, ...dos)), /Hasta 3 grupos/], ['una sola opción', [fg('T', ['A', '0'])], /de 2 a 5 opciones/], ['seis opciones', [fg('T', ...[1, 2, 3, 4, 5, 6].map((z) => [`O${z}`, '0']))], /de 2 a 5 opciones/],
      ['una sin precio', [fg('T', ['A', '0'], ['B', ''])], /Pon el precio de «B»/], ['un precio que no es texto', [fg('T', ['A', '0'], ['B', 5])], /Pon el precio/], ['«1.250», que se lee de dos maneras', [fg('T', ['A', '0'], ['B', '1.250'])], /«B»: /], ['letras', [fg('T', ['A', '0'], ['B', 'abc'])], /«B»: /],
      ['+$10,001: se rechaza, no se recorta', [fg('T', ['A', '0'], ['B', '10001'])], /«B»: /], ['−$2,001', [fg('T', ['A', '0'], ['B', '-2001'])], /«B»: /], ['un grupo sin nombre', [fg(' ', ...dos)], /qué elige el cliente/], ['una opción sin nombre', [fg('T', ['A', '0'], [' ', '1'])], /nombre de cada opción/],
      ['dos opciones iguales', [fg('T', ['A', '0'], ['a', '1'])], /repite/], ['dos grupos iguales', [fg('T', ...dos), fg('t', ...dos)], /dos grupos/], ['un nombre de 41 letras', [fg('T', ['A'.repeat(41), '0'], ['B', '1'])], /40 letras/], ['un tiempo de cinco horas', [fg('T', ['A', '0', 300], ['B', '1'])], /tiempo/],
      ['algo que no es una lista', 'x', /Revisa las opciones/], ['null', null, /Revisa las opciones/], ['grupos que no son grupos', [null, 7], /qué elige/], ['opciones que no son una lista', [{ t: 'T', tEn: '', o: { length: 3 } }], /de 2 a 5/]];
    const antes1 = (await v1(`select count(*)::int as n from items where business_id = $1`, [b])).n;
    for (const [que, opts, re] of MAL) { const r = await guarda({ opts }); ok(!r.ok && re.test(dijo(r)), `${que}: no se guarda (${dijo(r).slice(0, 70)})`, r); }
    ok((await v1(`select count(*)::int as n from items where business_id = $1`, [b])).n === antes1, 'y nada de eso quedó escrito');
    for (const [k, a] of [['emer', { sur: 0 }], ['plan', { fr: 'mes' }]]) { const r = await guarda({ k, a, opts: [fg('T', ...dos)] }); ok(!r.ok && /no lleva opciones/.test(dijo(r)), `«${k}» no lleva opciones`, r); }
    const pr = { k: 'pres', cents: 5000, a: { rng: [30000, 90000] } }, pr1 = await guarda({ ...pr, opts: [fg('Pisos', ['1 piso', '0'], ['2 pisos', '500'])] }); ok(!pr1.ok && /presupuesto.*no cambian el precio/i.test(dijo(pr1)), 'en un presupuesto una opción no suma: el precio va en la respuesta', pr1);
    const pr2 = await guarda({ ...pr, opts: [fg('Pisos', ['1 piso', '0'], ['2 pisos', '0'])] }); ok(pr2.ok && (await cuesta(pr2.id, undefined, { 0: 1 })) === 5000, 'con opciones que solo describen el trabajo, sí: la visita cuesta lo mismo', pr2);
    const pr3 = await guarda({ opts: [fg('Pisos', ['1 piso', '0'], ['2 pisos', '500'])] }), pr4 = await guarda(pr, pr3.id); ok(pr3.ok && !pr4.ok && /no cambian el precio/.test(dijo(pr4)) && (await deItem(pr3.id)).k === 'fijo', 'ni al pasar a presupuesto un servicio que ya las tenía con precio', pr4);

    console.log('2 · Nunca $0 o menos, y «Gratis» no cobra');
    const r2 = await guarda({ cents: 5000, opts: [fg('Uno', ['A', '-30'], ['B', '0']), fg('Dos', ['C', '-20'], ['D', '0'])] }); ok(!r2.ok && /«A» y «C».*\$0 o menos/.test(dijo(r2)), 'dos que restan justo el precio: no se guarda y las nombra', r2);
    const id2 = (await guarda({ cents: 5001, opts: [fg('Uno', ['A', '-30'], ['B', '0']), fg('Dos', ['C', '-20'], ['D', '0'])] })).id; ok(!!id2 && (await cuesta(id2, undefined, { 0: 0, 1: 0 })) === 1, 'con un centavo más, sí');
    const b2 = await guarda({ cents: 4000 }, id2); ok(!b2.ok && /\$0 o menos/.test(dijo(b2)) && (await deItem(id2)).c === 5001, 'bajar el precio después, sin tocar las opciones: tampoco', b2);
    const gt = await guarda({ k: 'visita', cents: 0, gratis: true, opts: [fg('T', ['A', '0'], ['B', '5'])] }); ok(!gt.ok && /gratis/i.test(dijo(gt)), '«Gratis» con una opción que cobra: no se guarda', gt);
    const gs = await guarda({ k: 'visita', cents: 0, gratis: true, opts: [fg('T', ['A', '0'], ['B', '0'])] }); ok(gs.ok && (await deItem(gs.id)).o.length === 1, '«Gratis» con opciones a $0: sí', gs);
    const id2b = (await guarda({ cents: 20000, opts: [fg('T', ['A', '0'], ['B', '50'])] })).id, diez = { cents: 20000, opts: [fg('T', ['A', '0'], ['B', '500'])] };
    const cf = await guarda(diez, id2b); ok(!cf.ok && cf.confirma?.length === 1 && cf.confirma[0].antes === 5000 && cf.confirma[0].ahora === 50000 && (await deItem(id2b)).o[0].o[1].p === 5000, 'una opción que pasa de $50 a $500 pide confirmar con el antes y el después', cf);
    ok((await guarda(diez, id2b, cf.confirma)).ok && (await deItem(id2b)).o[0].o[1].p === 50000, 'confirmada, se guarda');
    const mil = { cents: 200000, opts: [fg('T', ['A', '0'], ['B', '50'])] }, cf2 = await guarda(mil, id2b); ok(!cf2.ok && cf2.confirma?.length === 2 && (await deItem(id2b)).c === 20000, 'el precio y una opción a la vez: una sola pregunta con los dos', cf2);
    ok((await guarda(mil, id2b, cf2.confirma)).ok && J([(await deItem(id2b)).c, (await deItem(id2b)).o[0].o[1].p]) === '[200000,5000]', 'y con un solo «sí» se guardan los dos');

    console.log('3 · La cuenta: medida + opción + mínimo');
    const PISO = [gr('Material', ['Laminado', 0], ['Roble', 150], ['Sin subsuelo', -50])], piso = await servicio('Piso', 'area', 300, { u: 'pie2', min: 15000, x: [{ n: { es: 'Mover muebles', en: 'Move furniture' }, p: 4000, m: 30 }] }, PISO);
    for (const [x, o, total] of [[200, 1, 90000], [200, 0, 60000], [200, 2, 50000], [10, 1, 15000], [33, 1, 15000], [34, 1, 15300], [null, 1, 15000]]) ok((await cuesta(piso, x, { 0: o })) === total, `${x ?? 'sin saber la medida'}${x ? ' pie²' : ''} con «${PISO[0].o[o].n.es}»: $${total / 100}`, await cuesta(piso, x, { 0: o }));
    ok((await cuesta(piso, 200, { 0: 1 }, [0])) === 94000, 'el extra se cobra una vez: $900 + $40');
    ok((await cuesta(piso, 200, {})) === null && (await cuesta(piso, 200, { 0: 3 })) === null, 'sin elegir, o con una que no existe, no hay precio');
    const hora = await servicio('Por hora', 'hora', 8000, { mh: 2 }, [gr('Ayudante', ['No', 0], ['Sí', 3000])]); ok((await cuesta(hora, 3, { 0: 1 })) === 33000, 'por hora: 3 × ($80 + $30) = $330', await cuesta(hora, 3, { 0: 1 }));
    const nomb = (G, o, adds = []) => OS.nombresElegidos(G.map((g, i) => ({ g: g.t, o: g.o[o[i]].n })), adds), RO = nomb(PISO, { 0: 1 });
    const ant3 = retenido.length, e3 = await enviar(piso, 200, { 0: 1 }, { total: 90000, dep: 5000, u: 'pie2', o: RO }), c3 = e3.ok ? await cita(e3.numero) : null, l3 = c3 ? (await q(`select qty, line_total_cents as tot, options as o from operation_lines where operation_id = $1::bigint`, [c3.id])).rows : [];
    ok(c3?.total === 90000 && c3.dep === 5000 && retenido.length === ant3 + 1 && c3.det.opts[0].o.es === 'Roble' && l3.length === 1 && l3[0].tot === 90000 && l3[0].o[0].cents === 150, 'se reserva con $900, $50 de depósito y la opción escrita', e3.ok ? [c3, l3] : e3);
    const m3 = await enviar(piso, 10, { 0: 1 }, { total: 15000, dep: 5000, u: 'pie2', o: RO }), cm3 = m3.ok ? await cita(m3.numero) : null; ok(cm3?.total === 15000 && cm3.det.min === true, 'con el mínimo: $150, y la cita lo dice', m3);
    const x3 = await enviar(piso, 200, { 0: 1 }, { total: 94000, dep: 5000, u: 'pie2', o: [...RO, '+|Mover muebles|Move furniture'] }, { adds: [0] }); ok(x3.ok && (await cita(x3.numero)).total === 94000, 'con el extra', x3);

    console.log('4 · Se reserva lo que se vio');
    const pon = (id, G, c) => q(`update items set svc_opts = $2::jsonb, price_cents = coalesce($3::int, price_cents) where id = $1::bigint`, [id, J(G), c ?? null]);
    const COL = [gr('Color', ['Blanco', 1000], ['Negro', 1000], ['Gris', 2000])], id4 = await servicio('Grifo', 'fijo', 10000, {}, COL), vio = { total: 11000, dep: 5000, u: null, o: nomb(COL, { 0: 0 }) };
    const niega = async (que, G, visto, re) => { await pon(id4, G); const n0 = retenido.length, r = await enviar(id4, undefined, { 0: 0 }, visto); ok(!r.ok && r.precio === true && re.test(r.msg.es) && r.msg.en && retenido.length === n0, `${que}: no se reserva, lo dice y no retiene nada`, r); };
    await niega('la opción sube de $10 a $15', [gr('Color', ['Blanco', 1500], ['Negro', 1000])], vio, /ahora es \$115/);
    await niega('las reordenan y cuestan lo mismo', [gr('Color', ['Negro', 1000], ['Blanco', 1000])], vio, /Lo que elegiste/);
    await niega('la reemplazan por otra con el mismo precio', [gr('Color', ['Rojo', 1000], ['Negro', 1000])], vio, /Lo que elegiste/);
    await niega('cambian el grupo', [gr('Acabado', ['Blanco', 1000], ['Negro', 1000])], vio, /Lo que elegiste/);
    await niega('una pantalla vieja, que no manda los nombres', COL, { total: 11000, dep: 5000 }, /Lo que elegiste/); await niega('nombres raros', COL, { ...vio, o: 'Blanco' }, /Lo que elegiste/); await niega('nada', COL, undefined, /Lo que elegiste/);
    const bien4 = await enviar(id4, undefined, { 0: 0 }, vio); ok(bien4.ok, 'con lo de ahora, sí', bien4);
    const sin4 = await servicio('Sin opciones', 'fijo', 10000, {}); ok((await enviar(sin4, undefined, {}, { total: 10000, dep: 5000 })).ok, 'sin opciones, una pantalla de antes sigue reservando');

    console.log('5 · Una cita vieja');
    const a5 = await cita(bien4.numero), e5 = await guarda({ name: 'Grifo', cents: 12000, opts: [fg('Color', ['Negro', '20'], ['Blanco', '30'])] }, id4), d5 = await cita(bien4.numero);
    ok(e5.ok && J(a5) === J(d5) && d5.det.opts[0].o.es === 'Blanco' && d5.total === 11000, 'el negocio cambia opciones y precios: la cita conserva los suyos', e5);
    const otra = async () => (await CI.citaVista(yo, bien4.numero))?.optIdx; ok((await otra()) === '', '«Reservar otra vez» no trae «Negro» en el lugar de «Blanco»: se elige de nuevo', await otra());
    await pon(id4, COL); ok((await otra()) === '0-0', 'si se llama igual, sí la trae', await otra());
    await pon(id4, [...COL, gr('Marca', ['Moen', 0], ['Delta', 0])]); ok((await otra()) === '', 'y si el servicio pregunta algo más, se elige de nuevo');
    await q(`update operations set status = 'done' where number = $1`, [bien4.numero]);
    const w = (await v1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, decision) values ('H-' || nextval('help_request_number_seq'), $1::bigint, $2, 'hzl', $3::uuid, 'otro', 'reponer', 'Prueba de garantía', 'answered', 'ok') returning number`, [a5.id, b, yo])).number;
    const eW = await enviar(id4, undefined, { 0: 0 }, { total: 0, dep: 0 }, { warr: w }), cW = eW.ok ? await cita(eW.numero) : null; ok(cW?.total === 0 && cW.dep === 0, 'la visita de garantía entra aunque el servicio ahora tenga otras opciones, a $0', eW);

    console.log('6 · Las sugeridas y las secciones');
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    const TP = await AC.plantillasCat('NEG-HOGAR', SUBS, { query: q }), conO = (await CS.plantillasDe(SUBS)).filter((t) => t.opts?.length); ok(conO.length > 3, `${conO.length} sugeridos traen opciones`);
    const nac = await AC.altaCatalogo({ query: q }, { cat: 'NEG-HOGAR', negocio: b, ciudad: 'hzl', actor: DU, op: 'casa', tpls: TP.map((t) => t.id), cust: [] });
    const filas = (await q(`select i.id::text, i.template_id::text as tpl, i.subcategory_id as sub, i.svc_opts as o, i.svc_kind as k, i.svc_attrs as a, i.sell, i.price_cents as c, i.duration_min as dur, i.name->>'es' as nom, s.name as sec, s.sort, i.section_id::text as secid from items i left join item_sections s on s.id = i.section_id where i.business_id = $1 and i.template_id is not null order by i.id`, [b])).rows;
    ok(nac > 5 && filas.length === nac && filas.every((f) => J(f.o) === '[]' && !f.sell && f.c === 0), `nacen ${nac}, sin opciones, sin precio y sin salir`);
    const secs = [...new Map(filas.map((f) => [f.secid, f.sec])).values()].map((s) => s.es); ok(new Set(secs).size === secs.length && filas.every((f) => { const s = TP.find((t) => t.id === f.tpl).sec; return s && f.sec.es === s.es.slice(0, 30) && f.sec.en === s.en.slice(0, 30); }), `cada uno en la sección de su plantilla, una por nombre: ${secs.join(' · ')}`, filas.map((f) => [f.nom, f.sec]).slice(0, 5));
    const f6 = filas.find((f) => f.k === 'fijo' && conO.some((t) => t.id === f.tpl)), t6 = conO.find((t) => t.id === f6.tpl), con6 = (x) => guarda({ name: f6.nom, k: 'fijo', cents: 9000, dur: 60, a: f6.a, sec: f6.secid, newSec: '', subcategory_id: f6.sub, template_id: f6.tpl, ...x }, f6.id);
    ok((await con6({})).ok && J((await deItem(f6.id)).o) === '[]', `«${f6.nom}» se guarda con precio sin tocar sus sugeridas: queda sin opciones`);
    ok((await enviar(f6.id, undefined, {}, { total: 9000, dep: 5000 })).ok, 'y se reserva sin elegir nada');
    const s6 = t6.opts.map((g) => ({ t: g.t.es, tEn: g.t.en, o: g.o.map((o) => ({ n: o.n.es, nEn: o.n.en, p: '', m: o.m })) })), m6 = await con6({ opts: s6 }); ok(!m6.ok && /Pon el precio/.test(dijo(m6)), 'las sugeridas sin precio no se guardan', m6);
    ok((await con6({ opts: s6.map((g) => ({ ...g, o: g.o.map((o, i) => ({ ...o, p: i ? `+${i * 10}` : '0' })) })) })).ok && (await deItem(f6.id)).o.length === s6.length, 'con su precio dicho, sí');
    const d6 = J((await deItem(f6.id)).o); await q(`update service_templates set opts = '[{"t":{"es":"Otra","en":"Other"},"o":[{"n":{"es":"X","en":"X"},"p":0,"m":0},{"n":{"es":"Y","en":"Y"},"p":0,"m":0}]}]'::jsonb where id = $1::bigint`, [f6.tpl]);
    ok(J((await deItem(f6.id)).o) === d6 && (await cuesta(f6.id, undefined, Object.fromEntries(s6.map((_, i) => [i, 0])))) === 9000, 'cambiar la plantilla no cambia lo publicado');
    const P6 = (await CS.plantillasDe(SUBS)).find((t) => t.id === f6.tpl); ok(P6?.opts?.[0].t.es === 'Otra' && !!P6.sec?.es, 'y el editor ofrece las de ahora, con su sección');
    const n6 = await guarda({ name: 'Suelto', subcategory_id: f6.sub, template_id: f6.tpl, newSec: TP.find((t) => t.id === f6.tpl).sec.es.slice(0, 30) }), z6 = n6.ok ? await v1(`select s.name from items i join item_sections s on s.id = i.section_id where i.id = $1::bigint`, [n6.id]) : null; ok(z6?.name.en === TP.find((t) => t.id === f6.tpl).sec.en.slice(0, 30), 'una sección nueva que sale de la plantilla trae su inglés', n6);

    console.log('7 · Auto y Belleza, como siempre');
    const ta = `hot-${RUN}`; await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone) values ($1, 'hzl', 'NEG-AUTO', $2, 'active', '{svc,citas}', '{}', '+15705550998')`, [ta, `Taller ${RUN}`]);
    const OA = [gr('Tipo de aceite', ['Convencional', 0], ['Sintético', 2500])], aceite = await servicio('Cambio de aceite', 'fijo', 4500, { w: 'espera' }, OA, { neg: ta }), TA = dueno(ta), ed = (x) => TA.oficioGuardar(ta, aceite, forma({ name: 'Cambio de aceite', cents: 5000, a: { w: 'espera' }, ...x }));
    const a7 = J((await deItem(aceite)).o), r7 = await ed({}); ok(r7.ok && a7.includes('Convencional') && J((await deItem(aceite)).o) === a7 && (await deItem(aceite)).c === 5000, 'editar el precio de un servicio de Auto no borra sus opciones', r7);
    const e7 = await ed({ opts: [fg('Tipo de aceite', ['Convencional', '0'], ['Sintético', '30'])] }); ok(e7.ok && (await deItem(aceite)).o[0].o[1].p === 3000, 'y ahora las cambia él mismo', e7);
    const B7 = OS.opcionesDeBelleza([fg('Largo del pelo que pasa de treinta letras', ['Corto', 0], ['Largo', 500, 500], ['', 5]), fg('Uno', ['A', 0]), fg('', ['A', 0], ['B', 0]), fg('G4', ['A', 0], ['B', -999])]);
    ok(B7.length === 1 && B7[0].t.es.length === 30 && J(B7[0].o.map((o) => [o.p, o.m])) === '[[0,0],[50000,240]]', 'en Belleza se salta lo vacío, igual que antes', B7);
    ok(Number.isNaN(OS.precioBelleza('900')) && Number.isNaN(OS.precioBelleza('mil')) && OS.precioBelleza('1,5') === 150 && OS.precioBelleza('') === 0 && OS.precioBelleza('-20.50') === -2050, 'y un precio fuera de su tope o mal escrito no se recorta: servicioGuardar lo rechaza («1,5» son $1.50, como en toda la app)', [OS.precioBelleza('900'), OS.precioBelleza('1,5')]);

    console.log('8 · Lo que se lee');
    const A = { k: 'area', a: { u: 'pie2', min: 15000 } }, HO = { k: 'hora', a: { mh: 2 } }, FI = { k: 'fijo', a: {} };
    ok(J([OS.precioOpcionL(A, 150, true), OS.precioOpcionL(A, -50, false), OS.precioOpcionL(HO, 3000, true), OS.precioOpcionL(FI, 3500, true), OS.precioOpcionL(FI, 0, true)]) === J(['+$1.50/pie²', '−$0.50/sq ft', '+$30/h', '+$35', '']), 'la opción dice «/pie²» o «/h» cuando se multiplica', [OS.precioOpcionL(A, 150, true), OS.precioOpcionL(HO, 3000, true)]);
    ok(J([OS.porUnidadL(A, true), OS.porUnidadL(A, false), OS.porUnidadL(HO, true), OS.porUnidadL(HO, false), OS.porUnidadL(FI, true), OS.porUnidadL({ k: 'goma', a: {} }, true)]) === J(['por pie²', 'per sq ft', 'por hora', 'per hour', '', 'por goma']), 'y el editor, «por pie²», «por hora» o «por goma»');
    const ej = (s, p, es) => OS.ejemploOpcion(s, [{ o: [{ n: 'Roble', p }] }], es);
    ok(ej({ ...A, cents: 300 }, 150, true) === 'Por ejemplo, 200 pie² con «Roble»: 200 × ($3 + $1.50) = $900.' && ej({ ...A, cents: 300 }, 150, false) === 'For example, 200 sq ft with “Roble”: 200 × ($3 + $1.50) = $900.', 'el total de ejemplo', [ej({ ...A, cents: 300 }, 150, true), ej({ ...A, cents: 300 }, 150, false)]);
    ok(/Se cobra tu mínimo: \$150\./.test(ej({ ...A, cents: 50 }, 5, true)) && ej({ ...FI, cents: 300 }, 150, true) === null && ej({ ...A, cents: 0 }, 150, true) === null, 'dice el mínimo cuando manda; sin medida o sin precio, no hay ejemplo', ej({ ...A, cents: 50 }, 5, true));
    const LI = (o, x = {}) => OS.precioLista({ ...FI, cents: 10000, opts: [gr('T', ...o)], ...x }, true);
    ok(LI([['A', 2000], ['B', 4000]]) === 'Desde $120' && LI([['A', 0], ['B', -2500]]) === 'Desde $75' && LI([['A', 0], ['B', 0]]) === '$100' && LI([['A', 150], ['B', 0]], { ...A, cents: 300 }) === 'Desde $3/pie²' && LI([['A', 500], ['B', 900]], { k: 'desde' }) === 'Desde $105' && LI([['A', 500], ['B', 900]], { k: 'lav', a: { sz: [2000, 3000, 4000] } }) === 'Desde $25', 'la lista dice «Desde» con la combinación más barata, una sola vez', [LI([['A', 2000], ['B', 4000]]), LI([['A', 0], ['B', -2500]]), LI([['A', 0], ['B', 0]]), LI([['A', 150], ['B', 0]], { ...A, cents: 300 }), LI([['A', 500], ['B', 900]], { k: 'desde' }), LI([['A', 500], ['B', 900]], { k: 'lav', a: { sz: [2000, 3000, 4000] } })]);
  } catch (e) { fallas++; console.log(`  ✗ ${e.stack || e.message}`); } finally { await cola; await C.query('rollback').catch(() => {}); await C.end().catch(() => {}); }
  console.log(`\nhogar-opciones: ${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`); process.exit(fallas ? 1 : 0);
})();
