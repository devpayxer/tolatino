// Prueba al revés de firebaseSoloLoDeSuApp (apps listas para tiendas, pieza A): cada caso quita una comprobación y el guardián tiene que fallar; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'firebaseSoloLoDeSuApp';
const F = 'apps/web/lib/tiendas/firebase-android.ts', T = 'apps/web/lib/tiendas/tuberia.ts', L = 'apps/web/lib/tiendas/llavero.ts', N = 'apps/web/lib/app-nativa.ts', AC = 'apps/web/app/_cascara/acciones-avisos.ts';
const FN = require('../lib/ultima-fn.cjs').archivoUltimaFn('app_builds_firebase');
const casos = [
  [T, '  return f.apps[app];', '  return f.apps as never;'],
  [T, 'android: ["android_upload_keystore"] } as const', 'android: ["android_upload_keystore", "firebase_android"] } as const'],
  [T, '  if (!f?.ok) return null;\n', '  if (!f) return null;\n'],
  [T, 'const firebase = job === "android" && x.firebase === true ?', 'const firebase = x.firebase === true ?'],
  [T, 'x.con_firebase === true && (await firebaseEntregado(c, app))', 'x.con_firebase === true'],
  [T, "para = 'llaves' and run_id = $1 and detalle = $2", "para = 'llaves' and detalle = $2 and $1 <> ''"],
  [F, 'id.split(":")[1] !== numero', 'id.split(":")[1] === ""'],
  [F, 'faltan.push(a.android); ', ''],
  [L, '  await mismoProyecto(c, x.tipo, meta);\n', ''],
  [L, '    if (!f.ok) throw new LlaveNoSirve(f.msg, "firebase");\n', ''],
  [L, 'const FIREBASE: readonly TipoLlave[] = ["fcm_service_account", "firebase_android"];', 'const FIREBASE: readonly TipoLlave[] = ["firebase_android"];'],
  [N, 'coalesce(bool_and(con_firebase), false)', 'coalesce(bool_and(con_firebase), true)'],
  [N, 'where app = $1 and platform = $2 and build = $3`, [a.app', 'where app = $1 and $2 <> \'\' and build = $3`, [a.app'],
  [AC, 'fcm: lista && lleva }', 'fcm: lista }'],
  [FN, "  if new.con_firebase is distinct from old.con_firebase then raise exception 'app_builds: si un build lleva Firebase se dice al nacer y no cambia'; end if;\n", ''],
];
let bien = 0;
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), corto = a.trim().split('\n')[0].slice(0, 70);
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está exactamente una vez en ${f}: ${corto}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = '';
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; } finally { fs.writeFileSync(ruta, orig); }
  if (l) bien++;
  console.log(`  ${l ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: «${corto}»)${l ? ' → ' + l.trim().slice(0, 170) : ' → el guardián no falló'}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
