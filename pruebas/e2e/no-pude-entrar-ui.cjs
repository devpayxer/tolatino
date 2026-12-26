// 24 dic (AUT-37 y AUT-90, pantallas) · «No había nadie» y «No pude entrar» por la PANTALLA real (teléfono 393 y escritorio 1440, ES y EN), en Hogar y en Auto a domicilio:
//   1. «No había nadie» pregunta antes, con el depósito; «Volver» no marca nada; confirmado, el depósito queda detenido y «Me equivoqué» devuelve la cita a «Llegué».
//   2. «No pude entrar»: llamar, motivo, qué pasó y foto. El cliente ve el motivo, la foto y «No fue así». En Hogar el depósito vuelve al cliente (S-134); en Auto, detenido.
// Uso: PRUEBAS_URL=http://localhost:32xx PRUEBAS_DB_CONT=… node pruebas/e2e/no-pude-entrar-ui.cjs [carpeta de capturas]
const { chromium } = require('playwright');
const fs = require('fs');
const X = require('../lib/citas-negocio-base.cjs');
const { sql, est, pago, salio, deOp, op, B } = X;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const FOTOS = process.argv[2] || process.env.PRUEBAS_CAPTURAS || '';
const VISTAS = [{ k: 'telefono', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { k: 'escritorio', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }];

(async () => {
  if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
  const br = await chromium.launch(), errores = [];
  try {
    await require('../lib/negocio-nuevo.cjs').lejosDeMedianoche(240);
    const Ana = await X.persona(br, 'Ana'), Dora = await X.persona(br, 'Dora'), N = { hogar: X.negocio('NEG-HOGAR', 'nehui', Dora), auto: X.negocio('NEG-AUTO', 'neaui', Dora) };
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
    const hay = async (p, re, m) => { await p.getByText(re).first().waitFor({ timeout: 20000 }).catch(async () => { throw new Error(`ASSERT ${m} · no sale ${re}: ${(await texto(p)).slice(0, 1200)}`); }); ok(true, m); };
    const boton = (p, re) => p.getByRole('button', { name: re }).last(), cuantos = (p, re) => p.getByRole('button', { name: re }).count();
    const foto = async (p, nombre, en) => { if (!FOTOS) return; if (en) await en.scrollIntoViewIfNeeded(); await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nombre}.png` }); };
    const cuatro = async (quien, url, nombre, hacer) => { for (const v of VISTAS) for (const lang of ['es', 'en']) { const p = await tab(quien, v, lang); await ir(p, url); const en = await hacer(p, lang === 'es', `${v.k} ${lang}`); await foto(p, `${nombre}-${v.k}-${lang}`, en); } };
    const panel = (n, num) => `/panel/${n.id}/hoy?det=cita:${num}`;
    /* Ya en el sitio: marcó «Llegué» hace 40 minutos y nadie abre. */
    const cita = (k, o = {}) => { const n = X.cita(N[k].id, Ana, k, -40, { paso: 'in', dep: 2000, dom: k === 'auto', dur: 120, ...o }); sql(`insert into operation_events (operation_id, kind, actor, at) values (${deOp(n)}, 'arrived', 'member', now() - interval '40 minutes')`); return n; };
    const quieta = (n) => est(n) === 'confirmed|in|' && pago(n) === 'captured|0' && salio(n) === '0|0';
    const tel = await tab(Ana, VISTAS[0], 'es'), telD = await tab(Dora, VISTAS[0], 'es');

    console.log('1 · «No había nadie» pregunta antes');
    for (const k of ['hogar', 'auto']) {
      const n = cita(k);
      await cuatro(Dora, panel(N[k], n), `panel-nadie-pregunta-${k}`, async (p, es, m) => {
        await boton(p, es ? /^No había nadie$/ : /^Nobody home$/).click();
        await hay(p, es ? /¿Seguro que no había nadie\? Le avisamos a Ana y puede contestar que sí\. Mientras tanto, el depósito de \$20 está en revisión\./ : /Are you sure nobody was home\? We let Ana know and they can say they were there\. Meanwhile, the \$20 deposit is under review\./, `${k} ${m}: pregunta, con el depósito`);
        ok(quieta(n) && !(await cuantos(p, es ? /^(Empezar|Terminé|No había nadie)$/ : /^(Start|Done|Nobody home)$/)), `${k} ${m}: nada se marcó y no hay otro paso a la vista`);
        return boton(p, es ? /^Sí, no había nadie$/ : /^Yes, nobody was home$/);
      });
      await ir(telD, panel(N[k], n)); await boton(telD, /^No había nadie$/).click(); await boton(telD, /^Volver$/).click(); await boton(telD, /^No había nadie$/).waitFor(); ok(quieta(n), `${k}: «Volver» no marca nada`);
      await boton(telD, /^No había nadie$/).click(); await boton(telD, /^Sí, no había nadie$/).click(); await hay(telD, /Ana puede decir que sí estuvo .*Hasta entonces el depósito de \$20 está en revisión/, `${k}: dice hasta cuándo puede contestar`);
      ok(est(n) === 'done|noshow|' && pago(n) === 'captured|0' && op(n, `details ? 'nl'`) === 't', `${k}: marcada, con el depósito detenido (${est(n)} ${pago(n)})`);
      await cuatro(Dora, panel(N[k], n), `panel-nadie-despues-${k}`, async (p, es, m) => { const b = boton(p, es ? /^Me equivoqué: sí había alguien$/ : /^My mistake: someone was there$/); await b.waitFor({ timeout: 20000 }); ok(true, `${k} ${m}: ofrece «Me equivoqué»`); return b; });
      await cuatro(Ana, `/cita/${n}`, `cliente-nadie-${k}`, async (p, es, m) => { await hay(p, es ? /^¿Sí estuviste\?$/ : /^Were you there\?$/, `${k} ${m}: el cliente puede contestar`); ok((await cuantos(p, es ? /^Sí estuve$/ : /^I was there$/)) === 1, `${k} ${m}: «Sí estuve»`); return boton(p, es ? /^Sí estuve$/ : /^I was there$/); });
      await ir(telD, panel(N[k], n)); await boton(telD, /^Me equivoqué: sí había alguien$/).click(); await boton(telD, /^No había nadie$/).waitFor({ timeout: 20000 });
      ok(quieta(n) && op(n, `details ? 'nl'`) === 'f', `${k}: «Me equivoqué» la devuelve a «Llegué» (${est(n)} ${pago(n)})`);
    }

    console.log('2 · «No pude entrar»');
    const img = await br.newPage({ viewport: { width: 640, height: 480 } }); await img.setContent('<body style="margin:0;background:#8a7f70"><div style="margin:60px auto;width:240px;height:420px;background:#3d4a57"></div></body>'); const lugar = await img.screenshot({ type: 'jpeg' }); await img.close();
    for (const k of ['hogar', 'auto']) {
      const n = cita(k, { det: { acceso: 'llave' } });
      await ir(telD, panel(N[k], n)); await hay(telD, /Ana avisó que no iba a estar y dejó cómo entrar/, `${k}: recuerda que avisó`); ok(!(await cuantos(telD, /^No había nadie$/)), `${k}: no sale «No había nadie»`);
      await cuatro(Dora, panel(N[k], n), `panel-no-pude-${k}`, async (p, es, m) => { await boton(p, es ? /^No pude entrar$/ : /^I could not get in$/).click(); await hay(p, k === 'hogar' ? es ? /Ana avisó y dejó cómo entrar: su depósito de \$20 vuelve a su tarjeta/ : /Ana said so and left a way in: their \$20 deposit goes back to their card/ : es ? /el depósito de \$20 está en revisión/ : /the \$20 deposit is under review/, `${k} ${m}: el formulario dice lo del depósito`); return p.getByText(es ? /^¿POR QUÉ NO PUDISTE ENTRAR\?$/ : /^WHY COULD YOU NOT GET IN\?$/).first(); });
      await ir(telD, panel(N[k], n)); await boton(telD, /^No pude entrar$/).click(); await boton(telD, /^Llamar$/).click(); await boton(telD, /^Llamar otra vez$/).waitFor({ timeout: 20000 });
      await telD.getByText(/^El código no funcionó$/).last().click(); await telD.getByLabel(/QUÉ PASÓ/).fill('El código 4411 no abre la puerta de atrás');
      const [sube] = await Promise.all([telD.waitForEvent('filechooser', { timeout: 15000 }), telD.getByText(/Tomar o subir foto/).last().click()]); await sube.setFiles({ name: 'puerta.jpg', mimeType: 'image/jpeg', buffer: lugar }); await hay(telD, /^1\/1$/, `${k}: la foto subió`);
      await foto(telD, `panel-no-pude-lleno-${k}-telefono-es`, boton(telD, /^Marcar que no pude entrar$/)); await boton(telD, /^Marcar que no pude entrar$/).click();
      await boton(telD, /^Me equivoqué: sí pude entrar$/).waitFor({ timeout: 20000 }); ok(est(n) === 'done|noshow|' && pago(n) === 'captured|0' && op(n, `details #>> '{ausencia,motivo}'`) === 'codigo', `${k}: queda anotado y el depósito detenido`);
      if (k === 'hogar') { await hay(telD, /El depósito de \$20 vuelve al cliente, conteste o no/, 'hogar: el panel dice que vuelve'); await cuatro(Dora, panel(N[k], n), 'panel-no-pude-despues-hogar', async (p, es, m) => { await hay(p, es ? /El depósito de \$20 vuelve al cliente, conteste o no/ : /The \$20 deposit goes back to the customer, whether they answer or not/, `hogar ${m}: el depósito vuelve`); }); }
      await cuatro(Ana, `/cita/${n}`, `cliente-no-entraron-${k}`, async (p, es, m) => {
        await hay(p, es ? /^No pudieron entrar$/ : /^They could not get in$/, `${k} ${m}: qué pasó`); await hay(p, /4411/, `${k} ${m}: con lo que contó el negocio`); await hay(p, k === 'hogar' ? es ? /Tu depósito de \$20 vuelve a tu tarjeta/ : /Your \$20 deposit goes back to your card/ : es ? /Si no contestas, se queda con el negocio/ : /If you do not answer, the business keeps it/, `${k} ${m}: qué pasa con el depósito`); ok((await cuantos(p, es ? /^Ver la foto del lugar$/ : /^See the photo of the place$/)) === 1, `${k} ${m}: con la foto`);
        return boton(p, es ? /^No fue así$/ : /^That is not right$/);
      });
      if (k === 'hogar') { await ir(tel, `/cita/${n}`); await boton(tel, /^No fue así$/).click(); await tel.waitForURL(/\/ayuda/); await hay(tel, /No fue así/, 'la Ayuda abre con «No fue así»'); await foto(tel, 'cliente-no-fue-asi-telefono-es'); }
    }

    ok(!errores.length, `sin errores de página (${errores.join(' | ').slice(0, 300)})`);
    console.log('\nOK');
  } finally { X.limpiar(); await br.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
