// Prueba al revés del guardián estadoDelNegocio (23 dic, carril PAÍS; migración 0782): el estado de un negocio decide su impuesto y sus permisos.
// Uso: node pruebas/alreves/alrevesEstadoNegocio.cjs
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = path.join(__dirname, '..', '..'), G = 'estadoDelNegocio';
const D = 'apps/web/app/panel/acciones-direccion.ts', P = 'apps/web/app/(app)/publica/acciones.ts', L = 'apps/web/lib/direcciones.ts', M = 'packages/db/migrations/0782_estado_del_negocio.sql', O = 'apps/web/lib/rentas.ts';
const OTRO = 'escribe el estado de un negocio', SALE = 'el estado del negocio sale de la dirección que ubicó el servidor';
const casos = [
  [D, '[negocio, estado]', '[negocio, String((x as { estado?: string }).estado)]', SALE],
  [D, 'await c.query(`update businesses set state = $2::text where id = $1`, [negocio, estado]);', '', 'ya no guarda el estado'],
  [D, 'estado: b.estado, ', '', SALE],
  [D, 'JSON.stringify({ address, estado, ', 'JSON.stringify({ address, ', SALE],
  [D, 'const estado = u.hallada ? u.estado : b.estado;', 'const estado = u.estado;', SALE],
  [P, 'estado: u.hallada ? u.estado : null }', 'estado: u.estado }', SALE],
  [P, 'pt.lat, pt.estado]', 'pt.lat, d.estado]', SALE],
  [P, 's.estado === centro.state ? {', 'true ? {', SALE],
  [P, 'address, address_ref, works_from_home, service_radius_mi, phone,', 'address, state, address_ref, works_from_home, service_radius_mi, phone,', OTRO],
  [O, 'import "server-only";', 'import "server-only";\nexport const otra = "update businesses set state = $2 where id = $1";', OTRO],
  [O, 'import "server-only";', 'import "server-only";\nexport const otra = `update businesses b set name = $3,\n  state = $2 where b.id = $1`;', OTRO],
  [L, 'estado: u?.estado ?? z?.state ?? null, hallada: !!u }', 'estado: "PA", hallada: true }', 'puntoFinal'],
  [M, 'x.state is null and x.geo is not null and', 'x.state is null and', 'solo si su dirección está en el mapa'],
  [require('../lib/ultima-fn.cjs').archivoUltimaFn('estado_negocio'), 'select coalesce(b.state, c.state) from', 'select c.state from', 'estado_negocio:'],
  [M, 'commit;', "update businesses set state = 'NJ' where id = 'x';\ncommit;", 'una migración que escribe'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  let l = []; fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${path.basename(f)} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
