// H-2 (23 dic, pieza 5 de docs/diseno/plan/hogar-2.md) · Avisos y marcas a la vista.
//   A · Servidor, en una transacción que se deshace: el aviso de los tres sugeridos de Hogar (11, 27 y 53) sale en ES y EN; la urgencia pregunta lo
//       del sugerido, sin obligar; las respuestas sin teléfonos, en su columna, y siguen con la visita.
//   B · Navegador: el aviso en la visita, el pre-estimado y «hasta 3»; en la urgencia, preguntas y aviso después del 911; las marcas en la ficha
//       como dato del trabajo (nunca «verificado»); en Belleza el aviso no sale dos veces. Lo que se agrega a la base se quita al final.
// Uso: node pruebas/e2e/hogar-avisos.cjs (con la app servida)
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { execSync } = require('child_process'), { randomUUID, randomBytes } = require('crypto');
const { chromium, devices } = require('playwright');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 500)}`); } };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -qAt -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(ENT.B + '/entrar'); sql('delete from otp_codes'); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const CAP = process.env.CAPTURAS || path.join(ENT.S, 'cap');
const RUN = randomBytes(4).toString('hex'), LAT = 41.9, LNG = -76.9;
// Los tres sugeridos de Hogar con aviso, por su clave (el número de fila cambia de una base a otra).
const TRES = [['11', 'area', { u: 'pie2' }, 150], ['27', 'pres', { rng: [45000, 240000] }, 0], ['53', 'fijo', {}, 9900]];
const plantilla = (s, k) => `(select id from service_templates where subcategory_id = 'NEG-HOGAR-${s}' and svc_kind = '${k}' and notice is not null order by sort, id limit 1)`;

async function servidor() {
  console.log('A · El servidor');
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  const q = (t, p) => { const r = cola.then(async () => { const s = `l_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => undefined); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; const r = await C.query(`release savepoint ${s}`); s = null; return r; }
    if (w === 'rollback') { await cola; if (!s) return { rows: [] }; return C.query(`rollback to savepoint ${s}`); }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const avisos = { __esModule: true, avisar: async () => true, avisarNegocio: async () => true };
  const L = (f) => cargarApp(`apps/web/lib/${f}.ts`, { 'apps/web/lib/db.ts': D, 'apps/web/lib/avisos.ts': avisos });
  try {
    await C.query('begin');
    await q(`update categories set catalog_on = true where id = 'NEG-HOGAR'`);
    const S = L('solicitudes'), CS = L('catalogo-sub'), tel = require('../lib/telefono-libre.cjs').telNuevo;
    const b = `hav-${RUN}`;
    await q(`insert into businesses (id, city_id, category_id, name, status, modules_on, subcategory_ids, phone, service_radius_mi, geo) values ($1, 'hzl', 'NEG-HOGAR', 'Casa Avisos', 'active', '{svc,citas}', '{NEG-HOGAR-02,NEG-HOGAR-11,NEG-HOGAR-27,NEG-HOGAR-53}', '+15705550999', 20, st_setsrid(st_point($2::float8, $3::float8), 4326)::geography)`, [b, LNG, LAT]);
    for (const [s, k, a, c] of TRES) {
      const id = (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id) values ($1, 'svc', $2::jsonb, $3, $4, 60, $5::jsonb, true, 'live', $6, ${plantilla(s, k)}) returning id::text`, [b, JSON.stringify({ es: `Aviso ${s}`, en: `Notice ${s}` }), c, k, JSON.stringify(a), `NEG-HOGAR-${s}`])).id;
      const P = await CS.askServicio(b, id);
      ok(!!P?.aviso?.es && !!P.aviso.en && P.aviso.es !== P.aviso.en, `sugerido ${s} (${k}): su aviso en los dos idiomas`, P);
    }
    // Ninguna urgencia de Hogar trae aviso hoy: se le pone uno (se deshace) para ver que llega.
    await q(`update service_templates set notice = '{"es": "Cierra la llave principal.", "en": "Shut the main valve."}' where subcategory_id = 'NEG-HOGAR-02' and svc_kind = 'emer'`);
    const P = await S.pideEm('e:fuga');
    ok(P.preguntas.length >= 1 && P.preguntas.length <= 3 && P.preguntas.every((x) => x.es && x.en) && P.aviso?.en === 'Shut the main valve.', 'la urgencia pregunta lo de su sugerido y lleva su aviso', P);
    ok((await S.pideEm('u:ponch')).preguntas.length === 0, 'Auto no pregunta por este camino');
    const persona = async (nom) => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at) values ($1, $2, 'Prueba', 'hzl', now()) returning id::text`, [await tel(v1), nom])).id;
    const DU = await persona('Dora');
    const casa = async (u) => { const d = (await v1(`insert into user_addresses (user_id, street, zip, city_id, geo, geo_quality) values ($1, '10 Calle Aviso', '18201', 'hzl', st_setsrid(st_point($2::float8, $3::float8), 4326)::geography, 'numero') returning id`, [u, LNG, LAT])).id;
      await q(`insert into user_homes (user_id, address_id, tenure, is_default) values ($1, $2, 'dueno', true)`, [u, d]); };
    await q(`insert into business_members (business_id, user_id, kind, status, display_name, takes_bookings, show_on_page) values ($1, $2, 'owner', 'active', 'Dora', true, true)`, [b, DU]);
    await q(`insert into trade_settings (business_id, h24) values ($1, true) on conflict (business_id) do update set h24 = true`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
    await q(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id) values ($1, 'svc', '{"es":"Urgencia","en":"Emergency"}', 9000, 'emer', 60, '{}', true, 'live', 'NEG-HOGAR-02')`, [b]);
    const ana = await persona('Ana'); await casa(ana);
    const r0 = await S.pedirEm(ana, { ek: 'e:fuga', clave: randomUUID(), resp: ['Llámame al 570 555 0101'] });
    ok(r0.ok === false && /tel/i.test(r0.msg.es), 'un teléfono en una respuesta, no', r0);
    const r1 = await S.pedirEm(ana, { ek: 'e:fuga', clave: randomUUID(), resp: ['Debajo del fregadero'] });
    ok(r1.ok === true, 'con una respuesta, sale', r1);
    const R = await v1(`select customer_answers as a, form from service_requests where number = $1`, [r1.numero]);
    ok(R.a?.[0]?.a === 'Debajo del fregadero' && !!R.a[0].q?.es && !JSON.stringify(R.form).includes('fregadero'), 'queda en su columna, con su pregunta, y no en el formulario', R);
    const E = (await S.emergenciasPanel(b, r1.numero))[0];
    ok(E?.resp?.[0]?.a === 'Debajo del fregadero', 'quien puede tomarla la lee', E?.resp);
    const ac = await S.aceptarEm(b, r1.numero, DU, 'pruebas');
    ok(ac.ok === true && (await v1(`select customer_answers->0->>'a' as a from operations where number = $1`, [ac.cita]))?.a === 'Debajo del fregadero', 'al tomarla, la respuesta sigue con la visita', ac);
    const leo = await persona('Leo'); await casa(leo);
    const r2 = await S.pedirEm(leo, { ek: 'e:fuga', clave: randomUUID() });
    ok(r2.ok === true && (await v1(`select customer_answers as a from service_requests where number = $1`, [r2.numero])).a === null, 'sin contestar nada, sale igual', r2);
  } catch (e) { fallas++; console.log('  ✗ excepción:', (e && e.stack) || e); }
  finally { await cola; await C.query('rollback').catch(() => undefined); await C.end(); }
}

async function navegador() {
  console.log('B · La pantalla');
  const NEG = 'plomeria-rodriguez', BAR = 'barberia-el-primo', marca = `hav${RUN}`;
  const antes = JSON.parse(sql(`select jsonb_build_object('cat', (select jsonb_object_agg(id, catalog_on) from categories where id in ('NEG-HOGAR', 'NEG-BELL')), 'aviso', (select jsonb_object_agg(id::text, notice) from service_templates where subcategory_id = 'NEG-HOGAR-02' and svc_kind = 'emer'), 'subs', (select to_jsonb(subcategory_ids) from businesses where id = '${NEG}'))`));
  const br = await chromium.launch(), err = [];
  try {
    sql(`update categories set catalog_on = true where id in ('NEG-HOGAR', 'NEG-BELL');
      update service_templates set notice = '{"es": "Cierra la llave principal.", "en": "Shut the main valve."}' where subcategory_id = 'NEG-HOGAR-02' and svc_kind = 'emer';
      update businesses set subcategory_ids = (select array_agg(distinct x) from unnest(subcategory_ids || '{NEG-HOGAR-11,NEG-HOGAR-27,NEG-HOGAR-53}'::text[]) x) where id = '${NEG}';`);
    const poner = (neg, k, sub, tpl, cents, a) => sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, sell, status, subcategory_id, template_id, is_free) values ('${neg}', 'svc', '{"es": "${marca} ${sub}", "en": "${marca} ${sub}"}', ${cents}, '${k}', 60, '${JSON.stringify(a)}', true, 'live', '${sub}', ${tpl}, ${cents === 0}) returning id`);
    const ids = {}; for (const [s, k, a, c] of TRES) ids[s] = poner(NEG, k, `NEG-HOGAR-${s}`, plantilla(s, k), c, a);
    const aviso = (s, k) => JSON.parse(sql(`select notice from service_templates where id = ${plantilla(s, k)}`));
    const bell = sql(`select id || '|' || subcategory_id || '|' || svc_kind || '|' || (notice->>'es') from service_templates where subcategory_id like 'NEG-BELL-%' and notice is not null and svc_kind = 'fijo' order by id limit 1`).split('|');
    const corte = poner(BAR, 'fijo', bell[1], bell[0], 3000, {});
    for (const [ancho, ctx] of [['390', { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }], ['1440', { viewport: { width: 1440, height: 900 } }]]) for (const es of [true, false]) {
      const l = es ? 'es' : 'en', c = await br.newContext(ctx);
      if (!es) await c.addCookies([{ name: 'tl_lang', value: 'en', url: ENT.B }]);
      const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message));
      await entrar(p, '5705550122');
      const ir = async (u, nombre) => { await p.goto(ENT.B + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500); if (nombre) await p.screenshot({ path: path.join(CAP, `avisos-${nombre}-${ancho}-${l}.png`), fullPage: true }); };
      const veces = async (t) => p.getByText(t, { exact: false }).filter({ visible: true }).count();
      for (const [s, k] of TRES) {
        const t = aviso(s, k)[l];
        // Cada forma de cobro tiene sus entradas (lib/solicitudes-comun.ts): por medida, visita y pre-estimado; con presupuesto, visita y «hasta 3».
        const vistas = { area: ['visita', 'preestimado'], pres: ['visita', 'presupuestos'], fijo: ['visita'] }[k];
        for (const v of vistas) {
          await ir(`/n/${NEG}/${v}?s=${ids[s]}`, `${s}-${v}`);
          ok((await veces(t)) === 1, `${ancho} ${l}: el aviso ${s} sale en ${v}`, { url: p.url(), veces: await veces(t) });
        }
      }
      // La ficha: las marcas del trabajo.
      await ir(`/n/${NEG}?tab=svc&of=${ids['11']}`, 'ficha-marcas');
      const M = p.locator('[data-pieza="marcas"]').filter({ visible: true }).first(), mt = await M.innerText().catch(() => '');
      ok((es ? /registro de contratista/ : /contractor registration/).test(mt) && !/verific|verified/i.test(mt), `${ancho} ${l}: la marca se lee como dato del trabajo`, mt);
      // Belleza: el aviso, una vez.
      await ir(`/n/${BAR}/cita?s=${corte}`, 'belleza');
      const tb = es ? bell[3] : sql(`select notice->>'en' from service_templates where id = ${bell[0]}`);
      ok((await veces(tb.slice(0, 40))) <= 1, `${ancho} ${l}: en Belleza el aviso no sale dos veces`, await veces(tb.slice(0, 40)));
      // La urgencia: 911 primero, luego lo demás.
      await ir('/emergencia');
      await p.getByText(es ? /fuga/i : /leak/i).filter({ visible: true }).first().click().catch(() => {});
      await p.waitForTimeout(400);
      const y = async (loc) => (await loc.filter({ visible: true }).first().boundingBox().catch(() => null))?.y ?? -1;
      const y911 = await y(p.getByText(/911/)), yAv = await y(p.locator('[data-pieza="aviso-servicio"]'));
      ok(y911 >= 0 && yAv > y911, `${ancho} ${l}: la urgencia muestra las preguntas y el aviso, después del 911`, { y911, yAv });
      await p.screenshot({ path: path.join(CAP, `avisos-urgencia-${ancho}-${l}.png`), fullPage: true });
      await c.close();
    }
    ok(!err.length, 'sin errores en la página', err);
  } finally {
    await br.close();
    sql(`delete from items where name->>'es' like '${marca} %';
      update businesses set subcategory_ids = array(select jsonb_array_elements_text('${JSON.stringify(antes.subs)}'::jsonb)) where id = '${NEG}';
      ${Object.entries(antes.cat).map(([k, v]) => `update categories set catalog_on = ${v} where id = '${k}';`).join(' ')}
      ${Object.entries(antes.aviso ?? {}).map(([k, v]) => `update service_templates set notice = ${v ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : 'null'} where id = ${k};`).join(' ')}`);
  }
}

(async () => { await servidor(); await navegador(); console.log(`\n${fallas ? '✗' : '✓'} hogar-avisos: ${checks - fallas}/${checks}`); process.exit(fallas ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
