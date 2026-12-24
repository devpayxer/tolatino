// 23 dic · Seguridad · S-50 · Lo que se VE: quien no tiene «Cobros» no encuentra un botón que falla, encuentra por qué no puede y a quién pedírselo; quien lo tiene ve su botón.
// En los seis sitios del panel (inscripción, grupo, salida, fiesta, noche, evento privado), con el dinero ya cobrado; sin dinero en la app, el botón sale para los dos.
// Uso: node pruebas/e2e/cancelar-cobros-pantalla.cjs   (la app y la base de pruebas arriba). Cada comprobación escribe «✓ …» o «✗ …». Capturas en $PRUEBAS_SALIDA/cap/.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ENT = require('../lib/entorno.cjs');
const { arnes } = require('../lib/sq2-comun.cjs');
const { detalleOPagina } = require('../lib/detalle.cjs');
const cobrosComun = require('../lib/cobros-comun.cjs');
const CAP = path.join(ENT.S, 'cap'); fs.mkdirSync(CAP, { recursive: true });
const NOTA = [/Aquí hay dinero que devolver\. Pídele al dueño o a quien tiene el permiso «Cobros»/, /There is money to refund here\. Ask the owner or someone with the “Payouts” permission/];

(async () => {
  const H = arnes(), { P, ok } = H, b = await chromium.launch();
  try {
    const { motores, empleado, cobra, neg, op } = await cobrosComun(H, ['cat']);
    const pag = async (u, lang, ancho) => {
      const c = await b.newContext({ viewport: { width: ancho, height: ancho < 600 ? 844 : 900 } });
      await c.addCookies([{ name: 'tl_s', value: await P.sesion(u), url: ENT.B }, { name: 'tl_lang', value: lang, url: ENT.B }]);
      const p = await c.newPage(); p.setDefaultTimeout(12000); return p;
    };
    const sin = await pag(empleado, 'es', 390), sinEn = await pag(empleado, 'en', 1280), con = await pag(cobra, 'es', 390);
    const ver = async (p, m, i) => {
      await p.goto(`${ENT.B}/panel/${m.B}/${m.ruta}`); // sin «networkidle»: el panel deja abierto su canal en vivo y la red nunca queda quieta
      if (m.grupo) await p.getByText(i ? /1 enrolled/ : /1 inscrito /).filter({ visible: true }).first().click();
      const vis = (l) => l.filter({ visible: true }).count();
      await p.getByText(NOTA[i]).or(p.getByRole('button', { name: m.boton[i] })).filter({ visible: true }).first().waitFor();
      return { nota: await vis(p.getByText(NOTA[i])), boton: await vis(p.getByRole('button', { name: m.boton[i] })), ancho: await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) };
    };
    let n = 0;
    for (const [que, armar] of Object.entries(motores)) {
      n++;
      const m = await armar('captured');
      const a = await ver(sin, m, 0); await sin.screenshot({ path: path.join(CAP, `s50-${n}-m.png`), fullPage: true });
      ok(a.nota === 1 && a.boton === 0 && a.ancho <= 0, `${que}: sin «Cobros», en el teléfono, sale por qué no puede y no el botón (${JSON.stringify(a)})`);
      const e = await ver(sinEn, m, 1); await sinEn.screenshot({ path: path.join(CAP, `s50-${n}-d-en.png`), fullPage: true });
      ok(e.nota === 1 && e.boton === 0, `${que}: en la computadora y en inglés, lo mismo (${JSON.stringify(e)})`);
      const d = await ver(con, m, 0);
      ok(d.nota === 0 && d.boton === 1, `${que}: con «Cobros» sale su botón (${JSON.stringify(d)})`);
      const x = await ver(sin, m.grupo ? m : await armar(null), 0);
      if (!m.grupo) ok(x.nota === 0 && x.boton === 1, `${que}, sin dinero en la app: el botón sale con «Hoy y pedidos» (${JSON.stringify(x)})`);
    }
    // Seguridad · S-122 · Un viaje privado confirmado: sin «Cobros» no salen «Bajar el precio» ni «Cancelar», y sí por qué; cambiar la hora sigue ahí.
    {
      const T = neg['NEG-TRANS'], o = await op('V', 'trip', T, { k: 'priv', adults: 2, kids: 0, svc: { es: 'Privado', en: 'Private' } }, { pago: 'captured', pk: 'full', extra: { scheduled_at: new Date(Date.now() + 4 * 864e5) } });
      for (const [p, i, puede, cap] of [[sin, 0, 0, 's122-m'], [sinEn, 1, 0, 's122-d-en'], [con, 0, 1, 's122-con-m']]) {
        await p.goto(`${ENT.B}/panel/${T}/hoy?det=viaje:${o.num}`, { waitUntil: 'networkidle' });
        const vis = (l) => l.filter({ visible: true }).count(), b1 = (n) => vis(detalleOPagina(p).getByRole('button', { name: n, exact: true }));
        const v = { hora: await b1(['Cambiar la hora', 'Change the time'][i]), precio: await b1(['Bajar el precio', 'Lower the price'][i]), cancelar: await b1(['Cancelar', 'Cancel'][i]), nota: await vis(detalleOPagina(p).getByText([/Bajar el precio o cancelar devuelve dinero a tu cliente/, /Lowering the price or cancelling refunds money/][i])) };
        await p.screenshot({ path: path.join(CAP, `${cap}.png`), fullPage: true });
        ok(v.hora === 1 && v.precio === puede && v.cancelar === puede && v.nota === 1 - puede, `un viaje confirmado, ${puede ? 'con' : 'sin'} «Cobros» (${JSON.stringify(v)})`);
      }
    }
  } catch (x) { H.cae(x); }
  await b.close();
  await H.fin();
})();
