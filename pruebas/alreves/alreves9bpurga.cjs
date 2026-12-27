// Prueba al revés del guardián purgaYFusionConIndice (28 nov, LAUNCH 9b «La purga y la fusión leen columnas de la persona sin índice»): toda columna
// del mapa de datos que la purga a los 30 días (lib/datos/purgar.ts, datos_purga_pendiente, datos_vaciar_derivados) o la fusión de cuentas
// (lib/datos/fusionar.ts) lee con «where <columna> = $1» lleva un índice btree que EMPIEZA por esa columna, sin «where» o con «where <columna> is not
// null» (0235); purge_runs y compa_drafts, los suyos; y las traducciones y las fotos de sus publicaciones se leen con «= any (array(…))», no con
// «in (select …)» dentro de un «or». Se inyecta el defecto, el guardián debe fallar con SU mensaje ([purgaYFusionConIndice]); se restaura.
// 30 nov (cuarta revisión de Fable, de 86d197b, 1) · Lo mismo en lo decidido de una foto con filas purgadas (fotos-revision-copia.ts › bloqueo).
// 30 nov (0261) · Y de su contenido, solo lo que usa: el predicado en la CTE, palabra por palabra, y su índice parcial.
// 30 nov (LAUNCH «Fotos: memoria() a escala») · Y en la memoria por contenido de cada subida (fotos-revision.ts › memoria, índice de la 0262).
// 30 nov (0263) · Y lo de una persona, sin ventana, en la misma consulta: su forma entera y sus dos índices parciales.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const G = 'purgaYFusionConIndice', M = 'packages/db/migrations/0235_purga_y_fusion_por_persona.sql',
  M455 = 'packages/db/migrations/0455_rls_tanda2_mensajes_seguros.sql', // la última definición de datos_purga_pendiente (Seguridad · S-02)
  P = 'apps/web/lib/datos/purgar.ts', F = 'apps/web/lib/datos/fusionar.ts',
  MJ = 'packages/db/mapa-de-datos.json', FRC = 'apps/web/lib/fotos-revision-copia.ts', M196 = 'packages/db/migrations/0196_fotos_revision.sql',
  M261 = 'packages/db/migrations/0261_bloqueo_lee_lo_que_usa.sql', FR = 'apps/web/lib/fotos-revision.ts', M262 = 'packages/db/migrations/0262_memoria_por_indice.sql',
  SC = 'scripts/carga/fotos-memoria-comparar.mjs', M263 = 'packages/db/migrations/0263_memoria_persona_sin_ventana.sql';
