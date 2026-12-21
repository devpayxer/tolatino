// 21 dic (mandato E de Auto, pieza E-2; plan docs/diseno/plan/auto-e.md, reglas 4, 5 y 7) · Super Admin por subcategoría, contra la base de pruebas y el
// servidor sirviendo. Siembra un taller de Auto que NO es de ejemplo (y uno de ejemplo), sus servicios por subcategoría y solicitudes; la base pone la
// subcategoría (0512). Comprueba:
//   1. La base escribe service_requests.subcategory_id al insertar (de form.origen, del tipo de urgencia) y pisa lo que llegue.
//   2. Analítica › Hogar y Auto › Auto por subcategoría: una subcategoría con N o más casos sale con su cifra; una con menos sale «menos de N»; la de un
//      negocio de ejemplo no cuenta.
//   3. Colas › Urgencias de Auto: número, tipo, minutos y «NADIE RESPONDIÓ»; nunca el nombre de la persona, el lugar, el destino, la placa ni la nota.
//   4. Colas › Cotizaciones: el filtro por subcategoría deja solo las suyas; «Sin respuesta» pone primero la que más lleva esperando.
//   5. Transacciones › Auto: la cuenta del encabezado es la de las citas de Auto (y con «Sin subcategoría», las suyas).
//   6. Catálogo › una subcategoría de Auto: su actividad y los enlaces filtrados.
//   7. Una cuenta que no es del equipo no ve la cola de urgencias.
// Con CAPTURAS=<carpeta> deja las capturas por tramos (teléfono y escritorio, deviceScaleFactor 2) con prefijo adm-.
// Uso: PRUEBAS_DB_CONT=tle2-db PRUEBAS_URL=http://localhost:3992 node pruebas/e2e/admin-auto-sub.cjs   (con el servidor sirviendo)
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));
const B0 = ENT.B;
const CAP = process.env.CAPTURAS || '';

