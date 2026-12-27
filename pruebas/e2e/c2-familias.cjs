// C-2 · Las familias de la especialidad en la página de Comida («Qué necesitas»): solo con la lista nueva encendida, se suman primero sin quitar «Qué se te antoja», «Por país» ni «Tipo de lugar»;
// marcar una filtra la lista y el mapa, el número del dibujo es el de los resultados, y se quita con su chip. Apagada, la página queda como estaba. Deja Comida como la encontró.
const ENT = require('../lib/entorno.cjs'), N = require('../lib/negocio-nuevo.cjs');
const { chromium, devices } = require('playwright');
const sql = N.sql, B = ENT.B, OUT = ENT.S + '/cap/';
let bien = 0, mal = 0; const ok = (c, t, x) => { c ? bien++ : mal++; console.log(`  ${c ? '✓' : '✗'} ${t}${c || x === undefined ? '' : ' · ' + JSON.stringify(x).slice(0, 300)}`); };
const ANTES = sql(`select catalog_on from categories where id = 'NEG-FOOD'`) === 't';
const DESDE = sql(`select subcategory_id from subcategory_controls where subcategory_id like 'NEG-FOOD-%' and control_at is null`).split('\n').filter(Boolean);
const enciende = (v) => sql(`update categories set catalog_on = ${v} where id = 'NEG-FOOD'`);
const vuelve = () => { enciende(ANTES); if (ANTES) return; // la fecha del control no se mueve: si esta prueba la puso, se vuelve a poner su fila tal cual
  for (const x of DESDE) sql(`begin; create temp table f on commit drop as select subcategory_id, control, license_need, reason, control_grace_until from subcategory_controls where subcategory_id = '${x}' and control_at is not null; delete from subcategory_controls c using f where c.subcategory_id = f.subcategory_id; insert into subcategory_controls (subcategory_id, control, license_need, reason, control_grace_until) select * from f; commit`);
};

(async () => {
  const b = await chromium.launch(), err = [];
  const ir = async (p, u) => { await p.goto(B + u); await p.waitForSelector('[data-lista="comida"], [data-pantalla="APP-NEG-MAPA"]', { state: 'attached' }); await p.waitForLoadState('networkidle').catch(() => {}); };
  const total = (p) => p.locator('[data-resultados]').first().getAttribute('data-resultados').then(Number);
  try {
    const d = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage(), t = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
    for (const p of [d, t]) p.on('pageerror', (e) => err.push(e.message));
    enciende(false); await ir(d, '/c/comida');
    ok((await d.getByText('Qué necesitas', { exact: true }).count()) === 0 && await d.getByText('Qué se te antoja', { exact: true }).first().isVisible(), 'apagada: la página de siempre');
    const todos = await total(d); await ir(d, '/c/comida?need=mesa'); ok((await total(d)) === todos, 'apagada: un enlace con la familia no filtra ni rompe');
    enciende(true);
    for (const [p, v] of [[d, 'pc'], [t, 'tel']]) {
      await ir(p, '/c/comida');
      const ps = ['Qué necesitas', 'Qué se te antoja', 'Por país', 'Tipo de lugar']; let hay = 0; for (const x of ps) hay += (await p.getByText(x, { exact: true }).filter({ visible: true }).count()) ? 1 : 0;
      ok(hay === 4, `${v}: «Qué necesitas» se suma y las otras tres siguen`, hay);
      await p.screenshot({ path: OUT + `c2-familias-${v}.png` });
      const l = p.getByRole('link', { name: /Restaurante/ }).and(p.locator('[href*="need=mesa"]')).filter({ visible: true }).first(), n = Number(((await l.innerText()).match(/\d+/) ?? [])[0]);
      await l.click(); await p.waitForURL(/need=mesa/); await p.waitForLoadState('networkidle').catch(() => {});
      ok(n > 0 && (await total(p)) === n, `${v}: el número del dibujo es el de los resultados (${n})`, await total(p));
      await p.screenshot({ path: OUT + `c2-familias-marcada-${v}.png` });
      await ir(p, '/c/comida?need=mesa&tab=pais'); ok((await total(p)) === n, `${v}: la familia sigue al cambiar de pestaña`);
    }
    const esp = Number(sql(`select count(distinct s) from unnest((select array_agg(p.subcategory_id) from subcategory_profiles p where p.subcategory_id like 'NEG-FOOD-%' and p.family = 'mesa')) s`)); ok(esp > 0, `la familia sale de los perfiles de la base (${esp} especialidades)`);
    const mapa = await d.locator('a[href*="/mapa?"]').first().getAttribute('href').catch(() => ''); await ir(d, '/c/comida?need=mesa'); const m2 = await d.locator('a[href*="/mapa?"]').first().getAttribute('href').catch(() => mapa);
    ok(/need=mesa/.test(m2 ?? ''), 'el mapa abre con la misma familia', m2);
    const r = await d.goto(B + m2); ok(r.status() === 200, 'el mapa responde');
    ok(!err.length, 'sin errores de página', err);
  } finally { vuelve(); await b.close(); }
  console.log(`${mal ? '✗' : '✓'} c2-familias: ${bien}/${bien + mal}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ ' + (e.stack || e)); process.exit(1); });
