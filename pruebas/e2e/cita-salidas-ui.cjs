// 23 dic (Citas · salidas, pantallas; docs/diseno/plan/citas-dinero-salidas.md) · Las salidas de una cita confirmada por la PANTALLA real (teléfono 393 y escritorio 1440, ES y EN), con negocios
// propios (pruebas/lib/citas-negocio-base.cjs):
//   1. «No llegó» de quien reservó: antes de su hora se dice desde cuándo; pasada la franja, dice qué pasa con el dinero y cancela.
//   2. Cancelar con el negocio en camino: se dice lo que se queda, antes y después.
//   3. El negocio propone otra hora desde el panel y la persona la acepta.
//   4. El negocio pasa la cita a otra persona desde el panel.
//   5. El negocio cancela desde el panel con motivo; la persona lo ve, y la Ayuda ya no habla del precio publicado.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/cita-salidas-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, cita, op, est, pago, B, TZ } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora');
    const hogar = X.negocio('NEG-HOGAR', 'hogar', Dora), bell = X.negocio('NEG-BELL', 'bell', Dora);
    // Una pestaña por persona, vista e idioma, con la sesión de quien ya entró.
    const tabs = new Map();
    const tab = async (quien, v, lang) => {
      const k = `${quien.id}|${v.k}|${lang}`;
      if (!tabs.has(k)) {
        const { k: _n, ...o } = v, ctx = await br.newContext({ ...o, storageState: await quien.p.context().storageState() });
        await ctx.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await ctx.newPage(); p.on('pageerror', (e) => errores.push(e.message)); tabs.set(k, p);
      }
      return tabs.get(k);
    };
    const ir = async (p, url) => { await p.goto(B + url); await p.waitForLoadState('networkidle').catch(() => undefined); };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
    const hay = async (p, re, m) => { await p.getByText(re).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 900)}`); }); ok(true, m); };
    const boton = (p, re) => p.getByRole('button', { name: re }).last();
    const foto = async (p, nombre, en) => { if (!FOTOS) return; if (en) await en.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}.png` }); };
    // Las cuatro miradas: cada vista y cada idioma abre la página, hace lo suyo (sin confirmar) y se captura.
    const cuatro = async (quien, url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const en = await hacer(p, lang === 'es', `${v.k} ${lang}`); await foto(p, `${nombre}-${v.k}-${lang}`, en); } };
    const panel = (n, num) => `/panel/${n.id}/hoy?det=cita:${num}`;

    console.log('1 · «No llegó»');
    // «Desde las …» sale el día de la cita: de noche, la de dentro de 30 min caería mañana.
    await require('../lib/negocio-nuevo.cjs').lejosDeMedianoche(240);
    const faltan = Math.floor(Number(require('../lib/negocio-nuevo.cjs').sql(`select extract(epoch from date_trunc('day', now() at time zone 'America/New_York') + interval '1 day' - (now() at time zone 'America/New_York')) / 60`)));
    const antes = cita(hogar.id, Ana, 'hogar', Math.min(30, faltan - 2), { dep: 2000 }), x1 = cita(hogar.id, Ana, 'hogar', -200, { dep: 2000 });
    const tel = await tab(Ana, VISTAS[0], 'es'), telD = await tab(Dora, VISTAS[0], 'es');
    await ir(tel, `/cita/${antes}`); await hay(tel, /Si nadie llega, podrás marcarlo desde las/, 'antes de su hora dice desde cuándo'); await foto(tel, 'cliente-no-llego-desde-telefono-es', tel.getByText(/Si nadie llega/));
    await cuatro(Ana, `/cita/${x1}`, 'cliente-no-llego', async (p, es, m) => {
      await boton(p, es ? /^No llegó$/ : /^Nobody came$/).click(); await hay(p, es ? /La visita se cancela sin costo para ti\. Pedimos la devolución de \$20/ : /cancelled at no cost to you\. We request a refund of \$20/, `${m}: antes de confirmar dice qué pasa con el dinero`);
      ok((await p.getByRole('button', { name: es ? /^Cancelar cita$/ : /^Cancel booking$/ }).count()) === 0, `${m}: «Cancelar cita» no sale junto a «No llegó»`);
    });
    // El título exacto: «Ya pasó tu franja. ¿Nadie llegó?» y la hoja «¿Nadie llegó?» ya estaban ANTES de confirmar, y la base se leía con la acción a medias (nocturna 51373266238).
    await ir(tel, `/cita/${x1}`); await boton(tel, /^No llegó$/).click(); await boton(tel, /^Sí, no llegó$/).click(); await hay(tel, /^Nadie llegó$/, 'queda «Nadie llegó»');
    ok(est(x1) === 'cancelled||no_llego' && pago(x1) === 'refunded|2000', `cancelada y devuelto (${est(x1)} ${pago(x1)})`); await foto(tel, 'cliente-no-llego-hecho-telefono-es');

    console.log('2 · Cancelar con el negocio en camino');
    const x2 = cita(hogar.id, Ana, 'hogar', 30, { dep: 2000, paso: 'road' });
    await cuatro(Ana, `/cita/${x2}`, 'cliente-cancelar-camino', async (p, es, m) => {
      await boton(p, es ? /^Cancelar cita$/ : /^Cancel booking$/).click(); await hay(p, es ? /ya va en camino\. El depósito de \$20 se queda con/ : /is already on the way\. The \$20 deposit stays with/, `${m}: dice lo que se queda`);
    });
    await ir(tel, `/cita/${x2}`); await boton(tel, /^Cancelar cita$/).click(); await boton(tel, /^Sí, cancelar$/).click(); await hay(tel, /Cancelaste cuando ya iban en camino/, 'después lo dice así, no «con menos de X h»');
    ok(!/con menos de \d+ h/.test(await texto(tel)) && pago(x2) === 'captured|0', 'el depósito se queda'); await foto(tel, 'cliente-cancelar-camino-hecho-telefono-es');

    console.log('3 · Proponer otra hora y aceptarla');
    const x3 = cita(hogar.id, Ana, 'hogar', { d: 3, h: 10 }, { dep: 2000 });
    sql(`insert into operation_events (operation_id, kind, actor, note) select id, 'quote', 'member', '{"es":"Mandaste el estimado · 1 líneas · $89","en":"You sent the estimate · 1 lines · $89"}'::jsonb from operations where number = '${x3}'`);
    await cuatro(Dora, panel(hogar, x3), 'panel-proponer', async (p, es, m) => {
      await hay(p, es ? /· 1 línea ·/ : /· 1 line ·/, `${m}: el historial dice una línea en singular`);
      await hay(p, es ? /[Pp]odrás marcar .*«Voy en camino» desde las .* y «Llegué» desde las 9:00 AM/ : /“On my way” from .* and “I arrived” from 9:00 AM/, `${m}: desde qué hora se marcan`);
      await boton(p, es ? /^Proponer otra hora$/ : /^Propose another time$/).click(); await hay(p, es ? /^DÍA$/ : /^DAY$/, `${m}: salen los días`);
      await p.getByText(es ? /^Mañana / : /^Tomorrow /).last().click(); await p.getByText(/^2:00 PM$/).last().click(); await boton(p, es ? /^Proponer las 2:00 PM$/ : /^Propose 2:00 PM$/).waitFor();
      return boton(p, es ? /^Proponer las 2:00 PM$/ : /^Propose 2:00 PM$/);
    });
    await ir(telD, panel(hogar, x3)); await boton(telD, /^Proponer otra hora$/).click(); await telD.getByText(/^Mañana /).last().click(); await telD.getByText(/^2:00 PM$/).last().click(); await boton(telD, /^Proponer las 2:00 PM$/).click();
    await hay(telD, /Propusiste .* La cita sigue a las 10:00 AM mientras Ana contesta/, 'el panel dice que espera respuesta'); await foto(telD, 'panel-propuesta-mandada-telefono-es', telD.getByText(/Propusiste /));
    await cuatro(Ana, `/cita/${x3}`, 'cliente-propuesta', async (p, es, m) => {
      await hay(p, es ? /te propone otra hora\. Tu cita sigue a las .* mientras contestas/ : /proposes another time\. Your booking stays at .* while you answer/, `${m}: las dos horas`);
      await boton(p, es ? /^Aceptar esta hora$/ : /^Accept this time$/).waitFor(); ok((await boton(p, es ? /^No, gracias$/ : /^No, thanks$/).count()) === 1, `${m}: aceptar y rechazar`);
    });
    await ir(tel, `/cita/${x3}`); await boton(tel, /^Aceptar esta hora$/).click(); await hay(tel, /tu cita cambió de hora/, 'aceptada');
    ok(op(x3, `to_char(scheduled_at at time zone '${TZ}', 'HH24:MI')`) === '14:00' && est(x3) === 'confirmed||', 'quedó a las 2:00 PM');

    console.log('4 · Pasarla desde el panel');
    const it = X.servicio(bell.id, null, 8900), rita = X.miembro(bell.id, 'Rita Mora'); X.hace(it, bell.dueno, rita);
    const x4 = cita(bell.id, Ana, '', { d: 1, h: 10 }, { svc: it, dep: 2000 });
    await cuatro(Dora, panel(bell, x4), 'panel-pasar', async (p, es, m) => {
      await boton(p, es ? /^Pasarla$/ : /^Reassign$/).click(); await p.getByRole('button', { name: /Rita Mora/ }).first().click(); await boton(p, es ? /^Pasarla a Rita$/ : /^Give it to Rita$/).waitFor(); ok(true, `${m}: elige a quién`);
      return boton(p, es ? /^Pasarla a Rita$/ : /^Give it to Rita$/);
    });
    await ir(telD, panel(bell, x4)); await boton(telD, /^Pasarla$/).click(); await telD.getByRole('button', { name: /Rita Mora/ }).first().click(); await boton(telD, /^Pasarla a Rita$/).click(); await hay(telD, /la cita es de Rita/, 'pasada');
    ok(op(x4, 'member_id') === rita, 'la tiene Rita'); await ir(tel, `/cita/${x4}`); await hay(tel, /Rita Mora/, 'la persona ve el nombre de quien va'); await foto(tel, 'cliente-pasada-telefono-es');
    // Sin nadie más que pueda: se dice por qué.
    const x4b = cita(hogar.id, Ana, 'hogar', { d: 4, h: 10 }); await ir(telD, panel(hogar, x4b)); await boton(telD, /^Pasarla$/).click(); await hay(telD, /No hay otra persona en tu equipo/, 'sin nadie que pueda, dice por qué'); await foto(telD, 'panel-pasar-nadie-telefono-es', telD.getByText(/No hay otra persona/).last());

    console.log('5 · Cancelar desde el panel');
    const x5 = cita(bell.id, Ana, '', { d: 2, h: 10 }, { svc: it, dep: 2000 }), motivo = 'Se enfermó quien atiende';
    await cuatro(Dora, panel(bell, x5), 'panel-cancelar', async (p, es, m) => {
      await boton(p, es ? /^Cancelar cita$/ : /^Cancel booking$/).click(); await hay(p, es ? /Se pide la devolución de \$20 al cliente\./ : /A \$20 refund to the client is requested\./, `${m}: dice cuánto vuelve antes de tocar`);
      await p.getByLabel(es ? /MOTIVO/ : /REASON/).fill(motivo); return boton(p, es ? /^Sí, cancelar la cita$/ : /^Yes, cancel booking$/);
    });
    await ir(telD, panel(bell, x5)); await boton(telD, /^Cancelar cita$/).click(); await telD.getByLabel(/MOTIVO/).fill(motivo); await boton(telD, /^Sí, cancelar la cita$/).click(); await hay(telD, /Cita cancelada\./, 'cancelada desde el panel');
    ok(est(x5) === 'cancelled||negocio' && pago(x5) === 'refunded|2000', `vuelve todo (${est(x5)} ${pago(x5)})`);
    await cuatro(Ana, `/cita/${x5}`, 'cliente-cancelada-negocio', async (p, es, m) => {
      await hay(p, es ? /El negocio canceló tu cita/ : /The business cancelled your booking/, `${m}: dice quién canceló`); await hay(p, new RegExp(motivo), `${m}: con el motivo`);
      ok(!/Cancelaste|You cancelled|Cancelled in time/.test(await texto(p)), `${m}: no dice «cancelaste»`);
    });
    // La Ayuda de una cancelada solo se abre si el depósito sigue cobrado (cancelación tardía).
    const x6 = cita(bell.id, Ana, '', 30, { svc: it, dep: 2000, status: 'cancelled' });
    sql(`update operations set cancelled_by = 'user', cancelled_at = now(), cancel_reason = 'tarde', details = details || '{"perdio":true}'::jsonb where number = '${x6}'`);
    await cuatro(Ana, `/cita/${x6}/ayuda?de=compa`, 'cliente-ayuda-cancelada', async (p, es, m) => { await p.locator('textarea:visible').first().waitFor({ timeout: 20000 }); ok(true, `${m}: abre la Ayuda`); ok(!/precio publicado|posted price\./.test(await texto(p)), `${m}: sin la nota del precio publicado`); });

    ok(!errores.length, `sin errores de página (${errores.join(' | ').slice(0, 300)})`);
    console.log('\nOK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