let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const STAFF = '5705550199';
const RUN = Date.now().toString(36);
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
function parte(m) { console.log(`\n${m}`); }

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = (t, p) => C.query(t, p);
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const hechos = { reqs: [], items: [], negs: [], users: [] };
  let b;
  try {
    await q(`delete from platform_config where key = 'ana_auto_min'`);
    const N = Number((await v1(`select cfg_int('ana_auto_min') as n`)).n);
    ok(N >= 3, `el mínimo de casos sale de Configuración (ana_auto_min = ${N})`);
    const A = 'NEG-AUTO-16', Bs = 'NEG-AUTO-17', Cs = 'NEG-AUTO-18', D = 'NEG-AUTO-19';
    const nom = async (id) => (await v1(`select name->>'es' as n from subcategories where id = $1`, [id])).n;
    const [nA, nB, nD] = [await nom(A), await nom(Bs), await nom(D)];
    // Lo que ya hay de verdad (sin las de ejemplo) en esas subcategorías en 7 días: la prueba suma encima.
    const base = async (sub) => Number((await v1(`select count(*)::int as n from service_requests r where r.rubro = 'auto' and r.mode = 'pq' and not (r.form ? 'flota') and r.subcategory_id = $1
      and r.created_at > now() - interval '7 days' and exists (select 1 from request_targets t join businesses b on b.id = t.business_id where t.request_id = r.id and not b.is_demo)`, [sub])).n);
    const [bA, bB] = [await base(A), await base(Bs)];

    const usuario = async (nombre) => {
      const t = await tel.telNuevo((x, p) => v1(x, p));
      const id = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Apellidosecreto', 'hzl', true) returning id::text as id`, [t, nombre])).id;
      hechos.users.push(id);
      return { id, tel: t };
    };
    const ana = await usuario('Marisolsecreta'), otra = await usuario('Nadie');
    const NEG = `prueba-e2-${RUN}`, DEMO = `prueba-e2-demo-${RUN}`;
    for (const [id, demo] of [[NEG, false], [DEMO, true]]) {
      await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, phone, address, subcategory_ids, is_demo) values ($1, 'hzl', 'NEG-AUTO', $2, 'active', '{citas}', '+15705550177', '30 N Wyoming St, Hazleton PA 18201', $3::text[], $4)`,
        [id, `Taller E2 ${demo ? 'ejemplo' : 'real'} ${RUN}`, [A, Bs, Cs, D, 'NEG-AUTO-34'], demo]);
      hechos.negs.push(id);
    }
    const item = async (neg, sub, k = 'cotiza') => { const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, subcategory_id, sell, status) values ($1, 'svc', $2::jsonb, 0, $3, $4, true, 'live') returning id::text as id`, [neg, JSON.stringify({ es: `E2 ${sub}`, en: `E2 ${sub}` }), k, sub])).id; hechos.items.push(id); return id; };
    const IT = { [A]: await item(NEG, A), [Bs]: await item(NEG, Bs), [Cs]: await item(NEG, Cs), [D]: await item(DEMO, D) };
    const pq = async (neg, sub, minAtras, extra = {}) => {
      const num = `Q-${(await v1(`select nextval('service_request_seq')::text as n`)).n}`;
      // Lo que llega en el insert (una subcategoría que no es) no cuenta: la base la decide.
      const id = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, created_at, subcategory_id)
        values ($1, 'pq', $2::uuid, 'hzl', 'NEG-AUTO', 'auto', $3::jsonb, now() + make_interval(mins => $4::int), now() - make_interval(mins => $5::int), 'NEG-AUTO-01') returning id::text as id`,
        [num, ana.id, JSON.stringify({ svc: { es: `E2 ${sub}`, en: `E2 ${sub}` }, k: 'cotiza', origen: Number(IT[sub]), nota: 'Nota secreta E2', cuando: 'sem' }), extra.vence ?? 600, minAtras])).id;
      await q(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, $3::bigint)`, [id, neg, IT[sub]]);
      hechos.reqs.push(num);
      return num;
    };
    parte('La base pone la subcategoría');
    const qA = []; for (let i = 0; i < 6; i++) qA.push(await pq(NEG, A, 30 + i));
    for (let i = 0; i < 3; i++) await pq(NEG, Bs, 40 + i);
    for (let i = 0; i < 3; i++) await pq(NEG, Cs, 50 + i);
    for (let i = 0; i < 6; i++) await pq(DEMO, D, 60 + i);
    const viejaSin = await pq(NEG, A, 900, { vence: -60 }); // sin respuesta y vencida: «nadie respondió», la que más lleva esperando
    const sa = await v1(`select subcategory_id as s from service_requests where number = $1`, [qA[0]]);
    ok(sa.s === A, `la cotización lleva la subcategoría de su servicio, no la que llegó en el insert (${sa.s})`);
    // Una urgencia de Auto (remolque) que nadie tomó, con lugar, destino y nota que el equipo NO debe ver.
    const EN = `E-${(await v1(`select nextval('service_request_seq')::text as n`)).n}`;
    const emId = (await v1(`insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, created_at, address_text, address_ref, address_geom, tow_dest, customer_plate)
      values ($1, 'em', $2::uuid, 'hzl', 'NEG-AUTO', 'auto', $3::jsonb, now() - interval '5 minutes', now() - interval '25 minutes', '77 Calle Secreta E2', 'portón azul', st_setsrid(st_point(-75.97, 40.95), 4326)::geography, 'Destino Secreto E2', 'ZZE2SEC')
      returning id::text as id`, [EN, ana.id, JSON.stringify({ svc: { es: 'Remolque', en: 'Tow' }, k: 'grua', ek: 'u:grua', nota: 'Nota secreta urgencia', cuando: 'now', veh: { t: '2016 Honda Civic', mi: 1 } })])).id;
    await q(`insert into request_targets (request_id, business_id, item_id) values ($1::bigint, $2, null)`, [emId, NEG]);
    hechos.reqs.push(EN);
    ok((await v1(`select subcategory_id as s from service_requests where id = $1`, [emId])).s === 'NEG-AUTO-34', 'la urgencia de remolque lleva la subcategoría de grúas');

    parte('Entra el equipo');
    b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }), p = await ctx.newPage(), err = [];
    p.on('pageerror', (e) => { if (!/too many clients|remaining connection slots/.test(e.message)) err.push(e.message); });
    const entrar = async (pg, t) => {
      for (let i = 0; i < 4; i++) {
        await pg.goto(B0 + '/entrar', { timeout: 180000 }); await q(`delete from otp_codes where phone = $1`, ['+1' + t]);
        const a = await api(pg, '/api/cuenta/codigo', { telefono: t });
        if (a && a.codigoPrueba) { const v = await api(pg, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); if (v && !v.error) return; }
        await pg.waitForTimeout(3000);
      }
      throw new Error('no se pudo entrar con ' + t);
    };
    await entrar(p, STAFF);
    const ir = async (u, txt) => { await p.goto(B0 + u, { timeout: 180000 }); if (txt) await p.getByText(txt).first().waitFor({ timeout: 60000 }); await p.waitForLoadState('networkidle').catch(() => {}); return p.locator('body').innerText(); };
    const linea = (t, n) => { const L = t.split('\n'), i = L.findIndex((x) => x.trim() === n); return i < 0 ? '' : L.slice(i, i + 3).join(' '); };

    parte('Analítica › Auto por subcategoría');
    let t = await ir('/admin/analitica?tab=ha&p=7', 'AUTO POR SUBCATEGORÍA');
    const eA = bA + 7, eB = bB + 3; // A: 6 + la vencida
    ok(linea(t, nA).includes(`cotizaciones ${eA}`), `con ${eA} casos (N = ${N}) sale la cifra de ${nA} (${linea(t, nA).slice(0, 120)})`);
    if (eB < N) ok(linea(t, nB).includes(`cotizaciones menos de ${N}`), `con ${eB} casos sale «menos de ${N}» en ${nB}, nunca la cifra`);
    ok(/cotizaciones 0/.test(linea(t, nD)) || !linea(t, nD).includes('cotizaciones 6'), `las ${6} de un negocio de ejemplo no cuentan en ${nD}`);
    ok(/Una cifra con menos de \d+ casos no se muestra/.test(t), 'la pantalla dice la regla del mínimo');
    ok(!/Marisolsecreta|Apellidosecreto|Calle Secreta|ZZE2SEC/.test(t), 'Analítica no muestra a la persona, su lugar ni su placa');
    const cap = async (nombre, buscar) => {
      if (!CAP) return;
      for (const [d, vp] of [['iphone-15', { width: 393, height: 852 }], ['escritorio', { width: 1280, height: 900 }]]) {
        await p.setViewportSize(vp); await p.waitForTimeout(400);
        if (buscar) await p.getByText(buscar).first().scrollIntoViewIfNeeded().catch(() => {});
        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(CAP, `adm-${nombre}-${d}.png`) });
      }
      await p.setViewportSize({ width: 1280, height: 900 });
    };
    await cap('analitica-sub', 'AUTO POR SUBCATEGORÍA');

    parte('Colas › Urgencias de Auto');
    t = await ir('/admin/colas/urgencias', EN);
    ok(t.includes(EN) && /Remolque/.test(t) && /NADIE RESPONDIÓ/.test(t), 'la urgencia sale con su número, su tipo y «NADIE RESPONDIÓ»');
    ok(/esperó \d+ min/.test(t), 'dice los minutos que esperó');
    await cap('urgencias', 'Urgencias en carretera');
    await p.getByText(EN).first().click();
    await p.getByText('LA RECIBIERON').first().waitFor({ timeout: 30000 });
    t = await p.locator('body').innerText();
    ok(t.includes(`Taller E2 real ${RUN}`), 'el detalle dice a qué negocios fue');
    const html = await p.content();
    ok(!/Marisolsecreta|Apellidosecreto|Calle Secreta|portón azul|Destino Secreto|ZZE2SEC|Nota secreta|Honda/.test(html + t), 'nunca la persona, el lugar, el destino, la placa, la nota ni el vehículo (ni en la página ni en sus datos)');
    t = await ir('/admin/colas/urgencias?sub=NEG-AUTO-33');
    ok(!t.includes(EN), 'filtrada por cerrajero, la de remolque no sale');

    parte('Colas › Cotizaciones por subcategoría y «Sin respuesta»');
    t = await ir(`/admin/colas/cotizaciones?sub=${Bs}`, 'Cotizaciones, piezas, traslados y flotas');
    ok(!qA.some((n) => t.includes(n)), 'filtrada por otra subcategoría, las de la primera no salen');
    t = await ir(`/admin/colas/cotizaciones?sub=${A}`, qA[0]);
    ok(qA.every((n) => t.includes(n)), 'filtrada por su subcategoría salen todas las suyas');
    ok(/min sin respuesta|h sin respuesta/.test(t), 'cada una dice cuánto lleva sin respuesta');
    await cap('cot-filtradas', nA);
    t = await ir(`/admin/colas/cotizaciones?sub=${A}&vista=sin`, viejaSin);
    ok(t.indexOf(viejaSin) >= 0 && t.indexOf(viejaSin) < Math.min(...qA.map((n) => t.indexOf(n)).filter((x) => x >= 0)), '«Sin respuesta» pone primero la que más lleva esperando');
    ok(/NADIE RESPONDIÓ/.test(t), 'la que venció sin respuestas sale como «NADIE RESPONDIÓ»');

    parte('Transacciones › Auto');
    const nAuto = Number((await v1(`select count(*)::int as n from operations o join businesses b on b.id = o.business_id where o.kind = 'appointment' and b.category_id = 'NEG-AUTO' and o.sent_at > now() - interval '90 days'`)).n);
    t = await ir('/admin/transacciones?tab=auto', 'Transacciones');
    ok(t.includes(`${nAuto} EN 90 DÍAS`), `la pestaña Auto cuenta las ${nAuto} citas de Auto`);
    const nSin = Number((await v1(`select count(*)::int as n from operations o join businesses b on b.id = o.business_id where o.kind = 'appointment' and b.category_id = 'NEG-AUTO' and o.sent_at > now() - interval '90 days'
      and coalesce(case when o.details->>'svcId' ~ '^\\d{1,18}$' then item_subcategoria((o.details->>'svcId')::bigint) end, 'sin') = 'sin'`)).n);
    t = await ir('/admin/transacciones?tab=auto&sub=sin', 'Transacciones');
    ok(t.includes(`${nSin} EN 90 DÍAS`) && /FAMILIA/.test(t), `con «Sin subcategoría», las ${nSin} suyas y el filtro por familia`);
    await cap('tx-auto', 'FAMILIA');

    parte('Catálogo › una subcategoría de Auto');
    t = await ir(`/admin/catalogo?c=NEG-AUTO&s=${A}`, 'ACTIVIDAD · 30 DÍAS');
    ok(/COTIZACIONES/.test(t) && /Ver en Analítica/.test(t) && /Sus cotizaciones/.test(t) && /Sus citas/.test(t), 'su actividad y los enlaces a la analítica, la cola y las citas filtradas');
    await cap('catsub-actividad', 'ACTIVIDAD · 30 DÍAS');

    parte('Quien no es del equipo');
    const ctx2 = await b.newContext({ viewport: { width: 393, height: 852 } }), p2 = await ctx2.newPage();
    await entrar(p2, otra.tel.replace(/^\+1/, ''));
    await p2.goto(B0 + '/admin/colas/urgencias', { timeout: 180000 });
    await p2.waitForLoadState('networkidle').catch(() => {});
    const t2 = await p2.locator('body').innerText();
    ok(!t2.includes(EN) && !/Urgencias en carretera/.test(t2), 'una cuenta que no es del equipo no ve la cola de urgencias');
    ok(!err.length, `sin errores en la página (${err.join(' | ').slice(0, 200) || 'ninguno'})`);
  } finally {
    try {
      if (hechos.reqs.length) {
        const ids = (await q(`select id from service_requests where number = any($1::text[])`, [hechos.reqs])).rows.map((x) => x.id);
        await q(`delete from request_targets where request_id = any($1::bigint[])`, [ids]);
        await q(`delete from service_requests where id = any($1::bigint[])`, [ids]);
      }
      if (hechos.items.length) await q(`update items set sell = false, removed_at = now() where id = any($1::bigint[])`, [hechos.items]);
      for (const n of hechos.negs) await q(`update businesses set status = 'closed' where id = $1`, [n]).catch(() => q(`update businesses set is_demo = true where id = $1`, [n]).catch(() => {}));
      if (hechos.users.length) { await q(`delete from notifications where user_id = any($1::uuid[])`, [hechos.users]); await q(`delete from users where id = any($1::uuid[])`, [hechos.users]).catch(() => {}); }
    } catch (e) { console.log('  (limpieza: ' + String(e.message).slice(0, 160) + ')'); }
    if (b) await b.close().catch(() => {});
    await C.end().catch(() => {});
  }
  console.log(fallas ? `FALLO admin-auto-sub (${fallas})` : 'OK admin-auto-sub');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
