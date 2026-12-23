// 23 dic (ADM-10) · Lo ambiguo no se adivina: en Configuración «1,5» guardaba 15 y «12,5» guardaba 125 (se borraba la coma antes de leer).
//  1 · Super Admin › Configuración: un valor de dinero se pide en DÓLARES; «1,5» no guarda nada y dice cómo se escribe; «1.5» guarda $1.50 (150 centavos) con antes → después
//      en la auditoría; un valor entero tampoco toma «1,5» por 15.
//  2 · Panel › Menú: el precio «12,50» se queda como se escribió, la caja dice qué corregir y no se guarda; «12.50» sí.
// Deja la configuración y el precio como estaban (también si falla).
const ENT = require('../lib/entorno.cjs');
const { chromium } = require('playwright');
const { entrarComo, sql } = require('../lib/negocio-nuevo.cjs');
const B = ENT.B, OUT = ENT.OUT;
const ok = (c, m) => { if (!c) throw new Error('ASSERT ' + m); console.log('  ✓', m); };
const espera = async (f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const vis = async (l) => { let x = null; if (!(await espera(async () => { for (let i = 0, n = await l.count(); i < n; i++) if (await l.nth(i).isVisible()) { x = l.nth(i); return true; } return false; }))) throw new Error('no visible: ' + l); return x; };
const contiene = (p, re, ms) => espera(async () => re.test((await p.innerText('body')).replace(/\s+/g, ' ')), ms);
const DIN = 'patrocinio_evt_semana_cents', ENTERO = 'com_editar_min', CLAVES = [DIN, ENTERO];
const valor = (k) => sql(`select coalesce((select value::text from platform_config where key = '${k}'), '-')`);
const etiqueta = (k) => sql(`select label->>'es' from config_keys where key = '${k}'`);
const auditorias = (k) => sql(`select count(*) from audit_entries where action = 'config.cambiar' and target_id = '${k}'`);

(async () => {
  const antes = Object.fromEntries(CLAVES.map((k) => [k, valor(k)]));
  const PLATO = sql("select id || '|' || price_cents from items where business_id = 'sabor-dominicano' and name->>'es' = 'La bandera'").split('|');
  const b = await chromium.launch();
  try {
    for (const k of CLAVES) sql(`delete from platform_config where key = '${k}'`);
    console.log('1 · Super Admin › Configuración');
    const a = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage(); await entrarComo(a, '5705550199');
    const abrir = async (k) => { await a.goto(B + '/admin/sistema/configuracion'); await (await vis(a.getByText(etiqueta(k), { exact: true }))).click(); return vis(a.locator('input[aria-label^="VALOR NUEVO"]')); };
    const guardar = async (v) => { await (await vis(a.locator('input[aria-label^="VALOR NUEVO"]'))).fill(v); await (await vis(a.getByText('Ajuste con datos reales', { exact: true }))).click(); await (await vis(a.getByRole('button', { name: 'Guardar', exact: true }))).click(); };
    const f = await abrir(DIN), n0 = auditorias(DIN);
    ok((await f.getAttribute('aria-label')) === 'VALOR NUEVO (DÓLARES)' && (await f.inputValue()) === (Number(sql(`select def from config_keys where key = '${DIN}'`)) / 100).toFixed(2), 'el dinero se pide en dólares y sale el valor de ahora en dólares');
    await guardar('1,5');
    ok(await contiene(a, /Escribe el número con punto, sin coma: 1\.5/), '«1,5»: dice cómo se escribe');
    ok(valor(DIN) === '-' && auditorias(DIN) === n0, '«1,5» no guardó nada (antes guardaba 15) ni dejó auditoría');
    await a.screenshot({ path: OUT + 'numero-ambiguo-config-d.png', fullPage: true });
    await abrir(DIN); await guardar('1.5');
    ok(await espera(() => valor(DIN) === '150'), '«1.5» guarda $1.50 (150 centavos)');
    ok(/\$15\.00.*\$1\.50/.test(sql(`select before::text || ' → ' || after::text from audit_entries where action = 'config.cambiar' and target_id = '${DIN}' order by at desc limit 1`)), 'la auditoría dice $15.00 → $1.50');
    await abrir(ENTERO); await guardar('1,5');
    ok(await contiene(a, /Escribe un número entero, sin punto ni coma/) && valor(ENTERO) === '-', 'un valor entero: «1,5» se rechaza, no es 15');

    console.log('2 · Panel › Menú: el precio de un plato');
    const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage(); await entrarComo(m, '5705550133');
    await m.goto(B + `/panel/sabor-dominicano/vendes/menu?det=item:${PLATO[0]}`); await m.getByText('ASÍ SE VE EN TU MENÚ', { exact: true }).waitFor();
    const p = m.locator('input[inputmode="decimal"]').first(), precio = () => sql(`select price_cents from items where id = ${PLATO[0]}`);
    await p.fill('12,50');
    ok((await p.inputValue()) === '12,50', 'la caja deja lo escrito: «12,50» (antes quedaba «1250»)');
    ok(await contiene(m, /Escribe el número con punto, sin coma: 1\.5/), 'y dice al lado qué corregir');
    await m.screenshot({ path: OUT + 'numero-ambiguo-panel-m.png' });
    const g = m.getByRole('button', { name: 'Guardar', exact: true }).last(); if (await g.isEnabled().catch(() => false)) await g.click();
    await m.waitForTimeout(1500); ok(precio() === PLATO[1], `no se guardó: sigue en ${PLATO[1]} centavos`);
    await p.fill('12.75'); await (await vis(m.getByText('Guardar', { exact: true }))).click();
    ok(await espera(() => precio() === '1275'), '«12.75» sí se guarda: $12.75');
    console.log('NUMERO-AMBIGUO OK');
  } catch (e) { console.error('✗', e.message); process.exitCode = 1; } finally {
    for (const k of CLAVES) { sql(`delete from platform_config where key = '${k}'`); if (antes[k] !== '-') sql(`insert into platform_config (key, value) values ('${k}', '${antes[k]}'::jsonb)`); }
    if (PLATO[0]) sql(`update items set price_cents = ${PLATO[1]} where id = ${PLATO[0]}`);
    await b.close();
  }
})();
