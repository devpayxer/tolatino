// 24 dic · Belleza · Qué precio manda según cómo trabaja el salón. Con sillas rentadas, el de cada silla; con empleados o a comisión, el del negocio, aunque el de la silla siga guardado.
//   Antes de cambiar, el panel enseña qué precios cambian (teléfono en español, computadora en inglés) y el servidor no cambia nada si no es lo que se vio. Lo ya reservado no se toca.
//   Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/modelo-precios.cjs
const { chromium } = require('playwright');
const { B, OUT } = require('../lib/entorno.cjs');
const { entrarComo, negocioSinDueno, sql, telLibre } = require('../lib/negocio-nuevo.cjs');
const { panelAcciones } = require('../lib/panel-acciones.cjs'), { cargarApp } = require('../lib/ts-servidor.cjs');
let n = 0; const ok = (x, m) => { if (!x) throw new Error('ASSERT ' + m); n++; console.log('  ✓', m); };
const texto = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')), hasta = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
(async () => {
  const br = await chromium.launch(), C = cargarApp('apps/web/lib/citas.ts'), P = panelAcciones();
  try {
    for (const [lang, vp] of [['es', { width: 390, height: 844 }], ['en', { width: 1280, height: 900 }]]) {
      const T = (a, b) => (lang === 'es' ? a : b), D = negocioSinDueno('barberia-el-primo', 'Modelo'), BIZ = D.id, tel = telLibre();
      const c = await br.newContext({ viewport: vp, deviceScaleFactor: 2 }); await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await entrarComo(p, tel, { nombre: 'Duena', apellido: 'Modelo' }); const U = sql(`select id from users where phone = '+1${tel}'`); sql(`update users set lang = '${lang}' where id = '${U}'`);
      sql(`update businesses set owner_user_id = '${U}', svc_model = 'chair', modules_on = array['svc','citas','staff'] where id = '${BIZ}'`);
      const M = (nom, kind, seat, u = null) => sql(`insert into business_members (business_id, user_id, kind, display_name, panel_access, status, chair_seat, chair_deposit_cents, chair_auto) values ('${BIZ}', ${u ? `'${u}'` : 'null'}, '${kind}', '${nom}', '${u ? '{all}' : '{}'}', 'active', ${seat}, 700, true) returning id`).split('\n')[0];
      const luis = M('Luis Modelo', 'owner', 1, U), kel = M('Kelvin Modelo', 'renter', 2), sec = sql(`insert into item_sections (business_id, module, name) values ('${BIZ}', 'svc', '{"es":"Cortes","en":"Cuts"}') returning id`).split('\n')[0];
      const svc = (es, en, cents) => sql(`insert into items (business_id, module, section_id, name, price_cents, duration_min) values ('${BIZ}', 'svc', ${sec}, '{"es":"${es}","en":"${en}"}', ${cents}, 30) returning id`).split('\n')[0];
      const fade = svc('Fade', 'Fade', 2000), barba = svc('Barba', 'Beard', 1500);
      sql(`insert into staff_services (member_id, item_id, price_cents) values ('${luis}', ${fade}, 2000), ('${kel}', ${fade}, 3500), ('${luis}', ${barba}, null), ('${kel}', ${barba}, 1800)`);
      const precios = async () => { const x = await C.citasPublica(BIZ, null); return x.servicios.flatMap((s) => s.hacen.map((h) => `${s.name.es}:${h.id === kel ? 'K' : 'L'}:${h.cents}`)).sort().join(' '); }, guardado = () => sql(`select string_agg(coalesce(price_cents::text, '-'), ',' order by item_id, member_id = '${kel}') from staff_services where item_id in (${fade}, ${barba})`);
      const modelo = () => sql(`select svc_model from businesses where id = '${BIZ}'`), dep = async () => { const x = await C.contexto(P.db, BIZ, ['NEG-BELL']); return (await C.gente(P.db, x)).map((g) => g.auto).join(); };

      console.log(`${lang} · 1 · Con sillas rentadas manda el precio de cada silla`);
      ok(await precios() === 'Barba:K:1800 Barba:L:1500 Fade:K:3500 Fade:L:2000', 'Kelvin cobra lo suyo; Luis, sin precio propio en Barba, el del negocio'); ok(await dep() === 'true,true', 'y cada silla confirma como dijo');
      const op = sql(`insert into operations (number, kind, business_id, user_id, city_id, status, scheduled_at, duration_min, member_id, subtotal_cents, total_cents, deposit_cents, service_fee_cents, small_order_fee_cents, pay_mode, client_key, details, sent_at, confirmed_at)
        values ('C-${9e7 + Math.floor(Math.random() * 9e6)}', 'appointment', '${BIZ}', '${U}', 'hzl', 'confirmed', now() + interval '2 days', 30, '${kel}', 3500, 3500, 0, 0, 0, 'local', gen_random_uuid(), '{"svc":{"es":"Fade","en":"Fade"},"para":"me"}', now(), now()) returning id`).split('\n')[0];

      console.log(`${lang} · 2 · Al pasar a empleados el panel lo enseña antes`);
      await P.sesion(U); let r = await P.servicios.modeloGuardar(BIZ, 'emp', null, null); ok(!r.ok && /cambian precios/.test(r.mensaje?.es) && modelo() === 'chair', 'sin haber visto la lista, el servidor no cambia nada');
      await p.goto(`${B}/panel/${BIZ}/vendes/servicios?det=svm`); await p.getByText(T('Empleados', 'Employees'), { exact: true }).filter({ visible: true }).last().click();
      ok(await hasta(async () => { const z = await texto(p); return z.includes(T('PRECIOS QUE CAMBIAN · 2', 'PRICES THAT CHANGE · 2')) && /Fade · Kelvin/.test(z) && z.includes(T('Hoy $35', 'Today $35')) && z.includes(T('Hoy $18', 'Today $18')); }), 'dice los dos precios de Kelvin que cambian, hoy y después');
      await p.screenshot({ path: `${OUT}/modelo-${lang}.png`, fullPage: true }); await p.getByRole('button', { name: T('Cambiar y guardar', 'Change and save') }).filter({ visible: true }).last().click();
      ok(await hasta(() => modelo() === 'emp'), 'al confirmar, cambia');
      ok(await precios() === 'Barba:K:1500 Barba:L:1500 Fade:K:2000 Fade:L:2000', 'todos cobran el precio del negocio'); ok(await dep() === 'false,false', 'y confirma el negocio, no cada silla');
      ok(guardado() === '2000,3500,-,1800' && sql(`select total_cents from operations where id = ${op}`) === '3500', 'lo de cada silla sigue guardado y la cita ya hecha conserva sus $35');
      await p.goto(`${B}/panel/${BIZ}/vendes/servicios`); ok(await hasta(async () => /Fade/.test(await texto(p))) && !/\$35|\$18/.test(await texto(p)), 'el panel ya no enseña los precios de cada silla');

      console.log(`${lang} · 3 · Con empleados, editar el servicio no pisa lo guardado`);
      const pone = { name: 'Fade', en: 'Fade', desc: '', descEn: '', sec, newSec: '', price: 22, desde: false, dur: 30, buf: 0, foto: null, visible: true, extra: false, opts: [], hacen: { [luis]: null, [kel]: null } };
      r = await P.servicios.servicioGuardar(BIZ, fade, pone); ok(r.ok && guardado() === '2000,3500,-,1800' && /Fade:K:2200 Fade:L:2200/.test(await precios()), `el negocio sube a $22 y es lo que cobran todos ${r.ok ? '' : JSON.stringify(r)}`);
      r = await P.servicios.servicioGuardar(BIZ, fade, { ...pone, hacen: { [luis]: null, [kel]: 99 } }); ok(r.ok && guardado() === '2000,3500,-,1800', 'un precio de silla mandado a mano con empleados no se guarda');

      r = await P.servicios.servicioGuardar(BIZ, fade, { ...pone, price: 9, model: 'chair' }); ok(!r.ok && /Fade:K:2200/.test(await precios()), 'un editor abierto cuando rentaban silla no pisa el precio del negocio');
      r = await P.servicios.sillaGuardar(BIZ, kel, { auto: true, resp: 15, dep: 2000, recibe: true }); ok(!r.ok && sql(`select chair_deposit_cents from business_members where id = '${kel}'`) === '700', 'ni se cambian las reglas de una silla');
      await p.goto(`${B}/panel/${BIZ}/vendes/sillas`); ok(await hasta(async () => (await texto(p)).length > 200) && !/Sillas y agenda|Chairs and schedule/.test(await texto(p)), 'ni se ven por su dirección');

      console.log(`${lang} · 4 · El camino contrario`);
      r = await P.servicios.modeloGuardar(BIZ, 'chair', null, null); ok(!r.ok && modelo() === 'emp', 'volver a sillas también cambia precios: sin verlos, no');
      r = await P.servicios.modeloGuardar(BIZ, 'chair', null, null, 'otra-cosa'); ok(!r.ok && modelo() === 'emp', 'ni con una lista que ya no es la de ahora');
      await p.goto(`${B}/panel/${BIZ}/vendes/servicios?det=svm`); await p.getByText(T('Rentan silla', 'Rent chairs'), { exact: true }).filter({ visible: true }).last().click();
      ok(await hasta(async () => { const z = await texto(p); return z.includes(T('PRECIOS QUE CAMBIAN · 3', 'PRICES THAT CHANGE · 3')) && z.includes(T('Vuelven los precios que tenía cada silla', 'Each chair’s earlier prices come back')); }), 'enseña los que vuelven');
      await p.getByRole('button', { name: T('Cambiar y guardar', 'Change and save') }).filter({ visible: true }).last().click(); ok(await hasta(() => modelo() === 'chair') && /Fade:K:3500/.test(await precios()), 'y Kelvin recupera su precio');
      r = await P.servicios.modeloGuardar(BIZ, 'chair', 200, null); ok(r.ok, 'cambiar solo la renta no pide nada más');
      await p.goto(`${B}/panel/${BIZ}/vendes/servicios?det=svc:${barba}`); ok(await hasta(async () => (await p.locator('input').evaluateAll((L) => L.map((x) => x.value))).filter((v) => v === '15').length === 1), 'quien cobra el precio del local sale con ese precio, no como «No lo hace»');
      ok(!errs.length, 'sin errores en la pantalla ' + errs.join(' · ')); await c.close();
    }
  } finally { await br.close(); }
  console.log(`\n${n} comprobaciones: el precio según cómo trabaja el salón`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
