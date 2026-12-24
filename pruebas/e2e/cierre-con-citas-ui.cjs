// 24 dic (CIT-3; docs/diseno/plan/cierre-con-citas.md › Pantallas) · Cerrar un día con reservas dentro, por la PANTALLA real (teléfono 393, ES y EN; capturas también en escritorio):
//   1. Marcar el día cerrado abre la hoja y NO guarda; «No cerrar» lo deja como estaba.
//   2. «Guardar y resolver después» guarda sin tocar ninguna reserva y Hoy dice cuántas quedan.
//   3. Resolver: una «La atiendo igual», otra cancelada con motivo, la solicitud «No puedo ese día»; el aviso desaparece.
//   4. En inglés: la hoja, el aviso y «Cancel all and notify» con su total de depósitos.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/cierre-con-citas-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, cita, op, est, B, TZ } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const ESCRITORIO = { width: 1440, height: 900 };

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Eva = await X.persona(br, 'Eva'), Leo = await X.persona(br, 'Leo'), Dora = await X.persona(br, 'Dora');
    const n = X.negocio('NEG-BELL', 'cierre', Dora), p = Dora.p;
    p.on('pageerror', (e) => errores.push(e.message));
    const ir = async (url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async () => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (re, m) => { await p.getByText(re).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto()).slice(0, 900)}`); }); ok(true, m); };
    const hasta = async (f, m) => { for (let i = 0; i < 80; i++) { if (f()) return ok(true, m); await p.waitForTimeout(250); } throw new Error('ASSERT ' + m); };
    const hoja = () => p.getByRole('dialog').last();
    const boton = (re, en = p) => en.getByRole('button', { name: re }).last();
    const fila = (nombre) => hoja().getByRole('listitem').filter({ hasText: nombre });
    // Cada captura, en teléfono y en computadora (la hoja sigue abierta al cambiar el ancho).
    const foto = async (nombre) => { if (!FOTOS) return; await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}-telefono.png` }); await p.setViewportSize(ESCRITORIO); await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}-escritorio.png` }); await p.setViewportSize(X.TEL.viewport); await p.waitForTimeout(200); };
    const fecha = (d) => sql(`select (now() at time zone '${TZ}')::date + ${d}`);
    const cerrados = (ymd) => Number(sql(`select count(*) from special_hours where business_id = '${n.id}' and status = 'active' and date_from = '${ymd}'`));
    // Tu página › Horario › vacaciones de un día: deja la hoja abierta.
    const marcar = async (ymd, T) => {
      await ir(`/panel/${n.id}/pagina/hor`);
      await boton(T('Agregar vacaciones o un día', 'Add a vacation or a day')).click();
      await p.getByRole('textbox', { name: T(/^DESDE/, /^FROM/) }).fill(ymd);
      await boton(T('Guardar el día', 'Save the day')).click();
      await hay(T('Nada se cancela solo.', 'Nothing is cancelled on its own.'), 'sale la hoja antes de guardar');
    };

    console.log('1 · La hoja antes de guardar (español)');
    const es = (a) => a, d3 = fecha(3);
    const a = cita(n.id, Ana, '', { d: 3, h: 10 }), e = cita(n.id, Eva, '', { d: 3, h: 12 }), s = cita(n.id, Leo, '', { d: 3, h: 14 }, { status: 'pending' });
    await marcar(d3, es);
    await hay('Tienes 2 citas y 1 solicitud en ese horario', 'el título cuenta lo que hay');
    ok(await fila('Ana').count() === 1 && await fila('Eva').count() === 1 && await fila('Leo').count() === 1 && cerrados(d3) === 0, 'lista las tres y todavía no guardó');
    await foto('cierre-antes-es');
    await boton('No cerrar', hoja()).click();
    ok(cerrados(d3) === 0, '«No cerrar» no guarda nada');
    await marcar(d3, es);
    await boton('Guardar y resolver después', hoja()).click();
    await hasta(() => cerrados(d3) === 1, '«Guardar y resolver después» guarda el día');
    ok(est(a) === 'confirmed||' && est(e) === 'confirmed||' && est(s) === 'pending||', 'y no toca ninguna reserva');

    console.log('2 · La tarea de Hoy y resolver');
    await ir(`/panel/${n.id}/hoy`);
    await hay('Tienes 3 reservas en días que cierras', 'Hoy dice cuántas quedan');
    await foto('cierre-hoy-es');
    await boton('Resolver').click();
    await fila('Ana').waitFor();
    await foto('cierre-resolver-es');
    await boton('La atiendo igual', fila('Ana')).click();
    await hasta(() => op(a, `details ? 'igual'`) === 't', '«La atiendo igual» queda anotada');
    await fila('Ana').waitFor({ state: 'detached' });
    await boton('Cancelar y avisar', fila('Eva')).click();
    ok((await hoja().locator('textarea').inputValue()) === 'Ese día no abrimos.' && est(e) === 'confirmed||', 'cancelar pide el motivo, ya escrito');
    await boton('Sí, cancelar y avisar', hoja()).click();
    await hasta(() => est(e).startsWith('cancelled|'), 'la de Eva queda cancelada');
    await fila('Eva').waitFor({ state: 'detached' });
    await boton('No puedo ese día', fila('Leo')).click();
    await hasta(() => !est(s).startsWith('pending'), 'la solicitud queda contestada');
    await hay('Ya no queda ninguna por resolver.', 'la hoja lo dice');
    await boton('Cerrar', hoja()).click();
    await ir(`/panel/${n.id}/hoy`);
    ok(!/reservas? en (un día|días) que cierras/.test(await texto()) && est(a) === 'confirmed||', 'el aviso desaparece y la atendida sigue en pie');

    console.log('3 · En inglés');
    await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
    const en = (_, b) => b, d4 = fecha(4);
    const x = cita(n.id, Ana, '', { d: 4, h: 10 }, { dep: 1000 }), y = cita(n.id, Eva, '', { d: 4, h: 12 });
    await marcar(d4, en);
    await hay('You have 2 bookings in those hours', 'el título, en inglés');
    await foto('cierre-antes-en');
    await boton('Sort them now', hoja()).click();
    await hasta(() => cerrados(d4) === 1, '«Sort them now» guarda primero');
    await boton('Cancel all and notify', hoja()).click();
    await hay(/\$10(\.00)? in deposits goes back/, 'la confirmación dice cuánto vuelve');
    ok((await hoja().locator('textarea').inputValue()) === 'We are closed that day.', 'el motivo, en inglés');
    await foto('cierre-todas-en');
    await boton('Yes, cancel all', hoja()).click();
    await hasta(() => est(x).startsWith('cancelled|') && est(y).startsWith('cancelled|'), 'quedan las dos canceladas');
    await hay('Nothing left to sort out.', 'la hoja lo dice en inglés');
    ok(!errores.length, `sin errores en la página ${errores.join(' · ')}`);
  } finally { X.limpiar(); await br.close(); }
  console.log('cierre-con-citas-ui ✓'); process.exit(0);
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
