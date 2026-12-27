// 21 dic (mandato E de Auto, E-3) · Los arreglos de texto de A a D, vistos EN PANTALLA (teléfono 390 y escritorio 1280, deviceScaleFactor 2):
//   1. Ficha: un servicio por llanta de precio por medida dice «Pregunta el precio» (no «$25») y la hoja lleva «POR LLANTA».
//   2. La respuesta de una solicitud de llantas dice «1 las consigue» (plural de llantas).
//   3. Panel › Hoy: la solicitud de llantas lleva la cantidad («4 × Llanta 225/65R17») y Respondidas dice «NO LA TIENES» para un «no».
//   4. La cita confirmada dice «Confirmada por …» con su hora, no «~15 MIN».
//   5. La marca con su nombre («2020 Honda Civic») y la pieza real en una línea de apartado (linea_nombre).
//   6. Super Admin › Catálogo › Etiquetas de Auto: las tres etiquetas y su edición.
//   7. (revisión E) Un cambio del rótulo en Catálogo › Etiquetas de Auto se ve en la ficha del taller verificado, en los filtros de Auto y en el panel.
// Capturas (PRUEBAS_CAP_E3 = carpeta): e3-*.png. Uso: PRUEBAS_URL=… PRUEBAS_DB_CONT=… node pruebas/e2e/auto-e3-textos.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const { cargar } = require('../lib/ts-servidor.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const B = ENT.B, CAP = process.env.PRUEBAS_CAP_E3 || '', T = 'taller-hermanos-pena', DUENO = '5705550211', ADM = '5705550199';
const VISTAS = [{ k: 'iphone-15', w: 390, h: 844, mobile: true }, { k: 'escritorio-1280', w: 1280, h: 800, mobile: false }];
let fallas = 0;
const ok = (c, m) => { if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
const foto = async (p, nombre, V) => { if (!CAP) return; await p.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast] { display: none !important; }' }).catch(() => {}); await p.screenshot({ path: path.join(CAP, `e3-${nombre}-${V.k}.png`), fullPage: false }); };
const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
const espera = async (f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };
const marca = 'E3T' + Date.now();
const idDe = (nombre, archivo) => {
  const M = JSON.parse(require('fs').readFileSync(ENT.RAIZ + '/apps/web/.next/server/server-reference-manifest.json', 'utf8')).node;
  const e = Object.entries(M).find(([, v]) => v.exportedName === nombre && (!archivo || JSON.stringify(v).includes(archivo)));
  if (!e) throw new Error('acción sin id: ' + nombre); return e[0];
};
const accion = async (p, id, args) => {
  const r = await p.evaluate(async ([id, args]) => { const x = await fetch(location.pathname + location.search, { method: 'POST', headers: { 'Next-Action': id, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component' }, body: JSON.stringify(args) }); return x.text(); }, [id, args]);
  const l = r.split('\n').find((x) => /^1:/.test(x));
  try { return l ? JSON.parse(l.slice(2)) : null; } catch { return null; }
};

(async () => {
  // Si una corrida anterior se cortó antes de limpiar, su servicio no puede quedar a la venta: la ficha enseñaría ese y no el de ahora (CI 51355077000).
  sql(`update items set sell = false, removed_at = now() where business_id = '${T}' and name->>'es' ~ '^E3T[0-9]+ llantas nuevas$' and removed_at is null`);
  const uid = sql(`select user_id from business_members where business_id = '${T}' and kind = 'owner' limit 1`);
  const otro = sql(`select id from businesses where category_id = 'NEG-AUTO' and city_id = 'hzl' and id <> '${T}' and status = 'active' order by id limit 1`);
  const antes = sql(`select jsonb_build_object('mo', modules_on, 'st', status)::text from businesses where id = '${T}'`);
  // Revisión E · El taller es de la semilla y lo comparten otras pruebas (of4a: las formas de cobrar salen de sus subcategorías): todo vuelve como estaba.
  const subsAntes = sql(`select coalesce(array_to_json(subcategory_ids), '[]')::text from businesses where id = '${T}'`), planAntes = sql(`select plan from business_stats_cache where business_id = '${T}'`);
  const fvAntes = sql(`select coalesce(array_to_json(filter_values), '[]')::text from businesses where id = '${T}'`), etqAntes = sql(`select es || '|' || en from esp_etiquetas where clave = 'ase'`);
  const horas = sql(`select count(*) from business_hours where business_id = '${T}' and module = ''`);
  sql(`insert into business_hours (business_id, module, weekday, open, ranges) select '${T}', '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d where ${horas} = 0`);
  sql(`update businesses set status = 'active', modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])) where id = '${T}'`);
  sql(`insert into business_stats_cache (business_id, plan) values ('${T}', 'pro') on conflict (business_id) do update set plan = 'pro'`);
  sql(`update businesses set subcategory_ids = array(select distinct unnest(subcategory_ids || array['NEG-AUTO-13'])) where id = '${T}'`);
  const item = sql(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, descr, subcategory_id, sell, status) values ('${T}', 'svc', '{"es":"${marca} llantas nuevas","en":"${marca} new tires"}', 2500, 'goma', 45, '{"pm":true}', '[]', '{"es":"","en":""}', 'NEG-AUTO-13', true, 'live') returning id`).split('\n')[0];
  const nums = [];
  const pz = (num, targets, n = 4) => { nums.push(num);
    sql(`with r as (insert into service_requests (number, mode, user_id, city_id, category_id, rubro, form, respond_by, status) values ('${num}', 'pz', '${uid}', 'hzl', 'NEG-AUTO', 'auto', '{"pieza":"Llanta 225/65R17","medida":"225/65R17","n":${n},"pref":"cualquiera","llanta":{"medida":"225/65R17","n":${n},"pref":"cualquiera"},"svc":{"es":"${marca}","en":"${marca}"}}', now() + interval '1 day', 'answered') returning id) insert into request_targets (request_id, business_id, status, notified_at, answered_at, reply) select r.id, x.b, x.s, now() - interval '5 minutes', case when x.s = 'sent' then null else now() end /* lo más nuevo: si no, lo que otra prueba respondió en este taller lo manda a la página siguiente de Respondidas */, case when x.s = 'ten' then ('{"precio":12000,"cond":"nueva","gar":30,"hasta":"' || (now() + interval '1 day')::text || '"}')::jsonb end from r, (values ${targets}) x(b, s)`); };
  pz('Z-9' + String(Date.now()).slice(-6) + '1', `('${T}', 'sent')`);               // Hoy: 4 × Llanta
  pz('Z-9' + String(Date.now()).slice(-6) + '2', `('${T}', 'no')`);                 // Respondidas: no
  const numP = 'Z-9' + String(Date.now()).slice(-6) + '3'; pz(numP, `('${otro}', 'ten')`);  // la respuesta del cliente
  const cli = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ('+1${telefonoLibre('570555')}', now(), 'Eva', 'Texto', 'hzl', true) returning id`).split('\n')[0];
  const numC = 'C-8' + String(Math.floor(Math.random() * 90000) + 10000);
  const ITEM = sql(`select id from items where business_id = '${T}' and module = 'svc' and name->>'es' = 'Cambio de aceite' and removed_at is null order by id limit 1`);
  sql(`insert into operations (number, kind, city_id, business_id, user_id, member_id, status, scheduled_at, duration_min, buffer_min, details, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, sent_at, answered_at)
       select '${numC}', 'appointment', b.city_id, b.id, '${cli}', (select m.id from business_members m where m.business_id = b.id and m.status = 'active' order by m.id limit 1), 'confirmed', now() + interval '1 day', 60, 0,
              jsonb_build_object('rubro', 'auto', 'k', 'fijo', 'w', 'espera', 'sel', '{}'::jsonb, 'sms', false, 'svc', (select name from items where id = ${ITEM}), 'svcId', '${ITEM}', 'veh', jsonb_build_object('t', '2020 Honda Civic', 'size', 's', 'mi', 50000)),
              8900, 8900, 0, 'local', gen_random_uuid(), now() - interval '40 minutes', now() - interval '25 minutes' from businesses b where b.id = '${T}'`);
  const br = await chromium.launch();
  try {
    for (const V of VISTAS) {
      console.log(`\n${V.k}`);
      const nueva = async () => (await br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 2, isMobile: V.mobile, hasTouch: V.mobile, locale: 'es-US' })).newPage();
      // 1 · Ficha
      let p = await nueva();
      await p.goto(`${B}/n/${T}`, { timeout: 180000, waitUntil: 'networkidle' });
      const li = p.getByText(`${marca} llantas nuevas`).first();
      ok(await espera(async () => (await li.count()) > 0), `${V.k}: el servicio por llanta sale en la ficha`);
      const caja = li.locator('xpath=ancestor::div[.//*[@data-pm]][1]');
      const tl = await caja.innerText().catch(() => '');
      ok(/Pregunta el precio/.test(tl) && !/\$25/.test(tl), `${V.k}: la ficha dice «Pregunta el precio» y no «$25»`);
      await li.scrollIntoViewIfNeeded(); await foto(p, 'ficha-pregunta-el-precio', V);
      await li.click(); ok(await espera(async () => /POR LLANTA/.test(await texto(p))), `${V.k}: la hoja del servicio dice «POR LLANTA»`);
      await foto(p, 'hoja-por-llanta', V); await p.context().close();
      // 2 · Respuesta con su plural
      p = await nueva(); await entrar(p, DUENO);
      await p.goto(`${B}/pre/${numP}`, { timeout: 180000, waitUntil: 'networkidle' });
      const okp = await espera(async () => /1 las consigue/.test(await texto(p))); if (!okp) console.log('   texto:', (await texto(p)).slice(0, 700)); ok(okp, `${V.k}: la respuesta dice «1 las consigue»`);
      await foto(p, 'respuesta-plural', V);
      // 3 · Hoy del panel
      await p.goto(`${B}/panel/${T}/hoy`, { timeout: 180000, waitUntil: 'networkidle' });
      ok(await espera(async () => /4 × Llanta 225\/65R17/.test(await texto(p))), `${V.k}: Hoy dice «4 × Llanta 225/65R17»`);
      await foto(p, 'hoy-cantidad-llantas', V);
      ok(await espera(async () => /NO LA TIENES/i.test(await texto(p))), `${V.k}: Respondidas dice «NO LA TIENES»`);
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await foto(p, 'respondidas-no', V);
      await p.context().close();
      // 4 · Cita confirmada con su hora
      p = await nueva(); await entrar(p, sql(`select substr(phone, 3) from users where id = '${cli}'`));
      await p.goto(`${B}/cita/${numC}`, { timeout: 180000, waitUntil: 'networkidle' });
      const tc = await texto(p);
      ok(/Confirmada por/.test(tc) && !/~\d+ MIN/i.test(tc), `${V.k}: «Confirmada por …» sin «~15 MIN»`);
      ok(/Confirmada por[^]{0,60}\d{1,2}:\d{2}\s?(AM|PM)/i.test(tc), `${V.k}: «Confirmada por …» lleva su hora`);
      await foto(p, 'cita-confirmada-hora', V); await p.context().close();
      // 6 · Catálogo › Etiquetas de Auto
      p = await nueva(); await entrar(p, ADM);
      await p.goto(`${B}/admin/catalogo?tab=etq`, { timeout: 180000, waitUntil: 'networkidle' });
      const ta = await texto(p);
      ok(/Certificación ASE/.test(ta) && /Inspector autorizado por el estado/.test(ta) && /Trabaja con seguros/.test(ta), `${V.k}: Catálogo › Etiquetas de Auto muestra las tres etiquetas`);
      await foto(p, 'catalogo-etiquetas', V); await p.context().close();
    }
    // 7 · Etiquetas de Auto: el rótulo que escribe el Super Admin se ve donde se pinta (una lectura por petición), no el texto fijo
    sql(`update businesses set filter_values = array(select distinct unnest(filter_values || array['ase'])) where id = '${T}'`);
    {
      const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' })).newPage();
      await entrar(p, ADM); await p.goto(`${B}/admin/catalogo?tab=etq`, { timeout: 180000, waitUntil: 'networkidle' });
      const nuevo = 'ASE ' + marca.slice(-5);
      const r = await accion(p, idDe('etiquetaGuardar', 'acciones-catalogo'), ['ase', `es: ${nuevo} certificado · en: ${nuevo} certified`]);
      ok(r && r.ok === true, 'Catálogo › Etiquetas de Auto guarda el rótulo nuevo de ASE');
      const ficha = await (await p.request.get(`${B}/n/${T}`)).text();
      ok(ficha.includes(`${nuevo} certificado`) && !ficha.includes('Certificación ASE'), 'la ficha del taller verificado dice el rótulo nuevo (no «Certificación ASE»)');
      const fic = await (await p.request.get(`${B}/c/auto`)).text();
      ok(fic.includes(`${nuevo} certificado`), 'los filtros de Auto dicen el rótulo nuevo');
      await p.context().close();
    }
    // 5 · La marca con su nombre y la pieza real
    const C = cargar('apps/web/lib/catalogo-auto-comun.ts');
    ok(C.vehiculoTexto(2020, 'honda', 'Civic') === '2020 Honda Civic', 'la marca se escribe con su nombre: «2020 Honda Civic»');
    // 22 dic · Auxilio en carretera: el vehículo guardado sale con la marca escrita, no con su clave («honda»).
    const veh = sql(`insert into user_vehicles (user_id, year, make, model, mileage, size, is_default) values ('${cli}', 2020, 'honda', 'Civic', 1000, 'c', true) returning id`).split('\n')[0];
    {
      const p = await (await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' })).newPage();
      await entrar(p, sql(`select substr(phone, 3) from users where id = '${cli}'`)); await p.goto(`${B}/emergencia?r=auto`, { timeout: 180000, waitUntil: 'networkidle' });
      const t = await texto(p);
      ok(/2020 Honda Civic/.test(t) && !/2020 honda/.test(t), 'auxilio en carretera dice «2020 Honda Civic»');
      await foto(p, 'auxilio-marca', VISTAS[0]); await p.context().close();
    }
    sql(`update user_vehicles set removed_at = now() where id = '${veh}'`);
    const op = sql(`select id from operations where number = '${numC}'`);
    sql(`update operations set details = details || '{"pz":true,"pieza":"Llanta 225/65R17"}'::jsonb where id = ${op}`);
    sql(`insert into operation_lines (operation_id, item_id, name, qty, unit_price_cents, line_total_cents, tax_pct) values (${op}, null, '{"es":"Pieza","en":"Part"}', 1, 100, 100, 0)`);
    ok(sql(`select linea_nombre(item_id, name, operation_id)->>'es' from operation_lines where operation_id = ${op}`) === 'Llanta 225/65R17', 'la línea de un apartado de pieza dice la pieza (recibos, disputas y reseñas), no «Pieza»');
  } finally {
    await br.close();
    sql(`update businesses set filter_values = array(select json_array_elements_text('${fvAntes}'::json)) where id = '${T}'`);
    const a0 = JSON.parse(antes);
    sql(`update businesses set subcategory_ids = array(select json_array_elements_text('${subsAntes}'::json)), modules_on = array(select json_array_elements_text('${JSON.stringify(a0.mo)}'::json)), status = '${a0.st}' where id = '${T}'`);
    if (planAntes) sql(`update business_stats_cache set plan = '${planAntes}' where business_id = '${T}'`);
    if (horas === '0') sql(`delete from business_hours where business_id = '${T}' and module = ''`);
    const [ees, een] = etqAntes.split('|'); sql(`update esp_etiquetas set es = '${ees.replace(/'/g, "''")}', en = '${een.replace(/'/g, "''")}' where clave = 'ase'`);
    sql(`update items set sell = false, removed_at = now() where id = ${item}`);
    sql(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where number = '${numC}'`);
    sql(`update service_requests set status = 'cancelled' where number = any(array['${nums.join("','")}'])`);
  }
  console.log(fallas ? `\n${fallas} falla(s)` : '\nauto-e3-textos: todo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
