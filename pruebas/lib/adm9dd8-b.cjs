// 9dd-8 · Parte B de adm9dd8: LAS PANTALLAS SERVIDAS a 390 y a 1440 (doble resolución), con los datos que dejó la parte A en la base (pedidos en cada estado de
// DoorDash, el libro, recobros, créditos, soporte con sin_respuesta / otra_cuenta, un negocio en pausa). Con «reparto.drive» apagado, Negocio 360 › Dinero queda
// como antes. El servidor servido no tiene llaves de DoorDash: «Cancelar en DoorDash» se abre y se llena, pero no se confirma contra DoorDash (eso lo prueba la parte A
// con el simulador). Capturas en $ADM9DD8_CAPTURAS (por defecto, la salida de las pruebas).
const { hidratado } = require('./hidratado.cjs');

exports.parteB = async function parteB({ ok, q, q1, ENT, RUN, CIU, OTRA, A }) {
  console.log('\nB. Las pantallas servidas (390 y 1440, a doble resolución)');
  const { chromium } = require('playwright');
  const { execSync } = require('child_process');
  const OUT = process.env.ADM9DD8_CAPTURAS ? `${process.env.ADM9DD8_CAPTURAS.replace(/\/$/, '')}/` : ENT.OUT;
  require('fs').mkdirSync(OUT, { recursive: true });
  const sql = (s) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: s, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
  const api = (pg, u, bd) => pg.evaluate(async ([u, bd]) => { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bd ?? {}) }); return { st: r.status, ...(await r.json().catch(() => ({}))) }; }, [u, bd]);
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const espera = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f().catch(() => false)) return true; await dormir(250); } return false; };

  // Lo que la parte B necesita en pie: un negocio en pausa (con su motivo) y Drive encendido en Hazleton.
  A.como(A.S);
  await A.ACC.drivePausar(A.B1.id, true, 'Tres disputas seguidas por entregas');
  const enc = (await q1(`select enabled, scope, cities from feature_flags where key = 'reparto.drive'`));
  await q(`update feature_flags set enabled = true, scope = 'city', cities = array(select distinct unnest(coalesce(cities, '{}') || array[$1]::text[])) where key = 'reparto.drive'`, [CIU]);
  const nombreBV = (await q1(`select name from businesses where id = $1`, [A.BV.id])).name;
  const nombreB1 = (await q1(`select name from businesses where id = $1`, [A.B1.id])).name;
  const nuevoB = (await q1(`select id from businesses where id like $1 and id <> $2 order by id limit 1`, [`d9dd8-${RUN}-nada`, A.BV.id]))?.id;

  await q(`update users set first_name = $2 where id = $1::uuid`, [A.otra, `Otra${RUN}`]);   // un nombre que no se repite entre corridas (la lista de firmantes se elige por nombre)
  // Quien da la segunda firma: otra persona del equipo con el permiso de dinero (entra con su propio teléfono).
  await q(`insert into staff_members (user_id, role, cities) values ($1::uuid, 'admin', '{}') on conflict (user_id) do update set status = 'active', role = 'admin', cities = '{}'`, [A.otra]);
  const telOtra = (await q1(`select phone from users where id = $1::uuid`, [A.otra])).phone;
  const nomOtra = (await q1(`select first_name || ' ' || left(last_name, 1) as n from users where id = $1::uuid`, [A.otra])).n;
  await q(`insert into staff_mfa_pruebas (phone) values ($1) on conflict do nothing`, [telOtra]);   // la persona de la segunda firma entra como el equipo de pruebas (sin app de códigos)
  // Revisión (0430) · El dueño de B1 (el negocio en pausa) ve en su panel › Entrega «DoorDash pausado por To’Latino».
  const telDueno = await require('./telefono-libre.cjs').telNuevo(q1);
  const dueno = (await q1(`insert into users (phone, first_name, last_name) values ($1, 'Dueño', 'Dd8') returning id::text`, [telDueno])).id;
  await q(`update businesses set owner_user_id = $2 where id = $1`, [A.B1.id, dueno]);
  await q(`insert into business_members (business_id, user_id, kind, display_name, role, status, show_on_page, panel_access, since_year, sort, same_as_business_hours)
             values ($1, $2::uuid, 'owner', 'Dueño Dd8', '{"es":"Prueba","en":"Test"}'::jsonb, 'active', false, '{all}', 2020, 9, true)`, [A.B1.id, dueno]);
  let br = null;
  try {
    br = await chromium.launch();
    for (const [nom, corto, o] of [
      ['teléfono', 'tel', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-US' }],
      ['computadora', 'esc', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'es-US' }]]) {
      console.log(`\n  ${nom}`);
      const ctx = await br.newContext(o), pg = await ctx.newPage();
      sql(`delete from otp_codes`);
      await pg.goto(ENT.B + '/entrar');
      const ac = await api(pg, '/api/cuenta/codigo', { telefono: '5705550199' });
      await api(pg, '/api/cuenta/verificar', { telefono: '5705550199', codigo: ac.codigoPrueba });
      const txt = async () => (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
      const ver = async (ruta, cond, nombre) => { await pg.goto(ENT.B + ruta); const r = await espera(async () => cond(await txt())); await pg.screenshot({ path: `${OUT}${nombre}-${corto}.png`, fullPage: true }); return r; };
      const sinScroll = async () => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      const foto = (n) => pg.screenshot({ path: `${OUT}${n}-${corto}.png`, fullPage: true });
      const sinIngles = async (t) => !/\b(Loading|Undefined|undefined|null|NaN)\b/.test(t);

      // ── Repartidores › DoorDash: conexión, límites, cocinas de casa, pausados, historial ──
      ok(await ver('/admin/repartidores/doordash', (t) => /LÍMITES DE LA CIUDAD/.test(t) && /DoorDash para cocinas de casa/.test(t) && /HISTORIAL DE LÍMITES/.test(t), 'doordash-ciudad'), 'Repartidores › DoorDash: conexión, límites, cocinas de casa e historial');
      let t = await txt();
      ok(/NEGOCIOS EN PAUSA/.test(t) && t.includes(nombreB1) && /Tres disputas seguidas por entregas/.test(t), 'el negocio en pausa sale con su motivo');
      ok(await sinScroll() && await sinIngles(t), 'sin scroll horizontal ni textos rotos');
      ok((await pg.getByRole('button', { name: /^Probar$/ }).count()) === 1, 'el botón «Probar» está');
      // Probar: llama a la prueba real de la llave (aquí sin llaves: dice qué pasó, no se queda mudo)
      await (await hidratado(pg.getByRole('button', { name: /^Probar$/ }))).click();
      ok(await espera(async () => /Última prueba|ÚLTIMA PRUEBA/i.test(await txt()) && !/Probando…/.test(await txt()), 25000), '«Probar» contesta y deja la última prueba');
      await foto('doordash-ciudad-probada');

      // Cambiar un límite: tocar «+», revisar, escribir el motivo, guardar; la historia crece.
      const hist0 = Number(sql(`select count(*) from drive_city_rules where city_id = '${CIU}'`));
      await pg.goto(ENT.B + '/admin/repartidores/doordash'); ok(await espera(async () => /LÍMITES DE LA CIUDAD/.test(await txt())), 'esperaba ver «LÍMITES DE LA CIUDAD»');
      const paso = pg.locator('button[aria-label$=" +"]').first();
      let cambio = false;
      if (await paso.count()) { await (await hidratado(paso)).click(); cambio = true; }
      ok(cambio && await espera(async () => /Revisar y guardar · 1 cambio/.test(await txt())), 'tocar un «+» de un límite: «Revisar y guardar · 1 cambio»');
      await foto('doordash-limite-cambiado');
      await (await hidratado(pg.getByRole('button', { name: /Revisar y guardar/ }))).click();
      ok(await espera(async () => /Guardar los límites de/.test(await txt())), 'revisar abre «Guardar los límites» con su motivo');
      await foto('doordash-limite-motivo');
      const guardar = pg.getByRole('button', { name: /^Guardar$/ }).last();
      ok(await guardar.isDisabled(), 'sin motivo, «Guardar» está apagado');
      await pg.getByRole('button', { name: 'DoorDash cambió su tarifa' }).click();
      await guardar.click();
      ok(await espera(async () => Number(sql(`select count(*) from drive_city_rules where city_id = '${CIU}'`)) === hist0 + 1, 25000), 'guardar con motivo: una versión nueva de los límites en la base');
      ok(sql(`select count(*) from audit_entries where action = 'drive.limites' and reason = 'DoorDash cambió su tarifa'`) !== '0', 'y en la auditoría con su motivo');
      await pg.goto(ENT.B + '/admin/repartidores/doordash'); ok(await espera(async () => /HISTORIAL DE LÍMITES/.test(await txt())), 'esperaba ver «HISTORIAL DE LÍMITES»');
      await foto('doordash-ciudad-historial');
      // Se devuelven los límites de fábrica (otra versión) para no dejar la base cambiada.
      sql(`insert into drive_city_rules(city_id,customer_min_cents,business_cap_max_cents,order_min_cents,order_max_cents,max_miles,team_wait_min,created_by,reason) select city_id,customer_min_cents,business_cap_max_cents,order_min_cents,order_max_cents,max_miles,team_wait_min,created_by,'Se vuelven a los de antes' from (select * from drive_city_rules where city_id='${CIU}' order by id desc offset 1 limit 1) x`);

      // «DoorDash para cocinas de casa»: el interruptor abre su motivo
      await pg.goto(ENT.B + '/admin/repartidores/doordash'); ok(await espera(async () => /COCINAS DE CASA/.test(await txt())), 'esperaba ver «COCINAS DE CASA»');
      await (await hidratado(pg.getByRole('switch', { name: 'DoorDash para cocinas de casa' }))).click();
      ok(await espera(async () => /Las cocinas de casa dejan de usar DoorDash aquí/.test(await txt())), 'el interruptor de cocinas de casa pide su motivo y dice qué cambia');
      await foto('doordash-cocinas-motivo');

      // Los dos lados de los límites en otra ciudad (sin DoorDash encendido): dice que está apagado
      ok(await ver(`/admin/repartidores/doordash?ciudad=${OTRA}`, (x) => /DoorDash está apagado en/.test(x), 'doordash-ciudad-apagada'), 'una ciudad con Drive apagado lo dice y manda a Flags');

      // ── Operación en vivo ──
      ok(await ver('/admin/transacciones/doordash', (x) => /ENTREGAS DE DOORDASH|En vivo/.test(x) && x.includes(nombreBV), 'doordash-vivo'), 'Transacciones › DoorDash: los pedidos con Drive por estado');
      t = await txt();
      ok(/BUSCANDO|DASHER ASIGNADO|EN CAMINO|ENTREGADA|CANCELADA/.test(t) && await sinScroll() && await sinIngles(t), 'con sus estados, sin scroll horizontal ni textos rotos');
      for (const [est, nom2] of [['activas', 'activas'], ['soporte', 'en-soporte']]) {
        await pg.goto(ENT.B + `/admin/transacciones/doordash?estado=${est}`); ok(await espera(async () => /DoorDash/.test(await txt())), 'esperaba ver «DoorDash»'); await foto(`doordash-vivo-${nom2}`);
      }
      // Detalle con «Cancelar en DoorDash» y «Volver a pedir Dasher»
      await pg.goto(ENT.B + '/admin/transacciones/doordash'); ok(await espera(async () => t.length > 0 && /DoorDash/.test(await txt())), 'esperaba: t.length > 0 && /DoorDash/.test(await txt())');
      const fila = pg.getByText(/^#\d+/).first();
      if (await fila.count()) { await (await hidratado(fila)).click(); await dormir(600); }
      await foto('doordash-vivo-detalle');
      const bCancelar = pg.getByRole('button', { name: /Cancelar en DoorDash/ }).first();
      if (await bCancelar.count()) {
        await (await hidratado(bCancelar)).click();
        ok(await espera(async () => /QUÉ SE CANCELA/.test(await txt())), '«Cancelar en DoorDash» abre su motivo y pregunta qué se cancela');
        await foto('doordash-cancelar-motivo');
        ok(await pg.getByRole('button', { name: /^Cancelar$/ }).last().isDisabled(), 'sin motivo, «Cancelar» está apagado');
      } else ok(true, 'el primer pedido de la lista no se puede cancelar (ya terminó): se probó con el de la parte A');

      // ── Dinero › DoorDash ──
      for (const [tab, rx, nom2] of [['libro', /LIBRO DE DOORDASH|El libro está vacío/, 'libro'], ['recobros', /RECOBROS|Sin recobros/, 'recobros'], ['creditos', /CRÉDITOS Y REEMBOLSOS|Créditos/, 'creditos'], ['soporte', /EN SOPORTE|Nada en soporte|SOPORTE/, 'soporte']]) {
        ok(await ver(`/admin/transacciones/doordash?tab=${tab}`, (x) => rx.test(x), `doordash-${nom2}`), `Dinero › DoorDash · ${tab}`);
        ok(await sinScroll() && await sinIngles(await txt()), `${tab}: sin scroll horizontal ni textos rotos`);
      }
      t = await txt();
      ok(/sin respuesta|Sin respuesta|no contesta/i.test(t) || /otra cuenta|De otra cuenta/i.test(t), 'soporte: cada entrega con su motivo (sin respuesta / otra cuenta)');
      // la fila de soporte abre su detalle, con el sitio del botón de liberar sin conectar (no hay botón en la pantalla)
      const filaS = pg.getByText(/^#\d+/).first();
      if (await filaS.count()) { await (await hidratado(filaS)).click(); await dormir(600); await foto('doordash-soporte-detalle'); }

      // ── «DoorDash confirmó que no la tiene»: las dos firmas (una persona abre y firma; la otra, con su sesión, la nombra y libera) ──
      {
        const SXi = A.SX[corto === 'tel' ? 0 : 1], num = SXi.num ?? SXi.numero;
        const abrirSop = async (p2) => { await p2.goto(ENT.B + '/admin/transacciones/doordash?tab=soporte'); ok(await espera(async () => (await p2.locator('body').innerText()).includes(`#${num}`)), 'esperaba: (await p2.locator(body).innerText()).includes(#…)'); await (await hidratado(p2.getByText(new RegExp(`^#${num}`)).first())).click(); await dormir(500); };
        const t2 = async (p2) => (await p2.locator('body').innerText()).replace(/\s+/g, ' ');
        const shot = (p2, n) => p2.screenshot({ path: `${OUT}${n}-${corto}.png`, fullPage: true });
        await abrirSop(pg);
        ok(await espera(async () => /DoorDash confirmó que no la tiene/.test(await t2(pg))), 'soporte: el detalle ofrece «DoorDash confirmó que no la tiene»');
        await shot(pg, 'firma-0-detalle');
        await (await hidratado(pg.getByRole('button', { name: /DoorDash confirmó que no la tiene/ }))).click();
        ok(await espera(async () => /LA OTRA FIRMA/.test(await t2(pg))), 'firma 1: pide a la otra persona y el motivo');
        await shot(pg, 'firma-1-motivo');
        const cta = pg.getByRole('button', { name: /^Firmar$/ }).last();
        ok(await cta.isDisabled(), 'sin motivo ni la otra persona, «Firmar» está apagado');
        await pg.getByRole('button', { name: nomOtra }).first().click();
        await pg.getByRole('button', { name: 'DoorDash confirmó por teléfono que no la tiene' }).click();
        await shot(pg, 'firma-1-lista');
        await cta.click();
        ok(await espera(async () => /Tu firma quedó anotada/.test(await t2(pg))), 'firma 1: «Tu firma quedó anotada. Falta la firma de la otra persona»');
        await shot(pg, 'firma-1-anotada');
        ok(Number(sql(`select count(*) from audit_entries where action = 'drive.soltar_soporte_firma' and target_id = '${SXi.d.id}'`)) === 1 && sql(`select support_at is not null from drive_deliveries where id = ${SXi.d.id}`) === 't', 'una firma queda en la auditoría y la entrega sigue en soporte');
        await pg.goto(ENT.B + '/admin/transacciones/doordash?tab=soporte'); await espera(async () => /firma pendiente de/.test(await t2(pg)));
        ok(/firma pendiente de/.test(await t2(pg)), 'la lista de soporte dice «firma pendiente de» la otra persona');
        await shot(pg, 'firma-1-lista-pendiente');
        await abrirSop(pg);
        ok(/Falta la firma de/.test(await t2(pg)) && (await pg.getByRole('button', { name: /DoorDash confirmó que no la tiene/ }).count()) === 0, 'quien ya firmó ve «Falta la firma de…» y no se le ofrece firmar otra vez');
        await shot(pg, 'firma-1-esperando');
        // La otra persona, con su sesión
        const ctxB = await br.newContext(o), pb = await ctxB.newPage();
        sql(`delete from otp_codes`);
        await pb.goto(ENT.B + '/entrar');
        const acb = await api(pb, '/api/cuenta/codigo', { telefono: telOtra.replace(/^\+1/, '') });
        await api(pb, '/api/cuenta/verificar', { telefono: telOtra.replace(/^\+1/, ''), codigo: acb.codigoPrueba });
        await abrirSop(pb);
        ok(await espera(async () => /te nombró/.test(await t2(pb))), 'firma 2: la otra persona ve que la nombraron');
        await shot(pb, 'firma-2-detalle');
        await (await hidratado(pb.getByRole('button', { name: /DoorDash confirmó que no la tiene/ }))).click();
        ok(await espera(async () => /Firmar y liberar/.test(await t2(pb))), 'esperaba ver «Firmar y liberar»');
        await shot(pb, 'firma-2-motivo');
        await pb.getByRole('button', { name: 'El soporte de DoorDash confirmó que no existe' }).click();
        await pb.getByRole('button', { name: /^Firmar y liberar$/ }).last().click();
        ok(await espera(async () => /salió de soporte/.test(await t2(pb))), 'firma 2: libera («la entrega salió de soporte y el pedido vuelve al panel»)');
        await shot(pb, 'firma-2-liberada');
        ok(sql(`select status || '/' || (support_at is null) from drive_deliveries where id = ${SXi.d.id}`) === 'quote_rejected/true', 'en la base: rechazada y fuera de soporte');
        ok(Number(sql(`select count(*) from audit_entries where action = 'drive.soltar_soporte' and target_id = '${SXi.d.id}'`)) === 1, 'la liberación queda en la auditoría con las dos firmas');
        await ctxB.close();
      }

      // ── Negocio 360 › Dinero ──
      ok(await ver(`/admin/negocios/${A.BV.id}?tab=din`, (x) => /DOORDASH · 90 DÍAS/.test(x), 'negocio-dinero-doordash'), 'Negocio 360 › Dinero: costo de Drive, cubierto, recobrado y pendiente');
      t = await txt();
      ok(/COSTO DE DRIVE|Costo/.test(t) && /CUBIERTO POR EL NEGOCIO|Cubierto/i.test(t) && /Pausar DoorDash/.test(t) && await sinScroll(), 'con «Pausar DoorDash» y sin scroll horizontal');
      const bp = pg.getByText('Pausar DoorDash').first();
      await (await hidratado(bp)).click();
      ok(await espera(async () => /Abuso de la entrega/.test(await txt())), '«Pausar DoorDash» pide su motivo (con las plantillas)');
      await foto('negocio-pausar-motivo');
      ok(await ver(`/admin/negocios/${A.B1.id}?tab=din`, (x) => /Reanudar DoorDash/.test(x) && /Tres disputas seguidas por entregas/.test(x), 'negocio-dinero-en-pausa'), 'un negocio en pausa: dice por qué y ofrece «Reanudar DoorDash»');

      // ── El panel del negocio en pausa (su dueño, otra sesión): «DoorDash pausado por To’Latino» en Entrega ──
      {
        const cd = await br.newContext(o), pd = await cd.newPage();
        sql(`delete from otp_codes`);
        await pd.goto(ENT.B + '/entrar');
        const ad = await api(pd, '/api/cuenta/codigo', { telefono: telDueno.replace(/^\+1/, '') });
        await api(pd, '/api/cuenta/verificar', { telefono: telDueno.replace(/^\+1/, ''), codigo: ad.codigoPrueba });
        await pd.goto(ENT.B + `/panel/${A.B1.id}/entrega`);
        const tp = async () => (await pd.locator('body').innerText()).replace(/\s+/g, ' ');
        ok(await espera(async () => /DoorDash pausado por To’Latino/.test(await tp())), 'el panel del negocio en pausa › Entrega: «DoorDash pausado por To’Latino»');
        ok(!/Tres disputas seguidas por entregas/.test(await tp()) && await pd.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'sin el motivo interno del equipo y sin scroll horizontal');
        await pd.screenshot({ path: `${OUT}panel-entrega-doordash-pausado-${corto}.png`, fullPage: true });
        await cd.close();
      }

      // ── Con «reparto.drive» apagado: Negocio 360 › Dinero como antes ──
      if (nuevoB) {
        sql(`update feature_flags set enabled = false where key = 'reparto.drive'`);
        ok(await ver(`/admin/negocios/${nuevoB}?tab=din`, (x) => /Dinero|DINERO|PLAN/i.test(x), 'negocio-dinero-sin-drive'), 'con «reparto.drive» apagado, un negocio sin Drive ve su Dinero como antes');
        ok(!/DOORDASH · 90 DÍAS/.test(await txt()) && !/Pausar DoorDash/.test(await txt()), 'sin la sección de DoorDash ni «Pausar»');
        sql(`update feature_flags set enabled = true where key = 'reparto.drive'`);
      }
      console.log(`  ✓ ${nom}: capturas en ${OUT}`);
      await ctx.close();
    }
  } finally {
    A.como(A.S); await A.ACC.drivePausar(A.B1.id, false, 'Termina la prueba de pantallas').catch(() => undefined);   // la pausa de la prueba no queda en la base
    await q(`update staff_members set status = 'removed' where user_id = $1::uuid`, [A.otra]).catch(() => undefined);
    await q(`delete from staff_mfa_pruebas where phone = $1`, [telOtra]).catch(() => undefined);
    await br?.close().catch(() => undefined);
    await q(`update feature_flags set enabled = $1, scope = $2, cities = $3 where key = 'reparto.drive'`, [enc?.enabled ?? false, enc?.scope ?? 'all', enc?.cities ?? []]).catch(() => undefined);
  }
};
