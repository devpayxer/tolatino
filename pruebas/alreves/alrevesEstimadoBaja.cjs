// Prueba al revés de los bucles de sinRetornoTrasEscribir (23 dic, D-1; guardianes/run.mjs): un «no» dentro de un bucle que escribe, en cada forma de abrir la transacción, y la lista de lo
// pendiente, que solo encoge. Los controles no caen. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/estimado-baja.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, S = 'sinRetornoTrasEscribir', E = 'apps/web/lib/estimados.ts', A = 'apps/web/lib/apartados.ts', T = 'apps/web/lib/citas-negocio.ts';
const ESCRIBE = '    const antes = await total(), baja', UNA = 'await c.query(`update estimate_lines set final_cents = 1 where id = $1::bigint`, [l.id]);';
// [archivo, texto (una vez), cambio, mensaje que tiene que salir (null = control), guardián]
const casos = [
  [E, ESCRIBE, `    for (const l of L) { if (l.tot > 9) return no("x", "x"); ${UNA} }\n${ESCRIBE}`, 'ajustarFinal: un «return no(…)» dentro de un bucle que escribe', S], // el fallo real
  [E, ESCRIBE, `    for (let i = 0; i < f(")"); i++) {\n ${UNA.replace('l.id', 'i')}\n if (i) return no("x", "x"); }\n${ESCRIBE}`, 'ajustarFinal: un «return no(…)» dentro de un bucle que escribe', S],
  [E, ESCRIBE, `    while (L.length) { if (L.length > 3) return no("x", "x"); ${UNA.replace('l.id', 'L.pop()')} }\n${ESCRIBE}`, 'ajustarFinal: un «return no(…)» dentro de un bucle que escribe', S],
  [A, '      if (!P.length) return no("No te ofrecieron otra talla."', '      for (const p of P) { if (!p.v) return no("x", "x"); await c.query(`update change_proposals set status = status where id = $1::bigint`, [p.id]); }\n      if (!P.length) return no("No te ofrecieron otra talla."', 'apartadoCliente: un «return no(…)» dentro de un bucle que escribe', S],
  [A, '        if (!v.rowCount) { agotada = p.label; throw new Error("apartados: la otra talla ya no alcanza"); }', '        if (!v.rowCount) return no("x", "x");', 'apartadoCliente: un «return no(…)» dentro de un bucle que escribe', S],
  [E, ESCRIBE, `    for (const l of L) { if (l.tot < 0) return no("x", "x"); }\n${ESCRIBE}`, null, S], // revisar en un bucle que no escribe está bien
  [E, ESCRIBE, `    for (const l of L) { if (l.tot < 0) throw new Error("x"); ${UNA} }\n${ESCRIBE}`, null, S], // lanzar deshace
];
let bien = 0;
for (const [f, a, b, msg, G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = msg === null ? l.length === 0 : l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg ?? 'control: no cae'}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} casos bien · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
