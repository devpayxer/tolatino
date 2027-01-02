// 21 dic (mandato D de Auto, D-2 · pantallas) · Mi cuenta › Mis vehículos y el historial por vehículo, en la PANTALLA real: teléfono (iphone-15, 390) y
// escritorio (1280), a deviceScaleFactor 2. Comparado con Carfax Car Care (garaje, millaje con un toque, «Lo hice yo», retiros por modelo y año) y Openbay /
// YourMechanic (historial con su recibo).
//   1. Vacío → agregar con la MISMA hoja y el MISMO formulario de la ficha; la tarjeta con placa enmascarada (solo los últimos 4) y PRINCIPAL.
//   2. Editar (el formulario llega lleno) y el millaje con un toque.
//   3. El historial: la cita con su garantía, lo aprobado y el «Recomendado pendiente»; los retiros «para tu modelo y año»; «Lo hice yo».
//   4. Quitar con confirmación; el vehículo de otra persona no existe (404).
// Crea sus datos y los deja como estaban (vehículos quitados, citas canceladas, retiros de prueba borrados, garantía del taller restaurada).
// Uso: PRUEBAS_URL=http://localhost:3150 PRUEBAS_DB_CONT=tld2-db node pruebas/e2e/veh-mios-ui.cjs [carpeta de capturas]
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { asentada } = require('../lib/hidratado.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');

