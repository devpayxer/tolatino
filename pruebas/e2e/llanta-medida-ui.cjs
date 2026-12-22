// 21 dic (C-2b, segunda parte, encargo C1) · Las PANTALLAS de llantas por medida, con un navegador real (teléfono 390×844 y escritorio 1280×800, deviceScaleFactor 2)
// contra el servidor servido (PRUEBAS_URL) y la base de pruebas (PRUEBAS_DB_CONT). Crea sus servicios, su cuenta con vehículo (225/65R17) y, al terminar, los retira
// (sell = false, removed_at = now(), citas canceladas, solicitud cerrada, sesión cerrada): nada se borra. Comparado con Discount Tire y Tire Rack (medida con «dónde
// se lee», cantidad, precio por llanta instalada).
//   1. Booking de un servicio por llanta: «Medida de tus llantas» precargada con la del vehículo, «No la sé», ayuda de dónde se lee; una medida mala muestra el error
//      del servidor tal cual; con «P225 65 17» la cita guarda 225/65R17 (y «No la sé» no guarda medida).
//   2. Ficha: un servicio con «precio según la medida» dice «Preguntar precio» y «El precio depende de la medida», no «Reservar»; la hoja lleva a la página de pieza.
//   3. Formulario de llanta: medida (precargada, obligatoria), cantidad 1-6, Nuevas / Usadas / Me da igual; sin pieza, parte, lado ni VIN; el servidor escribe «Llanta 225/65R17».
//   4. Panel: la solicitud dice «4 llantas · 225/65R17 · Nuevas» y el precio se pide POR LLANTA instalada; el servicio conserva pm al guardarlo y su fila lleva el chip.
//   5. Respuesta y apartado del cliente: «$120 por llanta» y «4 llantas = $480»; el apartado repite precio por llanta y total.
// Capturas (si PRUEBAS_CAP_LLANTA trae una carpeta): c2b2-*.png (teléfono y escritorio).
// Uso: PRUEBAS_URL=http://localhost:3130 PRUEBAS_DB_CONT=tlc1-db PRUEBAS_DB_PUERTO=5434 PRUEBAS_SALIDA=/tmp/tl-c1 PRUEBAS_CAP_LLANTA=docs/capturas/c2b2 node pruebas/e2e/llanta-medida-ui.cjs
const path = require('path');
const ENT = require('../lib/entorno.cjs');
const tel = require('../lib/telefono-libre.cjs');
const { chromium } = require('playwright');
const { Client } = require(path.join(__dirname, '..', '..', 'apps/web/node_modules/pg'));

const B = ENT.B, T = 'taller-hermanos-pena', OTRO = 'llantera-el-cibao', DUENO = '5705550211';
const CAP = process.env.PRUEBAS_CAP_LLANTA || '';
let n = 0, fallas = 0;
const ok = (x, m) => { n++; if (x) console.log('  ✓', m); else { fallas++; console.log('  ✗', m); } };
const parte = (m) => console.log(`\n${m}`);
const VISTAS = [{ k: 'telefono', w: 390, h: 844, mobile: true }, { k: 'escritorio', w: 1280, h: 800, mobile: false }];

