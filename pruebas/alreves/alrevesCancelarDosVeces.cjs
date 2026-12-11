// Prueba al revés del guardián cancelarDosVecesNoHaceNada (OP1 · B, 11 dic): cancelar otra vez lo ya cancelado (el evento o una orden) contesta
// «Ya está cancelado.» / «Already cancelled.» y no hace nada más. Cada caso pone el defecto; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..');
const G = 'cancelarDosVecesNoHaceNada';
const C = 'apps/web/lib/evt-cambios.ts', BD = 'apps/web/lib/boletos-despues.ts';
const casos = [
  // el evento ya cancelado sigue de largo
  [C, '      if (e.st === "cancelled") throw no(YA_CANCELADO.es, YA_CANCELADO.en);\n', ''],
  // sin el candado: dos cancelar a la vez leen «live» los dos
  [C, 'e.kind from events e where e.id = $1::bigint and ${DUENO(q)} for update`', 'e.kind from events e where e.id = $1::bigint and ${DUENO(q)}`'],
  // la fecha que otra llamada canceló contesta otra cosa
  [C, 'return falla(`${YA_CANCELADO.es} Esta fecha ya se canceló.`, `${YA_CANCELADO.en} This date was already cancelled.`);', 'return falla("Esta fecha ya se canceló.", "This date was already cancelled.");'],
  // la orden ya devuelta: sin el corte (otra llave sigue a la política y al cobro)
  [BD, '      if (est.length === codes.length && est.every((b) => b.st === "refunded" || b.st === "void")) throw no(YA_CANCELADO.es, YA_CANCELADO.en);\n', ''],
  // el texto deja de ser «Ya está cancelado.»
  ['apps/web/lib/evt-comun.ts', 'es: "Ya está cancelado.", en: "Already cancelled."', 'es: "Ya se canceló.", en: "Already cancelled."'],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (a === null) {
    // Un archivo NUEVO (una migración posterior): se crea y se quita.
    if (fs.existsSync(ruta)) { total++; console.log(`  ✗ ya existe ${f}`); continue; }
    fs.writeFileSync(ruta, b);
    let r; try { r = correr(G); } finally { fs.unlinkSync(ruta); }
    informe(`${f.split('/').pop()}: nueva`, r);
    continue;
  }
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
