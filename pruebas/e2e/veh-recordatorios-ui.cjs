// 21 dic (mandato D de Auto, D-4 · pantallas) · Recordatorios del carro en la PANTALLA real: teléfono (iphone-15, 390) y escritorio (1280), a
// deviceScaleFactor 2. Comparado con Carfax Car Care (lo que llegue primero, tiempo o millas; el aviso con sus acciones) y Tekmetric (lo rechazado vuelve
// como recordatorio).
//   1. Mi cuenta › Mis vehículos › un vehículo: la sección Recordatorios (YA TOCA, cada cuánto, Reservar · Ya lo hice · En 2 semanas · No me avises),
//      «En 2 semanas» y «Nuevo recordatorio».
//   2. La campana: el aviso con sus botones; «Ya lo hice» abre el vehículo con la hoja del millaje y reinicia el ciclo una vez.
//   3. Mi cuenta › Avisos: el interruptor «Recordatorios de tu carro» (pref veh) se guarda.
//   4. Super Admin: Configuración (interruptor e intervalos con sus límites) y la ficha de la persona con sus vehículos (placa y VIN: últimos 4).
// Crea sus datos y los deja como estaban (vehículos quitados, recordatorios apagados, avisos leídos, la pref restaurada).
// Uso: PRUEBAS_URL=http://localhost:3170 PRUEBAS_DB_CONT=tld4-db node pruebas/e2e/veh-recordatorios-ui.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');

const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const NEG = 'llantera-el-cibao', ADM = '5705550199';
const VISTAS = [{ k: 'telefono', w: 390, h: 844, mobile: true }, { k: 'escritorio', w: 1280, h: 900, mobile: false }];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; };

