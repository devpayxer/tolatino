// Prueba al revés de los guardianes fusionMueveLoQueDice, fusionSinFilasImposibles, fusionSigueALaPersona y purgaConMarca, y de la prueba fila por fila fusion9b (28-29 nov,
// LAUNCH 9b «La fusión de cuentas falla entera si la cuenta comentó en la Comunidad», «El barrido de la purga lee cada minuto TODAS las cuentas
// borradas de la historia», «La fusión de dos cuentas que se relacionaban entre sí deja filas que la app no permite» y «La fusión de cuentas sin una
// prueba permanente fila por fila»; 0237, 0238, 0240). La fusión mueve lo que el mapa dice que mueve: ningún disparador de una tabla «mover» rechaza el
// cambio de su columna sin fusion_en_curso(old, new), que nunca es nula, y solo lib/datos/fusionar.ts pone tl.fusion (local, con el par, antes de
// mover; vacía después). Lo que apunta a la cuenta que queda de una forma que la app no permite (CON_LA_OTRA) se queda en la fusionada, la base lo
// rechaza también al cambiar la persona, dentro de la fusión los disparadores no suman por fila (fusionar recalcula al final por conjuntos: por fila
// era cuadrático), los bloqueos de la que se va pasan a la que queda, la dueña de un negocio no se fusiona, ninguna de las dos con una sanción
// activa tampoco, y fusionar solo corre dentro de una transacción. La purga
// completa deja users.purged_at (solo si no quedó nada, en su transacción), el barrido lee solo las vencidas sin marca por su índice parcial y cada
// vuelta marca una tanda de las purgadas sin marca.
//   - guardianes: se inyecta el defecto, el guardián debe fallar con SU mensaje ([nombre]); se restaura. «crear»: se crea el archivo, se corre y se borra.
//   - fusion9b (contra la base, no necesita el servidor): se inyecta el defecto en el código (fusionar.ts, la propia prueba) o en la base (un
//     disparador de vuelta a como estaba antes de la 0240, restaurado con la 0240 misma, que es idempotente); fusion9b debe salir en rojo con SU
//     comprobación. Al final, los guardianes y fusion9b vuelven a pasar.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync, spawnSync } = require('child_process');
// 3 dic · «Falló con otra cosa»: la primera línea ✗ de la prueba. Se corta a 200 caracteres SALVO una excepción («✗ excepción: …»): su motivo es lo único que dice por qué (el 3 dic «no queda un teléfono…» salió como «no qu…» y escondió la causa).
const motivoDeOtraCosa = (txt) => { const l = (String(txt).match(/✗ .*/) || [String(txt).slice(-200)])[0]; return /^✗ excepción/.test(l) ? l : l.slice(0, 200); };
const R = ENT.RAIZ;
const M7 = 'packages/db/migrations/0237_fusion_mueve_comentarios_y_acceso.sql', M8 = 'packages/db/migrations/0238_purga_marca_completa.sql',
  M40 = 'packages/db/migrations/0240_fusion_sin_filas_imposibles.sql', M44 = 'packages/db/migrations/0244_fusion_sigue_a_la_persona.sql',
  AP = 'apps/web/lib/apelaciones.ts', X9 = 'apps/web/lib/datos/exportar.ts', AC = 'apps/web/app/admin/acciones-confianza.ts', AU = 'apps/web/lib/admin-usuarios.ts', ACF = 'apps/web/lib/admin-confianza.ts',
  RS = 'apps/web/lib/resenas.ts',
  F = 'apps/web/lib/datos/fusionar.ts', P = 'apps/web/lib/datos/purgar.ts', E2E = 'pruebas/e2e/datos9d.cjs', F9 = 'pruebas/e2e/fusion9b.cjs',
  M48 = 'packages/db/migrations/0248_purga_fotos_ancho_y_alerta.sql', FV = 'apps/web/lib/fotos-variantes.ts', U3 = 'apps/web/app/admin/U360.tsx',
  M54 = 'packages/db/migrations/0254_fusion_en_cadena_y_purga_suelta.sql', HI = 'apps/web/lib/comunidad-hilo.ts', MO = 'apps/web/lib/moderacion.ts',
  // 29 nov (0256) · La persona en los demás sitios: la migración, seguir/bloquear/silenciar, «útil» en la ficha y los puntos.
  M56 = 'packages/db/migrations/0256_la_persona_en_cada_sitio.sql', VE = 'apps/web/lib/vecinos.ts', RZ = 'apps/web/app/(app)/n/[id]/Resenas.tsx', PU = 'apps/web/lib/puntos.ts';
// 29 nov (0256) · com_autor_antes: el guardián fusionSinFilasImposibles lee su ÚLTIMA definición (0240 → 0256): el defecto va en el archivo que la tiene hoy.
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const MAA = archivoUltimaFn('com_autor_antes');
// 30 nov (0264) · follows_comunidad, com_perfil_recalcular, com_votes_antes, com_votos_fusion, com_votos_fusion_vuelta y reviews_utiles se redefinen enteras en la
// 0264: cada caso que las rompe va a su ÚLTIMA definición (la que lee el guardián), no a la 0240, 0244, 0246 o 0254.
const MFC = archivoUltimaFn('follows_comunidad'), MPR = archivoUltimaFn('com_perfil_recalcular'), MVA = archivoUltimaFn('com_votes_antes'), MVF = archivoUltimaFn('com_votos_fusion'),
  MVV = archivoUltimaFn('com_votos_fusion_vuelta'), MRU = archivoUltimaFn('reviews_utiles'), M64 = 'packages/db/migrations/0264_fusion_una_persona_una_vez.sql', MPV = archivoUltimaFn('persona_una_vez');
