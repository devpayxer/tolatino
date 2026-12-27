// Prueba al revés de saludCatalogo (23 dic, Doctores · DO-2; guardianes/fragmentos/salud-catalogo.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/doc-catalogo.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'saludCatalogo', CI = 'apps/web/lib/citas-salud.ts', CO = 'apps/web/lib/salud-compat.ts', PRO = 'apps/web/lib/salud-pro.ts', V = 'packages/db/migrations/1071_catalogo_doctores_v1.sql', M = 'packages/db/migrations/1072_salud_idiomas_declarados.sql';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir, otro guardián si no es este]
const casos = [
  [CI, "$12, $12, 0, 'local',", "$12, $12, 2500, 'local',", 'nace sin depósito'],
  [CI, 'const dur = Math.max(15, s.dur);', 'const held_cents = s.k === "pack" ? s.cents : 0; const dur = Math.max(15, s.dur);', 'no toca pagos'],
  [CO, '&& (it.seg ?? []).includes(x.kind === "priv" ? x.insurer ?? "" : x.kind);', ';', 'mira el seguro que el consultorio marcó'],
  [CO, 'if (sinCostoCon(it, c, x)) return', 'if (it.k === "free") return', 'sale solo por sinCostoCon'], // como estaba antes de DO-2
  ['apps/web/app/panel/acciones-servicios.ts', 'attrs.seg = (attrs.seg ?? []).filter((s) => mios.includes(s));', 'attrs.seg = attrs.seg ?? mios;', 'con seguros que el consultorio acepta'],
  [PRO, 'langs: fv.has("esp") ? ["es"] : [],', 'langs: ["es", "en"],', 'los idiomas salen de lo que dijo'], // la línea del fallo real
  [M, "alter column langs set default '{}'", "alter column langs set default '{es,en}'", 'nace vacío'],
  [M, 'commit;', "alter table health_settings alter column langs set default '{es}';\ncommit;", 'no vuelve a tener idiomas de fábrica'],
  ['packages/db/catalogo/doctores.json', '¿Traes tu retenedor?', '¿Tienes alguna alergia?', 'pregunta por la salud'],
  ['apps/web/lib/permisos-negocio.ts', " and k.holder <> 'persona')", ')', 'de una persona no se carga'],
  ['apps/web/app/panel/acciones.ts', " and k.holder <> 'negocio')", ')', 'del negocio no se carga a una persona'],
  ['apps/web/lib/salud-pro.ts', 'where not hidden and state = ', 'where not hidden and key <> ', 'con su estado'],
  [CO, '!deOtroEstado(c.st, x) && ', '', 'de otro estado no se da'],
  [CI, 'if (edadMin && f.mayor !== true) {', 'if (edadMin && f.mayor === false) {', 'exige la edad mínima'],
  [CI, 'if (edadMin && para === "hijo") {', 'if (edadMin > 18 && para === "hijo") {', 'exige la edad mínima'],
  // Los sinónimos de Doctores van entre comillas dobles (generar.mjs, arrTexto): el guardián de menores sigue viendo una columna o una clave de datos en esa migración.
  [V, 'commit;', 'alter table subcategory_profiles add column vacunas text;\ncommit;', '«vacunas»', 'ninosSinDatosSensibles'],
  [V, "('NEG-SALUD-01', 'poner_vacunas',", "('NEG-SALUD-01', 'vacunas',", '«vacunas»', 'ninosSinDatosSensibles'],
];
let bien = 0;
for (const [f, a, b, msg, g = G] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${g}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
