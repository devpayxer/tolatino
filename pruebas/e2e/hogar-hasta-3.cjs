// 23 dic (Hogar H-2, piezas 1 y 2 de docs/diseno/plan/hogar-2.md) · «Hasta 3» y pre-estimado de Hogar, por las funciones REALES del servidor (lib/solicitudes.ts):
//   A · La lista: por la subcategoría del servicio pedido, la zona y la cercanía; quién no entra (gratis, cerrado un tiempo, se fue, sin ese trabajo) y quién sale marcado.
//   B · El envío: el servidor niega el cuarto, el repetido, el de fuera de la lista y el que no llega; guarda origen, subcategoría y respuestas; la foto según el perfil.
//   C · Una abierta por tipo de trabajo, los topes de la persona y del negocio, dueños, casa sin ubicar, interruptor. Auto cuenta aparte.
//   D · Lo que ve cada negocio antes de que lo elijan (sin dirección, teléfono ni nota de acceso) y quien no fue elegido.
//   E · Vencer: un aviso, una vez, solo Hogar. «Mandar otra vez»: pasa por todo lo de pedir, anota la vuelta y cuenta en el día; una vieja sin servicio de origen también.
//   E2 · Un «no lo hacemos» no cuenta como abierta; uno que dice que no y otros que no contestan: vence, avisa y se puede mandar otra vez.
//   F · Mudanza: sin licencia declarada no recibe (tampoco con un servicio sin clasificar); con ella o renovándola sí. Otra categoría sigue sin recibir solicitudes. G · El despacho de urgencias no llama a quien hoy no atiende.
//   Todo eso en UNA transacción que se deshace. H · Dos toques a la vez, con conexiones de verdad: queda una sola solicitud (lo confirmado se cierra al final).
// Uso: node pruebas/e2e/hogar-hasta-3.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomUUID, randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client, Pool } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const RUN = randomBytes(4).toString('hex'), J = JSON.stringify, id = randomUUID;
// Un punto lejos de la semilla: aquí solo están los negocios de esta prueba. Una milla de latitud son ~0.01449 grados.
const LAT = 41.9, LNG = -76.9, MI = 0.01449, BANO = 'NEG-HOGAR-21', TECHO = 'NEG-HOGAR-23', MUD = 'NEG-HOGAR-47';
const NOTA = 'Cambiar la bañera por una ducha con piso nuevo.';

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  // Una conexión, una consulta a la vez, cada una con su punto de guardado; begin, commit y rollback del servidor son puntos de guardado (como hogar-promesas).
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisados = [], avisos = { __esModule: true, avisar: async (u, tpl, v) => { avisados.push({ u, tpl, v }); return true; }, avisarNegocio: async (b, tpl, v) => { avisados.push({ b, tpl, v }); return true; } };
  const tel = require('../lib/telefono-libre.cjs').telNuevo;
  // Lo que arma la prueba, sobre la conexión que le den (la que se deshace o la confirmada de H).
  const armar = (q1) => {
    const uno = async (t, p) => (await q1(t, p)).rows[0];
    const persona = async (nom) => (await uno(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Prueba', 'hzl', now(), true) returning id::text`, [await tel(uno), nom])).id;
    const casa = async (u, { tenure = 'dueno', geo = true, zip = '18201', acceso = null } = {}) => {
      const a = (await uno(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '100 W Broad St', $2, 'hzl', case when $5::boolean then st_setsrid(st_point($3::float8, $4::float8), 4326)::geography end, case when $5::boolean then 'numero' end) returning id`, [u, zip, LNG, LAT, geo])).id;
      return (await uno(`insert into user_homes (user_id, address_id, tenure, is_default, access_note) values ($1, $2, $3, true, $4) returning id::text`, [u, a, tenure, acceso])).id;
    };
    const negocio = async (nom, { cat = 'NEG-HOGAR', subs = [BANO], mi = 1, zona = 20, pro = true, dueno, fv = null } = {}) => {
      const b = `hh3-${RUN}-${++n}`;
      await q1(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo, filter_values) values ($1, 'hzl', $2, $3, 'active', '{svc,citas}', $4::text[], '+15705550999', $5, st_setsrid(st_point($6::float8, $7::float8), 4326)::geography, coalesce($8::text[], '{}'))`,
        [b, cat, `${nom} ${RUN}`, subs, zona, LNG, LAT + mi * MI, fv]);
      if (dueno) await q1(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, dueno]);
      if (pro) await q1(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
      return b;
    };
    const servicio = async (b, nom, k, sub, { tpl = null, cents = 0 } = {}) => (await uno(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id, is_free) values ($1, 'svc', $2::jsonb, $3, $4, 60, '{}', true, 'live', $5, $6::bigint, $7) returning id::text`,
      [b, J({ es: nom, en: nom }), cents, k, sub, tpl, cents === 0])).id;
    const foto = async (u) => (await uno(`insert into media (owner_kind, owner_id, uploaded_by, url, status) values ('user', $1::text, $1::uuid, $2, 'visible') returning id::text`, [u, `https://fotos.prueba/${id()}.jpg`])).id;
    return { persona, casa, negocio, servicio, foto };
  };
  let P = null;
  try {
    await C.query('begin');
    const { persona, casa, negocio, servicio, foto } = armar(q);
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    // El caché de Configuración vive en el proceso: se olvida tras cada cambio, como hace el aviso de la base en el servidor.
    const CF = cargarApp('apps/web/lib/config.ts', { 'apps/web/lib/db.ts': D });
    const S = cargarApp('apps/web/lib/solicitudes.ts', { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos, 'apps/web/lib/config.ts': CF });
    const cfg = async (k, v) => { await poner(k, v); CF.olvidarConfig(); };
    const poner = (k, v) => q(`insert into platform_config (key, value) values ($1, to_jsonb($2::int)) on conflict (key) do update set value = excluded.value`, [k, v]).catch((e) => { throw new Error(`config ${k}: ${e.message}`); });
    const tplB = await v1(`select t.id::text, t.questions->0 as p from service_templates t where subcategory_id = $1 and svc_kind = 'pres' and status = 'on' order by t.sort, t.id limit 1`, [BANO]);
    const DU = await persona('Dora'), IDO = await persona('Irma'), yo = await persona('Clara'); await casa(yo, { acceso: 'La llave está con el vecino' });

    console.log('A · La lista sale por el trabajo pedido, la zona y la cercanía');
    const b = {}, s = {};
    for (const [k, nom, o, sub] of [['ficha', 'Baños Clara', { mi: 5 }, BANO], ['cerca', 'Baños Cerca', { mi: 1 }, BANO], ['medio', 'Baños Medio', { mi: 3 }, BANO], ['otro', 'Baños Otro', { mi: 4 }, BANO], ['lejos', 'Baños Lejos', { mi: 60 }, BANO], ['duenos', 'Baños Dueños', { mi: 2, fv: ['dueno'] }, BANO],
      ['techo', 'Techos', { subs: [TECHO] }, TECHO], ['mixto', 'Mixto', { subs: [BANO, TECHO] }, TECHO], ['gratis', 'Baños Gratis', { pro: false }, BANO], ['cerrado', 'Baños Cerrado', {}, BANO], ['ido', 'Baños Ido', { dueno: IDO }, BANO], ['hoy', 'Baños Hoy', { mi: 6 }, BANO], ['pausa', 'Baños Pausa', {}, BANO]]) {
      b[k] = await negocio(nom, { dueno: DU, ...o }); s[k] = await servicio(b[k], `Presupuesto ${nom}`, 'pres', sub, { tpl: k === 'ficha' ? tplB.id : null });
    }
    await q(`update businesses set temp_closed_until = now() + interval '5 days' where id = $1`, [b.cerrado]);
    await q(`update businesses set closed_on = (now() at time zone 'America/New_York')::date where id = $1`, [b.hoy]);
    await q(`update businesses set modules_off = '{"cot": {}}'::jsonb where id = $1`, [b.pausa]);
    await q(`update users set status = 'deleted', delete_at = now() where id = $1`, [IDO]);
    ok((await v1(`select negocio_se_fue($1) as f`, [b.ido])).f === true, 'preparación: el dueño de uno se fue de la plataforma');
    const lista = async (u = yo, neg = b.ficha, svc = s.ficha) => (await S.candidatosPq(u, neg, svc)).filter((x) => x.id.startsWith('hh3-') || x.ok);
    const L = await lista(), nom = (x) => Object.keys(b).find((k) => b[k] === x.id) ?? x.id;
    ok(J(L.map(nom)) === J(['ficha', 'cerca', 'duenos', 'medio', 'otro', 'hoy', 'lejos']), 'el de la ficha, luego del más cerca al más lejos, y al final el que no llega; ni el que solo hace techos, ni el plan gratis, ni el cerrado un tiempo, ni el que se fue, ni el que está en pausa', L.map((x) => [nom(x), x.millas, x.ok]));
    ok(L.find((x) => x.id === b.lejos).ok === false && L.find((x) => x.id === b.lejos).motivo === 'fuera', 'el que no llega sale marcado con su motivo');
    ok(L.find((x) => x.id === b.hoy).ok, 'quien solo cerró hoy sí sale: tiene su plazo para responder');
    const perdida = await persona('Perla'); await casa(perdida, { geo: false, zip: '00000' });
    const LP = await lista(perdida); ok(LP.length > 0 && LP.every((x) => !x.ok && x.motivo === 'sin_punto'), 'una casa que no se pudo ubicar no cuenta como dentro de la zona', LP.map((x) => [nom(x), x.motivo]));
    const cp = await persona('Celia'); await casa(cp, { geo: false }); const LC = await S.candidatosPq(cp, b.ficha, s.ficha);
    ok(LC.length > 0 && LC.every((x) => x.motivo !== 'sin_punto'), 'una sin punto exacto vale por el centro de su código postal');

    console.log('B · El servidor decide el envío');
    const pide = async (u, neg, o = {}, de = 'ficha') => S.pedirPq(u, { negocio: b[de], svc: s[de], negocios: neg.map((k) => b[k] ?? k), areas: ['bano'], nota: NOTA, medidas: '5 × 8 pies', fotos: [await foto(u)], clave: id(), ...o });
    const sol = (num) => v1(`select r.*, r.id::text as rid, array(select business_id from request_targets t where t.request_id = r.id order by t.sort) as b from service_requests r where number = $1`, [num]);
    const niega = async (m, re, u, neg, o, de) => { const a = (await v1(`select count(*)::int as n from service_requests`)).n, r = await pide(u, neg, o, de), z = (await v1(`select count(*)::int as n from service_requests`)).n; ok(!r.ok && re.test(r.msg.es) && !!r.msg.en && a === z, m, r); };
    await niega('un cuarto negocio, no', /^Hasta 3 negocios/, yo, ['ficha', 'cerca', 'medio', 'otro']);
    await niega('uno que solo hace techos, no', /ya no recibe presupuestos/, yo, ['ficha', 'techo']);
    await niega('uno del plan gratis, no', /ya no recibe presupuestos/, yo, ['ficha', 'gratis']);
    await niega('el cerrado un tiempo, no', /ya no recibe presupuestos/, yo, ['cerrado']);
    await niega('fuera de zona, tampoco forzando la petición', /no llega hasta tu casa/, yo, ['ficha', 'lejos']);
    await niega('una casa sin ubicar no se manda', /No pudimos ubicar tu casa/, perdida, ['ficha']);
    await niega('sin foto, si el perfil la pide', /al menos una foto/, yo, ['ficha'], { fotos: [] });
    await niega('un teléfono en la nota, no', /sin teléfonos/, yo, ['ficha'], { nota: 'Llámame al 570 555 0101 para el baño.' });
    const inq = await persona('Inés'); await casa(inq, { tenure: 'inq' });
    ok((await lista(inq)).find((x) => x.id === b.duenos).motivo === 'duenos', 'a quien renta, el que solo trabaja con dueños le sale marcado');
    await niega('y el servidor lo niega', /solo trabaja con dueños/, inq, ['ficha', 'duenos']);
    const antes = avisados.length, r1 = await pide(yo, ['ficha', 'cerca', 'cerca', 'medio'], { resp: ['Solo los acabados'] }), R1 = r1.ok ? await sol(r1.numero) : null;
    ok(r1.ok && J(R1.b) === J([b.ficha, b.cerca, b.medio]), 'sale a los 3 elegidos, y uno repetido cuenta una vez', r1.ok ? R1.b : r1);
    ok(R1.form.origen === s.ficha && R1.subcategory_id === BANO && R1.rubro === 'hogar' && R1.category_id === 'NEG-HOGAR', 'guarda de qué servicio salió y su subcategoría', [R1.form.origen, R1.subcategory_id]);
    ok(R1.customer_answers?.[0]?.a === 'Solo los acabados' && !J(R1.form).includes('Solo los acabados'), 'las respuestas van en su columna, nunca dentro de form', R1.customer_answers);
    ok(avisados.slice(antes).filter((x) => x.tpl === 'biz_pq').length === 3, 'un aviso a cada negocio elegido');
    await q(`update subcategory_profiles set ask = ask || '{"fotos": "opt"}' where subcategory_id = $1`, [BANO]);
    const fo = await persona('Fe'); await casa(fo); ok((await pide(fo, ['cerca'], { fotos: [] })).ok, 'con la foto opcional en el perfil, se manda sin foto');
    await q(`update subcategory_profiles set ask = ask || '{"fotos": "req"}' where subcategory_id = $1`, [BANO]);

    console.log('C · Una abierta por tipo de trabajo y los topes');
    const r2 = await pide(yo, ['otro']); ok(r2.ok && r2.numero === r1.numero, 'pedir lo mismo otra vez abre la que ya está', r2);
    const s2 = await servicio(b.ficha, 'Ducha nueva', 'pres', BANO);
    const r3 = await S.pedirPq(yo, { negocio: b.ficha, svc: s2, negocios: [b.ficha], nota: NOTA, fotos: [await foto(yo)], clave: id() }); ok(!r3.ok && /Ya tienes una abierta/.test(r3.msg.es), 'otro servicio del mismo tipo de trabajo: lo dice y no crea otra', r3);
    ok((await pide(yo, ['techo'], {}, 'techo')).ok, 'otro tipo de trabajo (techo) sí se puede');
    // Pre-estimados: cuentan junto con los presupuestos.
    const pre = async (u, neg, svc) => S.pedirPre(u, { negocio: neg, svc, nota: NOTA, cuando: 'sem', area: 'bano', fotos: [await foto(u)], clave: id() });
    const visita = {}; for (const k of ['cerca', 'medio', 'otro']) visita[k] = await servicio(b[k], 'Visita', 'visita', BANO, { cents: 4900 });
    const p1 = await pre(yo, b.cerca, visita.cerca), P1 = p1.ok ? await sol(p1.numero) : null; ok(p1.ok && P1.subcategory_id === BANO && P1.form.origen === visita.cerca, 'un pre-estimado de Hogar también guarda origen y subcategoría', p1);
    const p2 = await pre(yo, b.medio, visita.medio); ok(!p2.ok && /Ya tienes 3 solicitudes de Hogar abiertas/.test(p2.msg.es), 'con 3 abiertas entre presupuestos y pre-estimados, no más', p2);
    b.plo = await negocio('Plomero', { subs: ['NEG-HOGAR-02'], dueno: DU }); s.plo = await servicio(b.plo, 'Tubería', 'pres', 'NEG-HOGAR-02');
    await niega('ni otro «hasta 3»', /Ya tienes 3 solicitudes/, yo, ['plo'], {}, 'plo');
    ok((await v1(`select count(*)::int as n from service_requests where user_id = $1 and rubro = 'auto'`, [yo])).n === 0, 'Auto no se cuenta aquí (sus topes son otros)');
    const di = await persona('Diana'); await casa(di);
    for (let i = 0; i < 5; i++) { const r = await pide(di, ['cerca']); if (!r.ok) { ok(false, `la ${i + 1}.ª del día`, r); break; } await S.solicitudCliente(di, r.numero, 'cancelar'); }
    await niega('la sexta del día, aunque cancele las anteriores', /Llegaste a 5 solicitudes de Hogar hoy/, di, ['cerca']);
    // El tope del negocio: lo que recibió hoy, presupuestos y pre-estimados.
    const recibidas = (await v1(`select count(*)::int as n from request_targets where business_id = $1`, [b.cerca])).n; await cfg('sol_hg_max_neg', recibidas);
    const nueva = await persona('Nora'); await casa(nueva);
    ok(!(await lista(nueva)).some((x) => x.id === b.cerca), 'el negocio que llegó a su tope del día no sale en la lista');
    await niega('ni recibe si se fuerza', /ya no recibe presupuestos/, nueva, ['cerca']);
    const p3 = await pre(nueva, b.cerca, visita.cerca); ok(!p3.ok && /no recibe más solicitudes por hoy/.test(p3.msg.es), 'ni un pre-estimado', p3); await cfg('sol_hg_max_neg', 20);
    const vCer = await servicio(b.cerrado, 'Visita', 'visita', BANO, { cents: 4900 }), pc = await pre(nueva, b.cerrado, vCer); ok(!pc.ok && /no está recibiendo solicitudes/.test(pc.msg.es) && !/hoy|mañana/.test(pc.msg.es), 'el que cerró un tiempo no promete «mañana»', pc);
    await cfg('sol_hg_n', 2); await niega('a cuántos va lo dice Configuración', /^Hasta 2 negocios/, nueva, ['ficha', 'cerca', 'medio']); await cfg('sol_hg_n', 3);
    await cfg('sol_pq_hogar', 0); ok((await S.candidatosPq(nueva, b.ficha, s.ficha)).length === 0, 'con el interruptor apagado no hay lista'); await niega('y el servidor lo niega', /Por ahora no se puede pedir presupuesto/, nueva, ['ficha']);
    ok((await pre(nueva, b.otro, visita.otro)).ok, 'el pre-estimado sigue'); await cfg('sol_pq_hogar', 1);

    console.log('D · Qué ve cada negocio');
    const pan = await S.solicitudPanel(b.cerca, r1.numero), T = J(pan);
    ok(pan && pan.form.nota === NOTA && pan.form.resp?.[0]?.a === 'Solo los acabados' && pan.form.medidas === '5 × 8 pies' && J(pan.form.areas) === J(['bano']) && pan.fotos.length === 1, 'el elegido ve la nota, lo que contestó, las medidas, dónde y las fotos', pan?.form);
    ok(!/Broad St|vecino|\+1\d{10}|18201/.test(T), 'sin la dirección, el teléfono ni la nota de acceso', T.match(/.{30}(Broad St|vecino|\+1\d{10}|18201).{10}/)?.[0]);
    ok((await S.solicitudPanel(b.otro, r1.numero)) === null && (await S.solicitudPanel(b.techo, r1.numero)) === null, 'a quien no se eligió no le llega nada');
    const mia = await S.solicitudVista(yo, r1.numero); ok(mia.form.resp[0].a === 'Solo los acabados' && /Broad St/.test(mia.form.casa.dir), 'la persona ve lo suyo completo');
    ok((await S.solicitudVista(di, r1.numero)) === null, 'otra persona no ve nada');

    console.log('E · Vencer y mandar otra vez');
    const vence = (num) => q(`update service_requests set respond_by = now() - interval '1 minute' where number = $1`, [num]), exp = () => avisados.filter((x) => x.tpl === 'pq_exp').length;
    await vence(r1.numero); const e0 = exp(); await S.vencerSolicitudes(); await S.vencerSolicitudes({ userId: yo });
    ok((await sol(r1.numero)).status === 'expired' && exp() === e0 + 1 && avisados.at(-1).u === yo, 'nadie contestó: un aviso a la persona, una sola vez');
    const T1 = await v1(`select title, body, push, sms from notif_templates where key = 'pq_exp'`); ok(!!T1 && !!T1.title.en && /\{num\}/.test(T1.body.es) && T1.push && !T1.sms, 'la plantilla del aviso, en español e inglés, sin mensaje de texto');
    ok((await S.solicitudCliente(di, r1.numero, 'reenviar')).ok === false, 'otra persona no la reenvía');
    await cfg('sol_pq_hogar', 0); const z0 = await S.solicitudCliente(yo, r1.numero, 'reenviar'); ok(!z0.ok && /Por ahora no se puede/.test(z0.msg.es), 'reenviar mira el interruptor', z0); await cfg('sol_pq_hogar', 1);
    await q(`update businesses set service_radius_mi = 1, geo = st_setsrid(st_point(-76.9, 42.2), 4326)::geography where id = $1`, [b.cerca]); await q(`update items set status = 'paused' where id = $1::bigint`, [s.medio]).catch(() => q(`update items set removed_at = now() where id = $1::bigint`, [s.medio]));
    const z1 = await S.solicitudCliente(yo, r1.numero, 'reenviar'), D1 = Object.fromEntries((await q(`select business_id as b, status from request_targets where request_id = $1::bigint`, [R1.rid])).rows.map((x) => [x.b, x.status]));
    ok(z1.ok && D1[b.ficha] === 'sent' && D1[b.cerca] === 'expired' && D1[b.medio] === 'expired', 'vuelve solo a quien hoy llega y sigue con ese servicio', { z1, D1 });
    ok((await sol(r1.numero)).form.re?.length === 1, 'y anota la vuelta en la solicitud');
    await q(`update businesses set service_radius_mi = 40 where id = $1`, [b.cerca]);
    let vueltas = 0, fin = null; for (let i = 0; i < 6 && !fin; i++) { await vence(r1.numero); await S.vencerSolicitudes({ userId: yo }); const x = await S.solicitudCliente(yo, r1.numero, 'reenviar'); if (x.ok) vueltas++; else fin = x; }
    const hoy = (await v1(`select sum(1 + coalesce(jsonb_array_length(form->'re'), 0))::int as n from service_requests where user_id = $1`, [yo])).n;
    ok(fin && /Llegaste a 5 solicitudes de Hogar hoy/.test(fin.msg.es) && hoy === 5, `reenviar cuenta en el día: se detiene al llegar al tope (${vueltas} vueltas más, ${hoy} envíos)`, fin);
    // Una vieja: sin servicio de origen ni subcategoría.
    const vi = await persona('Vilma'), hv = await casa(vi), vieja = `Q-${(await v1(`select nextval('service_request_seq')::text as n`)).n}`;
    const vid = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, status, respond_by) values ($1, 'pq', $2, 'hzl', 'NEG-HOGAR', 'hogar', $3::uuid, $4::jsonb, 'expired', now() - interval '1 day') returning id::text`, [vieja, vi, hv, J({ clave: id(), svc: { es: 'Baño', en: 'Bath' }, k: 'pres', nota: NOTA, areas: [], casa: { dir: '100 W Broad St, 18201', tenure: 'dueno' } })])).id;
    for (const [i, k] of ['ficha', 'techo'].entries()) await q(`insert into request_targets (request_id, business_id, item_id, sort, status) values ($1::bigint, $2, $3::bigint, $4, 'expired')`, [vid, b[k], s[k], i]);
    const vv = await S.solicitudVista(vi, vieja), zv = await S.solicitudCliente(vi, vieja, 'reenviar'); ok(vv?.st === 'expired' && zv.ok && (await v1(`select count(*)::int as n from request_targets where request_id = $1::bigint and status = 'sent'`, [vid])).n === 2, 'una de antes, sin servicio de origen, se abre y se manda otra vez a los suyos', zv);
    ok((await v1(`select count(*)::int as n from service_requests where rubro = 'hogar' and mode = 'em' and subcategory_id is not null`)).n === 0, 'una urgencia de Hogar no lleva subcategoría');

    console.log('E2 · Un «no lo hacemos» no ocupa lugar');
    const contesta = (k, num, que) => S.responderSolicitud(b[k], num, DU, que === 'no' ? { que, nota: '' } : { que, lo: 50000, hi: 90000, inc: [], chg: [], nota: '' });
    const ni = await persona('Nina'); await casa(ni); const tresNo = [];
    for (const k of ['cerca', 'medio', 'otro']) { const r = await pre(ni, b[k], visita[k]); if (r.ok) { tresNo.push(r.numero); await contesta(k, r.numero, 'no'); } }
    const p4 = await pre(ni, b.cerca, visita.cerca); ok(tresNo.length === 3 && p4.ok && !tresNo.includes(p4.numero), 'tres pre-estimados con «no lo hacemos»: el siguiente entra, también el mismo trabajo', p4);
    await S.solicitudCliente(ni, p4.numero, 'cancelar'); await q(`update service_requests set valid_until = now() + interval '7 days' where number = any($1::text[])`, [tresNo]);
    const p5 = await pre(ni, b.otro, visita.otro); ok(p5.ok, 'y las que un «no» de antes dejó con siete días de plazo tampoco cuentan', p5);
    const no1 = await persona('Noel'); await casa(no1); const u1 = await pide(no1, ['ficha']); await contesta('ficha', u1.numero, 'no');
    ok((await sol(u1.numero)).valid_until === null, 'un «no» no pone fecha de vigencia: no hay precio que valga'); const u2 = await pide(no1, ['otro'], {}, 'otro'); ok(u2.ok && u2.numero !== u1.numero, 'el único negocio dijo que no: el mismo trabajo se pide desde otra ficha', u2);
    const mz = await persona('Marta'); await casa(mz); const w1 = await pide(mz, ['ficha', 'otro', 'hoy']); await contesta('ficha', w1.numero, 'no');
    const w2 = await pide(mz, ['otro'], {}, 'otro'); ok(!w2.ok && /Ya tienes una abierta/.test(w2.msg.es), 'con un «no» y dos que todavía pueden contestar, sigue abierta', w2);
    await vence(w1.numero); const e1 = exp(); await S.vencerSolicitudes(); await S.vencerSolicitudes({ userId: mz });
    ok((await sol(w1.numero)).status === 'expired' && exp() === e1 + 1, 'uno dijo que no y los otros dos no contestaron: vence y avisa, una vez', (await sol(w1.numero)).status);
    const w3 = await S.solicitudCliente(mz, w1.numero, 'reenviar'), D3 = Object.fromEntries((await q(`select t.business_id as b, t.status from request_targets t join service_requests r on r.id = t.request_id where r.number = $1`, [w1.numero])).rows.map((x) => [x.b, x.status]));
    ok(w3.ok && D3[b.ficha] === 'no' && D3[b.otro] === 'sent' && D3[b.hoy] === 'sent', '«Mandar otra vez» vuelve a quien no contestó, no a quien dijo que no', { w3, D3 });
    await contesta('otro', w1.numero, 'no'); await q(`update service_requests set updated_at = now() where number = $1`, [w1.numero]); await contesta('hoy', w1.numero, 'rng'); const w4 = await sol(w1.numero), w5 = await pide(mz, ['otro'], {}, 'otro');
    ok(w4.status === 'answered' && w4.valid_until > new Date(Date.now() + 6 * 864e5) && !w5.ok && /Ya tienes una abierta/.test(w5.msg.es), 'con un precio que vale, sí está abierta, y los siete días son desde ese precio', [w4.valid_until, w5]);

    console.log('F · Mudanza con licencia declarada, y otra categoría');
    b.mud = await negocio('Mudanzas', { subs: [MUD], dueno: DU }); s.mud = await servicio(b.mud, 'Mudanza de casa', 'pres', MUD); const mh = await servicio(b.mud, 'Mudanza por hora', 'hora', MUD, { cents: 12000 });
    const mu = await persona('Mila'); await casa(mu); const PN = cargarApp('apps/web/lib/permisos-negocio.ts', { 'apps/web/lib/db.ts': D }), perm = async () => (await PN.permisosDe(b.mud)).permisos.find((p) => p.clase === 'licencia_mudanza');
    ok(!(await S.candidatosPq(mu, b.mud, s.mud)).some((x) => x.id === b.mud), 'sin licencia declarada no sale'); await niega('ni recibe', /ya no recibe presupuestos/, mu, ['mud'], {}, 'mud');
    const m1 = await pre(mu, b.mud, mh); ok(!m1.ok && /Puedes reservar directo/.test(m1.msg.es), 'ni un pre-estimado; le dice que puede reservar directo', m1);
    const p0 = await perm(); ok(p0?.estado === 'falta' && p0.solicitudes && p0.ocultos === 0 && p0.opciones.some((o) => o.kind === 'pa_puc'), 'su panel lo pide en Tus licencias, sin esconder ningún servicio', p0);
    // Sus servicios de antes del catálogo, sin subcategoría ni plantilla: el negocio es de mudanza y vale lo mismo.
    s.mudv = await servicio(b.mud, 'Mudanza con precio cerrado', 'pres', null); const mhv = await servicio(b.mud, 'Mudanza por hora de antes', 'hora', null, { cents: 12000 });
    const m2 = await pre(mu, b.mud, mhv); ok(!m2.ok && /Puedes reservar directo/.test(m2.msg.es), 'un servicio de mudanza sin clasificar tampoco recibe un pre-estimado', m2);
    ok(!(await S.candidatosPq(mu, b.mud, s.mudv)).some((x) => x.id === b.mud), 'ni sale en «hasta 3»'); const m3 = await S.pedirPq(mu, { negocio: b.mud, svc: s.mudv, negocios: [b.mud], nota: NOTA, fotos: [await foto(mu)], clave: id() }); ok(!m3.ok, 'ni se manda si se fuerza', m3);
    b.mud2 = await negocio('Mudanzas Dos', { subs: [MUD], dueno: DU }); const s2v = await servicio(b.mud2, 'Mudanza', 'pres', null); await q(`insert into licenses (business_id, city_id, kind, title, status, number) select $1, 'hzl', key, title, 'valid', 'A-222' from license_kinds where key = 'pa_puc'`, [b.mud2]);
    const L2 = (await S.candidatosPq(mu, b.mud2, s2v)).map((x) => x.id); ok(L2.includes(b.mud2) && !L2.includes(b.mud), 'desde la ficha de otra mudanza, la que no declaró su licencia no sale', L2);
    const hm = await v1(`select id::text from user_homes where user_id = $1`, [mu]), nv = `P-${(await v1(`select nextval('service_request_seq')::text as n`)).n}`, vm = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, home_id, form, status, respond_by) values ($1, 'pre', $2, 'hzl', 'NEG-HOGAR', 'hogar', $3::uuid, $4::jsonb, 'expired', now() - interval '1 day') returning id::text`, [nv, mu, hm.id, J({ clave: id(), svc: { es: 'Mudanza', en: 'Move' }, k: 'hora', nota: NOTA })])).id;
    await q(`insert into request_targets (request_id, business_id, item_id, status) values ($1::bigint, $2, $3::bigint, 'expired')`, [vm, b.mud, mhv]); const m4 = await S.solicitudCliente(mu, nv, 'reenviar'); ok(!m4.ok && /Ya no está disponible/.test(m4.msg.es), 'ni con «Mandar otra vez»', m4);
    const lic = async (st, num) => { await q(`delete from licenses where business_id = $1`, [b.mud]); await q(`insert into licenses (business_id, city_id, kind, title, status, number) select $1, 'hzl', key, title, $2, $3 from license_kinds where key = 'pa_puc'`, [b.mud, st, num]); };
    const sale = async () => (await S.candidatosPq(mu, b.mud, s.mud)).some((x) => x.id === b.mud);
    await lic('review', null); ok(!(await sale()), 'agregada sin su número, tampoco'); await lic('not_found', 'A-1'); ok(!(await sale()), 'la que el equipo no encontró, tampoco');
    await lic('review', 'A-123456'); ok(await sale(), 'declarada con su número, sí (mientras se revisa)'); ok((await perm()).estado === 'revision', 'y su panel dice «en revisión»');
    const fecha = (d) => q(`update licenses set status = 'valid', checked_at = clock_timestamp(), expires_on = (now() at time zone 'America/New_York')::date + $2::int where business_id = $1`, [b.mud, d]);
    await fecha(-3); ok(!(await sale()) && (await perm()).estado === 'vencida', 'vencida: deja de salir, y el panel dice que venció');
    await q(`update licenses set status = 'review' where business_id = $1`, [b.mud]); ok((await sale()) && (await perm()).estado === 'revision', '«Ya la renové» (en revisión, con la fecha vieja hasta que el equipo ponga la nueva): vuelve a salir, como dice su panel');
    ok((await pide(mu, ['mud'], {}, 'mud')).ok, 'y recibe la solicitud');
    const ot = await negocio('Uñas', { cat: 'NEG-BELL', subs: [], dueno: DU }), so = await servicio(ot, 'Presupuesto', 'pres', null).catch(() => servicio(ot, 'Presupuesto', null, null, { cents: 1000 }));
    const ro = await S.pedirPq(mu, { negocio: ot, svc: so, negocios: [ot], nota: NOTA, fotos: [await foto(mu)], clave: id() }); ok((await S.candidatosPq(mu, ot, so)).length === 0 && !ro.ok, 'una categoría fuera del registro no recibe solicitudes', ro);

    console.log('G · El despacho de urgencias no llama a quien hoy no atiende');
    const em = {}; for (const k of ['abierto', 'cerrado', 'hoy', 'ido']) { em[k] = await negocio(`Plomero ${k}`, { subs: ['NEG-HOGAR-02'], dueno: k === 'ido' ? IDO : DU }); await servicio(em[k], 'Emergencia', 'emer', 'NEG-HOGAR-02', { cents: 15000 }); await q(`insert into trade_settings (business_id, h24, emergency_eta_min) values ($1, true, 40) on conflict (business_id) do update set h24 = true`, [em[k]]); }
    await q(`update businesses set temp_closed_until = now() + interval '5 days' where id = $1`, [em.cerrado]); await q(`update businesses set closed_on = (now() at time zone 'America/New_York')::date where id = $1`, [em.hoy]);
    const E = (await S.candidatosEm(mu, 'e:fuga')).map((x) => x.id); ok(E.includes(em.abierto) && !E.includes(em.cerrado) && !E.includes(em.hoy) && !E.includes(em.ido), 'sale el que atiende; no el cerrado un tiempo, el que cerró hoy ni el que se fue', E);
    const EP = (await S.candidatosEm(perdida, 'e:fuga')).map((x) => x.id); ok(!EP.length, 'una casa que no se ubicó no despacha a nadie', EP);
    await C.query('rollback');

    console.log('H · Dos toques a la vez dejan una sola');
    P = new Pool({ connectionString: ENT.DBURL, max: 6 });
    const R = { db: () => P, tx: async (f) => { const c = await P.connect(); try { await c.query('begin'); const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } }, txAuditada: null };
    const S2 = cargarApp('apps/web/lib/solicitudes.ts', { 'apps/web/lib/db.ts': R, 'apps/web/lib/avisos.ts': avisos }), A = armar((t, p) => P.query(t, p));
    const du = await A.persona('Dora'), u = await A.persona('Dalia'); await A.casa(u);
    const x1 = await A.negocio('Doble Uno', { dueno: du }), x2 = await A.negocio('Doble Dos', { mi: 2, dueno: du }), i1 = await A.servicio(x1, 'Baño', 'pres', BANO); await A.servicio(x2, 'Baño', 'pres', BANO);
    try {
      const f1 = await A.foto(u), f2 = await A.foto(u), manda = (ns, f, clave) => S2.pedirPq(u, { negocio: x1, svc: i1, negocios: ns, nota: NOTA, fotos: [f], clave });
      const [a1, a2] = await Promise.all([manda([x1, x2], f1, id()), manda([x2, x1], f2, id())]);
      const N = (await P.query(`select count(*)::int as n, (select count(*)::int from request_targets t join service_requests r on r.id = t.request_id where r.user_id = $1) as t from service_requests where user_id = $1`, [u])).rows[0];
      ok(a1.ok && a2.ok && a1.numero === a2.numero && N.n === 1 && N.t === 2, 'dos envíos a la vez, con los negocios en otro orden: una solicitud, sin trabarse', { a1, a2, N });
      await S2.solicitudCliente(u, a1.ok ? a1.numero : '', 'cancelar');
    } finally {
      await P.query(`update service_requests set status = 'cancelled' where user_id = $1`, [u]); await P.query(`update items set removed_at = now(), subcategory_id = null where business_id = any($1::text[])`, [[x1, x2]]); await P.query(`update businesses set status = 'hidden' where id = any($1::text[])`, [[x1, x2]]);
    }
  } catch (e) { fallas++; console.log(`  ✗ error: ${e.stack || e.message}`); await C.query('rollback').catch(() => {}); } finally { await P?.end().catch(() => {}); await C.end(); }
  console.log(`\n${checks - fallas}/${checks} · ${fallas ? `${fallas} FALLAS` : 'todo en verde'}`);
  process.exit(fallas ? 1 : 0);
})();
