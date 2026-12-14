// Prueba al revés de pruebasFirmes (CD, 14 dic): una prueba de punta a punta no encuentra un campo o un botón por su POSICIÓN (relativa al total o
// sobre un selector genérico) ni compara la lista COMPLETA de un `like '…%'` con un literal exacto. Cada caso mete el defecto en una prueba real de
// pruebas/e2e/ (la forma que rompió Panel › Entrega el 14 dic: `.nth(nc - 2)`, `locator('input').last()`, `like 'pin%'` contra tres claves) y el guardián
// tiene que fallar con SU mensaje (y solo ese); después se restaura y el guardián vuelve a quedar limpio. También vigila que el defecto siga siendo
// el de antes (el texto que se cambia existe UNA vez): si alguien reescribe la prueba y el caso ya no aplica, este archivo lo dice en vez de pasar en falso.
// Corre el guardián integrado (node guardianes/run.mjs --solo pruebasFirmes) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/pruebas-firmes.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pruebasFirmes';
// 14 dic · Integrado = método en run.mjs o fragmento que run.mjs engancha solo (cargarFragmentos): las dos formas corren con --solo.
const integrado = ((t) => new RegExp(`\\n  ${G}\\(\\) \\{`).test(t) || /\nawait cargarFragmentos\(\);\n/.test(t))(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/pruebas-firmes.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const E = (x) => `pruebas/e2e/${x}.cjs`;
const A1 = 'un campo o botón elegido por su posición desde el final', A2 = 'sobre un selector genérico', A3 = 'por rol SIN nombre y con posición',
  AV = 'se usa por su posición (.last() / .nth(N))', B = 'comparada con un literal exacto';
// [archivo, texto que se cambia (aparece UNA vez), por qué, qué defecto, mensaje que tiene que salir]
const casos = [
  // (a1) .nth(<total> - N)
  [E('tar9w13'), "const desde = p.getByLabel('DESDE (HH:MM)', { exact: true }).last(), hasta = p.getByLabel('HASTA (HH:MM)', { exact: true }).last();",
    "const campos = p.locator('input[inputmode=\"numeric\"]'), nC = await campos.count(); const desde = campos.nth(nC - 2), hasta = campos.nth(nC - 1);",
    'los dos últimos campos por su lugar entre todos (nC - 2, nC - 1)', A1],
  [E('pta9c'), 'await esc.last().click();', 'await esc.nth(await esc.count() - 1).click();', 'el último botón por la cuenta (await x.count() - 1)', A1],
  [E('cms9f'), "await pa.getByLabel(/^DESDE \\(/).fill(ny(-24));", "await pa.locator('main input').nth(await pa.locator('main input').count() - 2).fill(ny(-24));", 'main input .nth(total - 2) (etapa1, merc9n, rep2l el 14 dic)', A1],
  // (a2) .last() / .nth(N) sobre un selector genérico
  [E('dlv9w8'), "await pI.getByLabel('PÍDELE SU CÓDIGO · 4 NÚMEROS', { exact: true }).fill(k);", "await pI.locator('input:not([type=file])').last().fill(k);", 'el código del cliente en «el último input»', A2],
  [E('cat1m'), "await a.getByLabel('NOMBRE · ES / EN', { exact: true }).fill(", "await a.locator('input').last().fill(", 'el nombre de la subcategoría en «el último input»', A2],
  [E('sop7b'), "await p.getByRole('button', { name: 'Ligar a una operación' }).click();", "await p.locator('button').last().click();", 'un botón por ser «el último button»', A2],
  [E('compa7h'), "await pa.getByLabel('DESDE EL TELÉFONO', { exact: true }).fill(", "await pa.locator('input').nth(0).fill(", 'el teléfono en «el primer input» (nth(0) sobre input sin filtro)', A2],
  [E('prod4n'), "await D.getByLabel('NOMBRE', { exact: true }).fill('Chuleta de cerdo');", "await D.locator('main input').nth(1).fill('Chuleta de cerdo');", 'el nombre en «main input» nth(1)', A2],
  [E('cms9f3'), "await pa.getByLabel('ESPAÑOL', { exact: true }).fill(`Publica tu evento ${TAG}`);", "await pa.locator('textarea').nth(0).fill(`Publica tu evento ${TAG}`);", 'el texto en «el primer textarea» (nth(0))', A2],
  [E('fich8i'), "await pa.locator('textarea').last().fill('Terminó la revisión de prueba 8i');", "await pa.locator('textarea, input[type=text]').last().fill('Terminó la revisión de prueba 8i');", 'el motivo en «el último de textarea, input»', A2],
  // (a2 con variable) campos = locator genérico → campos.nth(N)
  [E('cms9f'), "await pa.getByLabel('TEXTO EN INGLÉS', { exact: true }).fill(`Live announcement [c9f ${RUN}]`);",
    "const campos2 = pa.locator('textarea, input'); await campos2.nth(1).fill(`Live announcement [c9f ${RUN}]`);", 'los campos en una variable y el inglés en nth(1)', AV],
  // (a3) rol sin nombre y con posición
  [E('svc3a'), "await d.getByText('Agregar grupo').click();", "await d.getByRole('textbox').nth(4).fill('x'); await d.getByText('Agregar grupo').click();", 'un textbox por rol sin nombre y nth(4)', A3],
  // (b) la lista COMPLETA de un like contra un literal exacto
  [E('lla9w12o1'), "column_name = any($1::text[]) order by 1`, [['pin_hash', 'pin_salt', 'pin_tries']])", "column_name like 'pin%' order by 1`)",
    'las columnas «like pin%» (toda la lista) contra tres nombres exactos', B],
  [E('datos9d'), "like '%${TAG}'`) === `nueva ${TAG}`", "like '%${TAG}'`) === `nueva ${TAG},vieja ${TAG}`", 'string_agg de un like contra una cadena con comas (en la misma línea)', B],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const t0 = Date.now();
console.log(`al revés de ${G} (pruebas sin posiciones ni listas completas) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(bien === total && limpio ? 0 : 1);