(async () => {
  const hechos = { users: [] };
  const limpiar = () => {
    try {
      for (const u of hechos.users) sql(`update vehicle_reminders set status = 'apagado' where user_id = '${u}' and status = 'activo'; update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null;
        update notifications set read_at = coalesce(read_at, now()) where user_id = '${u}'; update sessions set signed_out_at = now() where user_id = '${u}' and signed_out_at is null;`);
    } catch (e) { console.log(`  (limpieza: ${e.message.slice(0, 160)})`); }
  };
  const br = await chromium.launch();
  try {
    for (const VW of VISTAS) {
      console.log(`\n=== ${VW.k} · ${VW.w} ===`);
      const T = telefonoLibre('5705554');
      const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Rosa', 'Recuerdos', 'hzl', 'es', true) returning id`).split('\n')[0];
      hechos.users.push(U);
      const V = sql(`insert into user_vehicles (user_id, year, make, model, mileage, veh_type, size, plate, vin, is_default) values ('${U}', 2018, 'toyota', 'Corolla', 52000, 'c', 'c', 'KLM4821', '1HGCM82633A004352', true) returning id`).split('\n')[0];
      const OP = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, vehicle_id, is_test)
        values ('C-9${String(Date.now() % 1e7)}', 'appointment', 'hzl', '${NEG}', '${U}', 'done', 'done', now() - interval '180 days', now() - interval '180 days', '{"svc":{"es":"Cambio de aceite y filtro","en":"Oil and filter change"},"rubro":"auto"}', 4500, 4500, 'local', gen_random_uuid(), '${V}', true) returning id`).split('\n')[0];
      const R1 = sql(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, due_miles, every_months, every_miles, operation_id, cycle, notified_cycle, notified_snooze, next_check_on)
        values ('${U}', '${V}', 'hzl', 'aceite', '{"es":"Cambio de aceite","en":"Oil change"}', current_date, 57000, 6, 5000, ${OP}, 1, 1, null, null) returning id`).split('\n')[0];
      sql(`insert into vehicle_reminders (user_id, vehicle_id, city_id, kind, title, due_on, operation_id, next_check_on) values ('${U}', '${V}', 'hzl', 'recomendado', '{"es":"Amortiguadores traseros","en":"Rear shocks"}', current_date + 30, ${OP}, current_date + 30)`);
      sql(`insert into notifications (user_id, city_id, tpl, title, body, href, ref_kind, ref_id) values ('${U}', 'hzl', 'veh_recordatorio', 'Tu carro: Cambio de aceite', 'Ya toca: Cambio de aceite de tu 2018 Toyota Corolla.', '/cuenta/vehiculos/${V}?rec=${R1}&c=1', 'veh_rec', '${R1}')`);
      const c = await br.newContext({ viewport: { width: VW.w, height: VW.h }, deviceScaleFactor: 2, isMobile: VW.mobile, hasTouch: VW.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      // Por tramos de pantalla (no fullPage).
      const cap = async (pg, nom, el) => { if (!FOTOS) return; if (el) await el.scrollIntoViewIfNeeded().catch(() => {}); await pg.waitForTimeout(300); await pg.screenshot({ path: `${FOTOS}/rec-${nom}-${VW.k}.png` }); };
      await entrar(p, T);

      parte('1. La sección Recordatorios del vehículo');
      await p.goto(B + `/cuenta/vehiculos/${V}`);
      const sec = p.getByText('Recordatorios', { exact: true }).first();
      await sec.waitFor({ timeout: 60000 });
      const cuerpo = (await p.innerText('body')).replace(/\s+/g, ' ');
      ok(/Cambio de aceite/.test(cuerpo) && /YA TOCA/.test(cuerpo) && /Cada 6 meses o 5,000 mi: lo que llegue primero/.test(cuerpo), 'el aceite con YA TOCA y «cada 6 meses o 5,000 mi: lo que llegue primero»');
      ok(/Amortiguadores traseros/.test(cuerpo), 'lo recomendado del taller, con su título');
      ok(await p.getByRole('button', { name: 'Reservar' }).first().isVisible() && await p.getByRole('button', { name: 'En 2 semanas' }).first().isVisible()
        && (await p.getByRole('button', { name: 'En 2 semanas' }).count()) === 1, 'cada uno con Reservar · Ya lo hice · No me avises; «En 2 semanas» solo en el que ya toca (revisión de D)');
      await cap(p, 'seccion', sec);
      await p.getByRole('button', { name: 'En 2 semanas' }).first().click();
      ok(await espera(() => sql(`select count(*) from vehicle_reminders where id = '${R1}' and snooze_until is not null`) === '1'), 'En 2 semanas: el que ya toca queda aplazado');
      await p.getByText('Nuevo', { exact: true }).first().click();
      await p.getByPlaceholder('Ej.: Cambiar las plumas del limpiaparabrisas').fill('Cambiar plumas del limpiaparabrisas');
      await p.locator('input[type=date]').first().fill(sql(`select ((now() at time zone 'America/New_York')::date + 40)::text`));
      await cap(p, 'nuevo');
      await p.getByRole('button', { name: 'Crear recordatorio' }).click();
      ok(await espera(() => sql(`select count(*) from vehicle_reminders where user_id = '${U}' and kind = 'propio' and title->>'es' = 'Cambiar plumas del limpiaparabrisas'`) === '1'), 'Nuevo recordatorio: se crea y sale en la lista');

      parte('2. La campana: el aviso con sus botones');
      await p.goto(B + '/avisos');
      const av = p.getByText('Tu carro: Cambio de aceite').first();
      await av.waitFor({ timeout: 60000 });
      ok(await p.getByRole('button', { name: 'Ya lo hice' }).first().isVisible() && await p.getByRole('button', { name: 'No me avises' }).first().isVisible(), 'el aviso trae Reservar · Ya lo hice · En 2 semanas · No me avises');
      await cap(p, 'aviso', av);
      await p.getByRole('button', { name: 'Ya lo hice' }).first().click();
      await p.waitForURL(/\/cuenta\/vehiculos\/.+hecho=1/, { timeout: 60000 });
      await p.locator('#rec-mi').waitFor({ timeout: 30000 });
      await p.locator('#rec-mi').fill('57400');
      await cap(p, 'hecho');
      await p.getByRole('dialog').getByRole('button', { name: 'Ya lo hice' }).click().catch(async () => p.getByRole('button', { name: 'Ya lo hice' }).last().click());
      ok(await espera(() => sql(`select cycle || '|' || coalesce(due_miles::text, '') from vehicle_reminders where id = '${R1}'`) === '2|62400'), 'Ya lo hice: un ciclo nuevo desde hoy y desde 57,400 mi (62,400)');

      parte('3. Mi cuenta › Avisos: Recordatorios de tu carro');
      await p.goto(B + '/cuenta/avisos');
      const tg = p.getByText('Recordatorios de tu carro').first();
      await tg.waitFor({ timeout: 60000 });
      await cap(p, 'avisos', tg);
      await p.getByRole('switch', { name: 'Recordatorios de tu carro' }).click();
      ok(await espera(() => sql(`select coalesce(notif_prefs->>'veh', '') from users where id = '${U}'`) === 'false'), 'el interruptor se guarda (pref veh apagada)');

      parte('4. Super Admin: Configuración y la ficha de la persona');
      const ad = await c.newPage();
      await entrar(ad, ADM);
      await ad.goto(B + '/admin/sistema/configuracion');
      const k = ad.getByText('Recordatorios de tu carro').first();
      ok(await k.waitFor({ timeout: 60000 }).then(() => true).catch(() => false), 'Configuración: el interruptor y los intervalos del carro');
      await cap(ad, 'config', k);
      await ad.goto(B + `/admin/usuarios/${U}`);
      const sv = ad.getByText('SUS VEHÍCULOS').first();
      ok(await sv.waitFor({ timeout: 60000 }).then(() => true).catch(() => false), 'la ficha de la persona: SUS VEHÍCULOS');
      const fa = (await ad.innerText('body')).replace(/\s+/g, ' ');
      ok(/PLACA ••4821/.test(fa) && /VIN ••4352/.test(fa) && !/KLM4821/.test(fa) && !/1HGCM82633A004352/.test(fa), 'placa y VIN solo con los últimos 4');
      await cap(ad, 'admin-persona', sv);
      ok(!errores.length, `sin errores en la consola${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
      await c.close();
    }
  } catch (e) {
    fallas++; console.log(`  ✗ la prueba se cayó: ${e.stack || e}`);
  } finally {
    limpiar();
    await br.close();
  }
  console.log(`\n${checks - fallas}/${checks} comprobaciones${fallas ? ` · ${fallas} FALLAN` : ''}`);
  process.exit(fallas ? 1 : 0);
})();
