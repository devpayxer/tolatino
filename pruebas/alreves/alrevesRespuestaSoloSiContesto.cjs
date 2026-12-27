// Prueba al revés de respuestaSoloSiContesto (23 dic; guardianes/fragmentos/respuesta-solo-si-contesto.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/fe-respuestas.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'respuestaSoloSiContesto', CO = 'apps/web/lib/fe-comun.ts', PU = 'apps/web/lib/fe-publico.ts', SE = 'apps/web/lib/fe.ts', FI = 'apps/web/app/(app)/n/[id]/Fe.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [CO, 'return o ? (es ? o.a.es : o.a.en) : null;', 'return (o ?? PREGUNTAS_FE[0]!.op[0]!).a.es;', 'null si no contestó'],
  [PU, 'R(E2("¿Visitan el hospital o la cárcel?", "Do you visit hospitals or jail?"), "visitas")', 'P(E2("¿Visitan el hospital o la cárcel?", "Do you visit hospitals or jail?"), "Sí. Pídelo con tiempo y ponte de acuerdo con ellos.")', 'escrita a mano'],
  [PU, 'a: a ?? NO, si: !!a', 'a: a ?? "Sí.", si: true', 'una pregunta sin respuesta dice'],
  [FI, 'E2("La ayuda es gratis", "Help is free")', 'E2("Hay ayuda hoy", "Help today")', 'frase que el lugar no dijo'],
  [SE, 'if (t && !u) return err(', 'if (t.length > 300) return err(', 'el servidor revisa el enlace'],
  [CO, '!SITIOS_VIDEO.includes(host)) return null;', 'host.length < 3) return null;', 'solo sitios de video'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
