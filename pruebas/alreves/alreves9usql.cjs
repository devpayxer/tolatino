// Prueba al revés de 9u · sql9u (toda consulta que se puede enumerar prepara en Postgres) y del guardián consultasSinComprobar (ninguna consulta nueva
// queda fuera de la comprobación). Cada caso rompe algo a propósito y sql9u (o el guardián) tiene que fallar diciendo el archivo y SU error (el texto de
// cada caso abajo); después se restaura y todo vuelve a pasar:
//   el campo de JSON tras `||` sin paréntesis de «Asignar a…» · el update de «Mi casa» que no usa $1 ni $2 · una columna que no existe · una coma de más ·
//   una columna rota dentro de una constante que se mete con `${…}` · dentro de una consulta que se pasa entera por su nombre · dentro de una función de
//   trozos que se llama con argumentos fijos (`scope("…")`) · en la segunda rama de un ternario · en un valor de un objeto que se indexa
//   (`F_PED[f]`: se preparan todos sus valores) · en una consulta con un comentario entre el paréntesis y el texto; y del guardián: una consulta nueva armada con push/join, un número de la lista aceptada que ya no es, y la db.ts
//   real cargada por ts-servidor.cjs sin el entorno de pruebas (la medida de consultas dejaría de contar las pruebas de Node); y (28 nov) la lista de las
//   consultas que ninguna prueba ejecuta con un archivo del dinero, con una de pagos/pasarela.ts fuera de cliente(), con más (o menos) que el tope, y una
//   prueba sqldin9b-… que deja de cargar el archivo real que cubre; y (30 nov) lo mismo del panel del negocio: un archivo de acciones del panel en la lista,
//   una acción que deja de cargarse por el camino real, un doble de lib/panel.ts y una sqlpanel9b-… que deja de usar el cargador;
//   y (30 nov, 2.ª tanda) lo mismo de inscripciones, novedades, puerta, autos y repartidor: un archivo de esos en la lista, un doble de más en P.accion() y una sqlsq2-… que deja de usar su cargador.
// Necesita la base de pruebas arriba (pruebas/servir/base.sh) para los casos de sql9u: no necesita el servidor. Los del guardián no necesitan base.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, G = 'consultasSinComprobar';
// 28 nov · El total de la lista de hoy (el tope del guardián es ese mismo número): los casos lo leen, así no se quedan viejos cuando la lista baja.
const NE = 'pruebas/consultas-no-ejecutadas.txt', NTOT = Number((/NO ejecutó (\d+);/.exec(fs.readFileSync(path.join(R, NE), 'utf8')) || [0, 0])[1]);
// [archivo que se rompe, texto, texto roto, lo que tiene que decir, (opcional) archivo que lo dice, (opcional) 'guardian' si lo caza el guardián]
const casos = [
  ['apps/web/app/admin/acciones-colas.ts', "|| ' · ' || (r.name->>'es') as nombre", "|| ' · ' || r.name->>'es' as nombre", 'operator does not exist: text ->> unknown'],
  ['apps/web/lib/oficios-publico.ts', 'where id = $15 and user_id = $1 and address_id = $2 returning id::text', 'where id = $15 returning id::text', 'could not determine data type of parameter $1'],
  ['apps/web/lib/oficios-publico.ts', 'select count(*)::int as n from user_homes where user_id = $1 and removed_at is null', 'select count(*)::int as n from user_homes where user_id = $1 and quitada_el is null', 'column "quitada_el" does not exist'],
  // Consultas armadas SOLO con constantes de texto: también entran (una pieza `${SEL}` del mismo archivo, y la consulta entera pasada por su nombre).
  ['apps/web/lib/cobro-fuera.ts', 'idem_key as idem', 'idem_llave as idem', 'column "idem_llave" does not exist'],
  ['apps/web/lib/planes.ts', 'select s.id::text, o.number as numero, s.city_id as city from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id', 'select s.id::text, o.number as numero, s.ciudad_id as city from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id', 'column s.ciudad_id does not exist'],
  ['apps/web/lib/barrido.ts', 'insert into system_jobs (name, last_run_at, last_ok_at, last_ms, last_error, runs, errors) values', 'insert into system_jobs (name, last_run_at, last_ok_at, last_ms, last_error, runs, errors,) values', 'syntax error at or near ")"'],
  // Lo que se enumera además (22 nov): funciones de trozos, ternarios, objetos, comentarios y listas cerradas.
  ['apps/web/lib/crecimiento/admin.ts', 'const scope = (col: string) => `(cardinality($1::text[]) = 0 or', 'const scope = (col: string) => `(cardinalidad($1::text[]) = 0 or', 'function cardinalidad(text[]) does not exist'],
  ['apps/web/lib/novedades.ts', "array_remove(modules_on, 'nov') where id = $1`, [negocio]", "array_remove(modules_en, 'nov') where id = $1`, [negocio]", 'column "modules_en" does not exist'],
  ['apps/web/lib/admin-analitica.ts', 'union all select user_id, step, started_at, completed_at from onboarding_drafts_done) d', 'union all select user_id, step, started_at, completed_at from onboarding_hechos) d', 'relation "onboarding_hechos" does not exist'],
  ['apps/web/lib/mi-cuenta.ts', 'const F_PED: Record<FiltroPed, string> = {', 'const F_PED: Record<FiltroPed, string> = {\n  zz: `o.columna_que_no_existe = 1`,', 'column o.columna_que_no_existe does not exist'],
  // El guardián (sin base): una consulta nueva que el código arma en tiempo de ejecución, y un número aceptado que ya no es.
  ['apps/web/lib/hoy.ts', 'import "server-only";', 'import "server-only";\nimport { db as zzDb } from "./db";\nexport async function zzNueva(w: string[]) { return zzDb().query(`select 1 from users u where ${w.join(" and ")}`); }', '1 consulta(s) nueva(s) que NO se comprueba(n)', null, 'guardian'],
  ['pruebas/consultas-fuera.json', '"apps/web/lib/ninos.ts": 1', '"apps/web/lib/ninos.ts": 2', 'ahora solo 1 sin comprobar y la lista acepta 2', null, 'guardian'],
  ['pruebas/consultas-fuera.json', '"apps/web/lib/ninos.ts": 1,', '', 'consulta(s) nueva(s) que NO se comprueba(n)', null, 'guardian'],
  // 27 nov · La medida de consultas cuenta las pruebas de Node (ts-servidor.cjs carga la db.ts real con el entorno de pruebas si se anota): sin el entorno,
  // y con cargar() evaluando a pelo, el guardián lo dice.
  ['pruebas/lib/ts-servidor.cjs', "  if (esDb) process.env.TOLATINO_ENTORNO = 'pruebas';\n", '', 'la medida de consultas no cuenta las pruebas de Node', null, 'guardian'],
  ['pruebas/lib/ts-servidor.cjs', '  evaluar(archivo, js, mod, req);', "  new Function('module', 'exports', 'require', js)(mod, mod.exports, req);", 'la medida de consultas no cuenta las pruebas de Node', null, 'guardian'],
  // 28 nov · Las consultas del dinero que ninguna prueba ejecuta, en 0 y sin crecer: un archivo del dinero en la lista, una de la pasarela fuera de
  // cliente(), un total mayor o menor que el tope, y una sqldin9b-… que ya no carga el archivo real.
  [NE, '## Resto, por archivo\n', '## Resto, por archivo\n  apps/web/lib/mercado.ts (1): 204\n', 'apps/web/lib/mercado.ts (dinero) tiene 1 consulta(s) que ninguna prueba ejecuta', null, 'guardian'],
  [NE, '## Resto, por archivo\n', '## Resto, por archivo\n  apps/web/lib/pagos/pasarela.ts (1): 3\n', 'apps/web/lib/pagos/pasarela.ts (dinero) tiene 3 consulta(s) que ninguna prueba ejecuta y solo se perdonan las 2 de cliente()', null, 'guardian'],
  [NE, `NO ejecutó ${NTOT};`, `NO ejecutó ${NTOT + 1};`, `la medida trae ${NTOT + 1} consultas que ninguna prueba ejecuta y el tope es ${NTOT}`, null, 'guardian'],
  [NE, `NO ejecutó ${NTOT};`, `NO ejecutó ${NTOT - 1};`, `baja TOPE_NO_EJECUTADAS a ${NTOT - 1}`, null, 'guardian'],
  ['pruebas/e2e/sqldin9b-viajes-planes.cjs', "cargar('apps/web/lib/viajes.ts'", "cargar('apps/web/lib/viajes-copia.ts'", 'no carga el archivo REAL apps/web/lib/viajes.ts', null, 'guardian'],
  // 30 nov · El panel del negocio también en 0: un archivo de acciones del panel en la lista, las acciones que dejan de cargarse por el camino real, un doble de
  // lib/panel.ts (la sesión y los permisos dejarían de ser los de verdad) y una sqlpanel9b-… que deja de usar el cargador.
  [NE, '## Resto, por archivo\n', '## Resto, por archivo\n  apps/web/app/panel/acciones-menu.ts (1): 99\n', 'apps/web/app/panel/acciones-menu.ts (panel del negocio) tiene 1 consulta(s) que ninguna prueba ejecuta', null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "equipo: acc('acciones-equipo')", "equipo: acc('acciones-equipo-copia')", 'no carga la acción REAL apps/web/app/panel/acciones-equipo.ts', null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "'apps/web/lib/avisos.ts': av,", "'apps/web/lib/avisos.ts': av, 'apps/web/lib/panel.ts': { accesoPanel: async () => null },", 'SIN doble de lib/panel.ts ni de lib/cuenta.ts', null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "const stubs = { 'next/headers': nextHeaders,", "const stubs = { '@/lib/panel': { accesoPanel: async () => ({}) }, 'next/headers': nextHeaders,", 'SIN doble de lib/panel.ts ni de lib/cuenta.ts', null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "  const acc = (f) =>", "  stubs['./cuenta'] = {};\n  const acc = (f) =>", 'SIN doble de lib/panel.ts ni de lib/cuenta.ts', null, 'guardian'],
  ['pruebas/e2e/sqlpanel9b-menu.cjs', "require('../lib/panel-acciones.cjs')", "require('../lib/panel-acciones-copia.cjs')", 'no usa pruebas/lib/panel-acciones.cjs', null, 'guardian'],
  // 30 nov (2.ª tanda) · Inscripciones, Novedades, Puerta, Autos y Repartidor también en 0: un archivo de esos en la lista, el cargador general P.accion() con un doble de más
  // (la sesión y los permisos dejarían de ser los de verdad), y las sqlsq2-… que dejan de salir de sq2-comun.cjs → panel-acciones.cjs.
  [NE, '## Resto, por archivo\n', '## Resto, por archivo\n  apps/web/lib/autos.ts (1): 133\n', 'apps/web/lib/autos.ts (inscripciones, novedades, puerta, autos o repartidor) tiene 1 consulta(s) que ninguna prueba ejecuta', null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "accion: (rel) => cargarApp(`apps/web/${rel}.ts`, stubs),", "accion: (rel) => cargarApp(`apps/web/${rel}.ts`, { ...stubs, 'apps/web/lib/cuenta.ts': { yo: async () => null } }),", 'P.accion(rel) carga cualquier acción o lib de la app con cargarApp y SOLO los dobles', null, 'guardian'],
  ['pruebas/lib/sq2-comun.cjs', "require('./panel-acciones.cjs')", "require('./panel-acciones-copia.cjs')", 'no usa pruebas/lib/panel-acciones.cjs: las pruebas sqlsq2', null, 'guardian'],
  ['pruebas/e2e/sqlsq2-puerta.cjs', "require('../lib/sq2-comun.cjs')", "require('../lib/sq2-comun-copia.cjs')", 'no usa pruebas/lib/sq2-comun.cjs ni P.accion', null, 'guardian'],
  // Revisión de la 2.ª tanda: ningún cargarApp( propio en las sqlsq2-… / sqlpanel9b-…, cargar( solo de la lista blanca, y los avisos reales con cifrado.ts REAL.
  ['pruebas/e2e/sqlsq2-novedades.cjs', "const { arnes } = require('../lib/sq2-comun.cjs');", "const { arnes } = require('../lib/sq2-comun.cjs');\nconst zz = require('../lib/ts-servidor.cjs').cargarApp('apps/web/lib/db.ts', { 'apps/web/lib/panel.ts': {} });", 'usa cargarApp( propio', null, 'guardian'],
  ['pruebas/e2e/sqlsq2-autos.cjs', "cargar('apps/web/lib/autos-comun.ts')", "cargar('apps/web/lib/autos.ts', { './db': {} })", "usa cargar('apps/web/lib/autos.ts') fuera de la lista blanca", null, 'guardian'],
  ['pruebas/lib/panel-acciones.cjs', "'apps/web/lib/entorno.ts': { MODO_SMS: 'pruebas' } });", "'apps/web/lib/entorno.ts': { MODO_SMS: 'pruebas' }, 'apps/web/lib/cifrado.ts': { huella: (t) => t, cifrar: (t) => t } });", 'ninguno de lib/cifrado.ts', null, 'guardian'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const correr = (g) => {
  const r = g ? spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }) : spawnSync('node', ['pruebas/e2e/sql9u.cjs'], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` };
};
let bien = 0, total = 0;
for (const [f, a, b, msg, en, quien] of casos) {
  total++;
  const g = quien === 'guardian', ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ ${g ? 'guardián' : 'sql9u'} al revés: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r;
  try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const dicho = en || f;
  const cazo = r.st !== 0 && r.txt.includes(dicho) && (soloTextos || r.txt.includes(msg)) && (!g || r.txt.includes(`[${G}]`));
  console.log(`  ${cazo ? '✓' : '✗'} ${g ? 'guardián' : 'sql9u'} al revés (${path.basename(f)}: «${msg}»)${cazo ? '' : r.st === 0 ? ' → no falló' : ' → falló con otra cosa: ' + (r.txt.match(/✗ .*|\[.*/) || [r.txt.slice(-200)])[0].slice(0, 200)}`);
  if (cazo) bien++;
}
const fin = correr(false), finG = correr(true);
console.log(`\n${bien}/${total} defectos cazados · sql9u limpio después: ${fin.st === 0 ? 'sí' : 'NO'} · guardián limpio después: ${finG.st === 0 ? 'sí' : 'NO'}`);
process.exit(bien === total && fin.st === 0 && finG.st === 0 ? 0 : 1);
