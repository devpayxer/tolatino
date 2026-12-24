// 22 dic (CA-7a, porción P; comprobaciones 3 y 6) · Las pantallas de un catálogo cargado y apagado (Fiestas, Iglesias), en teléfono y computadora:
//   1. El Super Admin lo ve entero, apagado: familias, perfiles, los sugeridos apagados con su motivo (y en inglés).
//   2. Encendido solo dentro de la prueba: la página de la categoría, los sugeridos del panel de un negocio y «Publica tu negocio».
// Capturas en docs/capturas/<lista>/ (PRUEBAS_CAPTURAS cambia el destino). Al terminar, la categoría queda como estaba (apagada).
const ENT = require('./entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { hastaD1 } = require('./alta-hasta-d1.cjs');
const { telLibre } = require('./negocio-nuevo.cjs');
const B = ENT.B, ADM = '5705550199';
const TEL = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, ESC = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };
const sql = (q) => execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -At -v ON_ERROR_STOP=1`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
const api = (p, u, b) => p.evaluate(async ([u, b]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), [u, b]);
const entrar = async (p, tel) => { await p.goto(B + '/entrar'); sql(`delete from otp_codes where phone = '+1${tel}'`); const a = await api(p, '/api/cuenta/codigo', { telefono: tel }); await api(p, '/api/cuenta/verificar', { telefono: tel, codigo: a.codigoPrueba }); };
const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const texto = async (p) => (await p.innerText('body')).replace(/\u00ad/g, '').replace(/\s+/g, ' ');
const contiene = (p, t, ms) => espera(async () => (await texto(p)).includes(t), ms);

/* Una sola fila de pestañas, «Qué necesitas»; el tipo de negocio queda en los filtros y un enlace guardado con ?tipo= filtra y sale como chip. */
async function unaSolaFila(p, d, ok) {
  // Con una sola fila no hay barra de pestañas (Armazon): la de iconos es «Qué necesitas».
  const una = async () => (await p.getByRole('tablist', { name: 'Cómo explorar' }).filter({ visible: true }).count()) === 0 && (await p.locator('nav[data-tl="FilaIconos"][aria-label="Qué necesitas"]').filter({ visible: true }).count()) === 1;
  ok(await espera(una), `${d}: una sola fila, «Qué necesitas», sin pestañas`);
  if (d === 'tel') await p.getByRole('button', { name: /^Filtros/ }).filter({ visible: true }).first().click();
  const opcion = p.locator('a[href*="tipo="]').filter({ visible: true }).first();
  ok(await espera(async () => (await p.getByText(/^tipo de negocio$/i).filter({ visible: true }).count()) > 0 && (await opcion.count()) > 0), `${d}: «Tipo de negocio» está en los filtros`);
  const href = await opcion.getAttribute('href'), id = new URL(href, B).searchParams.get('tipo');
  await p.goto(B + new URL(href, B).pathname + `?tipo=${id}&tab=tipo`);
  ok(await espera(una) && await espera(async () => (await p.locator('[aria-label^="Quitar"]').filter({ visible: true }).count()) > 0), `${d}: el enlace guardado con ?tipo= filtra y se ve como chip`);
}
async function pantallas(cfg) {
  const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); cfg.escribe(m); };
  const LISTA = JSON.parse(fs.readFileSync(path.join(ENT.RAIZ, `packages/db/catalogo/${cfg.lista}.json`), 'utf8'));
  const CAT = cfg.CAT, CAP = process.env.PRUEBAS_CAPTURAS || path.join(ENT.RAIZ, 'docs', 'capturas', cfg.lista); fs.mkdirSync(CAP, { recursive: true });
  // Noche trae además subcategorías enteras de abogado (arriba, apagado_abogado.subcategorias): sin perfil, pero sus sugeridos entran apagados.
  const todas = [...LISTA.subcategorias, ...(LISTA.apagado_abogado?.subcategorias ?? [])].flatMap((s) => [...s.servicios, ...(s.fuera?.apagado_abogado ?? [])].map((t) => ({ ...t, sub: s.id })));
  const apagados = todas.filter((t) => t.control && t.control.grupo !== 'normal');
  const foto = async (p, nombre, ancla) => { if (ancla) await p.getByText(ancla).filter({ visible: true }).first().evaluate((x) => { x.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130); }); else await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500); await p.screenshot({ path: path.join(CAP, `${nombre}.png`) }); };
  const cabe = async (p, d) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d}: nada se sale del ancho`);
  const ON0 = sql(`select catalog_on from categories where id = '${CAT}'`);
  ok(ON0 === 'f', `${CAT} está apagada`);
  const br = await chromium.launch(), err = [];
  const nueva = async (o, lang) => { const c = await br.newContext(o); if (lang) await c.addCookies([{ name: 'tl_lang', value: lang, url: B }]); const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); return p; };
  try {
    console.log('\n1 · El Super Admin la ve entera, apagada');
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const p = await nueva(o); await entrar(p, ADM);
      await p.goto(B + `/admin/catalogo?c=${CAT}`);
      ok(await contiene(p, 'Cargada y apagada: ningún negocio ni cliente ve nada de esto.'), `${d}: dice que está cargada y apagada`);
      const t = await texto(p), nF = LISTA.familias.length;
      ok(t.includes(`FAMILIAS · ${nF}/${nF}`) && t.includes(`${LISTA.subcategorias.length} perfiles`) && t.includes(`SUGERIDOS APAGADOS · ${apagados.length}`), `${d}: sus ${nF} familias, ${LISTA.subcategorias.length} perfiles y los ${apagados.length} apagados`);
      const sin = apagados.filter((x) => !t.includes(x.es) || !t.includes(x.control.porque));
      ok(!sin.length, `${d}: cada apagado con su motivo a la vista${sin.length ? ` (faltan ${sin.slice(0, 3).map((x) => x.key)})` : ''}`);
      await cabe(p, d); await foto(p, `sa-${d}-1-apagada`, 'EXPERIENCIA POR SUBCATEGORÍA'); await foto(p, `sa-${d}-2-apagados`, /^SUGERIDOS APAGADOS/);
      for (const [n, id] of cfg.detalle) {
        await p.goto(B + `/admin/catalogo?c=${CAT}&s=${id}`);
        ok(await contiene(p, 'La experiencia de esta categoría está apagada'), `${d}: ${id} dice que nadie más la ve`);
        const s = await texto(p), suyos = todas.filter((x) => x.sub === id);
        ok(suyos.every((x) => s.includes(x.es)), `${d}: están sus ${suyos.length} sugeridos`);
        await cabe(p, d); await foto(p, `sa-${d}-3-${n}`, suyos.find((x) => x.control && x.control.grupo !== 'normal')?.es);
      }
      // Una subcategoría entera de abogado (sin experiencia propia): su ficha dice el motivo y que sigue apagada aunque se encienda la categoría.
      for (const id of cfg.enteras ?? []) {
        const x = LISTA.apagado_abogado.subcategorias.find((y) => y.id === id), motivo = sql(`select reason->>'es' from subcategory_controls where subcategory_id = '${id}'`);
        await p.goto(B + `/admin/catalogo?c=${CAT}&s=${id}`);
        ok(x && motivo && await contiene(p, 'al encenderla, esta subcategoría se queda apagada') && await contiene(p, motivo), `${d}: ${id} dice por qué está apagada entera`);
        await cabe(p, d); await foto(p, `sa-${d}-3-entera`, 'CONTROL DE LA SUBCATEGORÍA');
      }
      await p.context().close();
    }
    const en = await nueva(TEL, 'en'); await entrar(en, ADM); await en.goto(B + `/admin/catalogo?c=${CAT}&s=${cfg.detalle[0][1]}`);
    ok(await contiene(en, cfg.ingles), `en inglés: «${cfg.ingles}»`);
    await foto(en, 'sa-tel-4-en-ingles', cfg.anclaEn); await en.context().close();

    console.log('\n2 · Encendida solo en la prueba');
    sql(`update categories set catalog_on = true where id = '${CAT}'`);
    for (const [d, o] of [['tel', TEL], ['esc', ESC]]) {
      const c = await nueva(o); await c.goto(B + `/c/${cfg.slug}`);
      ok(await contiene(c, cfg.familia), `${d}: la categoría enseña las familias`);
      await cabe(c, `categoría ${d}`); await foto(c, `on-${d}-1-categoria`);
      await unaSolaFila(c, d, ok); await c.context().close();
      const p = await nueva(o); await entrar(p, cfg.dueno);
      await p.goto(B + `/panel/${cfg.negocio}/vendes/servicios`); ok(await contiene(p, 'SUGERIDOS PARA TU NEGOCIO'), `${d}: el panel sugiere`);
      ok(await contiene(p, cfg.sugerido), `${d}: con «${cfg.sugerido}»`);
      await cabe(p, `panel ${d}`); await foto(p, `on-${d}-2-panel-sugeridos`, 'SUGERIDOS PARA TU NEGOCIO'); await p.context().close();
      const a = await nueva(o), tel = telLibre();
      await hastaD1(a, B, tel, cfg.corto, cfg.alta, `${cfg.corto} CA7 ${tel.slice(-4)}`, cfg.respuestas);
      const D1 = a.locator('[data-screen-label^="ONB-NEG-D1"]').first(), t = (await D1.innerText()).replace(/\s+/g, ' ').split('TU PÁGINA EN VIVO')[0].replace(/(DEPÓSITO|COVER) \$\d+/, ''); // en computadora la columna de pasos repite el depósito o el cover que contestó el dueño
      ok(t.includes(cfg.enAlta) && !/\$\s?\d/.test(t), `${d}: el alta enseña «${cfg.enAlta}» y ningún precio${/\$\s?\d/.test(t) ? ` (${t.match(/.{0,40}\$\s?\d.{0,20}/)[0]})` : ''}`);
      await cabe(a, `alta ${d}`); await foto(a, `on-${d}-3-alta`); await a.context().close();
    }
    ok(!err.length, `sin errores en las pantallas (${err.slice(0, 2).join(' | ')})`);
    console.log(`${cfg.lista}-catalogo: OK`);
  } finally {
    await br.close().catch(() => {});
    sql(`update categories set catalog_on = ${ON0 === 't'} where id = '${CAT}'`);
  }
}
module.exports = { pantallas };
