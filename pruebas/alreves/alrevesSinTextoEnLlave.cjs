// Prueba al revés de sinTextoEnLlave (29 nov, la clase de la fusión de cuentas: `users where id::text = $1` tapaba el índice de la llave primaria y
// Postgres recorría la tabla entera). Cada caso rompe el código real a propósito y el guardián tiene que fallar con SU mensaje (o, en los
// de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'sinTextoEnLlave';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const MSG = 'compara una columna convertida a texto con un parámetro';
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es, archivo que dice el mensaje (si no, el mismo)]
const casos = [
  // La forma original: columna a texto contra un parámetro.
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::text = $1', MSG, 'id::text = $1 sobre una tabla de bigint'],
  ['apps/web/app/admin/acciones-colas.ts', 'from users u where u.id = $1::uuid for update', 'from users u where u.id::text = $1 for update', MSG, 'users u where u.id::text = $1 (la fusión y el borrado de cuentas)'],
  // Otras formas de la misma clase.
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where cast(id as text) = $1', MSG, 'cast(id as text) = $1'],
  ['apps/web/lib/resenas.ts', 'and id = any($2::bigint[]) and removed_at is null', 'and id::text = any($2) and removed_at is null', MSG, 'id::text = any($2)'],
  ['apps/web/lib/citas-flujo.ts', 'from items where id = $1::bigint', 'from items where $1 = id::text', MSG, '$1 = id::text (al revés)'],
  ['apps/web/lib/mensajes-vecinos.ts', 'and ($2::bigint is null or m.id = $2::bigint)', "and ($2::text is null or m.id::text in ($2))", MSG, 'id::text in ($2)'],
  // 29 nov · La que fue la única excepción (cobros › barrerCobradasTarde) ya compara con la llave: volver a la forma vieja cae como cualquier otra.
  ['apps/web/lib/cobros.ts', 'not (o.id = any($4::bigint[]))', 'not (o.id::text = any($4::text[]))', MSG, 'o.id::text = any($4::text[]) (la que fue la excepción de cobros.ts)'],
  // Una excepción que ya no encuentra su texto se quita (no se acumulan): una en la lista del guardián que no casa con nada.
  ['guardianes/run.mjs', '    const EXCEPCIONES = [\n    ];', '    const EXCEPCIONES = [\n      ["apps/web/lib/cobros.ts", "::text = any($4", "motivo: una excepción vieja"],\n    ];', 'ya no encuentra su texto', 'una excepción vieja que ya no casa con nada', 'apps/web/lib/cobros.ts'],
  // Sin la validación de la llave a mano, la forma buena (`= $1::uuid`) rompe con un texto que no es uuid.
  ['apps/web/lib/llave-sql.ts', 'export const uuidONulo', 'export const uuidONuloX', 'falta uuidONulo', 'lib/llave-sql.ts sin uuidONulo'],
  // 30 nov (segunda ronda): el mismo tipo (varchar(n), character varying(n), char(n)) y el mismo operador (is [not] distinct from, [i]like) que llaveSinTexto.
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::varchar(36) = $1', MSG, 'id::varchar(36) = $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::character varying(36) = $1', MSG, 'id::character varying(36) = $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::char(36) = $1', MSG, 'id::char(36) = $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where cast(id as varchar(36)) = $1', MSG, 'cast(id as varchar(36)) = $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::text is not distinct from $1', MSG, 'id::text is not distinct from $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::text like $1', MSG, 'id::text like $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id::text ilike $1', MSG, 'id::text ilike $1'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where $1 is not distinct from id::text', MSG, '$1 is not distinct from id::text (al revés)'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where $1 like id::varchar(36)', MSG, '$1 like id::varchar(36) (al revés)'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id = $1::bigint and $2::varchar(36) like \'a%\'', null, 'control: el parámetro con cast propio (`$2::varchar(36)`) no es una columna'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id = $1::bigint and name::varchar(10) is not distinct from other_col', null, 'control: columna convertida contra otra columna (la clase de llaveSinTexto, no ésta)'],
  // Controles: lo que NO es esta clase no se toca. Un comentario que cuenta el defecto, una unión entre columnas y un parámetro con cast propio.
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id = $1::bigint /* antes: id::text = $1 */', null, 'control: un comentario que dice el defecto no es el defecto'],
  ['apps/web/lib/admin-colas.ts', 'from support_cases where id = $1::bigint', 'from support_cases where id = $1::bigint and $2::text = any(cities)', null, 'control: el parámetro con cast (`$2::text`) no es una columna'],
];
for (const [f, a, b, msg, que, donde = f] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg) && x.includes(donde));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
