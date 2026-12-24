// Prueba al revés de 9u-2 · la nota interna no sale del equipo. Cada caso deshace un arreglo a propósito y tiene que cazarlo:
//   - el guardián notaInternaFueraDelArchivo (con SU mensaje): la exportación sin notaSale, sin las banderas por fila o sin la tabla del catálogo; una nota sin
//     clasificar que sale; una regla ES_NOTA más corta; una interna marcada «sale»; una condición que no es de la lista; la nota del sello o el motivo
//     del reclamo otra vez en los datos de la página; la nota de la revisión de fotos otra vez en Moderación; la prueba sin su recorrido de la base.
//   - el guardián guardianNombreUnico: un guardián con el nombre de otro (el segundo reemplaza al primero sin avisar).
//   - 2 dic · el guardián archivoPorColumna (con SU mensaje): limpiar sin la lista, columnaSale que deja pasar lo que no está, un «select *» sin su
//     tabla; una columna sin clasificar (por el mapa o por una migración nueva), una que no existe, una tabla que sale sin su lista; una nota interna,
//     una de NUNCA_SE_EXPORTA o una de «internas» clasificada como otra cosa; la de la persona como «otra»; la prueba sin su comparación con la base.
//     Y nota9u2 (la base): una columna de la base sin clasificar (en el mapa o agregada a la base) y una clasificada que la base no tiene.
//     2 dic (revisión de 53f0702): una migración con «--» dentro de un texto, un apóstrofo dentro de $m$…$m$ o un E'it\'s' antes de la columna nueva;
//     una con un texto sin cerrar (falla cerrada); «x.*» al final de la lista; y lo que no es «todas las columnas» (a * b, count( * )) no falla.
//   - el guardián baseExplicitaEnWorktree: cerrarVentanas, ioBase (subir.mjs), servir.sh, base.sh y q.sh con su propio «tlprueba-db-1».
//   - la prueba nota9u2 contra la base (NOTA9U2_SOLO_BASE=1: no necesita el servidor): una nota de una tabla exportada sin clasificar, y una
//     clasificada que no existe en la base; 0211: la base sin el check de Soporte (support_messages_equipo_sin_persona) o con él sin validar.
// Se restaura cada archivo; al final, los guardianes y nota9u2 (solo la base) vuelven a pasar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
// 3 dic · «Falló con otra cosa»: la primera línea ✗ de la prueba. Se corta a 200 caracteres SALVO una excepción («✗ excepción: …»): su motivo es lo único que dice por qué (el 3 dic «no queda un teléfono…» salió como «no qu…» y escondió la causa).
const motivoDeOtraCosa = (txt) => { const l = (String(txt).match(/✗ .*/) || [String(txt).slice(-200)])[0]; return /^✗ excepción/.test(l) ? l : l.slice(0, 200); };
const R = ENT.RAIZ, G = 'notaInternaFueraDelArchivo', GA = 'archivoPorColumna';
const X = 'apps/web/lib/datos/exportar.ts', MP = 'apps/web/lib/datos/mapa.ts', MJ = 'packages/db/mapa-de-datos.json', E = 'pruebas/e2e/nota9u2.cjs';
const casos = [
  [X, 'if (s === false) continue;', 'if (s === false && false) continue;', 'limpiar: cada columna pasa por notaSale'],
  [X, 'if (typeof s === "string" && f[`__sale__${k}`] !== true) { o[k] = null; continue; }', '', 'limpiar: cada columna pasa por notaSale'],
  [X, 'sql: `select *${banderasDeNotas(f.tabla)} from ${ident(f.tabla)}', 'sql: `select * from ${ident(f.tabla)}', 'el archivo de la persona: cada tabla con sus notas clasificadas'],
  [X, 'from items i where i.business_id = $1 order by i.id`, "items", ["hidden_by"]),', 'from items i where i.business_id = $1 order by i.id`),', 'el archivo del negocio: un «select *» sin sus notas clasificadas'],
  // 22 nov · Quién del equipo ocultó un plato (hidden_by) otra vez en el catálogo del archivo del negocio.
  [X, 'order by i.id`, "items", ["hidden_by"]),', 'order by i.id`, "items"),', 'el catálogo del archivo del negocio no lleva quién del equipo'],
  // 22 nov · (2) El motivo de To’Latino sobre la página viaja aunque el Panel no lo pinte.
  ['apps/web/lib/panel.ts', "case when b.status in ('hidden', 'suspended', 'closed') then b.status_reason end as status_reason,", 'b.status_reason,', 'el motivo de To’Latino (status_reason, temp_closed_reason) viaja solo mientras'],
  ['apps/web/lib/panel.ts', 'case when b.temp_closed_until > now() then b.temp_closed_reason end as temp_reason', 'b.temp_closed_reason as temp_reason', 'el motivo de To’Latino (status_reason, temp_closed_reason) viaja solo mientras'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'if (!(ruta.sec === "hoy" || (ruta.sec === "pag" && !ruta.sub))) d.adm = { ...d.adm, reason: null, tempReason: null };', '', 'el Panel manda el motivo de To’Latino solo a la pantalla que lo pinta'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'if (!(ruta.sec === "pag" && ruta.sub === "fotos")) d.adm = { ...d.adm, fotos: [] };', '', 'el Panel manda el motivo de To’Latino solo a la pantalla que lo pinta'],
  // 22 nov · (3) Cada dato viaja a otra sección además de la que lo pinta (o la prueba deja de mirarlo).
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'if (!(ruta.sec === "mod" && ruta.sub === "servicios")) d.pausas = { ...d.pausas, cot: null };', '', 'la pausa de Cotizaciones, la de Staff'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'if (!(ruta.sec === "pag" && ruta.sub === "equipo")) d.pausas = { ...d.pausas, staff: null };', '', 'la pausa de Cotizaciones, la de Staff'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'd.equipo = d.equipo.map((m) => ({ ...m, hidden: null }));', 'd.equipo = d.equipo;', 'la pausa de Cotizaciones, la de Staff'],
  ['apps/web/app/panel/[id]/[[...r]]/page.tsx', 'if (!(ruta.sec === "pag" && ruta.sub === "ver")) d.ver = { ...d.ver, selloNote: null };', '', 'la pausa de Cotizaciones, la de Staff'],
  [E, "3c · pausas.cot, pausas.staff, equipo[].hidden y ver.selloNote", "3c · otras cosas", 'nota9u2 mira que pausas.cot'],
  [E, "«internas» · ${k} no sale", "internas · ${k} no sale", 'las «internas» no salgan del archivo'],
  // 22 nov · (4) La prueba vuelve a escribir todas las notas directo en la base, o deja de mirar el catálogo y las pantallas que no pintan.
  [E, "'por la hoja del equipo (interna)", "'directo en la base (interna)", 'nota9u2: una nota por familia'],
  [E, "cat.every((x) => !('hidden_by' in x))", 'cat.every(() => true)', 'nota9u2 mira el catálogo sin hidden_by'],
  // 22 nov · (2) «internas»: tickets.door_name y media.rev_llave salen otra vez (limpiar no las quita, el mapa pierde una, o mapa.ts no lee la lista).
  [X, '    if (tabla && columnaInterna(tabla, k)) continue;', '    if (false) continue;', 'limpiar: una columna de «internas» no sale'],
  [MJ, '"tickets.door_name": {', '"tickets.door_nombre": {', 'no trae tickets.door_name'],
  [MJ, '"media.rev_llave": {', '"media.rev_llave_x": {', 'no trae media.rev_llave'],
  [MP, 'export const columnaInterna = (tabla: string, col: string): boolean => `${tabla}.${col}` in INTERNAS;', 'export const columnaInterna = (tabla: string, col: string): boolean => false;', 'columnaInterna la consulta'],
  [X, 'r.rows.map((x) => limpiar(x, q.fuera, q.tabla))', 'r.rows.map((x) => limpiar(x, q.fuera))', 'el ZIP y la vista previa limpian con la tabla'],
  [MP, '  if (!n) return false;', '  if (!n) return true;', 'notaSale: una nota sin clasificar'],
  [MP, 'export const ES_NOTA = /(^|_)(reason|note|notes|motivo|nota|notas)$/;', 'export const ES_NOTA = /(^|_)(reason|note|notes|nota|notas)$/;', 'ES_NOTA deja fuera «motivo»'],
  [MP, 'export const CONDICION_NOTA = /^[a-z_]+ (= \'[a-z_]+\'|in \\(\'[a-z_]+\'(, \'[a-z_]+\')*\\))$/;', 'export const CONDICION_NOTA = /^[a-z_]+ = .+$/;', 'CONDICION_NOTA: solo'],
  [MJ, '"support_messages.hidden_reason": {"sale": false', '"support_messages.hidden_reason": {"sale": true', 'support_messages.hidden_reason es interna'],
  [MJ, '"recommendations.decision_reason": {"sale": false', '"recommendations.decision_reason": {"sale": true', 'recommendations.decision_reason es interna'],
  [MJ, '"claims.reason": {"sale": "status = \'rejected\'"', '"claims.reason": {"sale": true', 'claims.reason sale solo si el reclamo fue rechazado'],
  [MJ, '"media.removed_note": {"sale": "removed_reason = \'admin\'"', '"media.removed_note": {"sale": "removed_reason = \'admin\' or true"', 'notas: media.removed_note sale ='],
  ['apps/web/lib/panel.ts', '(select case when v.status in (\'info\', \'no\') then v.note end from verification_requests v', '(select v.note from verification_requests v', 'la nota del sello viaja solo cuando el Panel la pinta'],
  ['apps/web/lib/reclamos.ts', 'case when status = \'rejected\' then reason end as reason', 'reason', 'el motivo del reclamo viaja solo si fue rechazado'],
  ['apps/web/lib/apelaciones.ts', "select 'media', m.id::text, null::text, m.rev_at,", "select 'media', m.id::text, m.rev_nota, m.rev_at,", 'Moderación no recibe la nota interna de la revisión de fotos'],
  ['apps/web/lib/apelaciones.ts', 'decision_reason as decision, decided_at as decidida\n         from appeals', 'decision_reason as decision, decided_at as decidida, hidden_reason as motivo\n         from appeals', 'Moderación no recibe la nota interna de la revisión de fotos'],
  [E, "sinClasificar.length === 0, `ninguna nota sin clasificar", "true, `ninguna nota", 'la prueba recorre information_schema.columns'],
  // guardianNombreUnico: un guardián con el nombre de otro lo reemplaza en silencio (lo que pasó aquí con el de Soporte, 7b).
  ['guardianes/run.mjs', '  notaInternaFueraDelArchivo() {', '  notaInternaNoSale() {', 'el guardián «notaInternaNoSale» ya existe', 'guardianNombreUnico'],
  // 2 dic (LAUNCH 9u, «Notas con otro nombre») · archivoPorColumna: la puerta del archivo vuelve a ser el nombre, o la lista se desarma.
  [X, '    if (tabla && !columnaSale(tabla, k)) continue;\n', '', 'limpiar: una columna de una tabla sale SOLO si columnaSale', GA],
  [MP, '=> ARCHIVO.get(tabla)?.has(col) === true;', '=> ARCHIVO.get(tabla)?.has(col) !== false;', 'columnaSale es solo «está en sale»', GA],
  [X, 'sql: `select kind as tipo, reason as motivo,', 'sql: `select *, kind as tipo, reason as motivo,', 'una consulta del archivo trae todas las columnas sin su tabla', GA],
  // 2 dic (revisión de 2ff71eb) · «Todas las columnas» en medio de la lista, y el código que se niega a armarla sin su tabla.
  [X, 'sql: `select kind as tipo, reason as motivo,', 'sql: `select kind as tipo, sanctions.*, reason as motivo,', 'una consulta del archivo trae todas las columnas sin su tabla', GA],
  [X, 'o.cancelled_at as cancelado, case when ${DE_DOCTORES}', 'o.cancelled_at as cancelado, o.*, case when ${DE_DOCTORES}', 'una consulta del archivo trae todas las columnas sin su tabla', GA],
  [X, '  conSuTabla(q);\n  const cur', '  const cur', 'conSuTabla: el archivo y la vista previa', GA],
  [X, 'if (!q.tabla && TODAS_LAS_COLUMNAS.test(q.sql)) throw', 'if (false) throw', 'conSuTabla: el archivo y la vista previa', GA],
  // 2 dic · La huella de la tarjeta vuelve a salir (NUNCA_SE_EXPORTA sin «fingerprint», o la lista la pone en «sale»).
  [MP, '|search_doc|geom|fingerprint)$', '|search_doc|geom)$', 'card_fingerprint dice «nunca» y NUNCA_SE_EXPORTA no la toma', GA],
  [MJ, '"no": {"card_fingerprint": "nunca", "stripe_pm_id": "nunca", ', '"no": {"stripe_pm_id": "nunca", ', 'archivo: payment_methods.card_fingerprint no está clasificada', GA],
  // 2 dic · Una prueba desde un worktree sin PRUEBAS_DB_CONT vuelve a tocar tlprueba-db-1 (la base de otro).
  ['pruebas/lib/base-explicita.cjs', 'if (enWorktree && !env.ALREVES_SOLO_TEXTOS) {', 'if (false) {', 'en un worktree sin PRUEBAS_DB_CONT la prueba se niega', 'baseExplicitaEnWorktree'],
  ['pruebas/lib/entorno.cjs', "  get DB() { const B = require('./base-explicita.cjs'); return B.contenedorDeLaBase(process.env, B.esWorktree(RAIZ)); },", "  DB: process.env.PRUEBAS_DB_CONT || 'tlprueba-db-1',", 'ENT.DB sale de base-explicita.cjs', 'baseExplicitaEnWorktree'],
  ['pruebas/correr.mjs', 'const DB = (() => { try { return BASE_EXPLICITA.contenedorParaTocar(process.env, BASE_EXPLICITA.esWorktree(RAIZ)); } catch { return null; } })();', 'const DB = process.env.PRUEBAS_DB_CONT || "tlprueba-db-1";', 'el corredor (cerrarVentanas) toma la base con contenedorParaTocar', 'baseExplicitaEnWorktree'],
  [MJ, '"recommendations": {"sale": ["id", "by_user_id", "city_id", "business_name", ', '"recommendations": {"sale": ["id", "by_user_id", "city_id", ', 'archivo: recommendations.business_name no está clasificada', GA],
  [MJ, '"recommendations": {"sale": ["id", ', '"recommendations": {"sale": ["detalle_equipo", "id", ', 'archivo: recommendations.detalle_equipo no existe en las migraciones', GA],
  [MJ, '"no": {"decided_by": "otra", "decision_reason": "nota"}},\n    "claims"', '"no": {"decided_by": "otra", "decision_reason": "otra"}},\n    "claims"', 'archivo: recommendations.decision_reason es una nota interna', GA],
  [MJ, '"revoked_staff": "otra", "revoked_reason": "nota"}}', '"revoked_staff": "otra"}}', 'archivo: passkeys.revoked_reason no está clasificada', GA],
  [MJ, '"public_key": "nunca"', '"public_key": "otra"', 'archivo: passkeys.public_key es de lo que nunca sale', GA],
  [MJ, '"door_name": "interna"', '"door_name": "otra"', 'archivo: tickets.door_name está en «internas»', GA],
  [MJ, '"comp_name"], "no": {', '"comp_name", "comp_by"], "no": {', 'archivo: tickets.comp_by está en «sale» y en «no»', GA],
  [MJ, '    "user_badges": {"sale": ["id", "user_id", "badge_key", "month", "granted_at"], "no": {"by_staff": "otra", "reason": "nota"}},\n', '', 'archivo: falta user_badges', GA],
  [MJ, '"user_badges": {"sale": ["id", "user_id", "badge_key", "month", "granted_at"], "no": {"by_staff": "otra"', '"user_badges": {"sale": ["id", "badge_key", "month", "granted_at"], "no": {"user_id": "otra", "by_staff": "otra"', 'archivo: user_badges.user_id dice «otra»', GA],
  [E, 'ok(sinArchivo.length === 0,', 'ok(true || sinArchivo.length === 0,', 'nota9u2: cada columna de information_schema', GA],
  [E, "columna nueva sin clasificar no sale", "columna nueva no sale", 'nota9u2: cada columna de information_schema', GA],
  // 2 dic (revisión de 53f0702) · «Todas las columnas» al final de la lista (x.* delante de from), y la regla aflojada a «select» o coma.
  [X, 'lifted_at as levantada from sanctions', 'lifted_at as levantada, sanctions.* from sanctions', 'una consulta del archivo trae todas las columnas sin su tabla', GA],
  // 2 dic (revisión de ce797cf) · «x.*» seguido de una interpolación (sus banderas) antes de from: lo interpolado no tapa el «from».
  [X, 'lifted_at as levantada from sanctions', 'lifted_at as levantada, sanctions.*${banderasDeNotas("sanctions")} from sanctions', 'una consulta del archivo trae todas las columnas sin su tabla', GA],
  [X, 'export const TODAS_LAS_COLUMNAS = /(?:\\bselect|\\bdistinct|,)', 'export const TODAS_LAS_COLUMNAS = /(?:\\bselect|,)', 'conSuTabla: el archivo y la vista previa', GA],
  // Lo que toca la base fuera de una prueba: cerrarVentanas, subir.mjs (ioBase), servir.sh, base.sh y q.sh, con la excepción de solo textos o su
  // propio «tlprueba-db-1» por defecto.
  ['pruebas/lib/base-explicita.cjs', "contenedorDeLaBase({ ...env, ALREVES_SOLO_TEXTOS: '' }, enWorktree);", 'contenedorDeLaBase(env, enWorktree);', 'contenedorParaTocar: en un worktree sin PRUEBAS_DB_CONT se niega también con ALREVES_SOLO_TEXTOS', 'baseExplicitaEnWorktree'],
  ['pruebas/correr.mjs', 'try { return BASE_EXPLICITA.contenedorParaTocar(process.env,', 'try { return BASE_EXPLICITA.contenedorDeLaBase(process.env,', 'el corredor (cerrarVentanas) toma la base con contenedorParaTocar', 'baseExplicitaEnWorktree'],
  ['scripts/ci/subir.mjs', 'dbCont = B.contenedorParaTocar(env, B.esWorktree(raiz)), mediosCont', 'dbCont = env.PRUEBAS_DB_CONT || "tlprueba-db-1", mediosCont', 'ioBase toma la base con contenedorParaTocar', 'baseExplicitaEnWorktree'],
  ['scripts/ci/subir.mjs', 'dbCont = B.contenedorParaTocar(env, B.esWorktree(raiz)), mediosCont', 'dbCont = B.contenedorParaTocar(env, B.esWorktree(raiz)) && env.PRUEBAS_DB_CONT || "tlprueba-db-1", mediosCont', 'arma su propia base por defecto', 'baseExplicitaEnWorktree'],
  ['pruebas/servir/servir.sh', 'DB_CONT="$(node "$RAIZ/pruebas/lib/base-explicita.cjs")" || exit 2;', 'DB_CONT="${PRUEBAS_DB_CONT:-tlprueba-db-1}";', 'arma su propia base por defecto (${PRUEBAS_DB_CONT:-tlprueba-db-1})', 'baseExplicitaEnWorktree'],
  ['pruebas/servir/base.sh', 'DB_CONT="$(node "$RAIZ/pruebas/lib/base-explicita.cjs")" || exit 2;', 'DB_CONT="${PRUEBAS_DB_CONT:-tlprueba-db-1}";', 'arma su propia base por defecto (${PRUEBAS_DB_CONT:-tlprueba-db-1})', 'baseExplicitaEnWorktree'],
  ['pruebas/q.sh', 'DB_CONT="$(node "$(dirname "$0")/lib/base-explicita.cjs")" || exit 2\nexec docker exec -i "$DB_CONT"', 'exec docker exec -i "${PRUEBAS_DB_CONT:-tlprueba-db-1}"', 'arma su propia base por defecto (${PRUEBAS_DB_CONT:-tlprueba-db-1})', 'baseExplicitaEnWorktree'],
];
// 2 dic (revisión de 53f0702) · Lo que NO es «todas las columnas» no hace fallar al guardián (un producto, un count( * )).
const noCazan = [
  [X, 'sql: `select kind as tipo, reason as motivo,', 'sql: `select kind as tipo, 2 * 3 as n, count( * ) over () as total, reason as motivo,', 'un producto y un count( * ) no son «todas las columnas»', GA],
];
// 2 dic · Una migración nueva agrega una columna (con un nombre que no parece nota) a una tabla que sale en el archivo, sin clasificarla.
const migraciones = [
  ['9999_alreves9u2_columna.sql', 'alter table recommendations add column if not exists detalle text;\n', 'archivo: recommendations.detalle no está clasificada'],
  // 2 dic (revisión de 2ff71eb) · Las formas que el lector no veía: sin «column», con «public.» o comillas, con un comentario delante, dentro de un
  // «do $$ … $$»; quitar una columna que sale, renombrarla; y un «execute» que cambia columnas de una tabla que sale.
  ['9999_alreves9u2_sin_column.sql', 'alter table public.recommendations add detalle text;\n', 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_comillas.sql', 'alter table "recommendations" add column "detalle" text;\n', 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_comentario.sql', '/* una nota del equipo */ alter table recommendations add column detalle text;\n', 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_do.sql', 'do $$ begin\n  alter table recommendations add column detalle text;\nend $$;\n', 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_drop.sql', 'alter table recommendations drop column business_name;\n', 'archivo: recommendations.business_name no existe en las migraciones'],
  ['9999_alreves9u2_rename.sql', 'alter table recommendations rename column business_name to nombre_negocio;\n', 'archivo: recommendations.nombre_negocio no está clasificada'],
  ['9999_alreves9u2_execute.sql', "do $$ begin\n  execute 'alter table recommendations add column detalle text';\nend $$;\n", 'un «execute» cambia columnas de recommendations'],
  // Una tabla nueva con personas en formas raras: en una línea con «references public.users», la llave aparte, o sin llave (owner_user_id uuid).
  ['9999_alreves9u2_tabla_linea.sql', 'create table if not exists alreves_archivo (id bigint primary key, quien uuid references public.users (id));\n', 'alreves_archivo.quien apunta a una persona y no está en el mapa de datos', 'mapaDeDatos'],
  ['9999_alreves9u2_tabla_fk.sql', 'create table if not exists alreves_archivo (\n  id bigint primary key,\n  dueno uuid,\n  foreign key (dueno) references users (id)\n);\n', 'alreves_archivo.dueno apunta a una persona y no está en el mapa de datos', 'mapaDeDatos'],
  ['9999_alreves9u2_tabla_sin_llave.sql', 'create table if not exists alreves_archivo (id bigint primary key, owner_user_id uuid not null);\n', 'alreves_archivo.owner_user_id apunta a una persona y no está en el mapa de datos', 'mapaDeDatos'],
  // Una tabla nueva con personas: primero entra al mapa (qué se exporta, qué se borra), y entonces a «archivo» (mapaDeDatos la pide).
  // 2 dic (revisión de 53f0702) · Un texto que el lector cortaba mal y escondía lo que sigue: «--» dentro de comillas, un apóstrofo dentro de
  // $m$…$m$, un E'…' con \' dentro. Y uno sin cerrar: falla cerrada (no se adivina qué quedó dentro).
  ['9999_alreves9u2_guiones.sql', "comment on table recommendations is 'a -- b';\nalter table recommendations add column detalle text;\n", 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_dolar.sql', "comment on table recommendations is $m$ it's $m$;\nalter table recommendations add column detalle text;\n", 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_escape.sql', "comment on table recommendations is E'it\\'s';\nalter table recommendations add column detalle text;\n", 'archivo: recommendations.detalle no está clasificada'],
  ['9999_alreves9u2_sin_cerrar.sql', "comment on table recommendations is 'sin cerrar;\nalter table recommendations add column detalle text;\n", 'archivo: la migración termina con un texto sin cerrar'],
  ['9999_alreves9u2_dolar_sin_cerrar.sql', "comment on table recommendations is $m$ sin cerrar;\n", 'mapa: la migración termina con un texto $m$ sin cerrar', 'mapaDeDatos'],
  ['9999_alreves9u2_tabla.sql', 'create table if not exists alreves_archivo (\n  id bigint primary key,\n  user_id uuid references users (id)\n);\n', 'alreves_archivo.user_id apunta a una persona y no está en el mapa de datos', 'mapaDeDatos'],
];
// Los que caza la prueba contra la base (sin el servidor).
const casosBase = [
  // 22 nov · (2) Una columna de «internas» que ya no existe en la base (renombrada) o una tabla que no sale en el archivo.
  [MJ, '"media.rev_llave": {', '"media.rev_llavero": {', 'cada columna de «internas» existe en la base'],
  [MJ, '    "user_badges.reason": {"sale": false, "ve": "el porqué del equipo al subir un rango; nadie lo pinta"}', '    "user_badges.reasons": {"sale": false, "ve": "el porqué del equipo al subir un rango; nadie lo pinta"}', 'ninguna nota sin clasificar en «notas» del mapa de datos: user_badges.reason'],
  [MJ, '    "user_badges.reason": {"sale": false, "ve": "el porqué del equipo al subir un rango; nadie lo pinta"}', '    "user_badges.reason": {"sale": false, "ve": "el porqué del equipo al subir un rango; nadie lo pinta"},\n    "user_badges.motivo": {"sale": false, "ve": "una columna que la base no tiene"}', 'toda nota clasificada existe en la base: user_badges.motivo'],
  // 2 dic · «archivo» contra la base: una columna de la base sin clasificar, y una clasificada que la base no tiene.
  [MJ, '"user_badges": {"sale": ["id", "user_id", "badge_key", "month", "granted_at"]', '"user_badges": {"sale": ["id", "user_id", "badge_key", "granted_at"]', '«archivo»: toda columna de las tablas que salen está clasificada'],
  [MJ, '"user_badges": {"sale": ["id", "user_id", "badge_key", "month", "granted_at"]', '"user_badges": {"sale": ["id", "user_id", "badge_key", "month", "granted_at", "mes"]', '«archivo»: toda columna clasificada existe en la base'],
];
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
// 2 dic · Esta suite rompe la base a propósito: antes de nada, la base tiene que ser la de quien la corre (en un worktree sin PRUEBAS_DB_CONT, ENT.DB
// se niega y la suite para aquí, sin haber tocado nada). Guardián baseExplicitaEnWorktree.
if (!soloTextos) console.log(`base: ${ENT.DB}`);
let bien = 0, total = 0;
const guardian = (g = G) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${g}]`)); }
};
const base = () => { const r = spawnSync('node', [E], { cwd: R, encoding: 'utf8', env: { ...process.env, NOTA9U2_SOLO_BASE: '1' } }); return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` }; };
const cambiar = (f, a, b, fn) => {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) return null;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { return fn(); } finally { fs.writeFileSync(ruta, orig); }
};
for (const [f, a, b, msg, g = G] of casos) {
  total++;
  const L = cambiar(f, a, b, () => guardian(g));
  if (L === null) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  const l = soloTextos ? L[0] : L.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (${path.basename(f)}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : L.length ? ' → otro mensaje: ' + L[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
}
for (const [f, a, b, que, g] of noCazan) {
  total++;
  const L = cambiar(f, a, b, () => guardian(g));
  if (L === null) { console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  console.log(`  ${L.length ? '✗' : '✓'} ${g} no se pasa (${path.basename(f)}: ${que})${L.length ? ' → falló: ' + L[0].trim().slice(0, 160) : ''}`);
  if (!L.length) bien++;
}
for (const [nombre, sqlTxt, msg, g = GA] of migraciones) {
  total++;
  const ruta = path.join(R, 'packages/db/migrations', nombre);
  let L;
  try { fs.writeFileSync(ruta, sqlTxt); L = guardian(g); } finally { fs.rmSync(ruta, { force: true }); }
  const l = soloTextos ? L[0] : L.find((x) => x.includes(msg));
  console.log(`  ${l ? '✓' : '✗'} ${g} al revés (migración ${nombre}: «${msg}»)${l ? ' → ' + l.trim().slice(0, 200) : L.length ? ' → otro mensaje: ' + L[0].trim().slice(0, 160) : ' → el guardián no falló'}`);
  if (l) bien++;
}
for (const [f, a, b, msg] of casosBase) {
  total++;
  const r = cambiar(f, a, b, base);
  if (r === null) { console.log(`  ✗ nota9u2: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  const cazo = r.st !== 0 && (soloTextos || r.txt.includes(`ASSERT ${msg}`));
  console.log(`  ${cazo ? '✓' : '✗'} nota9u2 al revés (${path.basename(f)}: «${msg}»)${cazo ? '' : r.st === 0 ? ' → nota9u2 no falló' : ' → falló con otra cosa: ' + motivoDeOtraCosa(r.txt)}`);
  if (cazo) bien++;
}
// 0211 · La base sin el check de Soporte (un mensaje del equipo con la cuenta de la persona), o con él sin validar: nota9u2 (la base) lo caza. Se
// cambia la base y se deja como estaba (not valid + validate, como la 0211).
// 29 nov · En el modo de solo textos (pruebas/alreves/textos.cjs) la base no se toca: antes cada pasada de textos quitaba y volvía a poner el check.
const CK = 'support_messages_equipo_sin_persona', psql = (q) => (soloTextos ? '' : execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }));
const restaurar = () => psql(VOLVER);
// 29 nov · Antes de romper la base, la marca de pruebas/lib/base-rota.cjs con lo que la devuelve (un corte a mitad —el tope de subir.mjs, un kill—
// no corre el «finally»); al empezar, lo que dejó roto una corrida anterior se devuelve. Guardián alrevesDevuelveLaBase.
const BR = require('../lib/base-rota.cjs'), SUITE = 'alreves9u2', VOLVER = `alter table user_badges drop column if exists alreves_detalle; alter table support_messages drop constraint if exists ${CK}; alter table support_messages add constraint ${CK} check (sender = 'user' or user_id is null) not valid; alter table support_messages validate constraint ${CK};`;
if (!soloTextos) { BR.devolver(); restaurar(); }
const casosDeLaBase = [
  // 2 dic · La base gana una columna (con un nombre cualquiera) en una tabla que sale, sin clasificarla: nota9u2 (la base) lo caza. VOLVER la quita.
  [`alter table user_badges add column if not exists alreves_detalle text;`, '«archivo»: toda columna de las tablas que salen está clasificada', 'una columna nueva sin clasificar'],
  [`alter table support_messages drop constraint ${CK};`, 'Soporte: la base rechaza una respuesta del equipo con la cuenta de la persona', 'la base sin el check'],
  [`alter table support_messages drop constraint ${CK}; alter table support_messages add constraint ${CK} check (sender = 'user' or user_id is null) not valid;`, '… y el check está validado sobre lo que ya había', 'el check sin validar'],
];
for (const [romper, msg, que] of casosDeLaBase) {
  total++;
  let r;
  try { if (!soloTextos) BR.marcar(SUITE, { sql: VOLVER }); psql(romper); r = base(); } finally { restaurar(); BR.quitar(SUITE); }
  const cazo = r.st !== 0 && (soloTextos || r.txt.includes(`ASSERT ${msg}`));
  console.log(`  ${cazo ? '✓' : '✗'} nota9u2 al revés (la base: ${que} → «${msg}»)${cazo ? '' : r.st === 0 ? ' → nota9u2 no falló' : ' → falló con otra cosa: ' + motivoDeOtraCosa(r.txt)}`);
  if (cazo) bien++;
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R)) limpio = false;
const fin = base();
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · nota9u2 (la base) limpia después: ${fin.st === 0 ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio && fin.st === 0 ? 0 : 1);
