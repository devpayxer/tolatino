// 25 dic · Lo que se escribe antes de que la página despierte, cuenta: la pieza sola (apps/web/app/LoEscrito.tsx), con React de verdad y un navegador, sin la app.
// La página llega pintada del servidor y la prueba suelta cada paso a mano: 1) cargar la pieza, 2) conectar la página, 3) conectar la parte que llega tarde.
// Lo que la página SABE se lee de su estado (#sabe), nunca de lo que se ve en la caja. Cada caso se repite sin la pieza: los que arregla tienen que fallar ahí.
// La pantalla de verdad la recorre escrito-antes.cjs.   Uso: node pruebas/e2e/escrito-antes-caja.cjs
const fs = require('fs'), path = require('path'), { createRequire } = require('module'), { chromium } = require('playwright');
const RAIZ = path.resolve(__dirname, '../..'), pide = createRequire(path.join(RAIZ, 'apps/web/package.json')), ts = pide('typescript');
let n = 0; const ok = (x, m, d) => { if (!x) throw new Error('ASSERT ' + m + (d === undefined ? '' : ' · ' + JSON.stringify(d))); n++; console.log('  ✓', m); };
const js = (s) => ts.transpileModule(s, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;

const PANTALLA = `
import { Suspense, lazy, useEffect, useState } from "react";
const w: any = typeof window === "undefined" ? {} : window;
const tarde = typeof window === "undefined" ? null : new Promise<void>((r) => { w.llegaTarde = r; });
function Resto() { const [v, setV] = useState(""); return <><input id="tarde" value={v} onChange={(e) => setV(e.target.value)} /><i id="sabe-tarde">{v}</i></>; }
const Tarde = typeof window === "undefined" ? Resto : lazy(() => tarde!.then(() => ({ default: Resto })));
const Pieza: any = w.conPieza ? w.pide("pieza").LoEscrito : () => null; // montada la última, como en el layout
function Lenta() { if (w.lenta) { const t = performance.now(); while (performance.now() - t < 6); } return null; } // un teléfono lento: React cede el hilo entre una y otra
const LENTAS = Array.from({ length: 80 }, (_, i) => <Lenta key={i} />);
const PARTE = <Suspense fallback={<b>…</b>}><Tarde /></Suspense>; // aparte: no se redibuja cuando cambian las otras cajas
export function Pantalla() {
  const [f, setF] = useState<any>({ texto: "", area: "", puesto: "80", mayus: "", sel: "a", fecha: "", num: "", codigo: "", borrador: "", casilla: false, otra: 0 });
  const up = (x: any) => { w.cambios = (w.cambios ?? 0) + 1; setF((a: any) => ({ ...a, ...x })); };
  useEffect(() => { if (w.guardado) setF((a: any) => ({ ...a, borrador: w.guardado })); w.despierta = true; }, []);
  return <html><head /><body><form onSubmit={(e) => { e.preventDefault(); w.envios = (w.envios ?? 0) + 1; }}>
    <input id="texto" value={f.texto} onChange={(e) => up({ texto: e.target.value })} />
    <textarea id="area" value={f.area} onChange={(e) => up({ area: e.target.value.slice(0, 10) })} />
    <input id="puesto" value={f.puesto} onChange={(e) => up({ puesto: e.target.value })} />
    <input id="mayus" value={f.mayus} onChange={(e) => up({ mayus: e.target.value.toUpperCase() })} />
    <select id="sel" value={f.sel} onChange={(e) => up({ sel: e.target.value })}><option value="a">a</option><option value="b">b</option></select>
    <input id="fecha" type="date" value={f.fecha} onChange={(e) => up({ fecha: e.target.value })} />
    <input id="num" type="number" value={f.num} onChange={(e) => up({ num: e.target.value })} />
    <input id="codigo" autoComplete="one-time-code" value={f.codigo} onChange={(e) => up({ codigo: e.target.value })} />
    <input id="borrador" value={f.borrador} onChange={(e) => up({ borrador: e.target.value })} />
    <input id="casilla" type="checkbox" checked={f.casilla} onChange={(e) => up({ casilla: e.target.checked })} />
    <input id="libre" defaultValue="" />
    <button id="otra" type="button" onClick={() => up({ otra: f.otra + 1 })}>otra</button></form>
    {PARTE}
    <pre id="sabe">{JSON.stringify(f)}</pre>{LENTAS}<Pieza /></body></html>;
}`;
const REACT = { react: 'react/cjs/react.production.js', 'react/jsx-runtime': 'react/cjs/react-jsx-runtime.production.js', scheduler: null, 'react-dom': 'react-dom/cjs/react-dom.production.js', 'react-dom/client': 'react-dom/cjs/react-dom-client.production.js' };
const nm = path.join(RAIZ, 'apps/web/node_modules');
const leer = (k) => fs.readFileSync(k === 'scheduler' ? path.join(path.dirname(fs.realpathSync(path.join(nm, 'react-dom'))), 'scheduler/cjs/scheduler.production.js') : path.join(nm, REACT[k]), 'utf8');

(async () => {
  // El servidor: la misma pantalla, pintada con react-dom/server.
  const M = { exports: {} }; new Function('module', 'exports', 'require', js(PANTALLA))(M, M.exports, pide);
  const pintado = '<!DOCTYPE html>' + await new Promise((r, x) => { let s = ''; const { PassThrough } = require('stream'), t = new PassThrough(); t.on('data', (d) => { s += d; }); t.on('end', () => r(s)); const { pipe } = pide('react-dom/server').renderToPipeableStream(pide('react').createElement(M.exports.Pantalla), { onAllReady: () => pipe(t), onError: x }); });
  const modulos = { ...Object.fromEntries(Object.keys(REACT).map((k) => [k, leer(k)])), pantalla: js(PANTALLA), pieza: js(fs.readFileSync(path.join(RAIZ, 'apps/web/app/LoEscrito.tsx'), 'utf8')) };
  const cargador = `window.process = { env: { NODE_ENV: 'production' } }; window.__m = {}; window.__f = {${Object.entries(modulos).map(([k, s]) => `${JSON.stringify(k)}: function (module, exports, require) {${s}\n}`).join(',')}};
    window.pide = (k) => { if (!__m[k]) { __m[k] = { exports: {} }; __f[k](__m[k], __m[k].exports, pide); } return __m[k].exports; };
    window.cargarPieza = () => { pide('pieza'); }; window.conectar = () => { pide('react').startTransition(() => { pide('react-dom/client').hydrateRoot(document, pide('react/jsx-runtime').jsx(pide('pantalla').Pantalla, {})); }); };`; // en una transición, como Next: cede el hilo
  const br = await chromium.launch();
  try {
    const p = await (await br.newContext()).newPage(), errores = []; p.on('pageerror', (e) => errores.push(e.message));
    await p.route('http://caja.prueba/', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: pintado }));
    let conPieza = true;
    const abrir = async () => { await p.goto('about:blank'); await p.goto('http://caja.prueba/'); await p.evaluate(cargador); };
    const cargar = () => p.evaluate((si) => { if (si) { window.conPieza = true; window.cargarPieza(); } }, conPieza);
    const conectar = async () => { await p.evaluate(() => window.conectar()); await p.waitForFunction(() => window.despierta); await p.waitForTimeout(450); };
    const sabe = async (k) => JSON.parse(await p.locator('#sabe').innerText())[k];
    const caja = (k) => p.locator('#' + k).inputValue();
    const teclea = async (k, t) => { await p.locator('#' + k).focus(); await p.keyboard.type(t); };
    const cuenta = (k) => p.evaluate((k) => window[k] ?? 0, k);

    const hay = (k) => p.locator('#' + k).evaluate((e) => (e.type === 'checkbox' ? String(e.checked) : e.value));
    // Lo primero, que el navegador haya aceptado lo escrito: si la caja sigue igual, falla la forma de escribir de la prueba, no la pieza.
    const entra = async (que, k, escribe) => { const antes = await hay(k); await escribe(); const ya = await hay(k); ok(ya !== antes, `${que}: el navegador aceptó lo escrito`, [antes, ya]); };
    // Una fecha no se escribe igual en todos los navegadores: se prueba, en orden, lo que haría una persona con teclas, hasta que la caja la tenga.
    const F = '#fecha', CON_TECLAS = [
      ['12/31/2026', async () => { await p.locator(F).focus(); await p.keyboard.type('12/31/2026'); }],
      ['Tab y 12/31/2026', async () => { await p.locator('#sel').focus(); await p.keyboard.press('Tab'); await p.keyboard.type('12/31/2026'); }],
      ['tocar y 12/31/2026', async () => { await p.locator(F).click({ position: { x: 8, y: 8 }, timeout: 3000 }); await p.keyboard.type('12/31/2026'); }],
      ['12312026', async () => { await p.locator(F).focus(); await p.keyboard.type('12312026'); }],
      ['flechas', async () => { await p.locator(F).focus(); for (const k of ['ArrowUp', 'ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowUp']) await p.keyboard.press(k); }],
      ['flechas con Tab', async () => { await p.locator(F).focus(); for (const k of ['ArrowUp', 'Tab', 'ArrowUp', 'Tab', 'ArrowUp']) await p.keyboard.press(k); }],
    ];
    let manera = null, sinTeclas = false; // la que vale en este navegador
    const conTeclas = async () => { for (const [m, f] of manera ? [manera] : CON_TECLAS) { await f().catch((e) => console.log('  · fecha,', m + ':', e.message.split('\n')[0])); if (await hay('fecha')) { if (!manera) console.log('  · la fecha entra con teclas:', m); manera = [m, f]; return true; } } return false; };
    // Lo que deja un selector de fecha: el valor y sus dos avisos. Los de un guion no son de una persona (isTrusted): la pieza ya cargada no los atiende.
    const comoSelector = () => p.evaluate((q) => { const e = document.querySelector(q); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '2026-12-31'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, F);
    const fecha = async () => { if (!sinTeclas && await conTeclas()) return; if (!sinTeclas) console.log('  · este navegador no deja poner una fecha con teclas:', await p.locator(F).evaluate((e) => [e.type, e.offsetWidth, e.offsetHeight, document.activeElement.id, typeof e.showPicker, navigator.userAgent].join(' · '))); sinTeclas = true; await comoSelector(); };
    // [qué, cómo se escribe, clave, lo que la página tiene que saber, ¿falla sin la pieza?]
    const casos = [
      ['un texto', () => teclea('texto', 'Motor'), 'texto', 'Motor', true],
      ['un área con tope de 10 letras', () => teclea('area', 'Para esta semana'), 'area', 'Para esta ', true],
      ['cambiar lo que venía puesto', async () => { await p.locator('#puesto').focus(); await p.keyboard.press('End'); await p.keyboard.type('0'); }, 'puesto', '800', true],
      ['borrar lo que venía puesto', async () => { await p.locator('#puesto').focus(); await p.keyboard.press('ControlOrMeta+A'); await p.keyboard.press('Delete'); }, 'puesto', '', true],
      ['un texto que la página pone en mayúsculas', () => teclea('mayus', 'hola'), 'mayus', 'HOLA', true],
      ['un selector', async () => { await p.locator('#sel').focus(); await p.keyboard.press('b'); }, 'sel', 'b', true],
      ['un número', () => teclea('num', '12.5'), 'num', '12.5', true],
      ['una fecha', fecha, 'fecha', null, true], // la que quede en la caja
      ['una casilla', async () => { await p.locator('#casilla').focus(); await p.keyboard.press('Space'); }, 'casilla', true, true],
      ['pegar, sin teclas', async () => { await p.locator('#texto').focus(); await p.keyboard.insertText('Pegado'); }, 'texto', 'Pegado', true],
    ];
    for (const antes of [true, false]) for (const [que, escribe, k, espera, falla] of casos) {
      // Sin teclas no hay fecha «de una persona» con la pieza ya cargada: no se da por comprobado, se dice. Donde las teclas valen (Chromium), nunca se llega aquí.
      if (k === 'fecha' && !antes && sinTeclas) { console.log('  ! SIN COMPROBAR en este navegador: una fecha con la pieza ya cargada y la página sin conectar'); continue; }
      const cuando = antes ? 'antes de cargar la pieza' : 'con la pieza cargada y la página sin conectar';
      conPieza = true; await abrir(); if (!antes) await cargar(); await entra(que, k, escribe); const quiere = espera ?? await caja(k); if (antes) await cargar(); await conectar();
      ok((await sabe(k)) === quiere, `${que}, ${cuando}: la página lo sabe`, await sabe(k));
      ok(k === 'casilla' ? (await p.locator('#casilla').isChecked()) === quiere : (await caja(k)) === String(quiere), `${que}: y la caja enseña lo mismo`);
      ok((await cuenta('cambios')) === 1 && (await cuenta('envios')) === 0, `${que}: un solo aviso y ningún envío`, await cuenta('cambios'));
      if (antes && falla) { conPieza = false; await abrir(); await entra(que, k, escribe); await conectar(); ok((await sabe(k)) !== quiere, `${que}: sin la pieza la página no se entera (la prueba mira lo que debe)`, await sabe(k)); }
    }
    conPieza = true;
    ok(!sinTeclas || !/Chrome\//.test(await p.evaluate(() => navigator.userAgent)), 'en Chromium la fecha se escribe con teclas');

    // El cursor no se mueve: en medio de la palabra, y sin teclear nada después.
    await abrir(); await teclea('texto', 'Motr usado'); for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowLeft'); await cargar(); await conectar();
    ok((await sabe('texto')) === 'Motr usado' && (await p.locator('#texto').evaluate((e) => e.selectionStart)) === 3, 'el cursor sigue donde la persona lo dejó');
    // A caballo: una parte dormida, otra con la pieza cargada y otra despierta.
    await abrir(); await teclea('texto', 'Alt'); await cargar(); await p.keyboard.type('erna'); await conectar(); ok((await sabe('texto')) === 'Alterna', 'escrito a caballo: hasta ahí, entero'); await p.keyboard.type('dor'); ok((await sabe('texto')) === 'Alternador', 'y lo que sigue escribiendo se suma');
    // Un borrador que la página recupera al despertar manda sobre lo escrito, y la caja lo enseña.
    for (const antes of [true, false]) { await abrir(); await p.evaluate(() => { window.guardado = 'mi borrador'; }); if (!antes) await cargar(); await teclea('borrador', 'x'); if (antes) await cargar(); await conectar(); ok((await sabe('borrador')) === 'mi borrador' && (await caja('borrador')) === 'mi borrador', 'un borrador recuperado no se pisa' + (antes ? '' : ' (con la pieza ya cargada)'), [await sabe('borrador'), await caja('borrador')]); }
    // En un teléfono lento la página se conecta a ratos: la caja ya está marcada y el borrador aún no se recuperó. Tampoco ahí se pisa, y lo demás cuenta.
    await abrir(); await p.evaluate(() => { window.guardado = 'mi borrador'; window.lenta = true; }); await cargar(); await teclea('borrador', 'x'); await teclea('texto', 'Motor'); await conectar(); await p.waitForTimeout(700);
    ok((await sabe('borrador')) === 'mi borrador' && (await caja('borrador')) === 'mi borrador', 'página lenta: el borrador recuperado no se pisa', [await sabe('borrador'), await caja('borrador')]); ok((await sabe('texto')) === 'Motor', 'página lenta: lo demás escrito cuenta');
    // La parte que llega tarde también cuenta; y dos cajas a la vez no se pisan.
    await abrir(); await cargar(); await teclea('tarde', 'Luego'); await teclea('texto', 'Uno'); await teclea('num', '7'); await conectar(); ok((await sabe('texto')) === 'Uno' && (await sabe('num')) === '7', 'dos cajas a la vez: las dos cuentan');
    ok((await p.locator('#sabe-tarde').innerText()) === '', 'la parte tardía sigue dormida'); await p.evaluate(() => window.llegaTarde()); await p.waitForTimeout(600); ok((await p.locator('#sabe-tarde').innerText()) === 'Luego', 'la parte que despierta después también se entera');
    // Fuera: códigos de un solo uso (no se tocan ni se avisan).
    await abrir(); await teclea('codigo', '123456'); await cargar(); await conectar(); ok((await cuenta('cambios')) === 0, 'un código de un solo uso no se apunta ni se entrega');
    await abrir(); await teclea('libre', 'suelto'); await cargar(); await conectar(); ok((await cuenta('cambios')) === 0 && (await caja('libre')) === 'suelto', 'una caja que no lleva React se queda como está');
    // Con la página ya despierta, la pieza no hace nada: un aviso por letra, los de la persona.
    await abrir(); await cargar(); await conectar(); await p.evaluate(() => { window.suyos = 0; document.addEventListener('input', (e) => { if (!e.isTrusted) window.suyos++; }, true); });
    await teclea('texto', 'abc'); await p.locator('#otra').click(); await p.waitForTimeout(300); ok((await cuenta('suyos')) === 0 && (await cuenta('cambios')) === 4 && (await sabe('texto')) === 'abc', 'con la página despierta no avisa de nada');
    // Sin tocar nada, tampoco.
    await abrir(); await cargar(); await conectar(); ok((await cuenta('cambios')) === 0, 'sin escribir nada, no avisa de nada');
    // Al recargar no se entrega un valor viejo que haya repuesto el navegador.
    await p.reload(); await p.evaluate(cargador); await teclea('texto', 'viejo'); await cargar(); await conectar(); ok((await cuenta('cambios')) === 0, 'al recargar, lo que ya estaba en la caja no se entrega');
    ok(errores.length === 0, 'sin errores en la página', errores);
    console.log(`  ✓ escrito-antes-caja: OK (${n})`);
  } finally { await br.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
