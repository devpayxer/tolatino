// Prueba al revés de declaradoVerificaElEquipo (23 dic; guardianes/fragmentos/declarado-verifica-el-equipo.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/adm-auto-declarado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'declaradoVerificaElEquipo', A = 'apps/web/app/admin/acciones-negocios.ts', P = 'apps/web/app/panel/acciones-oficios.ts', O = 'apps/web/lib/oficios.ts';
const VER = 'is not verified here."));\n  return hacer(id, "editar", motivo, async (c, s, b, m) => {';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [A, VER, VER.replace('"editar"', '"retirar"'), 'no pasa por hacer'],
  [A, 'if (si && r.dec !== true) return', 'if (si && r.dec === false) return', 'lo que el negocio no declara'],
  [A, 'action: si ? "negocio.declarado.verificar" : "negocio.declarado.quitar"', 'action: "negocio.declarado"', 'no deja su auditoría'],
  [P, "jsonb_build_object($2::text, $3::boolean), true) || case when $2::text = 'inspector_pa' and $3::boolean then jsonb_build_object('inspector_pide', now()) else '{}'::jsonb end, updated_at = now() where id = $1`, [a.negocio.id, clave, si]);", "jsonb_build_object($2::text, $3::boolean), true) || case when $2::text = 'inspector_pa' and $3::boolean then jsonb_build_object('inspector_pide', now()) else '{}'::jsonb end, filter_values = array_append(filter_values, $2::text) where id = $1`, [a.negocio.id, clave, si]);", 'toca la etiqueta verificada'],
  [A, "await c.query(`update businesses set price_level = $2,", "await c.query(`update businesses set filter_values = '{ase}', price_level = $2,", 'fuera de especialidadVerificar'],
  [O, 'const DERIVADAS = ["walkin",', 'const DERIVADAS = ["ase", "walkin",', 'pone o quita una etiqueta verificada'],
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
