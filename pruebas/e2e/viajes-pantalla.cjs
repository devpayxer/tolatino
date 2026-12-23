// 23 dic (Transporte TR-2) · Lo del cliente y lo del dueño en pantalla, en teléfono y computadora, ES y EN: «¿A dónde vas?» (destino y día) en la categoría, el permiso con su estado y su
// fecha en la ficha, «Te avisamos» sin interruptor al reservar, y «Te falta esto» en Tu herramienta. Capturas en docs/capturas/transporte/ (PRUEBAS_CAPTURAS cambia el destino).
// Uso: PRUEBAS_DB_CONT=… node pruebas/e2e/viajes-pantalla.cjs (con el servidor de pruebas/servir/servir.sh)
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const B = ENT.B, VAN = 'van-express-nyc', DUENO = '5705550322', CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', 'transporte'); fs.mkdirSync(CAP, { recursive: true });
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const texto = async (p) => (await p.innerText('body')).replace(/\u00ad/g, '').replace(/\s+/g, ' ');
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const contiene = (p, t) => espera(async () => (await texto(p)).toLowerCase().includes(t.toLowerCase()));

(async () => {
  const br = await chromium.launch(), err = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang === 'en') await c.addCookies([{ name: 'tl_lang', value: 'en', url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  const foto = async (p, n, ancla) => { if (ancla) await ancla.first().evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(CAP, `${n}.png`) }); };
  const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
  const ruta = sql(`select id from items where business_id = '${VAN}' and svc_kind = 'asiento' and svc_attrs->>'st' = 'NY' and removed_at is null and sell order by id limit 1`), man = sql(`select ((now() at time zone c.timezone)::date + 1)::text from businesses b join cities c on c.id = b.city_id where b.id = '${VAN}'`);
  const antes = sql(`select coalesce(json_agg(json_build_object('id', id, 'sal', svc_attrs->'sal')), '[]') from items where id = ${ruta}`);
  try {
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of ['es', 'en']) {
      const es = lang === 'es', E = (a, b) => (es ? a : b), n = `${d}-${lang}`;
      const p = await nueva(o, lang); await p.goto(B + '/c/transporte');
      const f = p.locator('[data-buscar-viaje]').filter({ visible: true }); await f.first().waitFor(); ok(await contiene(p, E('¿A dónde vas?', 'Where are you going?')), `${n}: «¿A dónde vas?» en la categoría`);
      const ops = await f.locator('select[name=destino] option').allInnerTexts(), dias = await f.locator('select[name=dia] option').count(); ok(ops.some((x) => /Washington Heights/.test(x)) && dias === 8, `${n}: los destinos de los negocios y sus 7 días`);
      await foto(p, `viaje-${n}-1-buscar`);
      await f.locator('select[name=destino]').selectOption('washington-heights-ny'); await f.locator('select[name=dia]').selectOption(man); await f.getByRole('button', { name: E('Buscar viaje', 'Find a ride') }).click();
      await p.waitForURL(/destino=washington-heights-ny.*dia=|dia=.*destino=/); await p.locator(`a[href^="/n/${VAN}"]`).filter({ visible: true }).first().waitFor(); ok(await contiene(p, E('Con un lugar libre ese día.', 'With a seat open that day.')), `${n}: con destino y mañana sale quien va`);
      ok((await p.locator(`a[href^="/n/"]`).evaluateAll((L) => [...new Set(L.map((x) => x.getAttribute('href').split(/[?#]/)[0]))])).length === 1, `${n}: y solo quien va`);
      await cabe(p, `búsqueda ${n}`); await foto(p, `viaje-${n}-2-resultado`);
      await p.goto(B + `/n/${VAN}`); ok(await contiene(p, E('verificada por To’Latino', 'verified by To’Latino')), `${n}: la ficha dice el permiso verificado`);
      const lic = await p.getByText(E('LICENCIA', 'LICENSE'), { exact: true }).filter({ visible: true }).count(); ok(lic > 0, `${n}: una línea por permiso`); await foto(p, `viaje-${n}-3-permiso`, p.getByText(E('LICENCIA', 'LICENSE'), { exact: true }).filter({ visible: true }));
      await entrar(p, '5705550122'); await p.goto(B + `/n/${VAN}/viaje?s=${ruta}`);
      if (d === 'tel') { // en el teléfono son tres pasos; «Te avisamos» está en el último
        const sig = p.getByRole('button', { name: E('Continuar', 'Continue') }).filter({ visible: true }), radio = p.getByRole('radio').filter({ visible: true });
        await sig.click(); await radio.first().waitFor(); await radio.nth(1).click(); await p.locator('[role=radio]:not([aria-disabled="true"])').filter({ visible: true }).last().click(); await sig.click(); await p.locator('[data-avisos-viaje]').filter({ visible: true }).waitFor();
      }
      ok(await contiene(p, E('Te avisamos', 'We keep you posted')) && !(await p.getByRole('switch', { name: E('Recordatorio', 'Reminder') }).count()), `${n}: al reservar, «Te avisamos» sin un interruptor que no hacía nada`);
      await cabe(p, `reserva ${n}`); await foto(p, `viaje-${n}-4-reservar`, p.locator('[data-avisos-viaje]').filter({ visible: true })); await p.context().close();
    }
    sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{sal}', '[]') where id = ${ruta}`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) for (const lang of ['es', 'en']) {
      const E = (a, b) => (lang === 'es' ? a : b), n = `${d}-${lang}`, p = await nueva(o, lang); await entrar(p, DUENO); if (lang === 'en') await p.context().addCookies([{ name: 'tl_lang', value: 'en', url: B }]);
      await p.goto(B + `/panel/${VAN}/vendes/herramienta`); ok(await contiene(p, E('TE FALTA ESTO', 'WHAT IS LEFT')) && await contiene(p, E('Marca a qué hora sales', 'Mark your departure times')), `${n}: el panel dice lo que falta`);
      ok(await contiene(p, E('TUS PERMISOS', 'YOUR PERMITS')), `${n}: y los permisos verificados`); await cabe(p, `panel ${n}`); await foto(p, `viaje-${n}-5-te-falta`); await p.context().close();
    }
    ok(!err.length, `sin errores en las pantallas (${err.slice(0, 2).join(' | ')})`); console.log('VIAJES-PANTALLA en verde');
  } finally { await br.close().catch(() => {}); for (const x of JSON.parse(antes)) sql(`update items set svc_attrs = jsonb_set(svc_attrs, '{sal}', '${JSON.stringify(x.sal)}') where id = ${x.id}`); }
})().catch((e) => { console.error(e); process.exit(1); });
