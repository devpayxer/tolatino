// Prueba al revés de anuncioDeViviendaRevisado (S-41, 23 dic). Se mete cada defecto y el guardián debe fallar; en los marcados «e2e», además la prueba
// s41-anuncio-vivienda (con la base) tiene que caer con «✗». Después se restaura y todo pasa.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, I = 'apps/web/lib/inmuebles.ts', G = 'anuncioDeViviendaRevisado';
const casos = [
  ['apps/web/lib/inmuebles-publico.ts', '${MAYORES_OK("pl")} and ', '', 'la ficha enseña lo que está por revisar', 'e2e'],
  ['apps/web/lib/inventario-buscar.ts', '${MAYORES_OK("p")} and ', '', 'Buscar enseña lo que está por revisar', 'e2e'],
  ['apps/web/lib/visitas-inm.ts', '${MAYORES_O_SUYA("pl", "i", "$3")} and ', '', 'se pide visita a lo que está por revisar', 'e2e'],
  [I, ' and ${MAYORES_OK("pl")}) as vis', ') as vis', 'el filtro «con visita» cuenta lo que está por revisar'],
  [I, ' && (p.seniorSt === "none" || p.seniorSt === "ok")', '', 'la tarjeta cuenta lo que está por revisar', 'e2e'],
  [I, ' && igual(antes.addr, addr) && igual(antes.zip, zip)', '', 'otra dirección hereda la confirmación', 'e2e'],
  [I, 'seniorSt === "review" || (senior && cambioTexto)', 'seniorSt === "review"', 'textos nuevos sin que nadie los mire', 'e2e'],
  ['apps/web/lib/vivienda-cola.ts', 'confirma && x.rev !== visto', 'false', 'se confirma algo que cambió después de abrirlo', 'e2e'],
  ['apps/web/lib/compa/contexto-negocio.ts', '${MAYORES_OK("pl")} and pl.status', 'pl.status', 'El Compa cuenta lo que está por revisar'],
  [I, 'papers.es, papers.en, lease.es, lease.en, ...fees.flatMap((f) => [f.label.es, f.label.en])].some((t) => diceLaDireccion', '].some((t) => diceLaDireccion', 'la dirección en lo que piden', 'e2e'],
];
const guardian = () => { const r = spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return `${r.stdout || ''}${r.stderr || ''}`; };
const prueba = () => { const r = spawnSync('node', ['pruebas/e2e/s41-anuncio-vivienda.cjs'], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { st: r.status, txt: `${r.stdout || ''}${r.stderr || ''}` }; };
let bien = 0;
for (const [f, a, b, que, e2e] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let g, p = null;
  try { g = guardian(); if (e2e) p = prueba(); } finally { fs.writeFileSync(ruta, orig); }
  const okG = g.includes(`[${G}]`), okP = !p || (p.st !== 0 && /✗ /.test(p.txt));
  console.log(`  ${okG && okP ? '✓' : '✗'} al revés (${que}): guardián ${okG ? 'falla' : 'NO falló'}${p ? ` · prueba ${okP ? 'falla' : 'NO falló'}` : ''}`);
  if (okG && okP) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true }), p = prueba();
console.log(`\n${bien}/${casos.length} defectos cazados · con el código restaurado: guardián ${limpio ? 'limpio' : 'ROJO'}, prueba ${p.st === 0 ? 'pasa' : 'ROJA'}`);
process.exit(bien === casos.length && limpio && p.st === 0 ? 0 : 1);