const casos = [
  // Falta el índice de los avisos por quien los provocó (el que recorría 5 M de avisos por cuenta).
  [M, 'create index if not exists notifications_actor_user_id_purga_idx on notifications (actor_user_id) where actor_user_id is not null;\n', ''],
  // Un parcial que «actor_user_id = $1» no cumple.
  [M, 'on notifications (actor_user_id) where actor_user_id is not null;', 'on notifications (actor_user_id) where read_at is null;'],
  // La persona en segundo lugar (recorre el índice entero), como la llave de los votos.
  [M, 'on post_votes (user_id);', 'on post_votes (post_id, user_id);'],
  // Otro método que no es btree.
  [M, 'on dm_threads (last_from) where last_from is not null;', 'on dm_threads using hash (last_from) where last_from is not null;'],
  // Una expresión en vez de la columna.
  [M, 'on contact_taps (user_id) where user_id is not null;', 'on contact_taps ((user_id::text)) where user_id is not null;'],
  // El nombre de otro índice que ya existe: «if not exists» lo salta y la tabla de la fusión se queda sin el suyo.
  [M, 'create index if not exists sponsorship_waits_user_id_purga_idx on sponsorship_waits', 'create index if not exists reservation_holds_user_id_purga_idx on sponsorship_waits'],
  // Una migración lo borra después.
  [M, '\ncommit;\n', '\ndrop index if exists review_helpful_user_id_purga_idx;\ncommit;\n'],
  // Lo seudonimizado que solo se cuenta (cobros) sin su índice.
  [M, 'create index if not exists subscription_charges_payer_user_id_purga_idx on subscription_charges (payer_user_id);\n', ''],
  // purge_runs solo con el de «where ok» (el barrido y Usuarios 360° recorren las corridas); compa_drafts sin el suyo.
  [M, 'create index if not exists purge_runs_user_id_purga_idx on purge_runs (user_id, finished_at desc);\n', ''],
  [M, 'create index if not exists compa_drafts_conversation_id_purga_idx on compa_drafts (conversation_id);\n', ''],
  // El mapa empieza a purgar una columna sin índice (sponsorships.ended_by se guardaba).
  [MJ, '{ "col": "ended_by", "accion": "guardar", "porque": "auditoria", "fusion": "no" }] },', '{ "col": "ended_by", "accion": "borrar", "fusion": "no" }] },'],
  // La purga cambia su filtro o su consulta y el guardián ya no mira lo que de verdad se lee.
  [P, 'f.fn !== "traducciones" && f.fn !== "compa" && !(f.accion', 'f.fn !== "traducciones" && !(f.accion'],
  [P, 'select ctid from ${T} where ${K} = $1::${tipo} and (${donde}) limit $2::int', 'select ctid from ${T} where (${donde}) and ${K} = $1::${tipo} limit $2::int'],
  [P, 'from ${ident(f.tabla)} where ${ident(f.columna)} = $1::uuid`, [cuenta])).rows[0]!.n;', 'from ${ident(f.tabla)} where ${ident(f.columna)}::text = $1`, [cuenta])).rows[0]!.n;'],
  [F, 'for (const f of (await mapa(c)).filter((x) => x.fusion === "mover" && x.rol === "persona")', 'for (const f of (await mapa(c)).filter((x) => x.fusion === "mover")'],
  [F, 'const M = (await mapa(c)).filter((x) => x.fusion === "mover" && x.rol === "persona")', 'const M = (await mapa(c)).filter((x) => x.fusion === "mover")'],
  // Las traducciones o las fotos de sus publicaciones otra vez con «in (select …)» dentro del «or» (no entra en el índice).
  [P, "t.target_kind = 'com_post' and t.target_id = any (array(select p.id from com_posts p where p.author_user_id = $1::uuid))", "t.target_kind = 'com_post' and t.target_id in (select p.id from com_posts p where p.author_user_id = $1::uuid)"],
  [P, "or (t.target_kind = 'dm_message' and t.target_id = any (array(${MENSAJES_DE})))", "or (t.target_kind = 'dm_message' and t.target_id in (${MENSAJES_DE}))"],
  [P, "x.owner_kind = 'com_post' and x.owner_id = any (array(select p.id::text from com_posts p where p.author_user_id = $1::uuid))", "x.owner_kind = 'com_post' and x.owner_id in (select p.id::text from com_posts p where p.author_user_id = $1::uuid)"],
  [M455, "t.target_kind = 'dm_message' and t.target_id = any (array(select x.id from dm_messages x where x.sender_user_id = cuenta))", "t.target_kind = 'dm_message' and t.target_id in (select x.id from dm_messages x where x.sender_user_id = cuenta)"],
  // Lo decidido de una foto (bloqueo): lo propio con el «or» y el «in (select …)» de 86d197b (photo_reviews entera hacia atrás por la llave); lo del
  // contenido con «order by id desc limit 1» o «exists» sobre photo_reviews por sha256 (la tabla entera con un contenido que mucha gente sube); sin
  // materializar; y sin el índice de la foto.
  [FRC, "where media_id = any($1::uuid[] || array(select d.media_id from media_deletions d where d.url = $3 and d.media_id is not null))",
    "where (media_id = any($1::uuid[]) or media_id in (select d.media_id from media_deletions d where d.url = $3 and d.media_id is not null))"],
  [FRC, "(select decision from v where capa = 'persona' order by id desc limit 1) as persona,", "(select decision from photo_reviews where sha256 = any($2::text[]) and capa = 'persona' order by id desc limit 1) as persona,"],
  [FRC, "exists (select 1 from v where capa in ('c1', 'c2') and decision = 'rechazar') as modelo,", "exists (select 1 from photo_reviews where sha256 = any($2::text[]) and capa in ('c1', 'c2') and decision = 'rechazar') as modelo,"],
  [FRC, "`with v as materialized (", "`with v as ("],
  [M196, "create index if not exists photo_reviews_foto_idx on photo_reviews (media_id, id desc);\n", ""],
  // 30 nov (0261, LAUNCH 9b «Fotos: la lectura por contenido de `bloqueo` sin tope») · Lo del contenido, SOLO lo que bloqueo usa: sin el predicado (lo
  // de antes: 1 M de «publicar» de la capa 1, 1,0–1,6 s); con el del punto (lee también los «rechazar» de la memoria); más estrecho (sin los «publicar»
  // de una persona: cambia lo que decide); más ancho por un «or»; y el índice parcial: sin él, con otro predicado, por otra columna, o borrado después.
  [FRC, "\n          and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'))))\n", ")\n"],
  [FRC, "and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'))))", "and (capa = 'persona' or decision in ('rechazar', 'ocultar')))"],
  [FRC, "and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'))))", "and decision in ('rechazar', 'ocultar'))"],
  [FRC, "and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'))))", "and (capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar')) or decision = 'publicar'))"],
  [M261, "create index if not exists photo_reviews_bloqueo_idx on photo_reviews (sha256, id desc)\n  where capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'));\n", ""],
  [M261, "  where capa = 'persona' or (capa in ('c1', 'c2', 'c3') and decision in ('rechazar', 'ocultar'));", "  where capa = 'persona' or decision in ('rechazar', 'ocultar');"],
  [M261, "on photo_reviews (sha256, id desc)\n", "on photo_reviews (sha256)\n"],
  [M261, "\ncommit;\n", "\ndrop index if exists photo_reviews_bloqueo_idx;\ncommit;\n"],
  // 30 nov (LAUNCH «Fotos: memoria() a escala») · La memoria de cada subida: otra vez «sha256 = $1 … order by id desc» (la llave hacia atrás, 1–2,4 s con
  // 1 M de «rechazar» de la memoria detrás); el contenido a la vista (sin la subconsulta); otras listas que ya no implican el índice; sin el límite; sin
  // su índice o con otro «where»; y la clase: otra lectura de photo_reviews por sha256 con «order by id desc» en cualquier archivo de la app.
  [FR, "where sha256 >= (select $1::text) and sha256 <= (select $1::text) and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona')\n        order by sha256, id desc limit 50),",
    "where sha256 = $1 and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona') order by id desc limit 50),"],
  [FR, "where sha256 >= (select $1::text) and sha256 <= (select $1::text) and decision", "where sha256 >= $1 and sha256 <= $1 and decision"],
  [FR, "and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona')\n        order by sha256, id desc limit 50),", "and decision in ('rechazar', 'publicar') and capa in ('c1', 'c2', 'persona')\n        order by sha256, id desc limit 50),"],
  [FR, "order by sha256, id desc limit 50),", "order by sha256, id desc),"],
  // 30 nov (0263, LAUNCH «Fotos: la aprobación de una persona se pierde detrás de 50 veredictos de modelos») · Lo de una persona: otra vez solo dentro de la
  // ventana (sin su parte: la aprobación se pierde detrás de 50 rechazos de los modelos; o acotada a la ventana); por la llave («sha256 = $1 … order by id
  // desc»), con el contenido a la vista, con otra lista (que su índice no tiene), sin límite; «mio» sin mirar quién lo subió o el «exists» por la llave;
  // la ventana solo con las capas 1 y 2 (salta una por una las de personas: 5 001, 197 páginas), sin descartar las de una persona de la ventana, sin el
  // orden de fuera; y sus índices: sin ellos, con otro «where», por otras columnas o en otro orden, o borrados después.
  [FR, "from modelos where capa <> 'persona'\n     union all select id, decision, capa, mio, motivo from persona order by id desc`", "from modelos order by id desc`"],
  [FR, "order by sha256, id desc limit 1)", "and id >= (select min(m.id) from modelos m) order by sha256, id desc limit 1)"],
  [FR, "where sha256 >= (select $1::text) and sha256 <= (select $1::text) and capa = 'persona' and decision in ('publicar', 'rechazar')\n        order by sha256, id desc limit 1)",
    "where sha256 = $1 and capa = 'persona' and decision in ('publicar', 'rechazar') order by id desc limit 1)"],
  [FR, "where sha256 >= (select $1::text) and sha256 <= (select $1::text) and capa = 'persona' and decision in ('publicar', 'rechazar')\n        order by sha256, id desc limit 1)",
    "where sha256 >= $1 and sha256 <= $1 and capa = 'persona' and decision in ('publicar', 'rechazar')\n        order by sha256, id desc limit 1)"],
  [FR, "and capa = 'persona' and decision in ('publicar', 'rechazar')\n        order by sha256, id desc limit 1)", "and capa = 'persona' and decision in ('publicar', 'rechazar', 'ocultar')\n        order by sha256, id desc limit 1)"],
  [FR, "order by sha256, id desc limit 1)", "order by sha256, id desc)"],
  [FR, "and uploader_id = $2::uuid and decision = 'publicar') as mio", "and decision = 'publicar') as mio"],
  [FR, "exists (select 1 from photo_reviews\n                where sha256 >= (select $1::text) and sha256 <= (select $1::text) and capa = 'persona'", "exists (select 1 from photo_reviews\n                where sha256 = $1 and capa = 'persona'"],
  [FR, "and capa in ('c1', 'c2', 'persona')\n        order by sha256, id desc limit 50),", "and capa in ('c1', 'c2')\n        order by sha256, id desc limit 50),"],
  [FR, "from modelos where capa <> 'persona'\n", "from modelos\n"],
  [FR, "from persona order by id desc`", "from persona`"],
  [M263, "create index if not exists photo_reviews_memoria_persona_idx on photo_reviews (sha256, id desc)\n  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');\n", ""],
  [M263, "create index if not exists photo_reviews_memoria_persona_quien_idx on photo_reviews (sha256, uploader_id)\n  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');\n", ""],
  [M263, "photo_reviews_memoria_persona_idx on photo_reviews (sha256, id desc)\n  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');", "photo_reviews_memoria_persona_idx on photo_reviews (sha256, id desc)\n  where sha256 is not null and capa = 'persona';"],
  [M263, "photo_reviews_memoria_persona_quien_idx on photo_reviews (sha256, uploader_id)\n  where sha256 is not null and capa = 'persona' and decision in ('publicar', 'rechazar');", "photo_reviews_memoria_persona_quien_idx on photo_reviews (sha256, uploader_id)\n  where sha256 is not null and decision in ('publicar', 'rechazar') and capa = 'persona';"],
  // 30 nov (revisión de Fable de 08a32bd, M1): lo que memoria le pasa a memoriaDe
  [FR, "persona = { decision: x.decision, motivo: x.motivo, aproboParaMi: x.mio };", "persona = { decision: x.decision, motivo: x.motivo, aproboParaMi: true };"],
  [FR, "  return memoriaDe(modelos, persona);", "  return memoriaDe(modelos, null);"],
  [M263, "photo_reviews_memoria_persona_idx on photo_reviews (sha256, id desc)", "photo_reviews_memoria_persona_idx on photo_reviews (sha256)"],
  [M263, "on photo_reviews (sha256, uploader_id)", "on photo_reviews (uploader_id, sha256)"],
  [M263, "\ncommit;\n", "\ndrop index if exists photo_reviews_memoria_persona_quien_idx;\ncommit;\n"],
  [M263, "\ncommit;\n", "\ndrop index if exists photo_reviews_memoria_persona_idx;\ncommit;\n"],
  [M262, "create index if not exists photo_reviews_memoria_idx on photo_reviews (sha256, id desc)\n  where sha256 is not null and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona');\n", ""],
  [M262, "where sha256 is not null and decision in ('publicar', 'rechazar') and capa in ('c1', 'c2', 'persona');", "where sha256 is not null and capa in ('c1', 'c2', 'persona');"],
  // La clase (revisión de Fable de fcf1795, M3), cada forma de leer photo_reviews por contenido que deja la llave al plan: «order by id desc», en
  // mayúsculas, con esquema, max(id) y min(id), «order by 1 desc», «order by created_at desc, id desc», el orden por sha256 con el contenido por
  // igualdad y por un «join»; también en scripts/ y en una función de la base.
  ...[
    "select decision from photo_reviews where sha256 = $1 and capa = 'persona' order by id desc limit 1",
    "SELECT decision FROM photo_reviews WHERE sha256 = $1 AND capa = 'persona' ORDER BY id DESC LIMIT 1",
    "select decision from public.photo_reviews where sha256 = $1 and capa = 'persona' order by id desc limit 1",
    "select max(id) from photo_reviews where sha256 = $1 and capa = 'persona'",
    "select min(r.id) from photo_reviews r where r.sha256 = $1",
    "select id from photo_reviews where sha256 = $1 order by 1 desc limit 1",
    "select decision from photo_reviews where sha256 = $1 order by created_at desc, id desc limit 1",
    "select decision from photo_reviews where sha256 = $1 and capa = 'persona' order by sha256, id desc limit 1",
    "select m.id from media m join photo_reviews r on r.sha256 = m.sha256 where m.id = $1::uuid order by r.id desc limit 1",
  ].map((q) => [FR, "\n/* ── Capa 4 · Confianza ganada", `\nexport const ultimoDe = (sha: string) => db().query(\`${q}\`, [sha]);\n/* ── Capa 4 · Confianza ganada`]),
  [SC, "const enviar = cli.query.bind(cli);", "const enviar = cli.query.bind(cli); await cli.query(`select decision from photo_reviews where sha256 = $1 order by id desc limit 1`, [A]);"],
  [M262, "\ncommit;\n", "\ncreate or replace function memoria_ultima(s text) returns text language sql stable as $$ select decision from photo_reviews where sha256 = s order by id desc limit 1 $$;\ncommit;\n"],  // 14 dic · Seguridad · S-17 · La memoria de cada subida con la capa 3: cada llamada por memoriaConReportes, su consulta por el índice parcial de la 0452,
  // un rechazo manda, «en revisión» queda retenida, y el índice existe con el mismo «where».
  [FR, '  const mem = await memoriaConReportes(x.sha, x.userId);', '  const mem = await memoria(x.sha, x.userId);'],
  [FR, 'const mem = reportada ? null : await memoriaConReportes(f.sha256 ?? "", f.uploaded_by);', 'const mem = reportada ? null : await memoria(f.sha256 ?? "", f.uploaded_by);'],
  [FR, "where sha256 = $1::text and status = 'review' and rev_capa = 'c3' and rev_llave", "where sha256 = $1::text and status = 'review' and rev_llave"],
  [FR, 'return conReportes(m, oculto);', 'return m;'],
  ['apps/web/lib/fotos-decision.ts', 'if (m?.estado === "rechazada" || !ocultoPorReportes) return m;', 'if (!ocultoPorReportes) return m;'],
  ['apps/web/lib/fotos-decision.ts', 'if (e.memoria?.estado === "en_revision") return { estado: "retenida", capa: "memoria"', 'if (e.memoria?.estado === "en_revision" && false) return { estado: "retenida", capa: "memoria"'],
  ['packages/db/migrations/0452_media_oculta_por_reportes_idx.sql', "where status = 'review' and rev_capa = 'c3' and rev_llave is not null and purged_at is null;", "where status = 'review' and purged_at is null;"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  informe(G, f.split('/').pop(), r);
}
// Una migración NUEVA (que no existía) con el índice de una tabla que lo pierde: vuelve a pasar (el guardián lee todas las migraciones, no una lista).
{
  const ruta = path.join(R, M), orig = fs.readFileSync(ruta, 'utf8'), nueva = path.join(R, 'packages/db/migrations/9998_alreves_purga.sql');
  const linea = 'create index if not exists contact_taps_user_id_purga_idx on contact_taps (user_id) where user_id is not null;\n';
  fs.writeFileSync(ruta, orig.replace(linea, ''));
  fs.writeFileSync(nueva, `begin;\nset local lock_timeout = '5s';\nset local statement_timeout = '1min';\n${linea.replace('contact_taps_user_id_purga_idx', 'contact_taps_persona_otra_idx')}commit;\n`);
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); fs.rmSync(nueva, { force: true }); }
  total++; const ok = !r[0]; if (ok) bien++;
  console.log(`  ${ok ? '✓' : '✗'} ${G}: el índice en otra migración también cuenta${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
