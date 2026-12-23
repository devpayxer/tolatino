// ADM-6 y ADM-7 (23 dic, revisión en pantalla) · Una acción sin señal o que falla ya no tumba la pantalla: lo dice en el idioma de la persona, lo escrito sigue ahí y el
// botón se vuelve a encender; con señal otra vez se guarda UNA vez. Y si una pantalla se cae de verdad, o no existe, sale una página de la casa en ES/EN, no la del navegador.
// Teléfono y computadora. Antes: «Application error: a client-side exception…» y «404 This page could not be found.», en inglés.
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const { telefonoLibre } = require('../lib/telefono-libre.cjs');
const B = ENT.B, ADM = '5705550199', CAP = process.env.CAP_SIN_SENAL;
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
let n = 0, mal = 0; const ok = (c, m) => { n++; if (!c) mal++; console.log(c ? '  ✓' : '  ✗', m); };
const ve = (p, t, ms = 9000) => p.getByText(t).first().waitFor({ timeout: ms }).then(() => true, () => false);
const accion = (r) => r.request().method() === 'POST' && r.request().headers()['next-action'];
(async () => {
  const b = await chromium.launch(), id = String(Date.now()).slice(-6), tel = telefonoLibre('5705552');
  const uid = sql(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test) values ('+1${tel}', now(), 'Nora', 'Senal${id}', 'hzl', 'es', true) returning id`).split('\n')[0];
  try {
    for (const [nom, vp, en] of [['teléfono', { width: 390, height: 844 }, false], ['computadora', { width: 1360, height: 900 }, true]]) {
      const c = await b.newContext({ viewport: vp, isMobile: vp.width < 500, deviceScaleFactor: 2 }), p = await c.newPage(); await entrar(p, ADM);
      if (en) await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      const foto = (x) => (CAP ? p.screenshot({ path: `${CAP}/${x}-${en ? 'pc-en' : 'tel-es'}.png` }) : null);
      const T = `Nota sin senal ${id} ${nom}`, cuantas = () => Number(sql(`select count(*) from admin_notes where target_kind = 'user' and target_id = '${uid}' and text = '${T}'`));
      await p.goto(`${B}/admin/usuarios/${uid}`, { waitUntil: 'networkidle' });
      await p.getByText(en ? 'Add note' : 'Agregar nota', { exact: true }).first().click();
      const caja = p.locator('textarea').first(), boton = p.getByRole('button', { name: en ? /^(Save|Add)( note)?$/ : /^(Guardar|Agregar)( nota)?$/ }).last();
      await caja.fill(T);
      const intenta = async (que, texto) => {
        await boton.click(); ok(await ve(p, texto), `${nom} · ${que}: lo dice`);
        ok(await caja.inputValue().catch(() => '') === T, `${nom} · ${que}: lo escrito sigue ahí`); ok(await boton.isEnabled().catch(() => false), `${nom} · ${que}: el botón se vuelve a encender`);
      };
      await c.setOffline(true);
      await intenta('sin señal', en ? /No connection\. Nothing was saved/ : /Sin conexión\. No se guardó nada/); await foto('sin-senal');
      await c.setOffline(false);
      if (!(await caja.count())) { ok(false, `${nom} · la pantalla se perdió: no se puede seguir`); await c.close(); continue; }
      await p.route('**/admin/usuarios/**', (r) => (accion(r) ? r.abort('internetdisconnected') : r.continue()));
      await intenta('se corta a medias', en ? /can’t tell if it was saved/ : /no sabemos si se guardó/); await p.unroute('**/admin/usuarios/**');
      await p.route('**/admin/usuarios/**', (r) => (accion(r) ? r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502</h1>' }) : r.continue()));
      await intenta('el servidor contesta un 502', en ? /can’t tell if it was saved/ : /no sabemos si se guardó/); await p.unroute('**/admin/usuarios/**');
      ok(cuantas() === 0, `${nom} · nada se guardó todavía`);
      await boton.click(); await caja.waitFor({ state: 'detached', timeout: 9000 }).catch(() => undefined);
      ok(cuantas() === 1, `${nom} · con señal otra vez, se guarda una sola vez`);
      // ADM-11 · La sesión vence a media acción: no se va a otra pantalla, lo escrito sigue, y al volver a entrar (otra pestaña) se guarda. Al abrir una página, «volver».
      const T2 = T + ' b', cuantas2 = () => Number(sql(`select count(*) from admin_notes where target_kind = 'user' and target_id = '${uid}' and text = '${T2}'`));
      await p.getByText(en ? 'Add note' : 'Agregar nota', { exact: true }).first().click(); await caja.fill(T2);
      const galletas = await c.cookies(); await c.clearCookies({ name: 'tl_s' });
      await boton.click(); ok(await ve(p, en ? /Your session ended/ : /Tu sesión terminó/), `${nom} · la sesión vence: lo dice`);
      ok(await caja.inputValue().catch(() => '') === T2 && cuantas2() === 0, `${nom} · la sesión vence: lo escrito sigue y nada se guardó`); await p.getByText(en ? /^Note saved/ : /^Nota guardada/).waitFor({ state: 'hidden', timeout: 8000 }).catch(() => undefined); await foto('sesion');
      const o2 = await c.newPage(); await o2.goto(`${B}/admin/usuarios/${uid}?x=1`); ok(new URL(o2.url()).searchParams.get('volver') === `/admin/usuarios/${uid}?x=1`, `${nom} · abrir una página sin sesión: a entrar y de vuelta (${o2.url()})`); await o2.close();
      await c.addCookies(galletas); await boton.click(); await caja.waitFor({ state: 'detached', timeout: 9000 }).catch(() => undefined); ok(cuantas2() === 1, `${nom} · con la sesión otra vez, se guarda una sola vez`);
      // Una pantalla que se cae de verdad (la respuesta de la página llega rota): sale la nuestra, y «Intentar otra vez» la recupera.
      const rota = async (r) => { // la respuesta de verdad, con el trozo de la página cambiado por un error del servidor
        const x = await r.fetch(), t = await x.text(), lineas = t.split('\n'), k = lineas.findLastIndex((l) => /^[0-9a-f]+:\["\$/.test(l));
        if (k >= 0) lineas[k] = lineas[k].replace(/:.*$/, ':E{"digest":"PRUEBA"}'); await r.fulfill({ response: x, body: lineas.join('\n') });
      };
      await p.route(/[?&]_rsc=/, rota); await p.evaluate(() => window.next.router.push('/admin/negocios'));
      ok(await ve(p, en ? /This screen didn’t load/ : /Esta pantalla no cargó/), `${nom} · una pantalla que se cae: sale la nuestra`); await foto('caida');
      ok(!(await p.getByText(/Application error/).count()), `${nom} · sin «Application error»`); await p.unroute(/[?&]_rsc=/);
      await p.getByRole('button', { name: en ? 'Try again' : 'Intentar otra vez' }).click().catch(() => undefined);
      ok(await p.waitForFunction((t) => !document.body.innerText.includes(t), en ? 'This screen didn’t load' : 'Esta pantalla no cargó', { timeout: 15000 }).then(() => true, () => false), `${nom} · «Intentar otra vez» la recupera`);
      await c.close();
      // ADM-7 · Lo que no existe
      const c2 = await b.newContext({ viewport: vp, isMobile: vp.width < 500, deviceScaleFactor: 2 }), q = await c2.newPage();
      if (en) await c2.addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      for (const [ruta, texto, cap] of [['/n/no-existe-' + id, en ? /This business isn’t on To'Latino/ : /Este negocio no está en To'Latino/, 'negocio'], ['/cosa-que-no-hay-' + id, en ? /We couldn’t find this page/ : /No encontramos esta página/, 'pagina']]) {
        const r = await q.goto(B + ruta); ok(await ve(q, texto), `${nom} · ${ruta.replace(/-\d+$/, '')}: lo dice en ${en ? 'inglés' : 'español'}`);
        ok(r.status() === 404, `${nom} · sigue contestando 404 (${r.status()})`); ok(!(await q.getByText('This page could not be found').count()), `${nom} · sin el texto del navegador`);
        if (CAP) await q.screenshot({ path: `${CAP}/no-existe-${cap}-${en ? 'pc-en' : 'tel-es'}.png` });
      }
      await c2.close();
    }
  } finally { await b.close(); }
  console.log(mal ? `✗ ${mal} de ${n} mal` : `✓ ${n} comprobaciones`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('FALLO', e.message); process.exit(1); });
