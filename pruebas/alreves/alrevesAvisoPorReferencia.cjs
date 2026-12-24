// Prueba al revés de avisoPorReferenciaConIndice (29 nov, 0257; LAUNCH 9b «Llaves de texto, lo que quedó fuera del punto (2)» (b)): toda lectura de
// notifications por su referencia (ref_kind, ref_id) tiene su índice (el barrido de los cambios de fecha y cada «¿ya se mandó el aviso de esto?»
// recorrían la tabla entera: 92–107 ms con 2 M de avisos). Cada caso rompe el código real a propósito y el guardián tiene que fallar con SU mensaje
// (o, en los de control, NO fallar); después se restaura y los guardianes quedan limpios. No toca la base: solo escribe archivos y los devuelve.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'avisoPorReferenciaConIndice';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
const M = 'packages/db/migrations/0257_avisos_por_referencia.sql', IDX = 'create index if not exists notifications_ref_idx on notifications (ref_kind, ref_id) where ref_kind is not null;';
const SIN_IDX = 'no tiene un índice btree por (ref_kind, ref_id)', SOLO = 'lee notifications por', CAMP = 'sin «read_at is not null»';
const NUEVA = 'packages/db/migrations/9998_alreves_avisos_ref.sql';
const VOTOS = "from notifications where user_id = $1 and tpl = 'com_votes_10' and ref_kind = 'com_votos' and ref_id = $2";
// [archivo, texto bueno que se cambia, el defecto, mensaje que debe salir (null = el guardián NO debe fallar), qué es]
const casos = [
  // El índice: falta, va al revés, con otra condición o con otro método.
  [M, IDX, '', SIN_IDX, 'sin el índice de la 0257'],
  [M, IDX, IDX.replace('(ref_kind, ref_id)', '(ref_id, ref_kind)'), SIN_IDX, 'el índice al revés (ref_id, ref_kind)'],
  [M, IDX, IDX.replace('where ref_kind is not null', 'where read_at is null'), SIN_IDX, 'un parcial que la lectura no cumple (where read_at is null)'],
  [M, IDX, IDX.replace('on notifications (ref_kind, ref_id)', 'on notifications using hash (ref_id)'), SIN_IDX, 'otro método (hash) y sin el tipo'],
  // Las lecturas: por un solo lado de la referencia, o la de las campañas sin «read_at is not null».
  ['apps/web/lib/evt-cambios.ts', "not exists (select 1 from notifications n where n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text)", "not exists (select 1 from notifications n where n.ref_id = x.id::text)", SOLO, 'el barrido de los cambios de fecha solo por ref_id'],
  ['apps/web/lib/pases/certificado.ts', "from notifications where ref_kind = 'pase_cert' and ref_id = $1 limit 1", "from notifications where ref_kind = 'pase_cert' and ref_id like $1 limit 1", SOLO, 'el certificado de un pase por tipo y «like»'],
  ['apps/web/lib/sistema/salud.ts', "from notifications where ref_kind = 'llave_vence' and ref_id = $1", "from notifications where ref_kind = 'llave_vence' and position($1 in ref_id) > 0", SOLO, 'la llave que vence: ref_id dentro de una función'],
  ['apps/web/lib/crecimiento/campanas.ts', "nt.ref_kind = 'campaign' and nt.ref_id = k.id::text and nt.read_at is not null", "nt.ref_kind = 'campaign' and nt.ref_id = k.id::text", CAMP, 'las campañas sin «read_at is not null» (su índice es el de las abiertas)'],
  // 29 nov (LAUNCH «0257, lo que dejó la revisión de Fable» (1)): la excepción «acotada por la persona» vale solo si el «user_id =» es la columna de
  // notifications (con su alias; sin alias, en una consulta de una sola tabla), y «ref_kind in (…)» / «ref_id in (…)» también son la referencia.
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where tpl = 'com_votes_10' and ref_kind = 'com_votos' and exists (select 1 from com_posts where user_id = $1)", SOLO, 'sin alias: el «user_id =» de OTRA tabla (una subconsulta) ya no exime a notifications'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications n join users u on u.id = n.user_id where u.user_id = $1 and n.ref_kind = 'com_votos'", SOLO, 'con alias: el «user_id =» de otra tabla (u.user_id) no es el de notifications'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where ref_kind = 'com_votos' and extract(epoch from now() - created_at) > 5 and ref_id = $1 and exists (select 1 from users where user_id = $2)", null, 'control: la lectura completa (tipo y referencia) no necesita la persona, aunque haya otra tabla'],
  ['apps/web/lib/evt-cambios.ts', "n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text", "n.ref_kind in ('evt_cambio', 'evt_otro')", SOLO, 'ref_kind in (…) sin ref_id (antes ni se veía)'],
  ['apps/web/lib/evt-cambios.ts', "n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text", "n.ref_id in ('a', 'b')", SOLO, 'ref_id in (…) sin ref_kind'],
  ['apps/web/lib/evt-cambios.ts', "n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text", "n.ref_kind in ('evt_cambio', 'evt_otro') and n.ref_id = x.id::text", null, 'control: ref_kind in (…) con ref_id = (el índice sirve las dos)'],
  ['apps/web/lib/evt-cambios.ts', "n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text", "n.ref_kind = 'evt_cambio' and n.ref_id in (x.id::text, 'b')", null, 'control: ref_kind = con ref_id in (…)'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications n join users u on u.id = n.user_id where n.user_id = $1 and n.ref_kind = 'com_votos'", null, 'control: con alias y otra tabla, acotada por n.user_id (su columna): el índice de la persona'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where notifications.user_id = $1 and ref_kind = 'com_votos'", null, 'control: sin alias, una sola tabla, «notifications.user_id =»'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where user_id = $1 and extract(epoch from now() - created_at) > 5 and ref_kind = 'com_votos' and ref_id is distinct from $2", null, 'control: sin alias, una sola tabla; el «from» de extract y el «is distinct from» no son otras tablas'],
  // 30 nov (segunda ronda): la consulta se mira a su nivel (un CTE, un exists o un extract con paréntesis no son otra fuente), «notifications.user_id =» es inequívoca
  // y «notifications.ref_kind» calificada se ve como filtro.
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications join com_posts p on p.id = $2 where tpl = 'com_votes_10' and ref_kind = 'com_votos' and user_id = $1", 'ponle alias a notifications y acótala con «alias.user_id =»', 'sin alias, con dos tablas y SIN subconsulta: el user_id = podría ser de la otra (y el mensaje ofrece el alias)'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where notifications.ref_kind = 'com_votos'", SOLO, 'notifications.ref_kind calificada, sin ref_id (antes no se veía como filtro)'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where notifications.ref_kind = 'com_votos' and notifications.ref_id = $2", null, 'control: notifications.ref_kind y notifications.ref_id calificadas, las dos'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications join users u on u.id = notifications.user_id where notifications.user_id = $1 and ref_kind = 'com_votos'", null, 'control: notifications.user_id = con dos tablas (es inequívoca)'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where user_id = $1 and extract(epoch from (now() - created_at)) > 5 and ref_kind = 'com_votos'", null, 'control: sin alias, extract(epoch from (now() - created_at)) con dos niveles de paréntesis no es otra fuente'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from users u where not exists (select 1 from notifications where user_id = $1 and ref_kind = 'com_votos')", null, 'control: dentro de un «not exists (select 1 from notifications …)»: la fuente de ese nivel es una'],
  ['apps/web/lib/comunidad-hilo.ts', VOTOS, "from notifications where ref_kind = 'com_votos' and exists (select 1 from com_posts where user_id = $1 and extract(epoch from (now() - created_at)) > 5)", SOLO, 'el user_id = y el extract están en OTRO nivel (subconsulta de otra tabla)'],
  // Controles: acotada por la persona; un comentario; la columna en la lista de un select.
  ['apps/web/lib/boletos.ts', "from notifications where tpl = 'bol_comprado' and ref_kind = 'tickets' and ref_id = $1", "from notifications where user_id = $2 and tpl = 'bol_comprado' and ref_kind = 'tickets'", null, 'control: por persona (user_id =) y tipo: su índice es el de la persona'],
  ['apps/web/lib/evt-liquidacion.ts', "from notifications where tpl in ('evt_pago_retenido', 'evt_pago_retenido_antes') and ref_kind = 'evt_liq' and ref_id = $1 limit 1", "from notifications where tpl in ('evt_pago_retenido', 'evt_pago_retenido_antes') and ref_kind = 'evt_liq' and ref_id = $1 /* no: ref_kind = 'x' solo */ limit 1", null, 'control: un comentario que dice el defecto'],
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
// Migraciones nuevas (que no existían): una que borra el índice; una función viva que lee por un solo lado; la misma función, reemplazada después
// por una que lee bien (la viva es la última: no cae); y una función que se borra después (no corre: no cae).
const nuevas = [
  ['begin;\ndrop index if exists notifications_ref_idx;\ncommit;\n', SIN_IDX, 'una migración posterior borra el índice'],
  ["create or replace function alreves_aviso_ya(k text) returns boolean language sql stable as $$ select exists (select 1 from notifications n where n.ref_kind = k) $$;\n", SOLO, 'una función viva de la base lee solo por el tipo'],
  ["create or replace function alreves_aviso_ya(k text) returns boolean language sql stable as $$ select exists (select 1 from notifications n where n.ref_kind = k) $$;\ncreate or replace function alreves_aviso_ya(k text) returns boolean language sql stable as $$ select exists (select 1 from notifications n where n.ref_kind = k and n.ref_id = 'x') $$;\n", null, 'control: la misma función reemplazada después por una que lee por los dos (la viva es la última)'],
  ["create or replace function alreves_aviso_ya(k text) returns boolean language sql stable as $$ with c as (select 1 from users where user_id = $1::uuid) select exists (select 1 from notifications where user_id = $1::uuid and ref_kind = k) $$;\n", null, 'control: un CTE con su propio user_id = no cuenta como otra fuente del nivel de notifications'],
  ["create or replace function alreves_aviso_ya(k text) returns boolean language sql stable as $$ with c as (select 1 from users) select exists (select 1 from notifications join c on true where user_id = $1::uuid and ref_kind = k) $$;\n", SOLO, 'un join con otra fuente en el mismo nivel y user_id = suelto: no exime'],
  ["create or replace function alreves_aviso_ya(k text) returns boolean language plpgsql stable as $f$ begin return exists (select 1 from notifications where ref_id = k); end $f$;\ndrop function if exists alreves_aviso_ya(text);\n", null, 'control: una función que se borra después no corre'],
];
for (const [sql, msg, que] of nuevas) {
  const ruta = path.join(R, NUEVA);
  fs.writeFileSync(ruta, sql);
  let lineas; try { lineas = correr(); } finally { fs.rmSync(ruta, { force: true }); }
  if (msg === null) { caso(lineas.length === 0, `${G} no cae (${que})`, lineas.length ? lineas[0].trim().slice(0, 200) : ''); continue; }
  const l = lineas.find((x) => x.includes(msg));
  caso(!!l, `${G} al revés (${que})`, l ? l.trim().slice(0, 200) : lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló');
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
