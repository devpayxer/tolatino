// Prueba al revés de llaveSinTexto (29 nov, LAUNCH 9b «Lo que queda de las llaves convertidas a texto», punto 2: `u.id::text = a.actor_id` y sus
// parientes sondeaban la tabla de la llave por texto y Postgres la leía entera). Cada caso rompe el código real a propósito y el guardián tiene que
// fallar con SU mensaje (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe
// archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'llaveSinTexto';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const MSG = 'sondea una tabla por su llave convertida a texto';
const MIG = 'packages/db/migrations/0252_llaves_desde_texto.sql';
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // La forma original, en cada familia de sitios: la cola, la auditoría, la línea de tiempo, el jsonb, los favoritos.
  ['apps/web/lib/admin-colas.ts', 'from users x where q.subject_kind = \'user\' and x.id = uuid_o_nulo(q.subject_id)', 'from users x where q.subject_kind = \'user\' and x.id::text = q.subject_id', MSG, 'Colas: users x where x.id::text = q.subject_id'],
  ['apps/web/lib/admin-colas.ts', 'from com_posts p where p.id = entero_o_nulo(q.subject_id)', 'from com_posts p where p.id::text = q.subject_id', MSG, 'Colas: com_posts (llave bigint)'],
  ['apps/web/app/admin/sistema/Auditoria.tsx', 'u.id = uuid_o_nulo(a.actor_id)', 'u.id::text = a.actor_id', MSG, 'Auditoría del Super Admin: u.id::text = a.actor_id'],
  ['apps/web/lib/pedidos.ts', 'from users u where u.id = uuid_o_nulo(e.actor_id)', 'from users u where u.id::text = e.actor_id', MSG, 'línea de tiempo del pedido: u.id::text = e.actor_id'],
  ['apps/web/lib/estimados.ts', 'i.id = entero_o_nulo(o.details->>\'svcId\')', 'i.id::text = o.details->>\'svcId\'', MSG, 'un ->> de un jsonb contra la llave'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text = f.target_id', MSG, 'favoritos: events e on e.id::text = f.target_id'],
  ['apps/web/app/api/entrega/foto/[id]/route.ts', 'o.id = entero_o_nulo(m.owner_id)', 'o.id::text = m.owner_id', MSG, 'foto privada: operations o on o.id::text = m.owner_id'],
  // Una excepción que ya no encuentra su texto se quita (no se acumulan).
  ['apps/web/lib/ruta.ts', 'a.id::text = o.details->\'to\'->>\'addressId\' and a.user_id = o.user_id', 'a.id = uuid_o_nulo(o.details->\'to\'->>\'addressId\') and a.user_id = o.user_id', 'ya no encuentra su texto', 'una excepción vieja que ya no casa con nada'],
  // La base: las dos funciones tienen que quedar en línea (sin strict), validar con un CASE y el índice de la Auditoría tiene que existir.
  [MIG, 'returns bigint language sql immutable parallel safe', 'returns bigint language sql immutable strict parallel safe', 'no puede ser strict', 'entero_o_nulo strict (Postgres no la deja en línea)'],
  [MIG, 'returns uuid language sql immutable parallel safe', 'returns uuid language sql immutable strict parallel safe', 'no puede ser strict', 'uuid_o_nulo strict'],
  [MIG, "case when t ~ '^(0|[1-9][0-9]{0,17})$' then t::bigint end", 't::bigint', 'tiene que validar el texto', 'entero_o_nulo sin su CASE (lanzaría «invalid input syntax»)'],
  // Revisión de 7fe2ab8 (M2, M4): la expresión es exactamente la forma de id::text; otra acepta más que la unión vieja o deja fallar el cast.
  [MIG, "t ~ '^(0|[1-9][0-9]{0,17})$'", "t ~ '^[0-9]+$'", 'la forma exacta de id::text', 'entero_o_nulo sin tope de dígitos (20 dígitos tumbarían Colas y Auditoría)'],
  [MIG, "t ~ '^(0|[1-9][0-9]{0,17})$'", "t ~ '^[0-9]{1,18}$'", 'la forma exacta de id::text', 'entero_o_nulo que acepta ceros a la izquierda («007» se uniría con el 7)'],
  [MIG, "t ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'", "t ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'", 'la forma exacta de id::text', 'uuid_o_nulo que acepta mayúsculas (más de lo que casaba id::text)'],
  [MIG, "t ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'", "t ~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'", 'la forma exacta de id::text', 'uuid_o_nulo sin anclas (un texto con más cosas haría fallar el cast)'],
  [MIG, "create index if not exists audit_entries_at_idx on audit_entries (at desc);", '', 'falta audit_entries_at_idx', 'sin el índice por fecha de la Auditoría'],
  [MIG, 'create or replace function uuid_o_nulo(t text) returns uuid', 'create or replace function uuid_o_nulo_x(t text) returns uuid', 'ninguna migración define uuid_o_nulo', 'la función uuid_o_nulo ya no existe'],
  // Controles: lo que NO es esta clase no se toca. Un comentario que cuenta el defecto, la forma de quien RECORRE la llave y busca por la columna de
  // texto indexada, un parámetro, una lista (otro guardián) y un literal.
  ['apps/web/lib/admin-colas.ts', 'from com_posts p where p.id = entero_o_nulo(q.subject_id)', 'from com_posts p where p.id = entero_o_nulo(q.subject_id) /* antes: p.id::text = q.subject_id */', null, 'control: un comentario que dice el defecto no es el defecto'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and not exists (select 1 from media m where m.owner_kind = \'event\' and m.owner_id = e.id::text)', null, 'control: m.owner_id = e.id::text (se recorre la llave y se busca por el índice del texto)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', "join events e on e.id = entero_o_nulo(f.target_id) and e.id::text <> 'x' and e.id::text = $9", null, 'control: contra un parámetro lo mira sinTextoEnLlave, no éste'],
];
for (const [f, a, b, msg, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.split(a).join(b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg) && (f.endsWith('.sql') || x.includes(f.split('/').slice(-2).join('/'))));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
