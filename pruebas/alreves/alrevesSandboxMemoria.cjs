// Prueba al revés de sandboxConstruyeConMemoria (24 dic). Cada caso quita una protección del despliegue del sandbox (o enseña texto del servidor en el
// registro público) y el guardián tiene que decirlo con su mensaje. El guion de verdad lo prueba pruebas/infra/orden-despliegue.test.sh.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = path.resolve(__dirname, '../..'), G = 'sandboxConstruyeConMemoria';
const D = 'infra/pruebas/deploy.sh', W = '.github/workflows/estado-sandbox.yml';
const casos = [
  [D, '  ayudantes_paran || true\n', '', 'antes de construir la app'],
  [D, '    exit 1\n  fi\n  ayudantes_vuelven || true\n', '    exit 1\n  fi\n', 'justo después de construir'],
  [D, '  ayudantes_vuelven || true\n  [ "$1" = 0 ]', '  [ "$1" = 0 ]', 'también si falla (fin_tramos)'],
  [D, 'ayudantes_vuelven || true   # los que dejó', 'true   # los que dejó', 'el siguiente los enciende'],
  [D, '|| { log "memoria: no se pudo anotar qué parar; se construye así"; return 0; }', '|| true', 'se anota antes de parar'],
  [D, "trap 'exit 143' TERM\n", '', 'no se anota como bueno'],
  [D, 'cat "$AYUDANTES_LISTA" 2>/dev/null || true;', '', 'no se pierde de la lista'],
  [D, 'docker info >/dev/null 2>&1 ||', 'false &&', 'no se pierde de la lista'],
  [D, 'rm -f "$INTERCAMBIO"; return 1; }', 'return 1; }', 'se borra para crearlo'],
  [D, 'MEMORIA_MINIMA_MB=6144', 'MEMORIA_MINIMA_MB=512', 'menos de 6 GB'],
  [D, 'for s in moderacion-img video traductor; do ids=', 'for s in moderacion-img video traductor medios; do ids=', 'nunca la base, las fotos ni la app'],
  [D, 'docker start "$id" >/dev/null 2>&1 || mal=1', 'docker start "$id" >/dev/null 2>&1 || true', 'cuando todos volvieron a encender'],
  [D, 'umask 077; fallocate', 'umask 022; fallocate', 'nace 600'],
  [D, '[ "$libre" -ge 12288 ] ||', '[ "$libre" -ge 1 ] ||', '12 GB de disco libre'],
  [W, 'f"falló en: {tramo}" if tramo else "sin datos"', '"falló" if tramo else "sin datos"', 'dice el tramo en que falló'],
  [W, '          print("== Último despliegue")\n', '          print("== Último despliegue")\n          print(d.get("estado"))\n', 'no se imprime el texto del servidor'],
  [W, '"imagen", "migraciones"', '"migraciones"', 'la lista de tramos es la de deploy.sh'],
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
