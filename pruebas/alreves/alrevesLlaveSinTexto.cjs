// Prueba al revés de llaveSinTexto (29 nov, LAUNCH 9b «Lo que queda de las llaves convertidas a texto», punto 2: `u.id::text = a.actor_id` y sus
// parientes sondeaban la tabla de la llave por texto y Postgres la leía entera; 29 nov, revisión de Opus de la 0252, M5: la llave de otra columna, las
// funciones y vistas vivas de la base y las excepciones que casan con su condición, 0255). Cada caso rompe el código real a propósito y el guardián tiene que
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
const MIG = 'packages/db/migrations/0252_llaves_desde_texto.sql', M255 = 'packages/db/migrations/0255_llaves_desde_texto_en_la_base.sql', M137 = 'packages/db/migrations/0137_analitica.sql';
const MAA = require('../lib/ultima-fn.cjs').archivoUltimaFn('appeals_antes');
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
  // Revisión de Opus de la 0252 (M5 (a), 0255): la llave de OTRA columna (`alias.algo_id::text`), `cast(… as text)`, `::varchar` y `= lower(col)`.
  ['apps/web/lib/admin-contenido.ts', 'where h.user_id = uuid_o_nulo(y.uid)', 'where h.user_id::text = y.uid', MSG, 'Contenido: com_hosts h where h.user_id::text = y.uid (la llave de otra columna)'],
  ['apps/web/lib/viajes.ts', "s.run_id = entero_o_nulo(o.details->>'run')", "s.run_id::text = o.details->>'run'", MSG, "viajes: s.run_id::text = o.details->>'run'"],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on cast(e.id as text) = f.target_id', MSG, 'favoritos: cast(e.id as text) = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::varchar = f.target_id', MSG, 'favoritos: e.id::varchar = f.target_id'],
  ['apps/web/lib/admin-colas.ts', 'from users x where q.subject_kind = \'user\' and x.id = uuid_o_nulo(q.subject_id)', 'from users x where q.subject_kind = \'user\' and x.id::text = lower(q.subject_id)', MSG, 'Colas: x.id::text = lower(q.subject_id)'],
  // M5 (c): la base. Las funciones y vistas VIVAS (la última definición en las migraciones) se miran igual; la que otra posterior reemplaza, no.
  [M255, 'from com_posts p where p.id = entero_o_nulo(new.target_id))', 'from com_posts p where p.id::text = new.target_id)', MSG, 'base: content_reports_user_stats vuelve a recorrer com_posts en cada reporte'],
  // 30 nov (0258) · appeals_antes vive en la última migración que la define (pruebas/lib/ultima-fn.cjs): la rama de las fotos se rompe ahí.
  [MAA, "join com_posts p on m.owner_kind = 'com_post' and p.id = entero_o_nulo(m.owner_id)", "join com_posts p on m.owner_kind = 'com_post' and p.id::text = m.owner_id", MSG, 'base: appeals_antes, la foto de la Comunidad (com_posts por texto)'],
  [M255, 'create or replace function content_reports_user_stats() returns trigger', 'create or replace function content_reports_user_stats_x() returns trigger', 'sondea una tabla por su llave convertida a texto («p.id::text = new.target_id», en función content_reports_user_stats()', 'base: sin la 0255, la viva vuelve a ser la de la 0159 (y se ve)'],
  [M255, 'create or replace function user_stats_refresh(uid uuid) returns void', 'create or replace function user_stats_refresh_x(uid uuid) returns void', 'user_stats_refresh cuenta los reportes de una persona con un «or»', 'base: sin la 0255, user_stats_refresh vuelve a recorrer content_reports (el «or» de la 0159)'],
  // M5 (b): la excepción casa con la condición que acota, en la misma consulta y unida con «and»; no con el trozo de texto.
  [M137, "where a.name = 'ver_evento' and a.at >= analitica_desde() group by 1, 2, 3", "where a.name = 'ver_evento' group by 1, 2, 3", 'no la acota con', 'excepción «ventana»: la vista sin su ventana (toda la historia en cada vuelta)'],
  [M137, "where f.created_at >= analitica_desde() group by 1, 2, 3", "where f.created_at >= analitica_desde()", 'no la acota con', 'excepción «ventana»: una consulta que no agrupa no es una ventana'],
  ['apps/web/lib/noche-publico.ts', "e.id::text = i.svc_attrs->>'event_id' and e.business_id = i.business_id and d.listable", "e.id::text = i.svc_attrs->>'event_id' and d.listable", 'no la acota con', 'excepción: una copia en noche-publico.ts sin e.business_id = i.business_id'],
  ['apps/web/lib/ruta.ts', "a.id::text = o.details->'to'->>'addressId' and a.user_id = o.user_id", "a.id::text = o.details->'to'->>'addressId' or a.user_id = o.user_id", 'no la acota con', 'excepción: la condición bajo un «or» no acota'],
  ['apps/web/lib/compa/respuesta-auto.ts', "r.reason = 'compa' and t.business_id = b.id", "r.reason = 'compa' and exists (select 1 from businesses z where t.business_id = b.id)", 'no la acota con', 'excepción: la condición en otra consulta (un exists) no acota'],
  // 29 nov (LAUNCH «0255, lo que dejó la revisión de Fable» (2)): las otras formas de la misma llave convertida (tipo con largo, llave entre paréntesis, otro
  // operador, lo comparado envuelto, texto concatenado).
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::varchar(36) = f.target_id', MSG, 'favoritos: e.id::varchar(36) = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::character varying(36) = f.target_id', MSG, 'favoritos: e.id::character varying(36) = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on cast(e.id as varchar(36)) = f.target_id', MSG, 'favoritos: cast(e.id as varchar(36)) = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on (e.id)::text = f.target_id', MSG, 'favoritos: (e.id)::text = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on (e.id::text) = f.target_id', MSG, 'favoritos: (e.id::text) = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text = coalesce(f.target_id, \'\')', MSG, 'favoritos: e.id::text = coalesce(f.target_id, \'\')'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text = nullif(f.target_id, \'\')', MSG, 'favoritos: e.id::text = nullif(f.target_id, \'\')'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text = (f.target_id)', MSG, 'favoritos: e.id::text = (f.target_id)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text is not distinct from f.target_id', MSG, 'favoritos: e.id::text is not distinct from f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text like f.target_id', MSG, 'favoritos: e.id::text like f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id || \'\' = f.target_id', MSG, 'favoritos: e.id || \'\' = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on \'\' || e.id = f.target_id', MSG, 'favoritos: \'\' || e.id = f.target_id'],
  // 30 nov (segunda ronda): la concatenación con prefijo, el mensaje según el operador y el coalesce(nullif(parámetro)) que no lleva columna.
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on \'evt:\' || e.id = f.target_id', MSG, 'favoritos: \'evt:\' || e.id = f.target_id (concatenación con prefijo)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text || \'\' = f.target_id', MSG, 'favoritos: e.id::text || \'\' = f.target_id'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id || \'evt:\' = f.target_id', MSG, 'favoritos: e.id || \'evt:\' = f.target_id (sufijo)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text like f.target_id', 'pasa a «=» con el parámetro convertido', 'el mensaje de «like» dice «pasa a =» (uuid_o_nulo no sirve con like)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text is not distinct from f.target_id', 'pasa a «=» con el parámetro convertido', 'el mensaje de «is not distinct from» dice «pasa a =»'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id::text = f.target_id', 'convierte el TEXTO, no la llave', 'el mensaje de «=» sigue diciendo «convierte el TEXTO»'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and f.target_id = \'evt:\' || e.id', null, 'control: la forma texto-primero buena (\'evt:\' || e.id comparado con la columna de texto de la otra tabla) no cae'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and \'evt:\' || e.id = $9', null, 'control: \'evt:\' || e.id contra un parámetro'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and e.id::text = coalesce(nullif($9, \'\'), \'x\')', null, 'control: coalesce(nullif($9, \'\'), \'x\') no lleva columna (solo un parámetro y literales)'],
  // Controles de esas formas: lo que NO es la clase. La forma buena (convertir el texto, con coalesce dentro), la llave contra un parámetro o contra un literal
  // (coalesce / nullif de solo parámetros y literales), y quien RECORRE la llave y busca por la columna de texto (paréntesis, coalesce, concatenado).
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(coalesce(f.target_id, \'\'))', null, 'control: e.id = entero_o_nulo(coalesce(f.target_id, \'\')) (la forma buena con coalesce)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and e.id::varchar(36) = $9', null, 'control: e.id::varchar(36) = $9 (un parámetro)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and e.id::text = coalesce($9, \'\')', null, 'control: e.id::text = coalesce($9, \'\') (coalesce de un parámetro y un literal)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and e.id::text is not distinct from $9', null, 'control: e.id::text is not distinct from $9 (un parámetro)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and e.id::text like \'a%\'', null, 'control: e.id::text like \'a%\' (un literal)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and f.target_id = (e.id)::text', null, 'control: f.target_id = (e.id)::text (se recorre la llave y se busca por el texto)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and f.target_id = coalesce(e.id::text, \'\')', null, 'control: f.target_id = coalesce(e.id::text, \'\') (se recorre la llave)'],
  ['apps/web/lib/rsvp.ts', 'join events e on e.id = entero_o_nulo(f.target_id)', 'join events e on e.id = entero_o_nulo(f.target_id) and f.target_id like e.id::text || \'%\'', null, 'control: f.target_id like e.id::text || \'%\' (se recorre la llave)'],
  // Controles: lo que NO es esta clase no se toca. Un comentario que cuenta el defecto, la forma de quien RECORRE la llave y busca por la columna de
  // texto indexada, un parámetro, una lista (otro guardián), un literal y la fila del disparador (`new.`) a la izquierda.
  [M255, 's.target_id = new.user_id::text', 'new.user_id::text = s.target_id', null, 'control: new.user_id::text = s.target_id (la fila del disparador, no una tabla)'],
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
// Las funciones de la base cuyo cuerpo va entre comillas simples (en vez de $…$): su cuerpo se mira, y no se queda con el de la función de al lado.
const NUEVA = 'packages/db/migrations/9998_alreves_llave_texto.sql';
const BUENA = "create or replace function alreves_llave_buena(k text) returns boolean language sql stable as $$ select exists (select 1 from users u where u.id = uuid_o_nulo(k)) $$;\n";
const nuevas = [
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u where u.id::text = k)';\n" + BUENA, 'en función alreves_llave_q(', 'función con el cuerpo entre comillas simples: se mira (y la siguiente, con $$, no se la come)'],
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u join audit_entries a on a.kind = ''x'' and u.id::varchar(36) = a.actor_id)';\n" + BUENA, 'en función alreves_llave_q(', 'comillas simples con comillas dobladas dentro y ::varchar(36)'],
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u where u.id = uuid_o_nulo(k))';\n" + BUENA, null, 'control: función con el cuerpo entre comillas simples y la llave bien (uuid_o_nulo)'],
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u where u.id::text = k)';\ncreate or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u where u.id = uuid_o_nulo(k))';\n", null, 'control: la misma función entre comillas reemplazada después por una buena (la viva es la última)'],
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as $$ select exists (select 1 from users u where u.id::text = k) $$;\ncreate or replace function alreves_llave_q(k text) returns boolean language sql stable begin atomic select true; end;\n", null, 'control: la función mala la reemplaza otra con «begin atomic» (ilegible para el guardián): la vieja no queda viva'],
  ["create or replace function alreves_llave_q(k text) returns boolean language sql stable as 'select exists (select 1 from users u where u.id::text = k)';\ndrop function if exists alreves_llave_q(text);\n", null, 'control: la función entre comillas se borra después: no corre'],
];
for (const [sql, msg, que] of nuevas) {
  const ruta = path.join(R, NUEVA);
  fs.writeFileSync(ruta, sql);
  let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(MSG) && x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
