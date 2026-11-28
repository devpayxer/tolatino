// Prueba al revés de pruebaAvisaAlCache (28 nov, la clase de prov9v: main rojo en 46185149227). Una prueba que escribe con
// session_replication_role = replica apaga también el disparador que avisa a los cachés del servidor (NOTIFY tl_config); si toca una tabla con
// ese aviso y no avisa a mano, el servidor sigue con lo de antes. Cada caso rompe una prueba real a propósito y el guardián tiene que fallar con
// SU mensaje; después se restaura y los guardianes quedan limpios.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'pruebaAvisaAlCache';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const casos = [
  // Quitar el aviso a mano de una prueba que borra llaves sin su disparador.
  ['pruebas/e2e/prov9v.cjs', "; select pg_notify('tl_config', 'prueba prov9v')", '', 'escribe en store_secrets con session_replication_role = replica'],
  ['pruebas/e2e/app8a.cjs', "; select pg_notify('tl_config', 'prueba app8a')", '', 'escribe en store_secrets con session_replication_role = replica'],
  // Una prueba nueva que apaga un interruptor (feature_flags) sin su disparador y sin avisar.
  ['pruebas/e2e/beta8f.cjs', "  sql(`set session_replication_role = replica; delete from apk_links",
    "  sql(`set session_replication_role = replica; update feature_flags set enabled = false where key = 'zz.alreves'`);\n  sql(`set session_replication_role = replica; delete from apk_links", 'escribe en feature_flags con session_replication_role = replica'],
];
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  // En beta8f el aviso a mano de su otra línea sigue ahí: para el caso de feature_flags se quita también, como si la prueba no avisara nunca.
  let roto = orig.split(a).join(b);
  if (f.endsWith('beta8f.cjs')) roto = roto.split("; select pg_notify('tl_config', 'prueba beta8f')").join('');
  fs.writeFileSync(ruta, roto);
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg) && x.includes(f));
  caso(!!l, `${G} al revés (${path.basename(f)}: «${msg}»)`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
