// 24 dic (CIT-3 y Belleza pieza A; docs/diseno/plan/belleza-cierre.md) · Lo que un cambio deja sin resolver, por la PANTALLA real (teléfono 393, ES y EN; capturas también en escritorio):
//   1. Marcar el día cerrado GUARDA al momento y abre «Resolver» sin tocar ninguna reserva; cerrada, Hoy dice cuántas quedan.
//   2. Una por una: «La atiendo igual», «Cancelar y avisar» con motivo, la solicitud «No puedo ese día»; el aviso desaparece.
//   3. «Proponer otra hora a todas»: antes → después sin mandar nada; al confirmar quedan las propuestas.
//   4. Quitar a alguien del equipo con citas: «Saliendo: faltan N citas»; al pasar una y cancelar la otra, sale.
//   5. En inglés: la lista y «Cancel all and notify» con su total de depósitos.
//   6. Super Admin: la confirmación dice cuántas reservas hay; al suspender se elige qué pasa; quitar de la página a quien ya no recibía citas no se atasca.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/cierre-con-citas-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const { sql, cita, op, est, B, TZ } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const ESCRITORIO = { width: 1440, height: 900 };

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [], ADM = telefonoLibre('5705556');
  try {
    const Ana = await X.persona(br, 'Ana'), Eva = await X.persona(br, 'Eva'), Leo = await X.persona(br, 'Leo'), Dora = await X.persona(br, 'Dora'), Rita = await X.persona(br, 'Rita'), Sol = await X.persona(br, 'Sol');
    const n = X.negocio('NEG-BELL', 'cierre', Dora), p = Dora.p;
    p.on('pageerror', (e) => errores.push(e.message));
    const ir = async (url, pg = p) => { await pg.goto(B + url); await pg.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (pg = p) => (await pg.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (re, m, pg = p) => { await pg.getByText(re).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(pg)).slice(0, 1200)}`); }); ok(true, m); };
    const hasta = async (f, m) => { for (let i = 0; i < 80; i++) { if (f()) return ok(true, m); await p.waitForTimeout(250); } throw new Error('ASSERT ' + m); };
    const hoja = () => p.getByRole('dialog').last();
    const boton = (re, en = p) => en.getByRole('button', { name: re }).last();
    const fila = (nombre) => hoja().getByRole('listitem').filter({ hasText: nombre });
    // Cada captura, en teléfono y en computadora (la hoja sigue abierta al cambiar el ancho).
    const foto = async (nombre, pg = p) => { if (!FOTOS) return; await pg.waitForTimeout(400); await pg.screenshot({ path: `${FOTOS}/${nombre}-telefono.png` }); await pg.setViewportSize(ESCRITORIO); await pg.waitForTimeout(400); await pg.screenshot({ path: `${FOTOS}/${nombre}-escritorio.png` }); await pg.setViewportSize(X.TEL.viewport); await pg.waitForTimeout(200); };
    const fecha = (d) => sql(`select (now() at time zone '${TZ}')::date + ${d}`);
    const cerrados = (biz, ymd) => Number(sql(`select count(*) from special_hours where business_id = '${biz}' and status = 'active' and date_from = '${ymd}'`));
    // Tu página › Horario › vacaciones de un día.
    const marcar = async (biz, ymd, T) => {
      await ir(`/panel/${biz}/pagina/hor`);
      await boton(T('Agregar vacaciones o un día', 'Add a vacation or a day')).click();
      await p.getByRole('textbox', { name: T(/^DESDE/, /^FROM/) }).fill(ymd);
      await boton(T('Guardar el día', 'Save the day')).click();
      await hoja().waitFor({ timeout: 20000 });
    };

    console.log('1 · Se guarda al momento y se abre «Resolver»');
    const es = (a) => a, d3 = fecha(3);
    const a = cita(n.id, Ana, '', { d: 3, h: 10 }), e = cita(n.id, Eva, '', { d: 3, h: 12 }), s = cita(n.id, Leo, '', { d: 3, h: 14 }, { status: 'pending' });
    await marcar(n.id, d3, es);
    await hay('2 citas y 1 solicitud', 'el título cuenta lo que hay');
    await fila('Ana').waitFor();
    ok(cerrados(n.id, d3) === 1 && await fila('Eva').count() === 1 && await fila('Leo').count() === 1, 'el día quedó guardado y salen las tres');
    ok(est(a) === 'confirmed||' && est(e) === 'confirmed||' && est(s) === 'pending||', 'sin tocar ninguna reserva');
    await foto('cierre-resolver-es');
    await boton('Cerrar', hoja()).click();

    console.log('2 · La tarea de Hoy y una por una');
    await ir(`/panel/${n.id}/hoy`);
    await hay('Tienes 3 reservas en días que cierras', 'Hoy dice cuántas quedan');
    await foto('cierre-hoy-es');
    await boton('Resolver').click();
    await boton('La atiendo igual', fila('Ana')).click();
    await hasta(() => op(a, `details ? 'igual'`) === 't', '«La atiendo igual» queda anotada');
    await fila('Ana').waitFor({ state: 'detached' });
    await boton('Cancelar y avisar', fila('Eva')).click();
    ok((await hoja().locator('textarea').inputValue()) === 'Ese día no abrimos.' && est(e) === 'confirmed||', 'cancelar pide el motivo, ya escrito');
    await boton('Sí, cancelar y avisar', hoja()).click();
    await hasta(() => est(e).startsWith('cancelled|'), 'la de Eva queda cancelada');
    await fila('Eva').waitFor({ state: 'detached' });
    await boton('No puedo ese día', fila('Leo')).click();
    await boton('Sí, cancelar y avisar', hoja()).click();
    await hasta(() => !est(s).startsWith('pending'), 'la solicitud queda contestada');
    await hay('Ya no queda ninguna por resolver.', 'la hoja lo dice');
    await boton('Cerrar', hoja()).click();
    await ir(`/panel/${n.id}/hoy`);
    ok(!/reservas? en (un día|días) que cierras/.test(await texto()) && est(a) === 'confirmed||', 'el aviso desaparece y la atendida sigue en pie');

    console.log('3 · «Proponer otra hora a todas»');
    const m = X.negocio('NEG-BELL', 'todas', Dora), d6 = fecha(6);
    sql(`update business_hours set ranges = '[["09:00","18:00"]]'::jsonb where business_id = '${m.id}' and module = ''`);
    const T = [Ana, Eva, Leo, Rita, Sol].map((q, i) => cita(m.id, q, '', { d: 6, h: 10 + i }));
    await marcar(m.id, d6, es);
    await fila('Ana').waitFor();
    await foto('cierre-lista-larga-es');
    await boton('Proponer otra hora a todas', hoja()).click();
    await hay('Mandar 5 propuestas', 'enseña las cinco horas antes de mandar');
    ok(await hoja().getByRole('listitem').count() === 5 && /Antes:/.test(await hoja().innerText()), 'antes → después, una por persona');
    ok(Number(sql(`select count(*) from change_proposals where status = 'open' and operation_id in (select id from operations where business_id = '${m.id}')`)) === 0, 'y todavía no mandó nada');
    await foto('cierre-proponer-todas-es');
    await boton('Mandar 5 propuestas', hoja()).click();
    await hasta(() => Number(sql(`select count(*) from change_proposals where status = 'open' and operation_id in (select id from operations where business_id = '${m.id}')`)) === 5, 'quedan las cinco propuestas');
    await hay('ESPERANDO RESPUESTA', 'la lista dice que esperan respuesta');
    ok(T.every((x) => est(x).startsWith('confirmed|') || est(x).startsWith('change_proposed|')), 'ninguna se canceló');

    console.log('4 · Quitar a alguien con citas');
    const q = X.negocio('NEG-BELL', 'sale', Dora), mia = X.miembro(q.id, 'Mia Ruiz');
    const q1 = cita(q.id, Ana, '', { d: 4, h: 10 }, { con: mia }), q2 = cita(q.id, Eva, '', { d: 4, h: 12 }, { con: mia });
    await ir(`/panel/${q.id}/pagina/equipo?det=stf:${mia}`);
    await boton('Quitar del equipo').click();
    await boton('Decidir una por una').click(); // o pasarlas, soltarlas o cancelarlas todas (equipo-quitar)
    await boton('Sí, quitar del equipo').click();
    await fila('Ana').waitFor({ timeout: 20000 });
    ok(sql(`select status || '|' || takes_bookings || '|' || (leaving is not null) from business_members where id = '${mia}'`) === 'active|false|true', 'deja de recibir al momento y queda saliendo');
    await hay('Reservas por decidir', 'la hoja dice que hay reservas por decidir', p);
    await foto('cierre-equipo-lista-es');
    await boton('Cerrar', hoja()).click();
    await ir(`/panel/${q.id}/pagina/equipo`);
    await hay('Saliendo: faltan 2 citas', 'el equipo lo dice');
    await foto('equipo-saliendo-es');
    await ir(`/panel/${q.id}/hoy`);
    await boton('Resolver').click();
    await boton('Pasar a otra persona', fila('Ana')).click();
    await boton(/^Pasar a Dora/, hoja()).click();
    await hasta(() => op(q1, `member_id = '${q.dueno}'`) === 't', 'la de Ana pasa a la dueña');
    await fila('Ana').waitFor({ state: 'detached' });
    await boton('Cancelar y avisar', fila('Eva')).click();
    await boton('Sí, cancelar y avisar', hoja()).click();
    await hasta(() => est(q2).startsWith('cancelled|') && sql(`select status from business_members where id = '${mia}'`) === 'removed', 'con la última decidida, sale del equipo');

    console.log('4b · Apagar Citas con una cita dentro (regla 6)');
    const z = X.negocio('NEG-BELL', 'apaga', Dora), z1 = cita(z.id, Ana, '', { d: 4, h: 10 });
    await ir(`/panel/${z.id}/vendes/citas`);
    await hay('Apagar Citas', 'Citas ofrece apagarse');
    await p.getByText('Apagar Citas').last().click();
    await fila('Ana').waitFor({ timeout: 20000 });
    await hay('Apagaste esa parte', 'la hoja se abre y dice por qué');
    await boton('Cerrar', hoja()).click();
    await ir(`/panel/${z.id}/hoy`);
    await hay('Tienes 1 reserva por decidir', 'Hoy la sigue pidiendo con Citas apagado');
    await ir(`/panel/${z.id}/hoy?det=cita:${z1}`);
    await hay(new RegExp(z1), 'y el detalle de la cita abre');
    await ir(`/panel/${z.id}/clientes`);
    await hay(/Ana/, 'y sale en Clientes');

    console.log('5 · En inglés');
    await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    const en = (_, b) => b, d4 = fecha(4);
    const x = cita(n.id, Ana, '', { d: 4, h: 10 }, { dep: 1000 }), y = cita(n.id, Eva, '', { d: 4, h: 12 });
    await marcar(n.id, d4, en);
    await fila('Ana').waitFor();
    await hay('Bookings on days you close', 'el título, en inglés');
    await foto('cierre-resolver-en');
    await boton('Cancel all and notify', hoja()).click();
    await hay(/\$10(\.00)? in deposits goes back/, 'la confirmación dice cuánto vuelve');
    ok((await hoja().locator('textarea').inputValue()) === 'We are closed that day.', 'el motivo, en inglés');
    await foto('cierre-todas-en');
    await boton('Yes, cancel all', hoja()).click();
    await hasta(() => est(x).startsWith('cancelled|') && est(y).startsWith('cancelled|'), 'quedan las dos canceladas');
    await hay('Nothing left to sort out.', 'la hoja lo dice en inglés');

    console.log('6 · Super Admin');
    sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${ADM}', now(), 'Adela', 'Cierre', 'hzl', 'es', true)`);
    sql(`insert into staff_members (user_id, role, cities, status, added_by) select id, 'admin', '{}', 'active', id from users where phone = '+1${ADM}'`);
    sql(`insert into staff_mfa_pruebas (phone, note) values ('+1${ADM}', 'cierre-con-citas-ui') on conflict do nothing`);
    const g = await (await br.newContext(X.TEL)).newPage(); g.on('pageerror', (er) => errores.push(er.message)); await X.entrar(g, ADM);
    const w = X.negocio('NEG-BELL', 'admin', Dora), lu = X.miembro(w.id, 'Lu Paz', { recibe: false });
    const w1 = cita(w.id, Ana, '', { d: 5, h: 10 }, { con: lu }), w2 = cita(w.id, Eva, '', { d: 5, h: 12 });
    const clic = async (loc) => { await loc.first().waitFor({ timeout: 20000 }); await loc.first().click(); };
    const rol = (re) => g.locator('button, [role=button]').filter({ hasText: re });
    await ir(`/admin/negocios/${w.id}?tab=equipo`, g);
    await clic(rol(/^Quitar de la página$/));
    await clic(g.getByText('Otra cosa: fotos, datos, repetido', { exact: true }));
    await hay('Hay 1 reserva por delante.', 'quitar de la página dice cuántas hay', g);
    await clic(g.getByText('Varios reportes coinciden', { exact: true }));
    await clic(rol(/^Confirmar$/));
    await hasta(() => sql(`select hidden_by_admin is not null from business_members where id = '${lu}'`) === 't', 'y se guarda a la primera, aunque ya no recibía citas');
    await ir(`/admin/negocios/${w.id}`, g);
    await clic(rol(/^Suspender$/));
    await clic(g.getByText('Otra cosa: fotos, datos, repetido', { exact: true }));
    await hay('Hay 2 reservas por delante.', 'suspender dice cuántas hay', g);
    await clic(g.getByText('Varios reportes coinciden', { exact: true }));
    ok(await rol(/^Confirmar$/).first().isDisabled().catch(() => false) || (await rol(/^Confirmar$/).first().getAttribute('aria-disabled')) === 'true', 'sin elegir qué pasa con ellas no se confirma');
    await clic(g.getByText('Cancelar con devolución', { exact: true }));
    await foto('admin-suspender-es', g);
    await clic(rol(/^Confirmar$/));
    await hasta(() => est(w1).startsWith('cancelled|') && est(w2).startsWith('cancelled|'), 'suspendido: las dos quedan canceladas');
    ok(!errores.length, `sin errores en la página ${errores.join(' · ')}`);
  } finally {
    sql(`delete from staff_mfa_pruebas where phone = '+1${ADM}'`);
    sql(`update staff_members set status = 'removed' where user_id in (select id from users where phone = '+1${ADM}')`);
    X.limpiar(); await br.close();
  }
  console.log('cierre-con-citas-ui ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
