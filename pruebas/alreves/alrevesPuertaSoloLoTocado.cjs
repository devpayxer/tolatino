// Prueba al revés de puertaCambiaSoloLoTocado (23 dic; guardianes/fragmentos/puerta-cambia-solo-lo-tocado.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/pta9a.cjs y pta9c.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'puertaCambiaSoloLoTocado', P1 = 'apps/web/app/panel/PuertaPestanas.tsx', P2 = 'apps/web/app/panel/EventosPuerta.tsx', A1 = 'apps/web/app/panel/acciones-puerta-flujo.ts',
  A2 = 'apps/web/app/panel/acciones-puerta.ts', F = 'apps/web/lib/puerta-flujo.ts', Q = 'apps/web/lib/puerta-equipo.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [P1, '{ aviso: !aviso })', '{ aviso: !aviso, freno: G.freno })', 'manda más de una regla de aforo'],
  [P2, 'evtPuertaReglas(c.d.id, e.id, x)', 'evtPuertaReglas(c.d.id, e.id, { ...R, ...x } as ReglasCambio)', 'manda todas las reglas de la puerta'],
  [A1, 'typeof x?.freno === "boolean" ? { freno: x.freno } : {}', '{ freno: x?.freno === true }', 'la regla que no llegó se rellena'],
  [A2, 'typeof x.pideId === "boolean" ? { pideId: x.pideId } : {}', '{ pideId: x.pideId === true }', 'la regla de la puerta que no llegó se rellena'],
  [F, 'if (cx) await cx.query(`select 1 from events where id = $1::bigint for no key update`, [eventoId]);', '', 'no lee lo guardado con el candado'],
  [F, 'return cambiarReglasAforo(negocio, actorId, eventoId, { aforo: Math.floor(Number(nuevo)) }, motivo, cx);', 'return ponerReglasAforo(negocio, actorId, eventoId, { ...(await reglasAforo(negocio, eventoId))!, aforo: Math.floor(Number(nuevo)) }, motivo, cx);', 'subir el aforo no pasa por'],
  [Q, "'done') for no key update`", "'done')`", 'no se suman a lo guardado'],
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