(async () => {
  const C = new Client({ connectionString: ENT.DBURL });
  await C.connect();
  const q = async (t, p) => (await C.query(t, p)).rows;
  const v1 = async (t, p) => (await q(t, p))[0];
  const t0 = await tel.telNuevo((x, p) => v1(x, p));
  const yo = (await v1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Prueba', 'Medida', 'hzl', true) returning id::text as id`, [t0])).id;
  await q(`insert into user_vehicles (user_id, year, make, model, veh_type, size, tire_size, is_default) values ($1::uuid, 2017, 'toyota', 'Corolla', 's', 'c', '225/65R17', true)`, [yo]);
  // Los dos negocios de la prueba: abiertos, activos, Pro, para cualquier carro (los candidatos de «Preguntar precio» salen de ahí).
  // Lo que esta prueba cambia de la semilla (horarios, estado, plan, especialidades) se guarda antes y se devuelve en el finally: la prueba que corra después lo encuentra como estaba.
  const antes = {
    horas: (await q(`select * from business_hours where business_id = any($1::text[]) and module = ''`, [[T, OTRO]])),
    negocios: (await q(`select id, status, city_id, temp_closed_until, closed_on, modules_off, modules_on, category_attrs, subcategory_ids from businesses where id = any($1::text[])`, [[T, OTRO]])),
    plan: (await q(`select business_id, plan from business_stats_cache where business_id = any($1::text[])`, [[T, OTRO]])),
  };
  for (const b of [T, OTRO]) {
    await q(`delete from business_hours where business_id = $1 and module = ''`, [b]);
    await q(`insert into business_hours (business_id, module, weekday, open, ranges) select $1, '', d, true, '[["00:00","24:00"]]'::jsonb from generate_series(0, 6) d`, [b]);
    await q(`update businesses set status = 'active', city_id = 'hzl', temp_closed_until = null, closed_on = null, modules_off = '{}'::jsonb, modules_on = array(select distinct unnest(modules_on || array['svc', 'citas'])),
               category_attrs = coalesce(category_attrs, '{}'::jsonb) - 'veh' - 'mk' where id = $1`, [b]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'pro') on conflict (business_id) do update set plan = 'pro'`, [b]);
  }
  await q(`update businesses set subcategory_ids = array(select distinct unnest(subcategory_ids || array['NEG-AUTO-13'])) where id = $1`, [T]);
  const svc = async (b, nombre, k, cents, a, sub) => (await v1(`insert into items (business_id, module, name, price_cents, svc_kind, duration_min, svc_attrs, svc_opts, descr, subcategory_id, section_id, sell, status) values ($1, 'svc', $2::jsonb, $3, $4, 45, $5::jsonb, '[]'::jsonb, '{"es":"","en":""}'::jsonb, $6, (select section_id from items where business_id = $1 and module = 'svc' and section_id is not null and removed_at is null order by id limit 1), true, 'live') returning id::text as id`,
    [b, JSON.stringify({ es: nombre, en: nombre }), cents, k, JSON.stringify(a), sub])).id;
  const gomaId = await svc(T, 'Prueba montaje por llanta MED', 'goma', 2500, {}, null);
  const pmId = await svc(T, 'Prueba llantas nuevas instaladas MED', 'goma', 2500, { pm: true }, 'NEG-AUTO-13');
  const pmOtro = await svc(OTRO, 'Prueba llantas del otro MED', 'goma', 9000, { pm: true }, 'NEG-AUTO-13');
  let restaurado = false;
  const restaurar = async () => {
    if (restaurado) return; restaurado = true;
    try {
      await q(`update items set sell = false, removed_at = now() where id in ($1::bigint, $2::bigint, $3::bigint)`, [gomaId, pmId, pmOtro]);
      await q(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now() where user_id = $1::uuid and status in ('pending', 'confirmed')`, [yo]);
      await q(`update service_requests set status = 'cancelled' where user_id = $1::uuid and status not in ('cancelled', 'closed', 'expired')`, [yo]).catch(() => undefined);
      await q(`update user_vehicles set removed_at = now() where user_id = $1::uuid and removed_at is null`, [yo]);
      await q(`update sessions set signed_out_at = now() where user_id = $1::uuid and signed_out_at is null`, [yo]);
      await q(`delete from business_hours where business_id = any($1::text[]) and module = ''`, [[T, OTRO]]);
      if (antes.horas.length) await q(`insert into business_hours select * from jsonb_populate_recordset(null::business_hours, $1::jsonb)`, [JSON.stringify(antes.horas)]);
      for (const x of antes.negocios) await q(`update businesses set status = $2, city_id = $3, temp_closed_until = $4, closed_on = $5, modules_off = $6::jsonb, modules_on = $7::text[], category_attrs = $8::jsonb, subcategory_ids = $9::text[] where id = $1`,
        [x.id, x.status, x.city_id, x.temp_closed_until, x.closed_on, JSON.stringify(x.modules_off), x.modules_on, JSON.stringify(x.category_attrs), x.subcategory_ids]);
      for (const b of [T, OTRO]) { const x = antes.plan.find((y) => y.business_id === b); if (x) await q(`update business_stats_cache set plan = $2 where business_id = $1`, [b, x.plan]); else await q(`delete from business_stats_cache where business_id = $1`, [b]); }
    } catch (e) { console.log('  ✗ no se pudo dejar la base como estaba:', e.message); fallas++; }
  };
  for (const sg of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sg, () => { restaurar().finally(() => process.exit(130)); });

  const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
  const entrar = async (p, telefono) => {
    await p.goto(B + '/entrar', { waitUntil: 'domcontentloaded', timeout: 180000 });
    await q(`delete from otp_codes where phone = $1`, ['+1' + telefono]);
    const a = await api(p, '/api/cuenta/codigo', { telefono });
    await api(p, '/api/cuenta/verificar', { telefono, codigo: a.codigoPrueba });
  };
  const foto = async (p, nombre, V) => {
    if (!CAP) return;
    await p.addStyleTag({ content: 'nextjs-portal, [data-nextjs-toast], [data-nextjs-dev-tools-button] { display: none !important; }' }).catch(() => {});
    await p.screenshot({ path: path.join(CAP, `c2b2-${nombre}-${V.k}.png`), fullPage: false });
  };
  const ir = (p, u) => p.goto(B + u, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const br = await chromium.launch();
  const ctx = async (V) => br.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 2, isMobile: V.mobile, hasTouch: V.mobile });
  try {
    const tel10 = t0.replace(/^\+1/, '');
    const [M, E] = VISTAS;
    const cm = await ctx(M), p = await cm.newPage();
    await entrar(p, tel10);

    parte('1. Booking de un servicio por llanta: la medida');
    await ir(p, `/n/${T}/visita?s=${gomaId}`);
    const campo = p.locator('input[data-medida]:visible').first();
    await campo.waitFor({ timeout: 180000 });
    ok(await p.getByText('MEDIDA DE TUS LLANTAS').first().isVisible(), 'sale «Medida de tus llantas» junto a la cantidad');
    ok(await p.locator('[data-cant]:visible').first().isVisible(), 'la cantidad sigue ahí');
    ok((await campo.inputValue()) === '225/65R17', `precargada con la del vehículo («${await campo.inputValue()}»)`);
    ok(await p.getByText(/Está en el costado de la llanta/).first().isVisible(), 'la ayuda dice dónde se lee en el costado');
    ok(await p.getByRole('button', { name: 'No la sé' }).first().isVisible(), 'trae «No la sé»');
    await p.getByRole('button', { name: 'No la sé' }).first().click();
    ok(await campo.isDisabled() && (await campo.inputValue()) === '', '«No la sé» deja el campo vacío y apagado');
    await p.getByRole('button', { name: 'No la sé' }).first().click();
    await campo.fill('P225 65 17');
    await foto(p, 'booking-medida', M);
    const sigue = p.locator('button:visible, [role="button"]:visible', { hasText: 'Continuar' }).first();
    const horaLibre = async () => {
      await sigue.click();
      const libre = p.locator('[role="radio"]:visible:not([aria-disabled="true"])').filter({ hasText: /^\d{1,2}:\d{2} (AM|PM)$/ }).first();
      await libre.waitFor({ timeout: 180000 }); await libre.click();
      await p.locator('[role="radio"][aria-checked="true"]:visible').filter({ hasText: /^\d{1,2}:\d{2} (AM|PM)$/ }).first().waitFor({ timeout: 30000 });
      await sigue.click();
    };
    await horaLibre();
    ok(await p.getByText('4 llantas · 225/65R17').first().isVisible(), 'el resumen dice «4 llantas · 225/65R17» (la medida normalizada)');
    // Una medida mala: el servidor la rechaza y el error sale tal cual.
    await p.getByRole('button', { name: /Atrás|Volver|Back/ }).first().click().catch(() => undefined);
    await ir(p, `/n/${T}/visita?s=${gomaId}`);
    await p.locator('input[data-medida]:visible').first().fill('abc');
    await horaLibre();
    await p.locator('button:visible, [role="button"]:visible', { hasText: /Confirmar cita|Enviar solicitud/ }).first().click();
    await p.getByText(/Revisa la medida de tus llantas/).first().waitFor({ timeout: 120000 });
    ok(true, 'con «abc» el error del servidor sale tal cual: «Revisa la medida de tus llantas…»');
    await p.locator('button:visible, [role="button"]:visible', { hasText: /^Atrás$|^Volver$/ }).first().click().catch(() => undefined);
    await ir(p, `/n/${T}/visita?s=${gomaId}`);
    const c2 = p.locator('input[data-medida]:visible').first(); await c2.waitFor({ timeout: 180000 });
    await c2.fill('P225 65 17');
    await horaLibre();
    await p.locator('button:visible, [role="button"]:visible', { hasText: /Confirmar cita|Enviar solicitud/ }).first().click();
    await p.waitForURL(/\/cita\/C-\d+/, { timeout: 180000 });
    const num = /\/cita\/(C-\d+)/.exec(p.url())[1];
    const cita = await v1(`select o.details->>'medida' as m, o.details->>'n' as n, (select tire_size from user_vehicles where user_id = $2::uuid and removed_at is null limit 1) as v from operations o where o.number = $1`, [num, yo]);
    ok(cita && cita.m === '225/65R17' && cita.n === '4', `la cita guarda la medida normalizada 225/65R17 y 4 llantas (${cita && cita.m}, ${cita && cita.n})`);
    await p.getByText('4 llantas').first().waitFor({ timeout: 120000 });

    // Escritorio: el Booking con medida (sin enviar).
    const ce = await ctx(E), e = await ce.newPage();
    await entrar(e, tel10);
    await ir(e, `/n/${T}/visita?s=${gomaId}`);
    await e.locator('input[data-medida]:visible').first().waitFor({ timeout: 180000 });
    await foto(e, 'booking-medida', E);

    parte('2. Ficha: «Preguntar precio» y «El precio depende de la medida»');
    for (const V of VISTAS) {
      const pg = V === M ? p : e;
      await ir(pg, `/n/${T}?tab=svc`);
      const fila = pg.locator('[data-pm]:visible').first();
      await fila.waitFor({ timeout: 180000 });
      ok(/El precio depende de la medida/.test(await fila.innerText()), `${V.k}: la fila dice «El precio depende de la medida»`);
      const nombre = pg.getByText('Prueba llantas nuevas instaladas MED').first();
      const boton = pg.getByRole('button', { name: 'Preguntar precio' }).first();
      ok(await boton.isVisible(), `${V.k}: el botón de la fila dice «Preguntar precio»`);
      await fila.evaluate((x) => x.scrollIntoView({ block: 'center' }));
      await foto(pg, 'ficha-preguntar-precio', V);
      await nombre.click();
      await pg.locator('[role="dialog"] [data-pm]').first().waitFor({ timeout: 60000 });
      const hoja = pg.locator('[role="dialog"]').first();
      await foto(pg, 'ficha-hoja-preguntar-precio', V);
      const th = await hoja.innerText();
      ok(/Preguntar precio/.test(th) && !/Reservar/.test(th) && /El precio depende de la medida/.test(th), `${V.k}: la hoja ofrece «Preguntar precio», no «Reservar», y explica por qué`);
      if (V === M) {
        await hoja.getByRole('button', { name: 'Preguntar precio' }).last().click();
        await p.waitForURL(new RegExp(`/n/${T}/pieza\\?s=${pmId}`), { timeout: 120000 });
        ok(true, 'lleva a la página de pieza con ese servicio');
      }
    }
    // El servicio de siempre (sin pm) sigue reservándose.
    await ir(p, `/n/${T}?tab=svc`);
    await p.getByText('Prueba montaje por llanta MED').first().waitFor({ timeout: 180000 });
    ok((await p.locator('[data-pm]:visible').count()) === 1, 'solo el servicio pm lleva la línea; el de siempre no');

    parte('3. Formulario de llanta');
    await ir(p, `/n/${T}/pieza?s=${pmId}`);
    const med = p.locator('input[data-medida]:visible').first();
    await med.waitFor({ timeout: 180000 });
    ok(await p.getByText('¿Qué llantas necesitas?').first().isVisible() && (await med.inputValue()) === '225/65R17', 'pide la medida, precargada con la del vehículo');
    ok((await p.getByLabel('Pieza', { exact: true }).count()) === 0 && (await p.getByLabel('VIN').count()) === 0 && (await p.getByLabel('Número de parte').count()) === 0, 'sin pieza, número de parte ni VIN');
    ok(await p.getByText(/No escribas direcciones ni teléfonos/).first().isVisible(), 'el aviso «No escribas direcciones ni teléfonos» sigue');
    const mas = p.locator('[data-cant]:visible').first().getByRole('button', { name: 'Una más' }), menos = p.locator('[data-cant]:visible').first().getByRole('button', { name: 'Una menos' });
    for (let i = 0; i < 4; i++) await mas.click();
    ok((await p.locator('[data-cant]:visible').first().innerText()).includes('6'), 'la cantidad llega a 6 y no pasa');
    await menos.click(); await menos.click();
    ok(/Escribe la medida|Elige nuevas/.test(await p.locator('body').innerText()), 'falta elegir nuevas, usadas o me da igual: el botón lo dice');
    await p.getByRole('button', { name: 'Nuevas' }).click();
    const envia = p.getByRole('button', { name: 'Preguntar precio' }).last();
    await p.waitForFunction(() => [...document.querySelectorAll('button, [role="button"]')].some((b) => b.textContent.trim() === 'Preguntar precio' && !b.disabled && b.getAttribute('aria-disabled') !== 'true'), null, { timeout: 20000 }).catch(async () => { console.log('  · TE FALTA:', (await p.locator('body').innerText()).replace(/\s+/g, ' ').match(/TE FALTA.{0,200}/)?.[0], await p.getByRole('button', { name: 'Preguntar precio' }).last().evaluate((x) => x.outerHTML.slice(0, 300))); throw new Error('el botón no se habilita'); });
    await foto(p, 'formulario-llanta', M);
    await ir(e, `/n/${T}/pieza?s=${pmId}`);
    await e.locator('input[data-medida]:visible').first().waitFor({ timeout: 180000 });
    await foto(e, 'formulario-llanta', E);
    await envia.click();
    await p.waitForURL(/\/pre\/Z-\d+/, { timeout: 180000 });
    const Z = /\/pre\/(Z-\d+)/.exec(p.url())[1];
    const f = await v1(`select form->>'pieza' as pieza, form->>'medida' as medida, form->>'n' as n, form->>'pref' as pref from service_requests where number = $1`, [Z]);
    ok(f && f.pieza === 'Llanta 225/65R17' && f.medida === '225/65R17' && f.n === '4' && f.pref === 'nueva', `el servidor guarda «Llanta 225/65R17», 4, nueva (${JSON.stringify(f)})`);

    parte('4. Panel: el negocio responde');
    const dm = await ctx(M), d = await dm.newPage();
    await entrar(d, DUENO);
    const abrir = async (pg) => { await ir(pg, `/panel/${T}/hoy?det=sol:${Z}`); await pg.getByText(`#${Z}`).first().waitFor({ timeout: 180000 }); };
    await abrir(d);
    await d.getByText('4 llantas · 225/65R17 · Nuevas').first().waitFor({ timeout: 60000 });
    ok(true, 'el panel dice «4 llantas · 225/65R17 · Nuevas»');
    await d.getByRole('button', { name: 'Mandar respuesta' }).first().click();
    const lp = d.getByLabel('PRECIO POR LLANTA INSTALADA · DÓLARES').first();
    await lp.waitFor({ timeout: 60000 });
    ok(true, 'la etiqueta del precio dice «Precio por llanta instalada»');
    await lp.fill('120'); await d.getByLabel('GARANTÍA · DÍAS').first().fill('365');
    await foto(d, 'panel-respondiendo', M);
    const de = await (await ctx(E)).newPage();
    await entrar(de, DUENO); await abrir(de);
    await de.getByText('4 llantas · 225/65R17 · Nuevas').first().waitFor({ timeout: 60000 });
    // Si algo tapa el botón (la nocturna en iPad lo vio con el motor de Safari), se dice qué hay ahí y queda la captura junto a la salida de la prueba.
    const btn = de.getByRole('button', { name: 'Mandar respuesta' }).first();
    try { await btn.click(); } catch (e) {
      console.log('  · botón tapado:', JSON.stringify(await btn.evaluate((b) => { const r = b.getBoundingClientRect(), a = b.closest('aside')?.getBoundingClientRect(), x = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { boton: [r.x, r.y, r.width, r.height], detalle: a && [a.x, a.y, a.width, a.height], ventana: [innerWidth, innerHeight], scroll: [scrollY, document.documentElement.scrollHeight], encima: x && x.outerHTML.slice(0, 200) }; }).catch(() => null)));
      // ¿La ventana baja por dentro? Con la app tal cual, y con la rueda del ratón (lo que hace una persona).
      const mide = () => btn.evaluate((b) => { const d = b.closest('[role="dialog"]'); if (!d) return null; const a = d.scrollTop; d.scrollTop = 9999; const max = d.scrollTop, y = b.getBoundingClientRect().y, h = document.elementFromPoint(b.getBoundingClientRect().x + 40, y + 20); return { antes: a, alto: d.clientHeight, contenido: d.scrollHeight, baja: max, botonY: y, bajoElPunto: h && h.textContent.slice(0, 40), foco: document.activeElement?.tagName }; }).catch((x) => String(x));
      console.log('  · la ventana:', JSON.stringify(await mide())); await de.waitForTimeout(600);
      console.log('  · 600 ms después:', JSON.stringify(await btn.evaluate((b) => ({ scroll: b.closest('[role="dialog"]')?.scrollTop, y: b.getBoundingClientRect().y })).catch(() => null)));
      await de.mouse.move(600, 500).catch(() => undefined); await de.mouse.wheel(0, 900).catch((x) => console.log('  · sin rueda:', String(x).slice(0, 80))); await de.waitForTimeout(600);
      console.log('  · con la rueda:', JSON.stringify(await btn.evaluate((b) => ({ scroll: b.closest('[role="dialog"]')?.scrollTop, y: b.getBoundingClientRect().y })).catch(() => null)));
      console.log('  · clic directo:', await btn.click({ timeout: 5000 }).then(() => 'sí', (x) => 'no · ' + String(x).split('\n')[0].slice(0, 120)));
      await de.screenshot({ path: path.join(ENT.OUT ?? process.env.TMPDIR ?? '/tmp', 'llanta-boton-tapado.png') }).catch(() => undefined);
      throw e;
    }
    await de.getByLabel('PRECIO POR LLANTA INSTALADA · DÓLARES').first().fill('120'); await de.getByLabel('GARANTÍA · DÍAS').first().fill('365');
    await foto(de, 'panel-respondiendo', E);
    const mandada = de.waitForResponse((x) => x.request().method() === 'POST' && !!x.request().headers()['next-action'], { timeout: 60000 });
    await de.getByRole('button', { name: 'Mandar respuesta' }).last().click();
    await mandada; await de.waitForLoadState('networkidle');
    const r = await v1(`select t.status as st, t.reply->>'precio' as precio from request_targets t join service_requests r on r.id = t.request_id where r.number = $1 and t.business_id = $2`, [Z, T]);
    ok(r && r.st === 'ten' && r.precio === '12000', `la respuesta queda: la tiene, $120 por llanta (${JSON.stringify(r)})`);

    // Oficios del panel: el chip, la nota y que guardar conserve pm.
    await ir(de, `/panel/${T}/vendes/servicios`);
    await de.getByText('Prueba llantas nuevas instaladas MED').first().waitFor({ timeout: 180000 });
    ok(await de.getByText('EL PRECIO DEPENDE DE LA MEDIDA').first().isVisible(), 'en Oficios del panel, el chip «El precio depende de la medida»');
    await foto(de, 'panel-oficios-chip', E);
    await ir(de, `/panel/${T}/vendes/servicios?det=of:${pmId}`);
    await de.getByText(/El precio depende de la medida: el cliente te pregunta/).first().waitFor({ timeout: 180000 });
    const nom = de.getByLabel('NOMBRE', { exact: true }).first();
    await nom.fill('Prueba llantas nuevas instaladas MED v2');
    const guardado = de.waitForResponse((x) => x.request().method() === 'POST' && !!x.request().headers()['next-action'], { timeout: 60000 });
    guardado.catch(() => undefined);
    await de.getByRole('button', { name: 'Guardar', exact: true }).last().click();
    await guardado; await de.waitForLoadState('networkidle');
    const a = await v1(`select svc_attrs->>'pm' as pm, svc_kind as k from items where id = $1::bigint`, [pmId]);
    ok(a && a.pm === 'true' && a.k === 'goma', `guardar el servicio conserva «precio según la medida» (pm ${a && a.pm})`);

    parte('5. Respuesta y apartado del cliente');
    for (const V of VISTAS) {
      const pg = V === M ? p : e;
      await ir(pg, `/pre/${Z}`);
      await pg.locator('[data-por-llanta]').first().waitFor({ timeout: 180000 });
      const t = await pg.locator('body').innerText();
      ok(/\$120/.test(t) && /por llanta/.test(t), `${V.k}: la respuesta dice «$120 por llanta»`);
      ok(/4 llantas = \$480 instaladas/.test(t), `${V.k}: y «4 llantas = $480 instaladas»`);
      ok(/MEDIDA/.test(t) && /225\/65R17/.test(t), `${V.k}: la solicitud repite la medida`);
      await foto(pg, 'respuesta-por-llanta', V);
    }
    await ir(p, `/pre/${Z}/apartar?n=${encodeURIComponent(T)}`);
    await p.locator('[data-por-llanta]').first().waitFor({ timeout: 180000 });
    const ta = await p.locator('body').innerText();
    ok(/\$120 por llanta · 4 llantas/.test(ta) && /\$480/.test(ta), 'el apartado dice «$120 por llanta · 4 llantas» y el total $480');
    await foto(p, 'apartar-llantas', M);
    await ir(e, `/pre/${Z}/apartar?n=${encodeURIComponent(T)}`);
    await e.locator('[data-por-llanta]').first().waitFor({ timeout: 180000 });
    await foto(e, 'apartar-llantas', E);
  } catch (err) { fallas++; console.log('  ✗ excepción:', (err && err.stack) || err); }
  finally { await restaurar(); await br.close(); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} llanta-medida-ui: ${n - fallas}/${n}`);
  process.exit(fallas ? 1 : 0);
})();
