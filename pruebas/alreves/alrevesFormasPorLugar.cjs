// Prueba al revés del guardián formasPorLugar (23 dic, carril PAÍS, decisión DI; migración 0787): cada puerta que se quita, se corre o se repite tiene que caer.
// Uso: node pruebas/alreves/alrevesFormasPorLugar.cjs
const fs = require('fs'), path = require('path'), { execSync } = require('child_process'), { pathToFileURL } = require('url');
const R = path.join(__dirname, '..', '..'), G = 'formasPorLugar', L = 'apps/web/lib/', M = 'packages/db/migrations/0787_formas_por_lugar.sql', AD = `${L}formas-lugar-admin.ts`, AC = 'apps/web/app/admin/acciones-sistema.ts';
(async () => {
  const { PUERTAS } = await import(pathToFileURL(path.join(R, 'guardianes/fragmentos/formas-por-lugar.mjs')).href);
  const casos = PUERTAS.map(([f, , , cond]) => [f, cond, cond.replace(/!\(await formaExigir\([^)]*\)\)/, 'false'), 'no pregunta si']);
  const R1 = '    if (dep > 0 && !(await formaExigir(c, "mesa_deposito", negocio))) { await c.query("rollback"); return { ok: false, msg: FORMA_CERRADA }; } // DI (0787), antes de retener\n';
  casos.push(
    // Preguntar después de retener.
    [`${L}fiestas-reservas.ts`, 'if (!vis && x.cuenta && aj.dep > 0 && !(await formaExigir(c, "fiesta_deposito", negocio))) aj.dep = 0;', '', 'fiesta_deposito'],
    [`${L}fiestas-reservas.ts`, 'if (aj.dep > 0 && !(await formaAbierta("fiesta_deposito", negocio))) aj.dep = 0;', '', 'ya no deja de enseñar'],
    [`${L}fiestas-reservas.ts`, 'if (dep === 0 && !(await soltarSinDeposito(c, userId, x, f.clave)))', 'if (false)', 'suelta la verificación'],
    [`${L}categoria.ts`, ', "reporta", "deposit"];', ', "reporta"];', 'ya no deja de enseñar'],
    ['packages/db/migrations/0789_forma_fiesta_deposito.sql', "not forma_abierta('fiesta_deposito', p_business)", 'false', 'filtros_a_la_vista'],
    [`${L}fiestas-publico.ts`, 'if (s && s.dep > 0 && !(await formaAbierta("fiesta_deposito", negocio))) s.dep = 0;', '', 'ya no deja de enseñar'],
    [`${L}noche-reservas.ts`, (t) => t.replace(R1, '').replace('    // El código de la puerta: 4 cifras', `${R1}    // El código de la puerta: 4 cifras`), null, 'tiene que ir antes'],
    // Preguntar por lo que ya está en curso.
    [`${L}evento-privado.ts`, 'export async function aceptarEvp(', 'export const otra = (c: never) => formaExigir(c, "mesa_deposito", "x");\nexport async function aceptarEvp(', 'lo que ya está en curso termina'],
    [`${L}layaway.ts`, 'import "server-only";', 'import "server-only";\nexport const otra = "select forma_exigir($1, $2)";', 'lo que ya está en curso termina'],
    // Enseñar lo cerrado.
    [`${L}layaway.ts`, " and forma_abierta('apartado_abonos', b.id)", '', 'ya no deja de enseñar'],
    [`${L}autos-publico.ts`, '(b.financia ? x : { ...x, ep: null, bt: null })', '(x)', 'ya no deja de enseñar'],
    [`${L}categoria.ts`, 'filtros_a_la_vista(b.id, b.category_id, b.filter_values) as tags', 'b.filter_values as tags', 'ya no deja de enseñar'],
    // La base.
    [M, 'order by (f.city_id is not null) desc limit 1), false)', 'order by (f.city_id is not null) desc limit 1), true)', 'sin fila, cerrada'],
    [M, 'f.state = coalesce(b.state, c.state) and', 'f.state = c.state and', 'manda el estado del negocio'],
    [M, 'perform pg_advisory_xact_lock_shared(', 'perform pg_try_advisory_xact_lock_shared(', 'candado compartido'],
    [M, "  perform pg_advisory_xact_lock(hashtext('forma:' || new.forma || ':' || new.state));\n", '', 'ya no espera'],
    [M, 'revoke delete, truncate on formas_por_lugar from tolatino_app;', '', 'podría borrar'],
    // Quién la escribe.
    [`${L}rentas.ts`, 'import "server-only";', 'import "server-only";\nexport const otra = "update formas_por_lugar set abierta = true";', 'solo el Super Admin'],
    [AC, (t) => { const i = t.indexOf('export async function formaLugarGuardar('); return t.slice(0, i) + t.slice(i).replace('requerir("sys", "editar")', 'requerir("sys", "ver")'); }, null, 'pide el permiso'],
    [AD, (t) => t.replaceAll('await auditar(c, {', 'void (c, {'), null, 'queda en la auditoría'],
    [AD, 'const C = !ciudad && !abierta ?', 'const C = false as boolean ?', 'cierra también sus ciudades'],
    [AD, 's.ciudadesRol.length && !F.find((f) => !f.city)?.abierta)', 'false)', 'por encima de su estado cerrado'],
  );
  let bien = 0;
  for (const [f, a, b, msg] of casos) {
    const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
    let nuevo;
    if (typeof a === 'function') { nuevo = a(orig); if (nuevo === orig) { console.log(`  ✗ nada que cambiar en ${f}`); continue; } }
    else { const n = orig.split(a).length - 1; if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; } nuevo = orig.replace(a, () => b); }
    let l = []; fs.writeFileSync(ruta, nuevo);
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
    const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
    console.log(`  ${suya ? '✓' : '✗'} ${path.basename(f)} · ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
  }
  const limpio = require('../lib/alreves-fin.cjs')(R);
  console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === casos.length && limpio ? 0 : 1);
})();