const FM = 'fusionMueveLoQueDice', PM = 'purgaConMarca', FS = 'fusionSinFilasImposibles', FP = 'fusionSigueALaPersona';
// 29 nov (0254) · Los rechazos de «lo de tu otra cuenta» (la línea entera, con sus comillas de los dos tipos).
const VOTA = `    if (!ya.ya && ya.suyo) return no("Eso es de tu otra cuenta, la que To'Latino juntó con esta: lo votan los demás.", "That's from your other account, the one To'Latino merged into this one: others vote on it.");\n`;
const RESE = `    if (r.suya) return no("Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: no puedes reportarla.", "That review is from your other account, the one To'Latino merged into this one: you cannot report it.");\n`;
const MODE = `    if (t.suyo) return no("Eso es de tu otra cuenta, la que To'Latino juntó con esta: no se reporta.", "That's from your other account, the one To'Latino merged into this one: you can't report it.");\n`;
const casos = [
  // fusionMueveLoQueDice: un disparador que vuelve a rechazar el cambio de autor (o de la persona de la lista) sin la excepción de la fusión
  [FM, M7, ' and not fusion_en_curso(old.author_user_id, new.author_user_id) then', ' then'],
  [FM, M7, '(new.user_id <> old.user_id and not fusion_en_curso(old.user_id, new.user_id)) or new.created_at', 'new.user_id <> old.user_id or new.created_at'],
  // la excepción con OTRO par (de la que queda a la fusionada): deja mover lo que no es
  [FM, M7, 'not fusion_en_curso(old.author_user_id, new.author_user_id)', 'not fusion_en_curso(new.author_user_id, old.author_user_id)'],
  // fusion_en_curso que puede ser nula (un «and not null» no rechaza nada); un disparador que lee tl.fusion por su cuenta
  [FM, M7, "select coalesce(coalesce(current_setting('tl.fusion', true), '') = de::text || '>' || a::text, false)", "select current_setting('tl.fusion', true) = de::text || '>' || a::text"],
  [FM, M7, 'and not fusion_en_curso(old.author_user_id, new.author_user_id)', "and coalesce(current_setting('tl.fusion', true), '') = '' and not fusion_en_curso(old.author_user_id, new.author_user_id)"],
  // fusionar: tl.fusion de sesión (queda encendida para quien use la conexión después), sin apagarla al terminar, o desde otro archivo
  [FM, F, "select set_config('tl.fusion', $1::text, true)", "select set_config('tl.fusion', $1::text, false)"],
  [FM, F, "  await c.query(`select set_config('tl.fusion', '', true)`);\n", ''],
  [FM, F, "[`${o.desde}>${o.hacia}`]", "[`${o.hacia}>${o.desde}`]"],
  // la prueba de punta a punta sin la cuenta que comentó o sin el al revés en la base
  [FM, E2E, "'la fusión movió su comentario de la Comunidad a la otra cuenta", "'la fusión movió lo suyo a la otra cuenta"],
  [FM, E2E, '`sin la fusión (o con la de otro par) la base no deja cambiar el autor de un comentario ni la persona de la lista;', '`la fusión;'],
  // fusionSinFilasImposibles: fusionar sin mirar la transacción, o mirándola después de empezar; el update sin lo que se queda; sin contarlo ni
  // anotarlo; sin recalcular user_stats
  [FS, F, '  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");\n', ''],
  [FS, F, "${choque.length ? ` and ${choque.join(\" and \")}` : \"\"}${fuera}`, [o.desde, o.hacia]);", "${choque.length ? ` and ${choque.join(\" and \")}` : \"\"}`, [o.desde, o.hacia]);"],
  [FS, F, ', tables, stayed) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, $6::text, $7::jsonb, $8::jsonb)`', ', tables) values ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::text, $6::text, $7::jsonb)`'],
  [FS, F, "  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);\n", ''],
  // CON_LA_OTRA: seguir a alguien bloqueado vuelve a pasar; la reseña del propio negocio pasa; una condición con $1 (la que se va) o con «;»
  [FS, F, ' or com_bloqueados($2::uuid, x.target_id::uuid) else false end`', ' else false end`'],
  [FS, F, 'business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },', 'business_id: NEGOCIO_PASA,'],
  // 29 nov (0256) · el voto con la persona entera (PERSONA): una condición con $1 (la que se va)
  [FS, F, 'v.target_id = x.id and v.user_id = any ${PERSONA(col)})`;', 'v.target_id = x.id and v.user_id = any (array[$1::uuid] || ${PERSONA(col)}))`;'],
  // 0240: el seguimiento vuelve a mirarse solo al insertar; las cifras solo al insertar y al borrar; la mejor respuesta no pasa con el autor; el voto
  // al comentario sin mirar con el autor nuevo
  [FS, M40, 'create trigger follows_antes before insert or update of follower_user_id, target_kind, target_id on follows', 'create trigger follows_antes before insert on follows'],
  [FS, M40, 'create trigger follows_comunidad after insert or update of follower_user_id, target_kind, target_id or delete on follows', 'create trigger follows_comunidad after insert or delete on follows'],
  [FS, M40, "  elsif exists (select 1 from com_posts p where p.id = new.post_id and p.best_comment_id = new.id) then\n    perform com_perfil_suma(old.author_user_id, 'answers_best_n', -1);\n    perform com_perfil_suma(new.author_user_id, 'answers_best_n', 1);\n", ''],
  // (29 nov, 0256: com_autor_antes se redefine con toda la persona; el defecto, en su última definición)
  [FS, MAA, "    if exists (select 1 from com_votes v where v.target_kind = 'comment' and v.target_id = new.id and v.user_id = any (p)) then raise exception 'lo propio no se vota'; end if;\n", ''],
  // 29 nov (revisión de Fable) · dentro de la fusión los disparadores vuelven a sumar por fila; followers_n de a quien se sigue aunque no cambió;
  // com_perfil_recalcular que cuenta otra cosa; fusionar sin recalcular, sin copiar los bloqueos en los dos sentidos, fusionando a la dueña de un
  // negocio o contando solo lo que «queda» (sin el choque)
  [FS, MFC, "  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;\n", ''],
  [FS, M40, "  if fusion_en_curso(old.author_user_id, new.author_user_id) then return null; end if;\n", ''],
  [FS, MFC, "    if tg_op = 'DELETE' or new.target_kind <> 'user' or new.target_id <> old.target_id then perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if;", "    perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1);"],
  [FS, MPR, "posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid and p.status = 'visible'),", "posts_n = (select count(*)::int from com_posts p where p.author_user_id = uid),"],
  [FS, MPV, "  for r in select z::uuid as u from unnest(cuentas) z order by 1 loop perform com_perfil_recalcular(r.u); end loop;\n", ''],
  [FS, M64, 'create trigger users_fusionada_una_vez after update of merged_into on users for each row', 'create trigger users_fusionada_una_vez after update of status on users for each row'],
  [FS, F, "\n       union\n       select b.user_id, $2::uuid, b.kind from user_blocks b where b.target_user_id = $1::uuid and b.removed_at is null and b.user_id <> $2::uuid", ''],
  [FS, F, "  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };\n", ''],
  [FS, F, "select count(*)::int as n from ${T} x where x.${K} = $1::uuid`, [o.desde])", "select count(*)::int as n from ${T} x where x.${K} = $1::uuid and (${queda.join(\" or \") || 'false'})`, [o.desde])"],
  // seguridad: fusionar una cuenta sancionada (la que se va o la que queda), o con un criterio de «sanción activa» que no mira las de la Comunidad
  [FS, F, '  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', ''],
  [FS, F, '  if (h.sancion) return { ok: false, msg: "La cuenta que queda tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', ''],
  [FS, F, "and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion", "and false)) as sancion"],
  // la prueba fila por fila sin su comprobación de los «queda», sin el reparto
  [FS, F9, "cada «queda» de CON_LA_OTRA tiene aquí una fila que lo prueba", "cada regla tiene su fila"],
  [FS, 'pruebas/reparto.json', '   "fusion9b",\n', ''],
  // 29 nov (0244) · fusionSigueALaPersona. La base: sin el índice de las fusionadas; fusionadas_en sin tope; follows_comunidad que vuelve a sumar por
  // fila al cambiar a quién se sigue; un voto que deja de contar fuera de la fusión; com_votos_fusion sin mirar la fusión; «útil» con las marcas propias
  [FP, M44, "create index if not exists users_fusionadas_idx on users (merged_into) where merged_into is not null;", ''],
  [FP, M44, 'join users u on u.merged_into = f.id where f.nivel < 20', 'join users u on u.merged_into = f.id'],
  [FP, MFC, "    if fusion_en_curso(old.target_id::uuid, new.target_id::uuid) then return null; end if;\n", ''],
  // 29 nov (0254) · la última definición de com_votes_antes es la de la 0254 (con toda la persona): un voto que deja de contar fuera de la fusión y de la persona
  [FP, MVA, '      if fusion_en_curso(rv, ra) or fusion_en_curso(ra, rv) or rv = ra then', '      if autor is not null then'],
  [FP, MVF, "  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion: solo dentro de la fusión de esa cuenta a esa otra'; end if;\n", ''],
  // (0264) reviews_utiles se redefine con un «with»: el defecto quita la misma condición (sin las marcas de la persona de la autora) de su última definición
  [FP, MRU, "\n                and not (h.user_id = any (array(select p.id from reviews r cross join lateral (select cuenta_que_queda(r.user_id) as raiz) q\n                                                  cross join lateral (select q.raiz as id union all select f.id from fusionadas_en(q.raiz) f) p where r.id = rid))))", ')'],
  // fusionar: fusiona una cuenta que se está borrando; pasa a los seguidores con un bloqueo o fusionados; sin dejar de contar los votos; sin el «coi»;
  // el «útil» sin recalcular
  [FP, F, '    if (x.status === "deleted_pending") return { ok: false, msg: `La cuenta que ${cual} se está borrando (30 días de gracia, por el equipo): restáurala en Usuarios 360° antes de fusionar, o deja que se borre.` };\n', ''],
  [FP, F, '\n        and not com_bloqueados(x.follower_user_id, $2::uuid)', ''],
  [FP, F, "\n        and not exists (select 1 from users m where m.id = x.follower_user_id and m.status = 'merged')", ''],
  [FP, F, 'select n, p from com_votos_fusion($1::uuid, $2::uuid)', 'select 0 as n, 0 as p'],
  [FP, F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $1::uuid, 'otro',"],
  [FP, F, 'update reviews r set helpful_count = reviews_utiles(r.id)', 'update reviews r set helpful_count = r.helpful_count'],
  // aplicarSancion sin el candado o sin mirar la fusionada; una acción que no convierte su error; el historial por cuenta otra vez
  [FP, AP, 'from users where id = $1::uuid for update`, [s.userId, s.staffId]', 'from users where id = $1::uuid`, [s.userId, s.staffId]'],
  [FP, AP, '  if (u?.status === "merged") {', '  if (u?.status === "fusionada") {'],
  [FP, AC, '    return { sid, uid: q.subject_id };\n  }).catch(textoSiNoAplica);', '    return { sid, uid: q.subject_id };\n  });'],
  [FP, AU, "where x.target_kind = 'user' and x.target_id = any (sus_cuentas($1::uuid)) order by", "where x.target_kind = 'user' and x.target_id = $1::text order by"],
  [FP, ACF, "where target_kind = 'user' and target_id = any (sus_cuentas($1::uuid))) as sanciones", "where target_kind = 'user' and target_id = $1) as sanciones"],
  [FP, AP, "where target_kind = 'user' and target_id = any (sus_cuentas($1::uuid)) order by starts_at desc, id desc limit 10", "where target_kind = 'user' and target_id = $1 order by starts_at desc, id desc limit 10"],
  // la exportación sin las fusionadas o con sus partes vacías; la purga sin las fusionadas o sin lo que les quedó pendiente; «útil» con todas las marcas
  [FP, X9, 'of [cuenta, ...fusionadas].entries()', 'of [cuenta].entries()'],
  [FP, X9, '      if (q.siHay && !s.filas && !s.fuera) { p1 = null; actual = []; continue; }\n', ''],
  [FP, P, '    for (const f of F) {\n      const x = await purgarUna(', '    for (const f of F.slice(0, 0)) {\n      const x = await purgarUna('],
  [FP, P, 'pend.reduce((a, x) => a + Number(x.n), 0) + otras;', 'pend.reduce((a, x) => a + Number(x.n), 0);'],
  [FP, P, 'otras += x.pendientes; cola.push(...x.cola);', 'otras += x.pendientes;'],
  [FP, RS, 'update reviews set helpful_count = reviews_utiles($1::bigint) where id = $1::bigint', 'update reviews set helpful_count = (select count(*) from review_helpful where review_id = $1::bigint) where id = $1::bigint'],
  // las pruebas contra la base sin su comprobación
  [FP, F9, "'X seguía a la cuenta que se va: ahora sigue a la que queda", "'X sigue"],
  [FP, E2E, "'la purga de la cuenta que quedó purga también la fusionada", "'la purga"],
  // purgaConMarca: el barrido otra vez sobre todas las borradas, sin la tanda que marca, la marca de una purga incompleta, la tanda sin su corrida completa
  [PM, P, "u.delete_at is not null and u.delete_at <= now() and u.purged_at is null and u.status <> 'merged'", "u.delete_at is not null and u.delete_at <= now() and u.status <> 'merged'"],
  [PM, P, '  await B.uno("marca", () => marcarPurgadas());\n', ''],
  [PM, P, 'if (pendientes === 0) await c.query(`update users set purged_at = now()', 'await c.query(`update users set purged_at = now()'],
  [PM, P, '\n                and exists (select 1 from purge_runs p where p.user_id = v.id and p.ok)', ''],
  // el índice parcial sin la marca (vuelve a tener todas las purgadas) o solo por la fecha
  [PM, M8, "where delete_at is not null and purged_at is null and status <> 'merged';", "where delete_at is not null and status <> 'merged';"],
  [PM, M8, 'on users (delete_at, id) where', 'on users (delete_at) where'],
  // la prueba de punta a punta sin la marca
  [PM, E2E, "'users.purged_at: la purga completa deja su marca", "'la purga completa"],
  // 29 nov (0246 · LAUNCH 9b «Fusión 0244: lo que dejó la tercera revisión de Fable») · reporteDelSistema: un cupo que vuelve a contar el reporte de
  // To'Latino; fusionar sin la marca; el archivo con él; la cola con el nombre de quien aplicó la fusión; la prueba sin su comprobación
  ['reporteDelSistema', 'apps/web/lib/reportar-contenido.ts', " and created_at > now() - interval '24 hours' and not by_system`", " and created_at > now() - interval '24 hours'`"],
  ['reporteDelSistema', 'apps/web/lib/moderacion.ts', "created_at >= $2 and not by_system`", "created_at >= $2`"],
  ['reporteDelSistema', RS, "interval '1 day' and not by_system`", "interval '1 day'`"],
  ['reporteDelSistema', F, "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', true", "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', false"],
  ['reporteDelSistema', X9, 'export const NO_ES_SUYA: Record<string, string> = { content_reports: " and not by_system" };', 'export const NO_ES_SUYA: Record<string, string> = {};'],
  ['reporteDelSistema', 'apps/web/lib/admin-colas.ts', "case when cr.by_system then null else nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), '') end as quien", "nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(left(u.last_name, 1), '')), '') as quien"],
  ['reporteDelSistema', 'apps/web/app/admin/Colas.tsx', `v: r0 ? (r0.by_system ? E2("To'Latino (automático)", "To'Latino (automatic)") : r0.by_business`, 'v: r0 ? (r0.by_business'],
  ['reporteDelSistema', F9, 'el archivo de quien aplicó la fusión no trae el reporte «coi»', 'el archivo de quien aplicó la fusión'],
  // fotosDespuesDelCommit: la purga vuelve a sacar fotos antes de su transacción, o dentro; sin almacén sigue; no las anota; un fallo sin su error;
  // el barrido sin el reintento; la base sin el índice de pendientes; la prueba sin su comprobación
  ['fotosDespuesDelCommit', P, '  const inicio = new Date();\n  const r = await tx(async (c)', '  const inicio = new Date();\n  await fotosFuera(await fotosDe(db(), cuenta, null));\n  const r = await tx(async (c)'],
  ['fotosDespuesDelCommit', P, '    return { ...x, fusionadas: F.length, cola: [...cola, ...x.cola] };', '    await sacarAnotadas([...cola, ...x.cola]);\n    return { ...x, fusionadas: F.length, cola: [] };'],
  ['fotosDespuesDelCommit', P, '  if (fotosL.length && !(await import("../medios")).mediosListos()) throw new Error("purga: el almacenamiento de fotos no está configurado (las fotos tienen que salir del almacén)");\n', ''],
  ['fotosDespuesDelCommit', P, '[run.id, JSON.stringify(fotosL)]', '[run.id, JSON.stringify([])]'],
  ['fotosDespuesDelCommit', P, 'update media_deletions set attempts = least(attempts + 1, 30000), last_error = $2::text', 'update media_deletions set last_error = $2::text'],
  ['fotosDespuesDelCommit', P, '  await B.uno("fotos", async () => { const r = await sacarAnotadas(null); if (r.fallidas) throw new Error(`${r.fallidas} foto(s) no salieron del almacén: se reintentan solas`); return r.hechas; });\n', ''],
  ['fotosDespuesDelCommit', 'packages/db/migrations/0246_fusion_tercera_revision.sql', 'on media_deletions (next_at, id) where done_at is null;', 'on media_deletions (next_at, id);'],
  ['fotosDespuesDelCommit', F9, 'la purga con una restauración a mitad no pierde fotos', 'la purga no pierde fotos'],
  // fusionSigueALaPersona (0246): sin dejar de contar lo que la que queda le dio a lo de la que se va; sin recalcular ese «útil»
  [FP, F, 'select n, p from com_votos_fusion_vuelta($1::uuid, $2::uuid)', 'select 0 as n, 0 as p'],
  [FP, F, '  const utilesVuelta = (await c.query(UTIL, [P.todo, P.va])).rowCount ?? 0;', '  const utilesVuelta = 0;'],
  [FP, MVV, "  if not fusion_en_curso(de, a) then raise exception 'com_votos_fusion_vuelta: solo dentro de la fusión de esa cuenta a esa otra'; end if;\n", ''],
  [FP, 'packages/db/migrations/0246_fusion_tercera_revision.sql', '    exit when s is null or n >= 20;', '    exit when s is null;'],
  // telefonoDeLaFusionada: la retención de los códigos puede pasar de 30 días; un borrado con otro plazo; fusionar una cuenta con su borrado pedido;
  // otra tabla «telefono» que la purga borra; la ayuda sin decirlo
  ['telefonoDeLaFusionada', 'packages/db/migrations/0134_mis_datos.sql', "('retener_codigos_dias', 1, 30, 7,", "('retener_codigos_dias', 1, 60, 7,"],
  ['telefonoDeLaFusionada', 'apps/web/lib/perfil.ts', "delete_at = now() + interval '30 days', delete_reason = $2", "delete_at = now() + interval '20 days', delete_reason = $2"],
  ['telefonoDeLaFusionada', F, "    if (x.borrar) return { ok: false, msg: `La cuenta que ${cual} tiene pedido su borrado (sus 30 días): la persona lo cancela entrando con esa cuenta antes de fusionar, o deja que se borre.` };\n", ''],
  ['telefonoDeLaFusionada', 'packages/db/mapa-de-datos.json', '"phone_messages": { "reglas": [ { "col": "phone_hash", "accion": "guardar", "porque": "envios", "telefono": true, "fusion": "no" } ] },', '"phone_messages": { "reglas": [ { "col": "phone_hash", "accion": "borrar", "telefono": true, "fusion": "no" } ] },'],
  ['telefonoDeLaFusionada', 'docs/ayuda/borrar-mi-cuenta.md', 'The sign-in codes sent to that number', 'The codes sent to that number'],
  // 29 nov (0248) · fotosDespuesDelCommit: el ancho de la maestra sin guardar, guardado después de borrarla o sin escribirlo en su fila; el barrido sin la
  // alerta; la alerta sin el tope de Configuración, una por foto, marcada aunque el aviso no quedó o sin ningún Admin, con el texto del almacén en el
  // aviso, o sin cerrarse; la base sin su tabla por corrida, con una columna a la persona o sin sus índices; Privacidad solo con la última corrida o sin
  // contarlas aparte; la prueba sin su comprobación
  ['fotosDespuesDelCommit', P, '      if (f.w != null && anotarAncho) await anotarAncho(f.w);\n', ''],
  ['fotosDespuesDelCommit', P, '      if (f.w != null && anotarAncho) await anotarAncho(f.w);\n    }\n    await borrarObjeto(clave);\n', '    }\n    await borrarObjeto(clave);\n    if (f.w != null && anotarAncho) await anotarAncho(f.w);\n'],
  ['fotosDespuesDelCommit', P, 'await fotosFuera([f], async (w) => { await db().query(`update media_deletions set w = $2::int where id = $1::bigint and w is null and done_at is null`, [f.cola, w]); });', 'await fotosFuera([f], async () => undefined);'],
  ['fotosDespuesDelCommit', P, '  await B.uno("fotosAlerta", () => alertarFotosAtascadas());\n', ''],
  ['fotosDespuesDelCommit', P, "where d.done_at is null and d.alert_id is null and d.attempts >= cfg_int('purga_foto_alerta_intentos')", 'where d.done_at is null and d.alert_id is null and d.attempts >= 10'],
  ['fotosDespuesDelCommit', P, 'group by a.id, p.user_id order by a.id limit $1::int', 'group by a.id, p.user_id, d.id order by a.id limit $1::int'],
  ['fotosDespuesDelCommit', P, '    if (malos) throw new Error(`${tpl}: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);\n', ''],
  ['fotosDespuesDelCommit', P, '      if (!equipo.length) throw new Error(`${tpl}: no hay ningún Admin activo a quien avisar; la alerta queda sin aviso y se reintenta en la vuelta siguiente`);\n', ''],
  ['fotosDespuesDelCommit', P, 'error: codigoDeError(x.error) }', 'error: x.error ?? "—" }'],
  ['fotosDespuesDelCommit', P, 'where a.closed_at is null and not exists (select 1 from media_deletions d where d.alert_id = a.id and d.done_at is null)', 'where false'],
  ['fotosDespuesDelCommit', M48, 'on media_deletion_alerts (run_id) where closed_at is null;', 'on media_deletion_alerts (run_id);'],
  ['fotosDespuesDelCommit', M48, '  run_id            bigint not null references purge_runs (id),   -- la corrida de la purga (su cuenta: la vencida o una fusionada)\n', '  run_id            bigint not null references purge_runs (id),   -- la corrida de la purga (su cuenta: la vencida o una fusionada)\n  user_id           uuid references users (id),\n'],
  ['fotosDespuesDelCommit', M48, 'on media_deletions (alert_id) where done_at is null;', 'on media_deletions (alert_id);'],
  ['fotosDespuesDelCommit', M48, "  ('purga_foto_alerta_intentos', 3, 100, 10,", "  ('purga_foto_alerta_veces', 3, 100, 10,"],
  ['fotosDespuesDelCommit', P, '        where q.user_id = $1::uuid`, [cuenta]).then((x) => x.rows[0]!),', '        where q.id = $2::bigint`, [cuenta]).then((x) => x.rows[0]!),'],
  ['fotosDespuesDelCommit', U3, '{fAlerta > 0 ? <A.AdminNote tone="bad"', '{false ? <A.AdminNote tone="bad"'],
  ['fotosDespuesDelCommit', U3, '"foto espera salir del almacén: el barrido la reintenta solo."', '"foto espera salir del almacén: el barrido las reintenta solo."'],
  ['fotosDespuesDelCommit', F9, 'las dos fotos que no salen van en UNA alerta de su purga', 'las dos fotos que no salen'],
  ['fotosDespuesDelCommit', F9, 'Privacidad cuenta las fotos de TODAS las corridas de la cuenta', 'Privacidad cuenta las fotos'],
  // Revisión de Fable de 1c6c077 · cerrar antes de leer las que hay que avisar; el aviso no marca una cerrada; solo desde el barrido.
  ['fotosDespuesDelCommit', P, 'where id = $1::bigint and notified_at is null and closed_at is null`', 'where id = $1::bigint and notified_at is null`'],
  ['fotosDespuesDelCommit', P, "  await db().query(\n    `update media_deletion_alerts a set closed_at = now(), close_notified_at = case when a.notified_at is null then now() end\n      where a.closed_at is null and not exists (select 1 from media_deletions d where d.alert_id = a.id and d.done_at is null)`);\n  // (2) Las abiertas sin aviso: un aviso por alerta a cada Admin.\n  const A = (await db().query<{ id: string; cuenta: string; n: number; intentos: number; error: string | null }>(\n    `select a.id::text, p.user_id::text as cuenta, count(d.id)::int as n, min(d.attempts)::int as intentos, (array_agg(d.last_error order by d.attempts desc, d.id))[1] as error\n       from media_deletion_alerts a join purge_runs p on p.id = a.run_id join media_deletions d on d.alert_id = a.id and d.done_at is null\n      where a.closed_at is null and a.notified_at is null group by a.id, p.user_id order by a.id limit $1::int`, [tanda])).rows;\n", "  // (2) Las abiertas sin aviso: un aviso por alerta a cada Admin.\n  const A = (await db().query<{ id: string; cuenta: string; n: number; intentos: number; error: string | null }>(\n    `select a.id::text, p.user_id::text as cuenta, count(d.id)::int as n, min(d.attempts)::int as intentos, (array_agg(d.last_error order by d.attempts desc, d.id))[1] as error\n       from media_deletion_alerts a join purge_runs p on p.id = a.run_id join media_deletions d on d.alert_id = a.id and d.done_at is null\n      where a.closed_at is null and a.notified_at is null group by a.id, p.user_id order by a.id limit $1::int`, [tanda])).rows;\n  await db().query(\n    `update media_deletion_alerts a set closed_at = now(), close_notified_at = case when a.notified_at is null then now() end\n      where a.closed_at is null and not exists (select 1 from media_deletions d where d.alert_id = a.id and d.done_at is null)`);\n"],
  ['fotosDespuesDelCommit', 'apps/web/lib/barrido.ts', '["datosPurga", async () => (await import("./datos/purgar")).purgarVencidas()],', '["datosPurga", async () => (await import("./datos/purgar")).purgarVencidas()],\n        ["fotosAlertaSuelta", async () => (await import("./datos/purgar")).alertarFotosAtascadas()],'],
  ['fotosDespuesDelCommit', 'apps/web/app/admin/acciones-comunidad.ts', '"use server";', '"use server";\nimport { purgarVencidas } from "@/lib/datos/purgar";\nexport async function purgarYa() { await purgarVencidas(); }'],
  // 29 nov (0254 · LAUNCH 9b «Fusión 0246: lo que queda de la tercera revisión de Fable») · fusionSigueALaPersona. La base: el voto a lo de su otra cuenta
  // vuelve a entrar; deja de contar solo entre D y H (sin la persona); com_votos_fusion solo con la que se va, o con los puntos solo en la autora de hoy;
  // la vuelta solo con la que queda
  [FP, MVA, "  if cuenta_que_queda(autor) = cuenta_que_queda(new.user_id) then raise exception 'lo propio no se vota'; end if;\n", ''],
  [FP, MVA, '      if fusion_en_curso(rv, ra) or fusion_en_curso(ra, rv) or rv = ra then', '      if fusion_en_curso(rv, ra) or fusion_en_curso(ra, rv) then'],
  [FP, MVF, '  persona := array(select de union all select f.id from fusionadas_en(de) f) || lado;', '  persona := array[de];'],
  // (0264) com_votos_fusion con los puntos solo en la autora de hoy (el primer «from unnest(persona) z (id)» de la 0264 es el de com_votos_fusion)
  [FP, MVF, "x.user_id::text, 'voto')), 0) from unnest(persona) z (id)) else 0 end), 0)::integer,", "x.user_id::text, 'voto')), 0) from unnest(lado) z (id)) else 0 end), 0)::integer,"],
  [FP, MVV, '  persona := lado || array(select a union all select f.id from fusionadas_en(a) f);', '  persona := lado || array[a];'],
  // la marca de las fusionadas sin purgar: el disparador en cualquier cuenta (también en las fusionadas) o sin mirar si ya están purgadas; el índice sin su
  // «where»
  [FP, M54, '  when (old.purged_at is null and new.purged_at is not null and new.merged_into is null) execute function users_purgada_fusionadas();', '  when (new.purged_at is not null) execute function users_purgada_fusionadas();'],
  [FP, M54, ' and x.purged_at is null and x.root_purged_at is null;\n  return null;', ' and x.root_purged_at is null;\n  return null;'],
  [FP, M54, 'on users (root_purged_at, id) where root_purged_at is not null and purged_at is null;', 'on users (root_purged_at, id);'],
  // el barrido: sin las fusionadas, leyéndolas sin su índice, purgando una raíz que no está purgada, o sin purgarlas
  [FP, P, '  await B.uno("fusionadas", () => purgarFusionadasSueltas());\n', ''],
  [FP, P, "    `select u.id::text, cuenta_que_queda(u.id)::text as raiz from users u\n      where u.root_purged_at is not null and u.purged_at is null", "    `select u.id::text, cuenta_que_queda(u.id)::text as raiz from users u\n      where u.status = 'merged' and u.purged_at is null"],
  [FP, P, 'select 1 from users where id = $1::uuid and purged_at is not null and merged_into is null for update', 'select 1 from users where id = $1::uuid for update'],
  [FP, P, '    const r = await purgarFusionadasDe(x.raiz);\n', '    const r = { fusionadas: 1 }; await marcarPurgadas(1);\n'],
  // revisión de Fable de 9440fc1 (M1): la señalada que no se purga, contada y callada (quedaría para siempre ocupando el cupo); y sin saltar la que ya
  // purgó su misma raíz (en cadena, la segunda lanzaría)
  [FP, P, '    if (r.fusionadas === 0) throw new Error(', '    if (r.fusionadas === 0 && false) throw new Error('],
  [FP, P, "    if ((await db().query<{ p: boolean }>(`select purged_at is not null as p from users where id = $1::uuid`, [x.id])).rows[0]?.p) return;\n", ''],
  // revisión de Fable (M2): los candados pts:<cuenta> de la persona sin su orden
  [FP, MVF, "\n  persona := array(select z from unnest(persona) z order by 1); -- revisión de Fable (M2): los candados pts:<cuenta> en orden de id, como pts_revertir_objetivo\n  with x as (", '\n  with x as ('],
  // fusionar: el «útil» de la cadena otra vez solo entre las dos cuentas
  [FP, F, '  const utiles = (await c.query(UTIL, [P.todo, ladoQueda])).rowCount ?? 0;', '  const utiles = (await c.query(UTIL, [[o.desde], [o.hacia]])).rowCount ?? 0;'],
  // la app: votar, reportar una reseña o reportar lo de la Comunidad de su otra cuenta
  [FP, HI, VOTA, ''],
  [FP, RS, RESE, ''],
  [FP, MO, MODE, ''],
  [FP, MO, 'cuenta_que_queda(cm.author_user_id) = cuenta_que_queda($1::uuid) as suyo', 'false as suyo'],
  // la prueba sin su comprobación
  [FP, F9, 'en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', 'en cadena, los votos'],
  [FP, F9, 'el barrido termina la purga de las fusionadas que quedaron', 'el barrido purga'],
  // reporteDelSistema: el «coi» otra vez a nombre de otra cuenta (la que queda), no de la fusionada; la prueba sin su comprobación
  ['reporteDelSistema', F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $2::uuid, 'coi',"],
  ['reporteDelSistema', F9, 'quien aplicó la fusión reporta aparte la reseña de conflicto de interés', 'quien aplicó la fusión reporta'],
  // fotosDespuesDelCommit: la purga de las fusionadas sueltas saca las fotos dentro de su transacción
  ['fotosDespuesDelCommit', P, '    return { fusionadas: F.length, pendientes, fotos, cola };', '    await sacarAnotadas(cola);\n    return { fusionadas: F.length, pendientes, fotos, cola: [] as string[] };'],
  // purgaYFusionConIndice: el barrido de las fusionadas en otro orden (no el del índice) o el índice por otra columna; el «útil» de la persona sin su índice
  ['purgaYFusionConIndice', P, '      order by u.root_purged_at, u.id limit $1::int`, [tanda, vistos])).rows', '      order by u.id limit $1::int`, [tanda, vistos])).rows'],
  ['purgaYFusionConIndice', M54, 'on users (root_purged_at, id) where root_purged_at is not null and purged_at is null;', 'on users (id) where root_purged_at is not null and purged_at is null;'],
  ['purgaYFusionConIndice', F, 'where r.user_id = any ($2::uuid[]) and exists', 'where r.user_id::text = any ($2::text[]) and exists'],
  // barridoUnoPorUno (D): porTandas con lo visto a la base como llaves y un idDe que no es la id, sin su clave
  ['barridoUnoPorUno', P, '  }, { clave: (x) => x.id });\n  B.fin();\n  return out;', '  });\n  B.fin();\n  return out;'],
  ['barridoUnoPorUno', 'apps/web/lib/reportes.ts', '  }, { clave: (r) => r.id });', '  });'],
  // 29 nov (0256 · LAUNCH 9b «Fusión 0254: lo que queda», (1), y M3) · fusionSigueALaPersona (8). La base: seguir a su otra cuenta, la mejor respuesta de su
  // otra cuenta, el autor nuevo con la cuenta sola, revertir sin el orden de los candados; CON_LA_OTRA con la cuenta que queda sola; la app sin cada
  // rechazo (seguir, bloquear, silenciar, «Me sirvió», «útil»), suOtraCuenta con la misma cuenta, «Útil» que vuelve atrás sin decir nada, revertir en el
  // autor de ahora; la prueba sin su comprobación.
  [FP, M56, "    if cuenta_que_queda(new.target_id::uuid) = cuenta_que_queda(new.follower_user_id) then raise exception 'nadie se sigue a sí mismo'; end if;\n", ''],
  [FP, M56, " or cuenta_que_queda(r.author_user_id) = cuenta_que_queda(new.author_user_id) then raise exception 'la mejor respuesta es de otra persona'", " then raise exception 'la mejor respuesta es de otra persona'"],
  [FP, M56, 'and k.author_user_id = any (p)) then', 'and k.author_user_id = new.author_user_id) then'],
  [FP, M56, 'from unnest(sus_cuentas(cuenta_que_queda(uid))) x order by 1 loop', 'from unnest(sus_cuentas(cuenta_que_queda(uid))) x loop'],
  [FP, F, 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;', 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || array[x.${col}::text])`;'],
  [FP, M56, '  p := array(select r union all select f.id from fusionadas_en(r) f);', '  p := array[r];'],
  [FP, VE, "    if (await suOtraCuenta(c, userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se sigue.\", \"That's your other account, the one To'Latino merged into this one: you can't follow it.\");\n", ''],
  [FP, VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se bloquea.\", \"That's your other account, the one To'Latino merged into this one: you can't block it.\");\n", ''],
  [FP, VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se silencia.\", \"That's your other account, the one To'Latino merged into this one: you can't mute it.\");\n", ''],
  [FP, VE, '`select cuenta_que_queda($2::uuid) = cuenta_que_queda($1::uuid) as s`', '`select $2::uuid = $1::uuid as s`'],
  [FP, HI, "    if ((await c.query<{ s: boolean | null }>(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s`, [cm.autor, userId])).rows[0]?.s)\n      return no(\"Esa respuesta es de tu otra cuenta, la que To'Latino juntó con esta: marca la de un vecino.\", \"That answer is from your other account, the one To'Latino merged into this one: mark a neighbor's answer.\");\n", ''],
  [FP, RS, "    if (r.suya && !r.ya) return { ok: false as const, msg: { es: \"Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: la marcan los demás.\", en: \"That review is from your other account, the one To'Latino merged into this one: others mark it.\" } };\n", ''],
  [FP, RZ, ' else if (x && !x.ok) avisar(es ? x.msg.es : x.msg.en);', ''],
  [FP, PU, 'select pts_revertir_persona($1::uuid, $2, $3, $4) as n', 'select pts_revertir($1::uuid, $2, $3, $4) as n'],
  [FP, F9, "en cadena (0256), lo que alguien de la persona de la que queda", "en cadena, lo de la persona"],
  [FP, F9, "los puntos del tercero se revierten en la cuenta que los recibió", "los puntos del tercero"],
  // (revisión de la 0256) la copia de los bloqueos sin el resto de la persona, en cada mitad; la prueba sin su comprobación
  [FP, F, '\n         and cuenta_que_queda(b.target_user_id) not in ($1::uuid, $2::uuid)\n       union', '\n       union'],
  [FP, F, '\n         and cuenta_que_queda(b.user_id) not in ($1::uuid, $2::uuid)\n     on conflict do nothing', '\n     on conflict do nothing'],
  [FP, F9, "en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona", "en cadena, los bloqueos"],
  // 30 nov (0264 · LAUNCH 9b «Lo que la fusión todavía no deja de contar», (1)–(4)) · fusionSigueALaPersona (9). (1) El seguimiento: sin su check, que
  // termina sin mirar, que vuelve, que la cuenta lo terminado al borrarlo; com_perfil_recalcular que cuenta lo terminado; persona_una_vez que no prefiere a
  // la que queda, que borra en vez de cambiar el estado, sin la cifra del tercero; sin el disparador de users; una lectura de la app sin «ended_at is null».
  [FP, M64, "    alter table follows add constraint follows_fin_ck check ((ended_at is null) = (ended_reason is null) and (ended_reason is null or ended_reason = 'fusion')) not valid;\n", ''],
  [FP, M64, "  raise exception 'un seguimiento solo termina si es de la misma persona o si la persona lo cuenta dos veces (fusión de cuentas)';\n", '  return new;\n'],
  [FP, M64, "  if old.ended_at is not null then raise exception 'un seguimiento terminado no vuelve ni cambia'; end if;\n", ''],
  [FP, MFC, "  if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' and old.ended_at is null then", "  if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then"],
  [FS, MPR, "following_n = (select count(*)::int from follows f where f.follower_user_id = uid and f.target_kind = 'user' and f.ended_at is null),", "following_n = (select count(*)::int from follows f where f.follower_user_id = uid and f.target_kind = 'user'),"],
  [FP, MPV, 'row_number() over (partition by f.follower_user_id order by f.target_id = raiz::text desc, f.created_at, f.target_id) as k', 'row_number() over (partition by f.follower_user_id order by f.created_at, f.target_id) as k'],
  [FP, MPV, "update follows f set ended_at = now(), ended_reason = 'fusion' from fin", 'delete from follows f using fin'],
  [FP, MPV, "  update community_profiles p set following_n = greatest(p.following_n - z.n, 0)\n", "  update community_profiles p set following_n = greatest(p.following_n, 0)\n"],
  [FP, M64, 'create trigger users_fusionada_una_vez after update of merged_into on users for each row\n  when (old.merged_into is null and new.merged_into is not null)', "create trigger users_fusionada_una_vez after update of status on users for each row\n  when (new.status = 'merged')"],
  [FP, 'apps/web/lib/mi-cuenta.ts', '(select count(*)::int from follows where follower_user_id = $1 and ended_at is null) as sigues,', '(select count(*)::int from follows where follower_user_id = $1) as sigues,'],
  [FP, 'apps/web/lib/novedades.ts', "(select count(*)::int from follows f where f.target_kind = 'business' and f.target_id = b.id and f.ended_at is null) as seguidores", "(select count(*)::int from follows f where f.target_kind = 'business' and f.target_id = b.id) as seguidores"],
  [FP, 'apps/web/lib/vecinos.ts', "where f.follower_user_id = $1 and f.target_kind = 'user' and f.ended_at is null and ${VISIBLE(\"u\", \"$1\")}", "where f.follower_user_id = $1 and f.target_kind = 'user' and ${VISIBLE(\"u\", \"$1\")}"],
  [FP, 'apps/web/lib/negocio-cambios.ts', "from follows where target_kind = 'business' and target_id = $2 and ended_at is null\n", "from follows where target_kind = 'business' and target_id = $2\n"],
  [FP, 'apps/web/lib/admin-vecinos.ts', "where f.follower_user_id = $1 and f.target_kind = 'user' and f.ended_at is null order by f.created_at desc limit 50)", "where f.follower_user_id = $1 and f.target_kind = 'user' and f.ended_at is not null order by f.created_at desc limit 50)"],
  // (2) Los votos: el voto doble que deja de contar sin la otra cuenta de la persona; la regla del mismo dispositivo que mira a la persona; com_votar sin dejar
  // de contar el otro o sin devolver sus puntos; persona_una_vez que no prefiere el de la que queda, sin devolver los puntos o sin el «útil»; «útil» con todas
  // las marcas.
  [FP, MVA, "        if exists (select 1 from com_votes o where o.target_kind = old.target_kind and o.target_id = old.target_id and o.user_id = rp) then\n          new.updated_at := now();\n          return new;\n        end if;\n", ''],
  // (medido) el «existe» por el índice de lo votado (todos sus votos) en vez de la llave, una por cuenta de la persona; lo mismo en persona_una_vez
  [FP, MPV, "from destinos d cross join unnest(cu) p (id) join follows f on f.follower_user_id = p.id and f.target_kind = d.target_kind", "from destinos d join follows f on f.follower_user_id = any (cu) and f.target_kind = d.target_kind"],
  [FP, M64, "if exists (select 1 from follows y where y.follower_user_id = new.follower_user_id and y.target_kind = 'user' and y.target_id = z::text and y.ended_at is null)", "if exists (select 1 from follows y where y.follower_user_id = new.follower_user_id and y.target_kind = 'user' and y.target_id = any (persona_de(rt)::text[]) and y.ended_at is null)"],
  [FP, MVA, "not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv\n                                 and o.target_kind", "not exists (select 1 from com_votes o where true\n                                 and o.target_kind"],
  [FP, M64, 'where o.target_kind = k and o.target_id = t and o.user_id = any (otras) and o.counted returning o.user_id, o.v', 'where o.target_kind = k and o.target_id = t and o.user_id = any (otras) and false returning o.user_id, o.v'],
  [FP, M64, "          perform pts_revertir_persona(autor, 'com_vote', k || ':' || t || ':' || z.u::text, 'voto');\n", ''],
  [FP, MPV, 'row_number() over (partition by v.target_kind, v.target_id order by v.user_id = raiz desc, v.created_at, v.user_id) as k', 'row_number() over (partition by v.target_kind, v.target_id order by v.created_at, v.user_id) as k'],
  [FP, MPV, "    perform pts_revertir_persona(r.autor, 'com_vote', r.k || ':' || r.i || ':' || r.u::text, 'voto');\n", ''],
  [FP, MPV, 'where w.id in (select h.review_id from review_helpful h where h.user_id = any (otras)) and not (w.user_id = any (cu)) and w.helpful_count <> reviews_utiles(w.id);', 'where false;'],
  [FP, MRU, '+ (select count(distinct m.raiz) from m where not exists (select 1 from h x where x.user_id = m.raiz)))::integer', '+ (select count(*) from m))::integer'],
  [FP, M64, '                                              union all select u.id, f.nivel + 1 from f join users u on u.merged_into = f.id where f.nivel < 20)\n               select r union select f.id from f);', '                                              union all select u.id, f.nivel + 1 from f join users u on u.merged_into = f.id)\n               select r union select f.id from f);'],
  // (4) La primera recomendación: sin revisarla en la fusión o en persona_una_vez, revertida aunque nunca juntó 3 con el voto de la persona, los candados al
  // revés; primeraRecomendacion que la vuelve a dar tras cualquier reverso.
  [FP, MVF, '  pp := pp + pts_primera_rec_revisar(tk, ti, tu);\n', ''],
  [FP, MPV, '  perform pts_primera_rec_revisar(xk, xi, xu);\n', ''],
  [FP, M64, '      if n < 3 and n + q >= 3 then t := t + pts_revertir(e.user_id, e.ref_kind, e.ref_id, \'fusion\'); end if;', '      if n < 3 then t := t + pts_revertir(e.user_id, e.ref_kind, e.ref_id, \'fusion\'); end if;'],
  [FP, M64, "      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.user_id::text, 0));\n      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.ref_id, 0));\n", "      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.ref_id, 0));\n      perform pg_advisory_xact_lock(hashtextextended('pts:' || e.user_id::text, 0));\n"],
  [FP, PU, "(select case when e.motive = 'reverso' and e.reason = 'fusion' then e.id::text end from points_entries e", "(select case when e.motive = 'reverso' then e.id::text end from points_entries e"],
  // 30 nov (0264, revisión de Fable) · M3: la cadena solo en la cuenta de ahora, o sumar en la de ahora; M1: volver a verse devuelve el asiento de un voto sin
  // mirar si cuenta, o el +50 sin sus 3 votos; M2: com_votar sin el voto callado de la persona, sin pedir que el suyo cuente, y la base que lo deja contar sin
  // mirar el teléfono; M4: dejar de seguir borra el terminado; M7: una aparición sin el estado aunque otra del mismo alias lo tenga, una función de la base de
  // la lista que cambia su lectura, otra función nueva que lee follows sin el estado.
  [FP, PU, "where e.user_id = any (sus_cuentas(cuenta_que_queda($3::uuid))::uuid[]) and e.ref_kind = $1", "where e.user_id = $3::uuid and e.ref_kind = $1"],
  [FP, PU, '  if (!ya.rev) return sumar(c, autor, "primera_rec", ref, obj, "rec");', '  if (!ya.rev || true) return sumar(c, autor, "primera_rec", ref, obj, "rec");'],
  // (revisión de Fable R1, R2, R3) la +50 que vuelve al levantarse otra vez solo con 3 votos (la ganada limpia no vuelve); al cambiar de signo sin mirar si el
  // suyo podrá contar (ni lo propio ni el teléfono); la +50 de vuelta sin su reverso de la persona ni encadenada a él
  [FP, M64, '        continue when n < 3 and n + q >= 3;\n', '        continue when n < 3;\n'],
  [FP, M64, '    toca := rv is distinct from cuenta_que_queda(autor);\n', '    toca := true;\n'],
  [FP, M64, '      toca := not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv and o.target_kind = k and o.target_id = t and o.device = dv and o.user_id <> u);\n', ''],
  [FP, M64, " and e.user_id = any (persona_de(uid))\n", "\n"],
  [FP, M64, "date_trunc('month', dia)::date, coalesce(ult.id, rev), dia);", "date_trunc('month', dia)::date, ult.id, dia);"],
  [FP, M64, "                                    and v.user_id = split_part(e.ref_id, ':', 3)::uuid and v.v = 1 and v.counted);", "                                    and v.user_id = split_part(e.ref_id, ':', 3)::uuid);"],

  [FP, M64, '  toca := (ya is null and cuenta) or (ya = v and not cuenta);', '  toca := (ya is null and cuenta);'],
  [FP, M64, '    update com_votes set v = com_votar.v, counted = counted or (qu is not null) where target_kind = k and target_id = t and user_id = u;', '    update com_votes set v = com_votar.v where target_kind = k and target_id = t and user_id = u;'],
  [FP, MVA, "          existe := exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv\n", "          existe := false and exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv\n"],
  [FP, VE, "`delete from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2 and ended_at is null`", "`delete from follows where follower_user_id = $1 and target_kind = 'user' and target_id = $2`"],
  [FP, 'apps/web/lib/novedades.ts', "`delete from follows where follower_user_id = $1 and target_kind = 'business' and target_id = $2 and ended_at is null`", "`delete from follows where follower_user_id = $1 and target_kind = 'business' and target_id = $2`"],
  [FP, VE, "exists (select 1 from follows f where f.follower_user_id = $1 and f.target_kind = 'user' and f.target_id = u.id::text and f.ended_at is null) as yo_sigo,", "exists (select 1 from follows f where f.follower_user_id = $1 and f.target_kind = 'user' and f.target_id = u.id::text) as yo_sigo,"],
  [FP, 'packages/db/migrations/0187_mensajes_vecinos_fotos_traduccion.sql', "from follows f where f.follower_user_id = otro and f.target_kind = 'user' and f.target_id = new.sender_user_id::text)", "from follows f where f.follower_user_id = otro and f.target_id = new.sender_user_id::text)"],
  [FP, 'packages/db/migrations/0178_ofertas_productos.sql', "from follows f where f.follower_user_id = usr and f.target_kind = 'business' and f.target_id = p.business_id)", "from follows f where f.target_kind = 'business' and f.target_id = p.business_id)"],
  // la prueba sin su comprobación
  [FP, F9, '(1) la purga sigue cuadrando', '(1) la purga'],
  [FP, F9, '(2) la misma persona votó dos veces lo de un tercero', '(2) los votos'],
];
const crear = [
  // 30 nov (0264, revisión de Fable M7) · fusionSigueALaPersona: una migración nueva con una función que lee follows sin «ended_at is null» (no está en la lista)
  [FP, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function zz_sigue(a uuid, b uuid) returns boolean language sql stable as $$\n  select exists (select 1 from follows f where f.follower_user_id = a and f.target_kind = 'user' and f.target_id = b::text)\n$$;\ncommit;\n"],
  // fusionMueveLoQueDice: una migración nueva vuelve a la versión de la 0098 (sin la excepción); otra pone un disparador que no deja actualizar una
  // tabla «mover»; otro archivo de la app enciende tl.fusion
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function com_comments_forma() returns trigger language plpgsql as $$\nbegin\n  if tg_op = 'UPDATE' then\n    if (new.post_id, new.parent_id, new.reply_to_id, new.author_user_id) is distinct from (old.post_id, old.parent_id, old.reply_to_id, old.author_user_id) then\n      raise exception 'un comentario no cambia de publicación, de hilo ni de autor';\n    end if;\n    return new;\n  end if;\n  return new;\nend $$;\ncommit;\n"],
  [FM, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function zz_favoritos() returns trigger language plpgsql as $$\nbegin\n  raise exception 'un guardado no cambia';\nend $$;\ncreate trigger zz_favoritos before update on favorites for each row execute function zz_favoritos();\ncommit;\n"],
  [FM, 'apps/web/lib/zzfusion.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const abrir = (c: PoolClient) => c.query(\"select set_config('tl.fusion', 'x', true)\");\n"],
  // fusionSinFilasImposibles: una migración nueva devuelve follows_comunidad a contar solo al insertar y al borrar
  [FS, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ndrop trigger if exists follows_comunidad on follows;\ncreate trigger follows_comunidad after insert or delete on follows for each row execute function follows_comunidad();\ncommit;\n"],
  // fusionSigueALaPersona: una migración nueva devuelve follows_comunidad a sumar por fila al cambiar a quién se sigue; otra acción sanciona sin convertir el error
  [FP, 'packages/db/migrations/9999_zzfusion.sql', "begin;\ncreate or replace function follows_comunidad() returns trigger language plpgsql as $$\nbegin\n  if tg_op = 'UPDATE' and fusion_en_curso(old.follower_user_id, new.follower_user_id) then return null; end if;\n  return null;\nend $$;\ncommit;\n"],
  [FP, 'apps/web/app/admin/zzsancion.ts', "\"use server\";\nimport { tx } from \"@/lib/db\";\nimport { aplicarSancion } from \"@/lib/apelaciones\";\nexport async function zz(id: string) { return tx((c) => aplicarSancion(c, { userId: id, ciudad: null, kind: \"adv\", motivo: \"x\", staffId: id })); }\n"],
  // purgaConMarca: otro archivo pone la marca
  [PM, 'apps/web/lib/zzpurga.ts', "import \"server-only\";\nimport type { PoolClient } from \"pg\";\nexport const marcar = (c: PoolClient, id: string) => c.query(\"update users set purged_at = now() where id = $1\", [id]);\n"],
  // 29 nov (0246) · reporteDelSistema: otra cuenta de los reportes de una persona sin «and not by_system»; otro archivo abre un reporte de To'Latino.
  // telefonoDeLaFusionada: un borrado de cuenta con otro plazo.
  ['reporteDelSistema', 'apps/web/lib/zzreportes.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport const n = (u: string) => db().query(`select count(*)::int as n from content_reports where reporter_user_id = $1 and created_at > now() - interval '1 day'`, [u]);\n"],
  ['reporteDelSistema', 'apps/web/lib/zzreportes.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport const r = (u: string, id: string) => db().query(`insert into content_reports (target_kind, target_id, reporter_user_id, reason, by_system) values ('review', $2, $1, 'otro', true)`, [u, id]);\n"],
  ['telefonoDeLaFusionada', 'apps/web/lib/zzborrar.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport const b = (u: string) => db().query(`update users set delete_at = now() + interval '45 days' where id = $1`, [u]);\n"],
  // 29 nov (0254) · fusionSigueALaPersona: la app escribe root_purged_at (solo la base lo pone). barridoUnoPorUno (D): un barrido nuevo sin su clave.
  [FP, 'apps/web/lib/zzraiz.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport const r = (u: string) => db().query(`update users set root_purged_at = now() where id = $1`, [u]);\n"],
  // 29 nov (0256) · otro archivo revierte puntos en una sola cuenta (pts_revertir): si lo votado pasó a otra cuenta de la persona, no encuentra el asiento.
  [FP, 'apps/web/lib/zzpuntos.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport const r = (u: string, id: string) => db().query(`select pts_revertir($1::uuid, 'com_vote', $2, 'voto') as n`, [u, id]);\n"],
  ['barridoUnoPorUno', 'apps/web/lib/zzbarrido.ts', "import \"server-only\";\nimport { db } from \"./db\";\nexport async function barrerZz() {\n  const U = await import(\"./barrido-uno\"), B = new U.Fallos(\"zz\");\n  await U.porTandas(B, 50, async (vistos) => (await db().query<{ id: string }>(`select id::text from users where not (id = any($1::uuid[])) order by users.id limit 50`, [vistos])).rows, (x) => `cuenta ${x.id}`, async () => undefined);\n  B.fin();\n}\n"],
];
// fusion9b contra la base: [archivo, texto, reemplazo, lo que fusion9b debe decir al fallar, sección de fusion9b donde sale esa comprobación]
// 29 nov · LA SECCIÓN: el último elemento de cada caso («0», «1», «2», «2b», «3», «4» o «5»: los encabezados «N ·» que imprime fusion9b) es la sección
// donde sale la comprobación cuyo mensaje se espera. fusion9b corre con `--solo <sección>`: esa sección y las anteriores que necesita (comparten
// una transacción y su estado) y se detiene (la 5, que no necesita nada, corre sola). Antes cada caso corría fusion9b ENTERO (~4,7 s); ahora solo hasta
// ahí (~0,7 a ~3,9 s). Para un caso NUEVO: ponle al final la sección donde aparece su mensaje en la salida de `node pruebas/e2e/fusion9b.cjs`.
// Sin sección, el caso corre fusion9b entero (siempre vale, solo es más lento). Una sección equivocada no pasa en silencio: fusion9b se detiene antes
// de la comprobación, el mensaje no sale y el caso cae («falló con otra cosa»). El caso sigue exigiendo que fusion9b falle Y diga su mensaje.
const casosBase = [
  // una tabla del mapa sin su caso en la prueba
  [F9, "  'early_access.user_id': async (x) =>", "  'zz_early_access.user_id': async (x) =>", 'cada fila «mover» del mapa tiene su caso en esta prueba; faltan: early_access.user_id', '0'],
  // el autoseguimiento otra vez: fusionar mueve el seguimiento a la cuenta que queda (la base lo rechaza: la fusión entera falla)
  [F, "then x.target_id = any ${PERSONA_TXT(\"follower_user_id\")} or com_bloqueados(", "then com_bloqueados(", 'nadie se sigue a sí mismo', '2'],
  // una relación sin decidir (la columna del enlace de la lista de acceso)
  [F, '  "early_access.user_id": { columnas: { source_code: NADIE } },\n', '', 'sin decidir: early_access.user_id → source_code', '0'],
  // la reseña del propio negocio se mueve
  [F, 'business_id: { queda: SU_NEGOCIO("business_id"), regla: "la reseña del dueño (o de su equipo) a su propio negocio: conflicto de interés (motivo «coi» de Reportar una reseña)" },', 'business_id: NEGOCIO_PASA,', '✗ reviews.user_id: se queda en la fusionada: reseña del negocio de la cuenta que queda', '2'],
  // fusionar fuera de una transacción no lo mira
  [F, '  if (!xa || xa !== xb) throw new Error("fusionar: va dentro de una transacción (tx); fuera de una, cada paso se confirmaría solo y la fusión podría quedar a medias. No se movió nada.");\n', '', '✗ fusionar sin transacción lanza un error claro antes de nada', '5'],
  // 29 nov · sin recalcular las cifras de la Comunidad al final (dentro de la fusión no se suman por fila); sin copiar los bloqueos; fusionando a la dueña
  [F, "[o.desde, o.hacia])).rowCount ?? 0;", "[o.hacia, o.hacia])).rowCount ?? 0;", '✗ fusionar copia 2 bloqueos de D a H', '2'],
  [F, "  if (neg) return { ok: false, msg: `La cuenta que se va es dueña o del equipo de «${neg}»: transfiere el negocio (o quítale el acceso en Equipo) antes de fusionar.` };\n", '', '✗ la dueña de un negocio no se fusiona', '2'],
  // 29 nov (0244) · los seguidores no pasan; pasa uno con un bloqueo con la que queda (la base lo rechaza: la fusión entera falla) o una fusionada;
  // los votos de la que se va siguen contando; la reseña de conflicto de interés sin su reporte; una cuenta que se está borrando se fusiona
  [F, "where x.target_kind = 'user' and x.target_id = $1::text and x.follower_user_id <> $2::uuid", "where false and x.target_kind = 'user' and x.target_id = $1::text and x.follower_user_id <> $2::uuid", '✗ X seguía a la cuenta que se va: ahora sigue a la que queda', '2b'],
  [F, '\n        and not com_bloqueados(x.follower_user_id, $2::uuid)', '', 'hay un bloqueo entre las dos personas', '2'],
  [F, "\n        and not exists (select 1 from users m where m.id = x.follower_user_id and m.status = 'merged')", '', '✗ quien no pasa sigue a la fusionada, tal cual', '2b'],
  [F, 'select n, p from com_votos_fusion($1::uuid, $2::uuid)', 'select 0 as n, 0 as p where $1::uuid is not null and $2::uuid is not null', '✗ los votos de D a lo de H dejan de contar en sus cifras', '2b'],
  [F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $1::uuid, 'otro',", '✗ la reseña de conflicto de interés que se quedó abre un reporte «coi»', '2b'],
  [F, '    if (x.status === "deleted_pending") return { ok: false, msg: `La cuenta que ${cual} se está borrando (30 días de gracia, por el equipo): restáurala en Usuarios 360° antes de fusionar, o deja que se borre.` };\n', '', '✗ la cuenta que se va se está borrando (equipo)', '2'],
  [F, "    if (x.borrar) return { ok: false, msg: `La cuenta que ${cual} tiene pedido su borrado (sus 30 días): la persona lo cancela entrando con esa cuenta antes de fusionar, o deja que se borre.` };\n", '', '✗ la cuenta que queda pidió su borrado', '2'],
  // el archivo sin las fusionadas o con sus partes vacías; la sanción a la fusionada se aplica (muda)
  [X9, 'of [cuenta, ...fusionadas].entries()', 'of [cuenta].entries()', '✗ el archivo de la que queda trae lo de sus fusionadas', '2b'],
  [X9, '      if (q.siHay && !s.filas && !s.fuera) { p1 = null; actual = []; continue; }\n', '', '✗ de las fusionadas solo salen las partes que traen algo', '2b'],
  [AP, '  if (u?.status === "merged") {', '  if (u?.status === "fusionada") {', '✗ aplicarSancion a la fusionada falla claro', '2b'],
  // seguridad: la cuenta sancionada se fusiona (la que se va; la que queda con una sanción de la Comunidad que el estado de la cuenta no dice)
  [F, '  if (d.sancion) return { ok: false, msg: "La cuenta que se va tiene una sanción activa: resuélvela (o espera a que venza) antes de fusionar." };\n', '', '✗ la cuenta que se va silenciada no se fusiona y nada se movió', '2'],
  [F, "                           and x.kind in ('mute7', 'nopub', 'susp14', 'ban'))) as sancion", "                           and false)) as sancion", '✗ la cuenta que queda con una sanción viva de la Comunidad no se fusiona', '2'],
  // sin recalcular user_stats_cache
  [F, "  await c.query(`select user_stats_refresh($1::uuid), user_stats_refresh($2::uuid)`, [o.desde, o.hacia]);\n", '', '✗ user_stats_cache de D y H ya es lo que calcula user_stats_refresh', '3'],
  // 29 nov (0246) · el reporte «coi» sin la marca de To'Latino; el archivo con él; el cupo que lo cuenta; lo que H le dio a lo de D sigue contando
  // (votos, «útil»); la purga que saca fotos antes de su transacción; la foto que no sale queda hecha en silencio
  [F, "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', true", "'Fusión de cuentas: reseña de la cuenta fusionada a un negocio de la cuenta que quedó (la misma persona).', false", "✗ el reporte «coi» que abrió la fusión es de To'Latino"],
  [X9, 'export const NO_ES_SUYA: Record<string, string> = { content_reports: " and not by_system" };', 'export const NO_ES_SUYA: Record<string, string> = {};', '✗ el archivo de quien aplicó la fusión no trae el reporte «coi»'],
  ['apps/web/lib/reportar-contenido.ts', " and created_at > now() - interval '24 hours' and not by_system`", " and created_at > now() - interval '24 hours'`", "✗ el reporte «coi» de To'Latino no cuenta en el cupo"],
  [F, 'select n, p from com_votos_fusion_vuelta($1::uuid, $2::uuid)', 'select 0 as n, 0 as p where $1::uuid is not null and $2::uuid is not null', '✗ los votos de la que queda a lo de la que se va que se quedó en la fusionada dejan de contar'],
  [F, '  const utilesVuelta = (await c.query(UTIL, [P.todo, P.va])).rowCount ?? 0;', '  const utilesVuelta = 0;', '✗ el «útil» de la que queda (y de su otra fusionada) a la reseña de la que se va deja de contar', '2b'],
  [P, '  const inicio = new Date();\n  const r = await tx(async (c)', '  const inicio = new Date();\n  await fotosFuera(await fotosDe(db(), cuenta, null));\n  const r = await tx(async (c)', '✗ la purga con una restauración a mitad no pierde fotos'],
  [P, 'update media_deletions set attempts = least(attempts + 1, 30000), last_error = $2::text, next_at', 'update media_deletions set done_at = now(), last_error = $2::text, next_at', '✗ la foto que el almacén no dejó borrar queda anotada con su error para reintentar'],
  // 29 nov (0248) · el ancho de la maestra sin guardar antes de borrarla (el reintento deja la variante de ese ancho); con un almacén que no contesta al
  // leerla, el ancho nulo y la maestra fuera; sin ningún Admin, la alerta marcada; un aviso que no quedó, marcado; unaVez por vuelta (repite a quien ya lo
  // tiene); un aviso por foto; el texto del almacén en el aviso; la que no se cierra; Privacidad solo con la última corrida o sin contarlas aparte
  [P, '      if (f.w != null && anotarAncho) await anotarAncho(f.w);\n', '', '✗ el reintento con el ancho nulo saca también la variante del ancho de la maestra', '2b'],
  [FV, '  const b = await leerSiHay(clave);\n', '  const b = await leerObjeto(clave).catch(() => null);\n', '✗ un almacén que no contesta al leer la maestra no borra nada en ese intento', '2b'],
  [P, '      if (!equipo.length) throw new Error(`${tpl}: no hay ningún Admin activo a quien avisar; la alerta queda sin aviso y se reintenta en la vuelta siguiente`);\n', '', '✗ sin ningún Admin activo, la alerta no se marca como avisada', '2b'],
  [P, '    if (malos) throw new Error(`${tpl}: ${malos} de ${equipo.length} avisos al equipo no quedaron (se reintenta en la vuelta siguiente)`);\n', '', '✗ un Admin cuyo aviso no quedó: la alerta no se marca', '2b'],
  [P, '`purga_fotos:${x.id}`);', '`purga_fotos:${x.id}:${Date.now()}`);', '✗ un Admin cuyo aviso no quedó: la alerta no se marca', '2b'],
  [P, 'group by a.id, p.user_id order by a.id limit $1::int', 'group by a.id, p.user_id, d.id order by a.id limit $1::int', '✗ las dos fotos que no salen van en UNA alerta de su purga', '2b'],
  [P, 'error: codigoDeError(x.error) }', 'error: x.error ?? "—" }', '✗ las dos fotos que no salen van en UNA alerta de su purga', '2b'],
  [P, 'update media_deletion_alerts a set closed_at = now(), close_notified_at', 'update media_deletion_alerts a set closed_at = null, close_notified_at', '✗ la alerta sigue abierta mientras quede una foto y se cierra sola cuando sale la última', '2b'],
  [P, '        where q.user_id = $1::uuid`, [cuenta]).then((x) => x.rows[0]!),', '        where q.id = (select z.id from purge_runs z where z.user_id = $1::uuid order by z.finished_at desc limit 1)`, [cuenta]).then((x) => x.rows[0]!),', '✗ Privacidad cuenta las fotos de TODAS las corridas de la cuenta', '2b'],
  [P, '(count(d.id) filter (where d.alert_id is not null))::int as "fotosAlerta"', '0 as "fotosAlerta"', '✗ Privacidad cuenta aparte las fotos de la alerta', '2b'],
  // 29 nov (0254) · el «útil» de la cadena solo entre las dos cuentas; el «coi» a nombre de otra cuenta (no la fusionada); el barrido sin las fusionadas que
  // quedaron, o purgando solo una de la cadena; la app que vuelve a dejar votar o reportar lo de su otra cuenta
  [F, '  const utiles = (await c.query(UTIL, [P.todo, ladoQueda])).rowCount ?? 0;', '  const utiles = (await c.query(UTIL, [[o.desde], [o.hacia]])).rowCount ?? 0;', '✗ en cadena, el «útil» se recalcula en las reseñas de toda la cadena', '2b'],
  [F, "x.city_id, $1::uuid, 'coi',", "x.city_id, $2::uuid, 'coi',", '✗ la reseña de conflicto de interés que se quedó abre un reporte «coi» a nombre de la cuenta fusionada', '2b'],
  [P, '  await B.uno("fusionadas", () => purgarFusionadasSueltas());\n', '', '✗ el barrido termina la purga de las fusionadas que quedaron', '2b'],
  // (solo las fusionadas directas de la raíz: la de la cadena, E6, se queda sin purgar aunque esté señalada)
  [P, "f)) and x.purged_at is null\n          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)\n        order by x.id for update`, [raiz])", "f where f.nivel = 1)) and x.purged_at is null\n          and not exists (select 1 from purge_runs p where p.user_id = x.id and p.ok)\n        order by x.id for update`, [raiz])", '✗ el barrido termina la purga de las fusionadas que quedaron', '2b'],
  [HI, VOTA, '', '✗ el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y no puede volver a ponerlo', '4b'],
  [RS, RESE, '', '✗ el reporte a la propia fusionada se rechaza', '4b'],
  [MO, MODE, '', '✗ el reporte a la propia fusionada se rechaza', '4b'],
  // 29 nov (0256) · CON_LA_OTRA con la cuenta que queda sola (sin sus fusionadas de antes: lo de G8 pasa a H8 y la base rechaza la fusión, o la deja
  // siguiendo a su otra cuenta) o sin lo de la que se va con las suyas (lo de D8 con E8 pasa a H8); la app que vuelve a dejar seguir, bloquear, silenciar,
  // marcar «Me sirvió» o «útil» lo de su otra cuenta; los puntos del tercero revertidos en el autor de ahora (M3)
  [F, 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;', 'const PERSONA_TXT = (col: string) => `((select array[$2::text]) || sus_cuentas(x.${col}))`;', '✗ en cadena (0256), lo que alguien de la persona de la que queda', '2b'],
  [F, 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || sus_cuentas(x.${col}))`;', 'const PERSONA_TXT = (col: string) => `((select sus_cuentas($2::uuid)) || array[x.${col}::text])`;', '✗ en cadena (0256), lo de la que se va con su fusionada de antes', '2b'],
  [VE, "    if (await suOtraCuenta(c, userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se sigue.\", \"That's your other account, the one To'Latino merged into this one: you can't follow it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se bloquea.\", \"That's your other account, the one To'Latino merged into this one: you can't block it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [VE, "  if (await suOtraCuenta(db(), userId, target)) return no(\"Esa es tu otra cuenta, la que To'Latino juntó con esta: no se silencia.\", \"That's your other account, the one To'Latino merged into this one: you can't mute it.\");\n", '', '✗ la que queda no sigue, no bloquea ni silencia a su fusionada', '4b'],
  [HI, "    if ((await c.query<{ s: boolean | null }>(`select cuenta_que_queda($1::uuid) = cuenta_que_queda($2::uuid) as s`, [cm.autor, userId])).rows[0]?.s)\n      return no(\"Esa respuesta es de tu otra cuenta, la que To'Latino juntó con esta: marca la de un vecino.\", \"That answer is from your other account, the one To'Latino merged into this one: mark a neighbor's answer.\");\n", '', '✗ no marca como mejor respuesta la de su fusionada', '4b'],
  [RS, "    if (r.suya && !r.ya) return { ok: false as const, msg: { es: \"Esa reseña es de tu otra cuenta, la que To'Latino juntó con esta: la marcan los demás.\", en: \"That review is from your other account, the one To'Latino merged into this one: others mark it.\" } };\n", '', '✗ no marca «útil» una reseña de su fusionada', '4b'],
  [PU, 'select pts_revertir_persona($1::uuid, $2, $3, $4) as n', 'select pts_revertir($1::uuid, $2, $3, $4) as n', '✗ los puntos del tercero se revierten en la cuenta que los recibió', '4b'],
  // (revisión de la 0256) la copia de los bloqueos vuelve a pasar a la que queda los de su persona: los que hizo la que se va (H11 → E11, H11 → G11) o los
  // que le hizo una fusionada de la que queda (G11 → H11)
  [F, '\n         and cuenta_que_queda(b.target_user_id) not in ($1::uuid, $2::uuid)\n       union', '\n       union', '✗ en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona', '2b'],
  [F, '\n         and cuenta_que_queda(b.user_id) not in ($1::uuid, $2::uuid)\n     on conflict do nothing', '\n     on conflict do nothing', '✗ en cadena (0256), la copia de los bloqueos no deja a la que queda bloqueando ni silenciando a su persona', '2b'],
  // 30 nov (0264) · primeraRecomendacion que no vuelve a dar la que la fusión devolvió (como antes: cualquier asiento la cierra para siempre).
  [PU, 'if (ya.dada && !ya.rev) return 0;', 'if (ya.dada) return 0;', '✗ (4) la primera recomendación devuelta por la fusión vuelve a darse', '4b'],
  // (revisión de Fable, R3) la +50 de vuelta con una cadena nueva en la cuenta de ahora (sin encadenarla al reverso de la persona): la base no deja dos sin reverso
  [PU, '  if (!ya.rev) return sumar(c, autor, "primera_rec", ref, obj, "rec");', '  if (!ya.rev || true) return sumar(c, autor, "primera_rec", ref, obj, "rec");', '✗ (M3) la primera recomendación devuelta en la fusionada vuelve a darse', '4b'],
  // (revisión de Fable, M3) la cadena de la primera recomendación solo en la cuenta de ahora (el autor), no en toda la persona
  [PU, "where e.user_id = any (sus_cuentas(cuenta_que_queda($3::uuid))::uuid[]) and e.ref_kind = $1", "where e.user_id = $3::uuid and e.ref_kind = $1", '✗ (M3) la primera recomendación devuelta en la fusionada vuelve a darse, y en la cuenta de ahora de quien recomendó (R3)', '4b'],
];
// fusion9b contra la base, con la base como antes de la 0240 (se restaura corriendo la 0240, idempotente): [lo que se rompe, el código que se cambia (o null), lo que fusion9b debe decir, su sección (ver arriba)]
const SUMA_POR_FILA = "create or replace function follows_comunidad() returns trigger language plpgsql as $f$ begin if tg_op in ('UPDATE', 'DELETE') and old.target_kind = 'user' then perform com_perfil_suma(old.follower_user_id, 'following_n', -1); perform com_perfil_suma(old.target_id::uuid, 'followers_n', -1); end if; if tg_op in ('INSERT', 'UPDATE') and new.target_kind = 'user' then perform com_perfil_suma(new.follower_user_id, 'following_n', 1); perform com_perfil_suma(new.target_id::uuid, 'followers_n', 1); end if; return null; end $f$;";
const AUTOR_POR_FILA = "create or replace function com_autor_cifras() returns trigger language plpgsql as $f$ begin if tg_table_name = 'com_posts' and old.status = 'visible' then perform com_perfil_suma(old.author_user_id, 'posts_n', -1); perform com_perfil_suma(new.author_user_id, 'posts_n', 1); end if; return null; end $f$;";
// 29 nov (0254) · Una función tal como la deja una migración (su «create or replace function» hasta el cierre de su cuerpo), para volver la base a ella.
const FN = (archivo, nombre) => { const t = fs.readFileSync(path.join(R, archivo), 'utf8'); const i = t.indexOf(`create or replace function ${nombre}(`); if (i < 0) throw new Error(`${archivo} no define ${nombre}`); const a = t.indexOf('$$', i), b = t.indexOf('$$', a + 2); return t.slice(i, t.indexOf(';', b) + 1); };
// com_votes_antes como en la 0240 (sin la excepción de la fusión): se arma de la 0240 misma.
const COMVOTOS_0240 = (() => { const t = fs.readFileSync(path.join(R, M40), 'utf8'); const i = t.indexOf('create or replace function com_votes_antes()'); return t.slice(i, t.indexOf('end $$;', i) + 'end $$;'.length); })();
const casosDeLaBase = [
  // 29 nov (revisión de Fable) · dentro de la fusión follows_comunidad vuelve a sumar por fila (y a tocar el perfil de cada seguido): cuadrático y con candado
  [SUMA_POR_FILA, null, '✗ dentro de la fusión no se suma por fila', '4'],
  [SUMA_POR_FILA, null, '✗ dentro de la fusión el perfil de a quien se sigue no se toca', '4'],
  // com_autor_cifras vuelve a sumar por fila dentro de la fusión
  [AUTOR_POR_FILA, null, '✗ dentro de la fusión no se suma por fila', '4'],
  // las cifras de quien sigue, solo al insertar y al borrar: fuera de una fusión, el seguimiento que cambia de persona deja su cifra atrás
  ['drop trigger if exists follows_comunidad on follows; create trigger follows_comunidad after insert or delete on follows for each row execute function follows_comunidad();', null, '✗ fuera de una fusión el seguimiento que cambia de persona sí mueve su cifra', '4'],
  // el autoseguimiento con la base de antes (sin mirar al cambiar la persona) y fusionar sin esa condición: la fila se mueve en silencio (29 nov · con
  // la cadena E → D → H, el seguimiento de E a D se vuelve el de D a sí misma en la primera fusión y choca en la segunda: lo que la prueba ve es que
  // alguien de la persona termina siguiéndose a sí mismo)
  ['drop trigger if exists follows_antes on follows; create trigger follows_antes before insert on follows for each row execute function follows_antes();', [F, "then x.target_id = any ${PERSONA_TXT(\"follower_user_id\")} or com_bloqueados(", "then com_bloqueados("], '✗ después de las dos fusiones nadie de la persona se sigue a sí mismo', '2b'],
  // 29 nov (0244) · «útil» con las marcas de las fusionadas; las fusionadas sin la cadena; el voto que no deja de contar ni dentro de la fusión (la de la 0240)
  ['create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $f$ select count(*)::integer from review_helpful h where h.review_id = rid $f$;', null, '✗ el «útil» de D a la reseña de H deja de contar', '2b'],
  ['create or replace function fusionadas_en(uid uuid) returns table (id uuid, nivel integer) language sql stable as $f$ select u.id, 1 from users u where u.merged_into = uid $f$;', null, '✗ fusionadas_en(H), en cadena', '2b'],
  [COMVOTOS_0240, null, '✗ los votos de D a lo de H dejan de contar en sus cifras', '2b'],
  // 29 nov (0246) · com_votes_antes como en la 0244 (solo deja de contar el voto de la que se va a lo de la que queda); «útil» como en la 0244 (sin la
  // cuenta que quedó ni sus otras fusionadas)
  [(() => { const t = fs.readFileSync(path.join(R, M44), 'utf8'); const i = t.indexOf('create or replace function com_votes_antes()'); return t.slice(i, t.indexOf('end $$;', i) + 'end $$;'.length); })(), null, '✗ los votos de la que queda a lo de la que se va que se quedó en la fusionada dejan de contar'],
  ['create or replace function reviews_utiles(rid bigint) returns integer language sql stable as $f$ select count(*)::integer from review_helpful h where h.review_id = rid and not (h.user_id = any (array(select f.id from reviews r cross join lateral fusionadas_en(r.user_id) f where r.id = rid))) $f$;', null, '✗ el «útil» de la que queda (y de su otra fusionada) a la reseña de la que se va deja de contar'],
  // 29 nov (0254) · com_votes_antes como en la 0246 (entre D y H solo: en cadena, lo de E a lo de H no deja de contar); com_votos_fusion como en la 0244 y
  // com_votos_fusion_vuelta como en la 0246 (solo la cuenta que se va y la que queda); com_votes_antes de la 0254 sin «lo propio» con la persona al votar;
  // sin el disparador que señala las fusionadas sin purgar, o uno que solo señala las fusionadas directas
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'com_votes_antes'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN(M44, 'com_votos_fusion'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'com_votos_fusion_vuelta'), null, '✗ en cadena, lo de E a lo de H y lo de H a lo de E dejan de contar', '2b'],
  [FN(M54, 'com_votes_antes').replace("  if cuenta_que_queda(autor) = cuenta_que_queda(new.user_id) then raise exception 'lo propio no se vota'; end if;\n", ''), null, '✗ el voto quitado y vuelto a poner no cuenta: la que queda quita su voto a lo de su fusionada y la base no la deja votarlo otra vez', '2b'],
  ['drop trigger if exists users_purgada_fusionadas on users;', null, '✗ la purga de una cuenta cuya fusionada quedó sin purgar (la app anterior): la base señala sus dos fusionadas', '2b'],
  [FN(M54, 'users_purgada_fusionadas').replace('x.id = any (array(select f.id from fusionadas_en(new.id) f))', 'x.merged_into = new.id'), null, '✗ la purga de una cuenta cuya fusionada quedó sin purgar (la app anterior): la base señala sus dos fusionadas', '2b'],
  // 29 nov (0256) · follows_antes como en la 0240 (sin la persona), com_posts_mejor como en la 0098, com_autor_antes como en la 0240 (la cuenta sola) y
  // pts_revertir_persona que revierte solo en la cuenta de ahora: la base vuelve a dejar seguir a su otra cuenta, marcar su respuesta, llevarse lo que su
  // otra cuenta votó, o los puntos del tercero quedan en la fusionada (M3)
  [FN(M40, 'follows_antes'), null, '✗ la base no deja seguir a su otra cuenta', '4'],
  [FN('packages/db/migrations/0098_hilo_votos_encuestas.sql', 'com_posts_mejor'), null, '✗ la base no deja marcar como mejor respuesta la de su otra cuenta', '4'],
  [FN(M40, 'com_autor_antes'), null, '✗ el autor nuevo no se lleva lo que votó su otra cuenta', '4'],
  ['create or replace function pts_revertir_persona(uid uuid, rk text, rid text, porque text) returns integer language sql as $f$ select pts_revertir(uid, rk, rid, porque) $f$;', null, '✗ los puntos del tercero se revierten en la cuenta que los recibió', '4b'],
  // 30 nov (0264) · Sin el disparador de users (la fusión no deja de contar nada de lo doble); persona_una_vez sin (ii); follows_comunidad como en la 0244 (resta
  // lo terminado al borrarlo: la purga no cuadra); com_perfil_recalcular como en la 0240 (cuenta lo terminado); follows_fin_antes que deja todo; com_votes_antes
  // como en la 0254 (el voto doble no deja de contar); com_votar como en la 0098 (el voto nuevo de la que queda cuenta con el de su fusionada); reviews_utiles
  // como en la 0246 (dos marcas de la persona); com_votos_fusion como en la 0254 (la primera recomendación no se devuelve).
  ['drop trigger if exists users_fusionada_una_vez on users;', null, '✗ (1) el seguimiento entre cuentas de la persona deja de contar', '2b'],
  [FN(M64, 'persona_una_vez').replace('\n         union select follower_user_id, target_kind, target_id from a_la_persona where k > 1', ''), null, '✗ (1) un tercero que seguía a dos cuentas de la persona la sigue una vez', '2b'],
  [FN(M44, 'follows_comunidad'), null, '✗ (1) la purga sigue cuadrando', '2b'],
  [FN(M40, 'com_perfil_recalcular'), null, '✗ (1) las cifras cuentan a la persona una vez', '2b'],
  // (lo que antes era quitar el recálculo de fusionar.ts) persona_una_vez sin recalcular las cifras de la persona: H se queda contando el seguimiento de D.
  [FN(M64, 'persona_una_vez').replace('  for r in select z::uuid as u from unnest(cuentas) z order by 1 loop perform com_perfil_recalcular(r.u); end loop;\n', ''), null, '✗ H: seguidores', '3'],
  ['create or replace function follows_fin_antes() returns trigger language plpgsql as $f$ begin return new; end $f$;', null, '✗ la base: un seguimiento terminado no vuelve', '2b'],
  [FN(M54, 'com_votes_antes'), null, '✗ (2) la misma persona votó dos veces lo de un tercero', '2b'],
  [FN('packages/db/migrations/0098_hilo_votos_encuestas.sql', 'com_votar'), null, '✗ (2) después de fusionar, la que queda vota lo que su fusionada ya votó', '4b'],
  [FN('packages/db/migrations/0246_fusion_tercera_revision.sql', 'reviews_utiles'), null, '✗ (2) el «útil» de D12 y H12 a la reseña de un tercero cuenta uno', '2b'],
  [FN(M54, 'com_votos_fusion'), null, '✗ (4) la primera recomendación que abrió un voto de la misma persona se devuelve', '2b'],
  // (revisión de Fable) M1: pts_restaurar_objetivo como en la 0102 (devuelve todo lo restado al ocultar); M2: com_votar sin el voto callado de la persona, y
  // com_votes_antes sin dejar que un voto vuelva a contar (como antes)
  [FN('packages/db/migrations/0102_puntos_rangos_tabla.sql', 'pts_restaurar_objetivo'), null, '✗ (M1) al volver a verse, lo que dejó de valer mientras no se veía no vuelve', '2b'],
  [FN(M64, 'com_votar').replace('  if ya is not null and ya <> v and not cuenta then\n', '  if false then\n'), null, '✗ (M2) el mismo teléfono: tras juntarlas cuenta el voto de D21', '4b'],
  // (revisión de Fable) R1: la +50 que vuelve al levantarse otra vez solo con 3 votos (como la primera versión de la 0264); R2: al cambiar de signo, el de la
  // otra cuenta deja de contar aunque el suyo no pueda
  [FN(M64, 'pts_restaurar_objetivo').replace('continue when n < 3 and n + q >= 3;', 'continue when n < 3;'), null, '✗ (R1) la +50 ganada limpia vuelve al levantarse aunque le falte un voto que alguien quitó', '2b'],
  [FN(M64, 'com_votar').replace('      toca := not exists (select 1 from com_votes o where cuenta_que_queda(o.user_id) <> rv and o.target_kind = k and o.target_id = t and o.device = dv and o.user_id <> u);\n', ''), null, '✗ (R2) al cambiar de signo, si su voto no puede contar', '4b'],
  [FN(M64, 'com_votes_antes').replace('    if not old.counted and new.counted then\n', '    if false then\n'), null, '✗ (M2) el mismo teléfono: tras juntarlas cuenta el voto de D21', '4b'],
];
let bien = 0, total = 0;
// 29 nov · LAUNCH 9b (herramientas) · Los ~140 casos son de siete guardianes: cada uno tiene UN proceso de run.mjs (`--solo X --servir`) que repite su pasada
// por cada caso (pruebas/lib/guardian-lote.cjs); antes cada caso pagaba el arranque de los guardianes (~3 s sin carga, ~10 s con ella: ~25 min con la máquina
// cargada). La pasada es la misma (relee el árbol del disco cada vez) y un caso sigue contando como cazado solo con el renglón [X] de su guardián. En el
// modo de solo textos (ALREVES_SOLO_TEXTOS) sigue siendo el `node guardianes/run.mjs --solo X` de siempre: la precarga de textos.cjs lo contesta.
const LOTE = require('../lib/guardian-lote.cjs');
const correr = (g) => {
  try { if (process.env.ALREVES_SOLO_TEXTOS) execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); else LOTE.correrGuardian(g, R); return [false, '']; }
  catch (e) {
    const err = String(e.stderr);
    if (err.startsWith('guardian-lote:')) console.log(`  ✗ ${err.trim()}`);
    const l = err.split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l];
  }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
// Los procesos de los guardianes arrancan AHORA, con el árbol limpio y antes del primer defecto (guardian-lote.cjs: uno que arrancara con un defecto sembrado
// daría por cazados los casos siguientes).
if (!process.env.ALREVES_SOLO_TEXTOS) LOTE.preparar([...casos, ...crear].map((c) => c[0]), R);
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, f.split('/').pop(), r);
}
for (const [g, f, c] of crear) {
  const ruta = path.join(R, f), dir = path.dirname(ruta), nuevo = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta, c);
  let r; try { r = correr(g); } finally { fs.unlinkSync(ruta); if (nuevo) try { fs.rmdirSync(dir); } catch { /* no vacía */ } }
  informe(g, `crear ${f.split('/').pop()}`, r);
}
LOTE.cerrar();
// ── fusion9b contra la base ──
// Con ALREVES_SOLO_TEXTOS (pruebas/alreves/textos.cjs, el guardián alrevesConSuTexto) solo se mira que cada texto a cambiar siga ahí: fusion9b no corre
// contra la base ni se toca la base (si no, esta suite pasa de los 120 s de esa pasada y sus resultados no valen: la precarga anula las escrituras).
const soloTextos = !!process.env.ALREVES_SOLO_TEXTOS;
const SECCIONES = ['0', '1', '2', '2b', '3', '4', '4b', '5']; // las de fusion9b (--solo)
const base = (sec) => { if (soloTextos) return { st: 1, txt: '(solo textos)' }; const r = spawnSync('node', sec ? [F9, '--solo', sec] : [F9], { cwd: R, encoding: 'utf8' }); return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` }; };
const cambiar = (f, a, b, fn) => {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) return null;
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { return fn(); } finally { fs.writeFileSync(ruta, orig); }
};
const cazo = (r, msg) => r && r.st !== 0 && r.txt.includes(msg);
const decir = (que, msg, r) => { total++; const si = cazo(r, msg); if (si) bien++; console.log(`  ${si ? '✓' : '✗'} fusion9b al revés (${que} → «${msg}»)${si ? '' : !r ? ' → no encontré el texto a cambiar' : r.st === 0 ? ' → fusion9b no falló' : ' → falló con otra cosa: ' + motivoDeOtraCosa(r.txt)}`); };
// Una sección que no es de fusion9b se dice (en el modo de solo textos también: ahí no corre nada contra la base).
const seccionMala = (sec, donde) => { if (sec === undefined || SECCIONES.includes(sec)) return false; total++; console.log(`  ✗ fusion9b al revés (${donde}): la sección «${sec}» no existe (hay ${SECCIONES.join(', ')})`); return true; };
const psql = (q) => (soloTextos ? '' : execSync(`docker exec -i ${ENT.DB} psql -U tolatino -d tolatino -v ON_ERROR_STOP=1 -qAt`, { input: q, stdio: ['pipe', 'pipe', 'pipe'] }));
// La base como la dejan las migraciones: la 0240 y, encima, la 0244 (que redefine follows_comunidad y com_votes_antes y suma lo de la persona).
// 29 nov (0254) · Y la 0254 al final (redefine com_votes_antes, com_votos_fusion y com_votos_fusion_vuelta y pone el disparador de las fusionadas sin purgar).
// 29 nov (0256) · Y la 0256 detrás (redefine follows_antes y com_autor_antes, que la 0240 vuelve a dejar como estaban, y com_posts_mejor y pts_revertir_persona).
const restaurar = () => { psql(fs.readFileSync(path.join(R, M40), 'utf8')); psql(fs.readFileSync(path.join(R, M44), 'utf8')); psql(fs.readFileSync(path.join(R, 'packages/db/migrations/0246_fusion_tercera_revision.sql'), 'utf8')); psql(fs.readFileSync(path.join(R, M54), 'utf8')); psql(fs.readFileSync(path.join(R, M56), 'utf8')); psql(fs.readFileSync(path.join(R, M64), 'utf8')); };
// 29 nov · Antes de romper la base, la marca de pruebas/lib/base-rota.cjs con lo que la devuelve (un corte a mitad de un caso —el tope de subir.mjs,
// un kill— no corre el «finally»); al empezar, lo que dejó roto una corrida anterior se devuelve y la base queda como la dejan las migraciones.
// Guardián alrevesDevuelveLaBase.
const BR = require('../lib/base-rota.cjs'), SUITE = 'alreves9bfusion', MIGR = [M40, M44, 'packages/db/migrations/0246_fusion_tercera_revision.sql', M54, M56, M64];
if (!soloTextos) { BR.devolver(); restaurar(); }
for (const [f, a, b, msg, sec] of casosBase) { if (seccionMala(sec, `${path.basename(f)} → «${msg}»`)) continue; decir(path.basename(f), msg, cambiar(f, a, b, () => base(sec))); }
for (const [romper, codigo, msg, sec] of casosDeLaBase) {
  if (seccionMala(sec, `la base sin la 0240 → «${msg}»`)) continue;
  let r;
  if (soloTextos) r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], () => base(sec)) : base(sec);
  else try { BR.marcar(SUITE, { migraciones: MIGR }); psql(`begin; ${romper} commit;`); r = codigo ? cambiar(codigo[0], codigo[1], codigo[2], () => base(sec)) : base(sec); } finally { restaurar(); BR.quitar(SUITE); }
  decir(`la base sin la 0240: ${romper.slice(0, 60)}…${codigo ? ' y fusionar.ts sin la condición' : ''}`, msg, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
const fin = soloTextos ? { st: 0 } : base();
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'} · fusion9b (la base) limpia después: ${fin.st === 0 ? 'sí' : 'NO'}`);
if (bien !== total || !limpio || fin.st !== 0) process.exit(1);