const B = ENT.B, FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const NEG = 'llantera-el-cibao';
const VISTAS = [{ k: 'telefono', w: 390, h: 844, mobile: true }, { k: 'escritorio', w: 1280, h: 900, mobile: false }];
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const parte = (m) => console.log(`\n${m}`);
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) }); return r.json().catch(() => ({})); }, [u, b]);
const entrar = async (p, t) => { await p.goto(B + '/entrar', { timeout: 180000 }); sql(`delete from otp_codes where phone = '+1${t}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: t }); await api(p, '/api/cuenta/verificar', { telefono: t, codigo: a.codigoPrueba }); };

(async () => {
  const ts0 = sql(`select coalesce(jsonb_build_object('m', warranty_months, 'mi', warranty_miles)::text, '') from trade_settings where business_id = '${NEG}'`);
  const hechos = { users: [], ops: [] };
  const limpiar = () => {
    try {
      for (const u of hechos.users) sql(`update user_vehicles set removed_at = now() where user_id = '${u}' and removed_at is null; update vehicle_services set removed_at = now() where user_id = '${u}' and removed_at is null;
        update sessions set signed_out_at = now() where user_id = '${u}' and signed_out_at is null;`);
      for (const o of hechos.ops) sql(`update operations set status = 'cancelled' where id = ${o}`);
      sql(`delete from vehicle_recalls where source = 'prueba' and summary like '%(veh-mios-ui)%'`);
      if (ts0) { const t = JSON.parse(ts0); sql(`update trade_settings set warranty_months = ${t.m ?? 'null'}, warranty_miles = ${t.mi ?? 'null'} where business_id = '${NEG}'`); }
      else sql(`delete from trade_settings where business_id = '${NEG}'`);
    } catch (e) { console.log(`  (limpieza: ${e.message.slice(0, 160)})`); }
  };
  sql(`insert into trade_settings (business_id, warranty_months, warranty_miles) values ('${NEG}', 12, 12000) on conflict (business_id) do update set warranty_months = 12, warranty_miles = 12000`);
  sql(`delete from vehicle_recalls where source = 'prueba' and summary like '%(veh-mios-ui)%';
    insert into vehicle_recalls (campaign, make, model, year, component, summary, remedy, report_date, source) values ('24V800001', 'TOYOTA', 'COROLLA', 2018, 'FRENOS', 'La línea del freno trasero puede desgastarse antes de tiempo (veh-mios-ui).', 'El concesionario revisa y cambia la línea gratis.', current_date, 'prueba')`);
  const br = await chromium.launch();
  try {
    for (const VW of VISTAS) {
      console.log(`\n=== ${VW.k} · ${VW.w} ===`);
      const T = telefonoLibre('5705553');
      const U = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${T}', now(), 'Marta', 'Garaje', 'hzl', 'es', true) returning id`).split('\n')[0];
      hechos.users.push(U);
      const c = await br.newContext({ viewport: { width: VW.w, height: VW.h }, deviceScaleFactor: 2, isMobile: VW.mobile, hasTouch: VW.mobile, locale: 'es-US' }); c.setDefaultNavigationTimeout(180000);
      const p = await c.newPage(); const errores = [];
      p.on('pageerror', (e) => errores.push(String(e.message || e)));
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) errores.push(m.text().slice(0, 200)); });
      // Por tramos de pantalla (no fullPage): la cabecera fija no sale a media página.
      const cap = async (nom, el) => { if (!FOTOS) return; if (el) await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/veh-${nom}-${VW.k}.png` }); };
      const dlg = () => p.getByRole('dialog');
      await entrar(p, T);

      parte('1. Vacío, agregar con la hoja de la ficha y la tarjeta');
      await p.goto(B + '/cuenta/vehiculos');
      await p.getByText('Sin vehículos').first().waitFor({ timeout: 60000 });
      ok(true, 'sin vehículos: el vacío con «Agregar vehículo»');
      if (!VW.mobile) await asentada(p); // un iPad acostado llega dibujado como teléfono y se redibuja al medir
      if (!VW.mobile) ok(await p.getByText('Mis vehículos', { exact: true }).count() >= 2, 'la entrada «Mis vehículos» en la navegación de Mi cuenta');
      await p.getByRole('button', { name: 'Agregar vehículo' }).first().click();
      await dlg().waitFor();
      ok(await dlg().getByText('MARCA').count() > 0 && await dlg().getByText('PLACA · OPCIONAL').count() > 0, 'la hoja trae el formulario de la ficha, con placa y VIN');
      await dlg().getByRole('button', { name: 'Toyota', exact: true }).click();
      await dlg().getByRole('button', { name: 'Corolla', exact: true }).click();
      await dlg().getByRole('button', { name: '2018', exact: true }).click();
      // AUT-46 · «85,000.5» no se vuelve 850,005: se dice y no deja guardar; «40,000» vale. AUT-12 · los años de antes de 2000 están en la lista.
      const guardar = dlg().getByRole('button', { name: 'Guardar vehículo' });
      await dlg().getByLabel('Millaje').fill('85,000.5');
      ok(await dlg().locator('#veh-mil-e').count() === 1 && await guardar.isDisabled(), 'un millaje con decimales se dice y no deja guardar');
      await cap('millaje-mal');
      await dlg().getByLabel('Millaje').fill('40,000');
      ok(await dlg().locator('#veh-mil-e').count() === 0 && await guardar.isEnabled(), '«40,000» vale');
      await dlg().getByRole('button', { name: /^Más antiguo/ }).click();
      await dlg().getByLabel('Año, antes de 2000').selectOption('1995');
      ok(await dlg().getByRole('button', { name: /^1995/ }).count() === 1, 'un carro de 1995 se puede elegir');
      await cap('anio-antiguo');
      await dlg().getByRole('button', { name: '2018', exact: true }).click();
      ok(await dlg().getByRole('button', { name: String(new Date().getFullYear() + 1), exact: true }).count() === 1, 'el modelo del año que viene se puede elegir');
      const goma = dlg().getByLabel('MEDIDA DE LAS GOMAS');
      ok(await goma.inputValue() === '', 'la medida de las gomas no se llena sola');
      await goma.fill('LT265/70R17');
      ok(await guardar.isDisabled(), 'una medida que no se puede leer no deja guardar');
      await goma.fill('');
      await dlg().locator('#veh-placa').fill('ABC1234');
      await cap('agregar');
      await dlg().getByRole('button', { name: 'Guardar vehículo' }).click();
      await p.getByText('2018 Toyota Corolla').first().waitFor({ timeout: 30000 });
      const lista = await p.locator('main, body').first().innerText();
      ok(/PRINCIPAL/.test(lista) && /40,000 MI/.test(lista), 'la tarjeta: PRINCIPAL y su millaje');
      ok(/PLACA ••1234/.test(lista) && !/ABC1234/.test(lista), 'la placa enmascarada (solo los últimos 4)');
      ok(sql(`select (tire_size is null)::text || mileage from user_vehicles where user_id = '${U}' and removed_at is null`) === 'true40000', 'se guarda 40,000 millas y ninguna medida que la persona no dio');
      const V = sql(`select id from user_vehicles where user_id = '${U}' and removed_at is null`).split('\n')[0];
      // Una cita entregada con su estimado (lo aprobado y lo rechazado) para el historial.
      const op = sql(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, scheduled_at, done_at, details, subtotal_cents, total_cents, pay_mode, client_key, vehicle_id, is_test)
          values ('C-6${String(Date.now() % 1e7)}', 'appointment', 'hzl', '${NEG}', '${U}', 'done', 'done', now() - interval '20 days', now() - interval '20 days', '{"svc":{"es":"Cambio de aceite sintético","en":"Synthetic oil change"},"rubro":"auto","veh":{"mi":39800}}', 8900, 8900, 'local', gen_random_uuid(), '${V}', true) returning id`).split('\n')[0];
      hechos.ops.push(op);
      sql(`with e as (insert into estimates (operation_id, city_id, version, status, labor_rate_cents, parts_tax_bp, labor_tax_bp, base_cents) values (${op}, 'hzl', 1, 'answered', 9500, 600, 0, 0) returning id)
        insert into estimate_lines (estimate_id, operation_id, urgency, title, why, parts_cents, labor_hours, decision, decided_at) select e.id, ${op}, x.u, x.t::jsonb, '{"es":"Revisado en el taller","en":"Checked at the shop"}', 2000, 1, x.d, now() from e,
          (values ('now', '{"es":"Filtro de aire","en":"Air filter"}', 'ok'), ('soon', '{"es":"Pastillas de freno delanteras","en":"Front brake pads"}', 'no')) x(u, t, d)`);
      await p.reload();
      await p.getByText('2018 Toyota Corolla').first().waitFor();
      ok(await p.getByText('1 retiro para tu modelo y año', { exact: false }).count() > 0, '«1 retiro para tu modelo y año» en la tarjeta (no «tu carro tiene un retiro»)');
      await cap('lista');

      parte('2. Editar (lleno) y el millaje con un toque');
      await p.getByRole('button', { name: 'Editar', exact: true }).first().click();
      await dlg().waitFor();
      ok(await dlg().getByText('Editar vehículo').count() > 0 && (await dlg().getByLabel('Millaje').inputValue()) === '40000' && (await dlg().locator('#veh-placa').inputValue()) === 'ABC1234', 'editar llega con el formulario lleno');
      await dlg().getByLabel('Millaje').fill('42000');
      await cap('editar');
      await dlg().getByRole('button', { name: 'Guardar vehículo' }).click();
      await p.getByText('42,000 MI', { exact: false }).first().waitFor({ timeout: 30000 });
      ok(true, 'editado: 42,000 mi');
      await p.getByRole('button', { name: 'Millaje', exact: true }).first().click();
      await dlg().waitFor();
      await dlg().locator('#veh-mi').fill('43500');
      await cap('millaje');
      await dlg().getByRole('button', { name: 'Guardar millaje' }).click();
      await p.getByText('43,500 MI', { exact: false }).first().waitFor({ timeout: 30000 });
      ok(true, 'el millaje con un toque: 43,500 mi');

      parte('3. El historial, los retiros y «Lo hice yo»');
      await p.getByText('2018 Toyota Corolla').first().click();
      await p.waitForURL(/\/cuenta\/vehiculos\/[0-9a-f-]{36}$/);
      await p.getByText('Cambio de aceite sintético').first().waitFor({ timeout: 60000 });
      const h = await p.locator('body').innerText();
      ok(/ENTREGADO/.test(h) && /Garantía de 12 meses o 12,000 mi: vigente hasta/.test(h), 'la cita entregada con su garantía «vigente hasta»');
      ok(/Aprobado: Filtro de aire/.test(h) && /Recomendado pendiente/i.test(h) && /Pastillas de freno delanteras/.test(h), 'lo aprobado y el «Recomendado pendiente» con su título');
      ok(/Retiros para tu modelo y año/i.test(h) && /La línea del freno trasero/.test(h) && /Qué hacer:/.test(h) && /nhtsa\.gov\/recalls/.test(h), 'los retiros para su modelo y año, con qué hacer y el VIN en nhtsa.gov');
      ok(/PLACA ••1234/.test(h) && !/ABC1234/.test(h), 'placa enmascarada también aquí');
      await cap('historial', p.getByText('Historial', { exact: true }).first());
      await cap('retiros', p.getByText('Retiros para tu modelo y año').first());
      await p.getByRole('button', { name: 'Anotar lo que hice' }).first().click();
      await p.getByPlaceholder('Ej.: Cambio de aceite y filtro').fill('Cambio de llantas en casa');
      await p.getByPlaceholder('Marca del aceite, dónde compraste la pieza…').fill('Las compré en la tienda');
      await cap('lo-hice-yo-form');
      await p.getByRole('button', { name: 'Guardar en el historial' }).click();
      await p.getByText('Cambio de llantas en casa').first().waitFor({ timeout: 30000 });
      ok(true, '«Lo hice yo» queda en el historial');
      await cap('lo-hice-yo', p.getByText('Cambio de llantas en casa').first());

      parte('4. Quitar con confirmación y lo de otra persona');
      const otro = sql(`select v.id from user_vehicles v where v.user_id <> '${U}' and v.removed_at is null limit 1`).split('\n')[0];
      if (otro) { const r = await p.goto(`${B}/cuenta/vehiculos/${otro}`); ok(r?.status() === 404, `el vehículo de otra persona no existe (${r?.status()})`); }
      sql(`insert into user_vehicles (user_id, year, make, model, veh_type, size, is_default) values ('${U}', 2015, 'ford', 'Winnebago', 'r', 'r', false)`);
      await p.goto(B + '/cuenta/vehiculos');
      await p.getByText('2015 Ford Winnebago').first().waitFor();
      ok(/CASA RODANTE/.test(await p.locator('body').innerText()), 'casa rodante como tipo');
      await p.getByRole('button', { name: 'Quitar', exact: true }).nth(1).click();
      await dlg().getByText('¿Quitar el 2015 Ford Winnebago?').waitFor();
      await cap('quitar');
      await dlg().getByRole('button', { name: 'Quitar', exact: true }).click();
      await p.getByText('Vehículo quitado.').first().waitFor({ timeout: 30000 });
      await p.waitForTimeout(800);
      ok(await p.getByText('2015 Ford Winnebago').count() === 0 && sql(`select count(*) from user_vehicles where user_id = '${U}' and model = 'Winnebago' and removed_at is not null`) === '1', 'quitado con confirmación (removed_at, no se borra)');
      ok(!errores.length, `sin errores en la consola${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
      await c.close();
    }
  } catch (e) {
    fallas++; console.log(`  ✗ ${e.stack || e.message}`);
  } finally {
    limpiar();
    await br.close().catch(() => {});
  }
  console.log(`\n${checks} comprobaciones. ${fallas ? `${fallas} FALLAN` : 'Todo bien.'}`);
  process.exit(fallas ? 1 : 0);
})();
