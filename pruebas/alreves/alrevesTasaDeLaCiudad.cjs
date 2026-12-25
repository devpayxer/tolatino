// Prueba al revés del guardián tasaDeLaCiudad (23 dic, carril PAÍS; migración 0788): la tasa de una ciudad es de su estado.
// Uso: node pruebas/alreves/alrevesTasaDeLaCiudad.cjs
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = path.join(__dirname, '..', '..'), G = 'tasaDeLaCiudad', L = 'apps/web/lib/', M = 'packages/db/migrations/0788_tasa_de_la_ciudad.sql';
const LEE = 'sin preguntar si el negocio está en su estado', EST = 'un estimado sin la tasa de su estado', EVP = 'pregunta por el estado antes de calcular';
const casos = [
  [L + 'autos.ts', 'and ciudad_da_tasa(b.id) ', '', LEE],
  [L + 'autos-publico.ts', 'and ciudad_da_tasa(b.id) ', '', LEE],
  [L + 'citas-panel.ts', 'and ciudad_da_tasa(b.id) ', '', LEE],
  [L + 'evento-privado.ts', 'and ciudad_da_tasa($2) ', '', LEE],
  [L + 'estimados.ts', 'select ciudad_da_tasa($1) as ok', 'select true as ok', LEE],
  [L + 'rentas.ts', 'import "server-only";', 'import "server-only";\nexport const otra = `select parts_bp from tax_rules where city_id = $1`;', LEE],
  [L + 'estimados.ts', 'return r.ok ? { p: r.p ?? 0, l: r.l ?? 0 } : null;', 'return { p: r.p ?? 0, l: r.l ?? 0 };', EST],
  [L + 'estimados.ts', 'if (!tax) { await c.query("rollback"); return SIN_TASA; }', 'if (!tax) return YA;', EST],
  [M, "  if not ciudad_da_tasa(o.business_id) then raise exception 'evp: sin tasa de su estado'; end if;\n", '', EVP],
  [M, 'security definer set search_path = public, pg_temp as $$', 'as $$', 'corre como su dueño'],
  [M, 'select coalesce(b.state, c.state) = c.state from', 'select true from', 'ciudad_da_tasa:'],
  [M, 'if new.state is distinct from (select', 'if false and new.state is distinct from (select', 'el candado'],
  [M, 'create trigger businesses_mismo_estado before insert or update of state, city_id', 'create trigger businesses_mismo_estado before insert', 'el disparador del candado'],
  [M, 'select tolatino_privilegios();', 'drop trigger businesses_mismo_estado on businesses;\nselect tolatino_privilegios();', 'el disparador del candado'],
  [M, 'select tolatino_privilegios();', 'create or replace function otra() returns int language sql as $$ select parts_bp from tax_rules limit 1 $$;\nselect tolatino_privilegios();', LEE],
  ['apps/web/app/panel/acciones-direccion.ts', 'if (u.estado && u.estado !== b.deCiudad) return no(', 'if (u.hallada && u.estado !== b.deCiudad) return no(', 'guardar la dirección ya no rechaza'],
  ['apps/web/app/(app)/publica/acciones.ts', 'if (pt === "otro") throw new AltaCatNo(', 'if (false) throw new AltaCatNo(', 'el alta ya no rechaza'],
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
