// Prueba al revés de notaDelNegocio (24 dic, S-93; guardianes/fragmentos/nota-del-negocio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). De punta a punta: pruebas/e2e/ver-como-tapado.cjs (parte 14).
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'notaDelNegocio', N = 'apps/web/lib/nota-negocio.ts', P = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [N, 'const HAY = { op: `select x.nota is not null as hay,', 'const HAY = { op: `select x.nota is not null as hay, x.nota,', 'no trae su texto'],
  [N, 'x.hay || x.delicada || (s.', 'x.hay || (s.', 'no abre lo delicado'],
  [N, 'if (m.length < 10) return', 'if (m.length < 0) return', 'pide motivo, rol y ciudad'],
  [N, 'if (!colasVisibles(s).includes("sop")) return', 'if (!s) return', 'pide motivo, rol y ciudad'],
  [N, 'op: `select x.nota from (${OPERACION}) x where not x.delicada`', 'op: `select x.nota from (${OPERACION}) x`', 'se vuelve a mirar que no sea delicado'],
  [N, ' || (s.ciudadesRol.length && (!x.city || !s.ciudadesRol.includes(x.city)))', '', 'pide motivo, rol y ciudad'],
  [N, 'action: "nota.negocio.leer"', 'action: "otra"', 'deja su rastro antes'],
  [N, 't.business_id = $1 and r.number = $2', 'r.number = $2 and $1 <> \'\'', 'la nota es de este negocio'],
  [P, 'const notaEq = acc.soloVer ? await', 'const notaEq = d ? await', 'solo al equipo'],
  ['apps/web/app/admin/acciones-sistema.ts', 'const s = await requerir("neg", "ver");', 'const s = (await import("@/lib/admin").then((m) => m.staff()))!;', 'exige el permiso'],
  ['apps/web/lib/menu.ts', 'import "server-only";', 'import "server-only";\nexport const zz = `select customer_note from operations`;', 'desde un archivo nuevo'],
  ['apps/web/lib/menu.ts', 'import "server-only";', 'import "server-only";\nexport { leerNotaNegocio } from "./nota-negocio";', 'solo por la acción con permiso'],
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
