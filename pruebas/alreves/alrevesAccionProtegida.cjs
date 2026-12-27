// Prueba al revés de accionProtegida (23 dic, ADM-6; guardianes/fragmentos/accion-protegida.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad en la pantalla: pruebas/e2e/accion-sin-senal.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'accionProtegida', A = 'apps/web/app/', C = 'apps/web/lib/con-red.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [A + 'panel/Cierre.tsx', 'run(async () => (await f()) as Res, ok,', 'suelta(async () => (await f()) as Res, ok,', 'guardaHorario llama a la acción dentro del run del panel'],
  [A + 'panel/DireccionPanel.tsx', 'await conRed(() => direccionLeer(negocio))', 'await direccionLeer(negocio)', 'sin protección (tope'],
  ['guardianes/fragmentos/accion-protegida.json', '{', '{ "apps/web/app/panel/Panel.tsx": 2', 'baja su número'],
  [C, 'if (sinRed()) return fallo(SIN_CONEXION);', '', 'sin red no se manda nada'],
  [C, 'await Promise.race([f(), ', 'await Promise.all([f(), ', 'se espera con un tope'],
  [C, 'unstable_rethrow(e);\n', '\n', 'las redirecciones siguen su camino'],
  [C, 'return fallo(DEL_SERVIDOR);', 'throw e;', 'ningún otro fallo se lanza'],
  [C, 'return r === undefined ? fallo(o.repetible ? REPETIBLE : A_MEDIAS) : r;', 'return r === undefined ? fallo(SIN_CONEXION) : r;', 'se dice que no se sabe'],
  [A + 'admin/Colas.tsx', 'await conRedAdm(() => c.hacer(', 'await (async (f: () => Promise<ResAdm>, _: boolean) => f())(() => c.hacer(', 'la hoja de confirmar'],
  [A + 'panel/Panel.tsx', 'const r = await conRed(f);', 'const r = await f();', 'run del panel'],
  [A + 'admin/Arranque.tsx', 'conRedAdm(() => accionArranque(p, f), lang === "en")', 'accionArranque(p, f)', 'useActionState sin conRed'],
  [A + 'panel/error.tsx', '<Caida ', '<div ', 'falta la página de error'],
  [A + '(app)/n/[id]/not-found.tsx', '<NoExiste ', '<div ', 'falta la página de «no existe»'],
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
